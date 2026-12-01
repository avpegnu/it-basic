const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

module.exports = async function testUtilities(page, origin, outputDir) {
  async function ready(button) { await page.waitForFunction(id => !document.getElementById(id).disabled, button); }
  async function download(button, filename) {
    const pending = page.waitForEvent('download'); await page.locator('#' + button).click();
    const result = await pending; const target = path.join(outputDir, filename); await result.saveAs(target); return target;
  }
  await page.goto(`${origin}/personal-tools/diff/`);
  await page.locator('#sample').click(); await ready('compare');
  assert.match(await page.locator('#diff-summary').innerText(), /1 dòng thêm.*1 dòng xóa/);
  assert.ok(await page.locator('#diff-body').innerText().then(text => text.includes('9223372036854775807')));
  await page.locator('#right-input').fill('{"active":true,"id":9223372036854775807}');
  assert.ok(await page.locator('#export').isDisabled());
  await page.locator('#compare').click(); await ready('compare');
  assert.match(await page.locator('#diff-summary').innerText(), /tương đương/);
  await page.locator('#sort-keys').uncheck(); await page.locator('#compare').click(); await ready('compare');
  assert.match(await page.locator('#diff-summary').innerText(), /dòng thêm/);
  await page.locator('#diff-mode').selectOption('text');
  await page.locator('#left-input').fill('a\nb\nc\n'); await page.locator('#right-input').fill('a\nB\nc\n');
  await page.locator('#compare').click(); await ready('compare');
  await page.locator('#only-changes').check(); assert.equal(await page.locator('#diff-body tr').count(), 2);
  const diffFile = await download('export', 'diff.txt'); assert.match(await fs.readFile(diffFile, 'utf8'), /-b\n\+B/);
  await page.locator('#only-changes').uncheck();
  const manyLines = Array.from({ length: 550 }, (_, i) => String(i)).join('\n');
  await page.locator('#left-input').fill(manyLines); await page.locator('#right-input').fill(manyLines);
  await page.locator('#compare').click(); await ready('compare');
  assert.equal(await page.locator('#diff-body tr').count(), 200); await page.locator('#next').click(); assert.match(await page.locator('#page-info').innerText(), /Trang 2\/3/);
  // Terminate a deliberately long-running worker, then edit input: no stale result appears.
  await page.evaluate(() => {
    window.originalUtilityWorker = window.Worker;
    window.Worker = class { postMessage() {} terminate() {} };
  });
  await page.locator('#compare').click(); await page.locator('#cancel').click();
  assert.match(await page.locator('#tool-status').innerText(), /Đã hủy/);
  await page.evaluate(() => { window.Worker = window.originalUtilityWorker; });
  await page.locator('#diff-mode').selectOption('json'); await page.locator('#left-input').fill('{"bad":}'); await page.locator('#compare').click(); await ready('compare');
  assert.match(await page.locator('#tool-status').innerText(), /JSON không hợp lệ/); assert.ok(await page.locator('#export').isDisabled());

  await page.goto(`${origin}/personal-tools/json-table/`);
  await page.locator('#sample').click();
  assert.match(await page.locator('#data-table').innerText(), /9223372036854775807/);
  assert.match(await page.locator('#data-table').innerText(), /2\.370/);
  const rows = Array.from({ length: 251 }, (_, i) => ({ name: `Name ${i}`, value: i, extra: i === 1 ? '=SUM(A1)' : null }));
  await page.locator('#table-input').fill(JSON.stringify(rows)); await page.locator('#build-table').click();
  assert.equal(await page.locator('#data-table tbody tr').count(), 100); await page.locator('#next').click(); assert.match(await page.locator('#page-info').innerText(), /Trang 2\/3/);
  await page.locator('#table-search').fill('Name 1');
  await page.waitForFunction(() => document.getElementById('table-summary').textContent.startsWith('111/'));
  const csvFile = await download('export', 'table.csv'); const csv = await fs.readFile(csvFile, 'utf8');
  assert.ok(csv.startsWith('\ufeff')); assert.match(csv, /'=SUM/); assert.ok(!csv.includes('"Name 250"'));
  await page.locator('#table-input').fill('[{"name":"<img src=x onerror=alert(1)>"}]'); await page.locator('#build-table').click();
  assert.equal(await page.locator('#data-table img').count(), 0); assert.match(await page.locator('#data-table').innerText(), /<img/);
  await page.locator('#table-input').fill('invalid'); await page.locator('#build-table').click(); assert.ok(await page.locator('#export').isDisabled()); assert.equal(await page.locator('#data-table tbody tr').count(), 0);
  await page.locator('input[type=file]').setInputFiles({ name: 'data.json', mimeType: 'application/json', buffer: Buffer.from('[{"name":"Việt Nam"}]') });
  await page.waitForFunction(() => document.getElementById('table-input').value.includes('Việt Nam'));
  await page.locator('#build-table').click(); assert.match(await page.locator('#table-summary').innerText(), /1\/1/);

  await page.goto(`${origin}/personal-tools/text-clean/`); await page.locator('#sample').click();
  assert.equal(await page.locator('#text-output').inputValue(), 'Xin chào\nViệt Nam\nviệt nam');
  await page.locator('#copy').click(); assert.equal(await page.evaluate(() => navigator.clipboard.readText()), 'Xin chào\nViệt Nam\nviệt nam');
  await page.locator('#letter-case').selectOption('upper'); assert.ok(await page.locator('#export').isDisabled()); await page.locator('#transform').click();
  assert.match(await page.locator('#text-output').inputValue(), /VIỆT NAM/);
  await page.locator('#reuse').click(); assert.equal(await page.locator('#text-output').inputValue(), '');
  await page.locator('#text-input').fill('😀\n'); assert.match(await page.locator('#input-count').innerText(), /2 ký tự/);

  await page.goto(`${origin}/personal-tools/timestamp/`); await page.locator('#sample').click();
  assert.match(await page.locator('#time-output').inputValue(), /2026-12-01T01:30:00.000Z/);
  await page.locator('#time-mode').selectOption('milliseconds'); await page.locator('#time-input').fill('-1'); await page.locator('#convert-time').click();
  assert.match(await page.locator('#time-output').inputValue(), /Unix giây: -0.001/);
  await page.locator('#time-mode').selectOption('iso'); await page.locator('#time-input').fill('2026-02-29T08:30:00+07:00'); await page.locator('#convert-time').click();
  assert.equal(await page.locator('#time-output').inputValue(), ''); assert.match(await page.locator('#tool-status').innerText(), /không hợp lệ/);
  await page.locator('#time-input').fill('2026-03-08T07:30:00Z'); await page.locator('#time-zone').selectOption('America/New_York'); await page.locator('#convert-time').click();
  assert.match(await page.locator('#time-output').inputValue(), /GMT-04:00/);

  await page.goto(`${origin}/personal-tools/url/`); await page.locator('#sample').click();
  assert.equal(await page.locator('.query-row').count(), 4); await page.locator('#clean-tracking').click();
  assert.equal(await page.locator('#url-output').inputValue(), 'https://example.com/search?q=Vi%E1%BB%87t%20Nam&q=hello&ref=docs#ket-qua');
  await page.locator('.query-row').first().locator('input').nth(1).fill('a + b'); assert.ok(await page.locator('#copy').isDisabled());
  await page.locator('#apply-query').click(); assert.match(await page.locator('#url-output').inputValue(), /q=a\+%2B\+b&q=hello/);
  await page.locator('#add-query').click(); await page.locator('.query-row').last().locator('input').first().fill('q'); await page.locator('.query-row').last().locator('input').nth(1).fill('third');
  await page.locator('#apply-query').click(); assert.equal(new URL(await page.locator('#url-output').inputValue()).searchParams.getAll('q').length, 3);
  await page.locator('#url-input').fill('javascript:alert(1)'); await page.locator('#parse-url').click(); assert.ok(await page.locator('#url-result').isHidden());

  await page.goto(`${origin}/personal-tools/image-batch/`);
  const fixtures = await page.evaluate(() => {
    function image(width, height, fill) {
      const c = document.createElement('canvas'); c.width = width; c.height = height;
      if (fill) { const ctx = c.getContext('2d'); ctx.fillStyle = fill; ctx.fillRect(0, 0, width, height); }
      return Array.from(Uint8Array.from(atob(c.toDataURL().split(',')[1]), c => c.charCodeAt(0)));
    }
    return [image(120, 60, '#ff0000'), image(40, 80, null)];
  });
  const files = fixtures.map((bytes, i) => ({ name: ['ảnh-đỏ.png', 'trong-suot.png'][i], mimeType: 'image/png', buffer: Buffer.from(bytes) }));
  await page.locator('#batch-input').setInputFiles([...files, { name: 'bad.png', mimeType: 'image/png', buffer: Buffer.from('bad') }]);
  await ready('process-images'); assert.equal(await page.locator('.batch-row').count(), 2); assert.match(await page.locator('#tool-status').innerText(), /bad.png/);
  await page.locator('#image-format').selectOption('image/png'); await page.locator('#max-edge').fill('60'); await page.locator('#process-images').click(); await ready('process-images');
  assert.equal(await page.locator('.batch-row img').count(), 2); assert.match(await page.locator('.batch-row').first().innerText(), /60 × 30/); assert.match(await page.locator('.batch-row').last().innerText(), /30 × 60/);
  const zipPath = await download('export-all', 'images.zip');
  const zipSummary = execFileSync('python3', ['-c', 'import zipfile,sys,json\nwith zipfile.ZipFile(sys.argv[1]) as z:\n assert z.testzip() is None\n print(json.dumps(z.namelist(),ensure_ascii=False))', zipPath], { encoding: 'utf8' });
  assert.deepEqual(JSON.parse(zipSummary), ['01-ảnh-đỏ.png', '02-trong-suot.png']);
  async function saveImage(index, filename) {
    const pending = page.waitForEvent('download'); await page.locator('.batch-row').nth(index).getByRole('button', { name: 'Tải ảnh', exact: true }).click();
    const d = await pending; const target = path.join(outputDir, filename); await d.saveAs(target); return fs.readFile(target);
  }
  async function decode(bytes, type) {
    return page.evaluate(async ({ bytes, type }) => {
      const image = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type }));
      const c = document.createElement('canvas'); c.width = image.width; c.height = image.height; const ctx = c.getContext('2d'); ctx.drawImage(image, 0, 0);
      return { width: c.width, height: c.height, pixel: Array.from(ctx.getImageData(0, 0, 1, 1).data) };
    }, { bytes: Array.from(bytes), type });
  }
  let output = await decode(await saveImage(1, 'batch-alpha.png'), 'image/png'); assert.equal(output.pixel[3], 0); assert.equal(output.width, 30);
  await page.locator('#image-format').selectOption('image/jpeg'); assert.ok(await page.locator('#export-all').isDisabled());
  await page.locator('#jpeg-background').fill('#ffffff'); await page.locator('#process-images').click(); await ready('process-images');
  output = await decode(await saveImage(1, 'batch-white.jpg'), 'image/jpeg'); assert.ok(output.pixel.slice(0, 3).every(n => n >= 250)); assert.equal(output.pixel[3], 255);
  await page.locator('#image-format').selectOption('image/webp'); await page.locator('#max-edge').fill('200'); await page.locator('#process-images').click(); await ready('process-images');
  output = await decode(await saveImage(1, 'batch-alpha.webp'), 'image/webp'); assert.equal(output.pixel[3], 0); assert.equal(output.width, 40); assert.equal(output.height, 80); // never upscale
  await page.evaluate(() => {
    window.oldUtilitiesToBlob = HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.toBlob = function (...args) { setTimeout(() => window.oldUtilitiesToBlob.apply(this, args), 200); };
  });
  await page.locator('#process-images').click(); await page.locator('#cancel').click(); assert.match(await page.locator('#tool-status').innerText(), /Đã hủy/);
  await page.evaluate(() => { HTMLCanvasElement.prototype.toBlob = window.oldUtilitiesToBlob; });
  await page.locator('#process-images').click(); await ready('process-images'); assert.ok(await page.locator('#export-all').isEnabled());
  await page.locator('#clear-images').click(); assert.equal(await page.locator('.batch-row').count(), 0); assert.ok(await page.locator('#process-images').isDisabled());
  await page.locator('#batch-input').setInputFiles({ ...files[0], buffer: Buffer.alloc(20 * 1024 * 1024 + 1) });
  await page.waitForFunction(() => document.getElementById('tool-status').textContent.includes('20 MB'));

  for (const route of ['diff', 'json-table', 'text-clean', 'timestamp', 'url', 'image-batch']) {
    await page.goto(`${origin}/personal-tools/${route}/`);
    if (route !== 'image-batch') { await page.locator('#sample').click(); if (route === 'diff') await ready('compare'); }
    for (const width of [360, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${route} overflow at ${width}`);
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      if (width === 360 || width === 1440) await page.screenshot({ path: path.join(outputDir, `${route}-${width}.png`), fullPage: true });
    }
  }
  console.log('PASS: six new utilities, exact JSON diff/worker cancellation/pagination, table filtering/CSV/import, Unicode text, negative timestamps/DST, duplicate URL queries, PNG/JPEG/WebP alpha/dimensions, CRC-verified UTF-8 ZIP, image cancellation/limits, responsive layouts');
};
