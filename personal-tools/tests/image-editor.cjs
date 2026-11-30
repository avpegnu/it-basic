const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs/promises');

module.exports = async function testImageEditor(page, origin, outputDir) {
  await page.goto(`${origin}/personal-tools/image-editor/`);
  assert.ok(await page.locator('#editor-workspace').isHidden());
  const bytes = await page.evaluate(() => {
    const c = document.createElement('canvas'); c.width = 684; c.height = 200;
    const ctx = c.getContext('2d'); ctx.fillStyle = '#191c1f'; ctx.fillRect(0, 0, 684, 200);
    ctx.fillStyle = '#00ff00'; ctx.fillRect(0, 0, 50, 50);
    ctx.fillStyle = '#cccccc'; ctx.font = '28px Arial'; ctx.fillText('Hello world', 130, 100);
    return Array.from(Uint8Array.from(atob(c.toDataURL().split(',')[1]), c => c.charCodeAt(0)));
  });
  const file = { name: 'chat.png', mimeType: 'image/png', buffer: Buffer.from(bytes) };
  await page.locator('#image-input').setInputFiles(file);
  await page.locator('#editor-workspace').waitFor({ state: 'visible' });
  async function region(x, y, w, h) {
    for (const [key, value] of Object.entries({ x, y, w, h })) await page.locator('#region-' + key).fill(String(value));
    await page.locator('#set-region').click();
  }
  const dimensions = () => page.locator('#editor-canvas').evaluate(c => [c.width, c.height]);
  const pixel = (x, y) => page.locator('#editor-canvas').evaluate((c, p) => Array.from(c.getContext('2d').getImageData(...p, 1, 1).data), [x, y]);
  await region(120, 60, 550, 50);
  await page.locator('#replacement').fill('nhờ mấy a approve cho, mấy a k biết đâu');
  assert.ok(await page.locator('#download-image').isDisabled(), 'unapplied preview blocks export');
  assert.match(await page.locator('#preview-note').innerText(), /cỡ chữ thực tế/);
  assert.deepEqual(await pixel(10, 10), [0, 255, 0, 255]);
  await page.locator('#apply-text').click();
  assert.ok(await page.locator('#download-image').isEnabled());
  // All text pixels are on one line, inside the selected region; old text has been removed.
  const textBounds = await page.locator('#editor-canvas').evaluate(c => {
    const data = c.getContext('2d').getImageData(120, 60, 550, 50).data;
    const rows = [];
    for (let y = 0; y < 50; y++) for (let x = 0; x < 550; x++) {
      if (data[(y * 550 + x) * 4] > 100) { rows.push(y); break; }
    }
    return { min: Math.min(...rows), max: Math.max(...rows), count: rows.length };
  });
  assert.ok(textBounds.count > 10 && textBounds.max - textBounds.min < 35, 'Vietnamese text fits a single line');
  const edited = await page.locator('#editor-canvas').evaluate(c => c.toDataURL());
  await page.locator('#undo').click();
  assert.notEqual(await page.locator('#editor-canvas').evaluate(c => c.toDataURL()), edited);
  await page.locator('#redo').click();
  assert.equal(await page.locator('#editor-canvas').evaluate(c => c.toDataURL()), edited);

  // Color sampler uses the committed image rather than the text preview.
  await page.locator('#pick-fill').click();
  let bounds = await page.locator('#editor-canvas').boundingBox();
  await page.mouse.click(bounds.x + bounds.width * 10 / 684, bounds.y + bounds.height * 10 / 200);
  assert.equal(await page.locator('#fill-color').inputValue(), '#00ff00');
  await region(0, 0, 50, 50);
  await page.locator('#fill-color').fill('#123456');
  await page.locator('#cover').click();
  assert.deepEqual(await pixel(10, 10), [18, 52, 86, 255]);
  assert.deepEqual(await pixel(80, 10), [25, 28, 31, 255]);
  await page.locator('#undo').click();
  assert.deepEqual(await pixel(10, 10), [0, 255, 0, 255]);
  await region(120, 60, 550, 50);
  await page.locator('#pixelate').click();
  assert.deepEqual(await pixel(10, 10), [0, 255, 0, 255]);
  await page.locator('#undo').click();

  await region(0, 0, 300, 100);
  await page.locator('#crop').click();
  assert.deepEqual(await dimensions(), [300, 100]);
  await page.locator('#rotate').click();
  assert.deepEqual(await dimensions(), [100, 300]);
  await page.locator('#flip').click();
  await page.locator('#output-width').fill('50');
  assert.equal(await page.locator('#output-height').inputValue(), '150');
  await page.locator('#resize').click();
  assert.deepEqual(await dimensions(), [50, 150]);
  await page.locator('#output-width').fill('8192');
  await page.locator('#resize').click();
  assert.match(await page.locator('#editor-status').innerText(), /Kích thước phải/);
  assert.deepEqual(await dimensions(), [50, 150]);
  await page.locator('#reset').click();
  assert.deepEqual(await dimensions(), [684, 200]);
  await page.locator('#undo').click();
  assert.deepEqual(await dimensions(), [50, 150]);
  await page.locator('#reset').click();

  // Invalid files leave the currently edited image intact.
  for (const invalid of [
    { name: 'bad.txt', mimeType: 'text/plain', buffer: Buffer.from('bad') },
    { name: 'bad.png', mimeType: 'image/png', buffer: Buffer.from('bad') },
    { name: 'large.png', mimeType: 'image/png', buffer: Buffer.alloc(20 * 1024 * 1024 + 1) },
  ]) {
    await page.locator('#image-input').setInputFiles(invalid);
    await page.waitForFunction(() => document.getElementById('editor-status').classList.contains('error'));
    assert.deepEqual(await dimensions(), [684, 200]);
  }
  await region(680, 0, 20, 10);
  assert.match(await page.locator('#editor-status').innerText(), /Tọa độ/);
  // Test actual local OCR, then ensure manual typing cancels a delayed OCR result.
  await region(115, 60, 300, 55);
  await page.locator('#read-text').click();
  await page.waitForFunction(() => document.getElementById('cancel-ocr').hidden, null, { timeout: 90000 });
  assert.match(await page.locator('#replacement').inputValue(), /Hello world/i);
  await page.evaluate(() => {
    const originalCreate = Tesseract.createWorker;
    window.restoreEditorWorker = () => { Tesseract.createWorker = originalCreate; };
    Tesseract.createWorker = async () => ({
      setParameters: async () => {}, terminate: async () => {},
      recognize: () => new Promise(resolve => setTimeout(() => resolve({ data: { text: 'stale OCR' } }), 200)),
    });
  });
  await page.locator('#read-text').click();
  await page.locator('#replacement').fill('Keep my typing');
  await page.waitForTimeout(300);
  assert.equal(await page.locator('#replacement').inputValue(), 'Keep my typing');
  await page.evaluate(() => window.restoreEditorWorker());
  await page.locator('#clear-selection').click();

  // Export real files; decode downloaded bytes to verify MIME, dimensions and alpha.
  for (const [format, ext] of [['image/png', 'png'], ['image/jpeg', 'jpg'], ['image/webp', 'webp']]) {
    await page.locator('#export-format').selectOption(format);
    await page.locator('#export-name').fill('kết-quả');
    const pending = page.waitForEvent('download');
    await page.locator('#download-image').click();
    const download = await pending;
    assert.equal(download.suggestedFilename(), `kết-quả.${ext}`);
    const target = path.join(outputDir, `editor.${ext}`);
    await download.saveAs(target);
    const data = await fs.readFile(target);
    const size = await page.evaluate(async ({ bytes, type }) => {
      const image = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type }));
      return [image.width, image.height];
    }, { bytes: Array.from(data), type: format });
    assert.deepEqual(size, [684, 200]);
  }
  // Transparent pixels survive PNG/WebP; JPEG explicitly flattens to white.
  const transparent = await page.evaluate(() => {
    const c = document.createElement('canvas'); c.width = 40; c.height = 30;
    c.getContext('2d').fillRect(20, 0, 20, 30);
    return Array.from(Uint8Array.from(atob(c.toDataURL().split(',')[1]), c => c.charCodeAt(0)));
  });
  await page.locator('#image-input').setInputFiles({ name: 'alpha.png', mimeType: 'image/png', buffer: Buffer.from(transparent) });
  await page.waitForFunction(() => document.getElementById('editor-canvas').width === 40);
  for (const format of ['image/png', 'image/jpeg', 'image/webp']) {
    await page.locator('#export-format').selectOption(format);
    const pending = page.waitForEvent('download');
    await page.locator('#download-image').click();
    const download = await pending;
    const target = path.join(outputDir, download.suggestedFilename());
    await download.saveAs(target);
    const pixel = await page.evaluate(async ({ bytes, type }) => {
      const image = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type }));
      const c = document.createElement('canvas'); c.width = image.width; c.height = image.height;
      const ctx = c.getContext('2d'); ctx.drawImage(image, 0, 0);
      return Array.from(ctx.getImageData(0, 0, 1, 1).data);
    }, { bytes: Array.from(await fs.readFile(target)), type: format });
    if (format === 'image/jpeg') assert.ok(pixel[0] >= 250 && pixel[1] >= 250 && pixel[2] >= 250 && pixel[3] === 255);
    else assert.equal(pixel[3], 0);
  }
  await page.locator('#image-input').setInputFiles(file);
  await page.waitForFunction(() => document.getElementById('editor-canvas').width === 684);
  await region(120, 60, 550, 50);
  await page.locator('#single-line').uncheck();
  await page.locator('#font-size').fill('100');
  await page.locator('#replacement').fill('A long message that cannot fit inside this region');
  await page.locator('#apply-text').click();
  assert.match(await page.locator('#editor-status').innerText(), /Chữ chưa vừa/);
  await page.locator('#single-line').check();
  await page.locator('#font-size').fill('32');
  await page.locator('#replacement').fill('nhờ mấy a approve cho, mấy a k biết đâu');
  for (const width of [360, 768, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `Editor overflow at ${width}`);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await page.screenshot({ path: path.join(outputDir, `image-editor-${width}.png`), fullPage: true });
    if (width === 1440) await page.screenshot({ path: path.join(outputDir, 'image-editor-desktop-viewport.png') });
  }
  // Pointer coordinate mapping remains correct when CSS scales the canvas down.
  await page.setViewportSize({ width: 360, height: 900 });
  await page.locator('#editor-canvas').scrollIntoViewIfNeeded();
  bounds = await page.locator('#editor-canvas').boundingBox();
  await page.mouse.move(bounds.x + bounds.width * 0.2, bounds.y + bounds.height * 0.2);
  await page.mouse.down();
  await page.mouse.move(bounds.x + bounds.width * 0.8, bounds.y + bounds.height * 0.8);
  await page.mouse.up();
  assert.ok(Math.abs(Number(await page.locator('#region-x').inputValue()) - 136) <= 1);
  assert.ok(Math.abs(Number(await page.locator('#region-w').inputValue()) - 411) <= 2);
  console.log('PASS: image editor single-line Vietnamese text, unchanged pixels, preview/apply, color sampling, undo/redo, cover/pixelate/crop/rotate/flip/resize, upload validation, OCR/cancel, PNG/JPEG/WebP downloads, responsive layout and scaled pointer selection');
};
