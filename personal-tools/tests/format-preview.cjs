const assert = require('node:assert/strict');
const path = require('node:path');

module.exports = async function testFormatPreview(page, origin, outputDir) {
  await page.goto(`${origin}/personal-tools/format/`);
  const html = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src *"><title>Demo</title><style>
:root{--ink:#16283c;--green:#087858}*{box-sizing:border-box}body{margin:0;background:#eef2f6;color:var(--ink);font:14px/1.55 Arial,sans-serif}.container{max-width:1900px;margin:auto;padding:28px 30px}h1{font-size:29px}.metrics{display:grid;grid-template-columns:repeat(4,1fr);gap:12px}.metric{background:white;border:1px solid #dbe3ec;padding:15px;border-radius:9px}.metric strong{display:block;font-size:24px;color:var(--green)}#comparison{display:grid;grid-template-columns:1fr 1fr;gap:20px}article{padding:20px;background:white;border-radius:10px}table{width:100%;border-collapse:collapse}th,td{padding:9px;border-bottom:1px solid #dbe3ec}button{padding:12px;background:#16283c;color:white;border:0;border-radius:7px}@media(max-width:1100px){#comparison{grid-template-columns:1fr}.metrics{grid-template-columns:1fr 1fr}}
</style></head><body class="report"><main class="container"><h1>Đối chiếu tài liệu</h1><button onclick="parent.__previewExecuted=1">In / lưu PDF</button><section class="metrics"><div class="metric">Tổng<strong>100đ</strong></div><div class="metric">Thay đổi<strong>25 dòng</strong></div><div class="metric">Sai số<strong>0</strong></div><div class="metric">Kiểm tra<strong>PASS</strong></div></section><section id="comparison" style="margin-top:22px"><article><h2>Bản cũ</h2><table><tr><th>Mục</th><th>Giá trị</th></tr><tr><td>Dữ liệu</td><td>100</td></tr></table></article><article><h2>Bản mới</h2><p>Giữ nguyên bố cục, màu và CSS.</p><input type="checkbox" checked></article></section><details><summary>Chi tiết</summary><p>Nội dung</p></details><img src="https://invalid.example/image.png" onerror="parent.__previewExecuted=1"><iframe src="https://invalid.example/"></iframe><script>parent.__previewExecuted=1</script></main></body></html>`;
  await page.locator('#format-type').selectOption('css');
  await page.locator('#format-input').fill(html);
  await page.locator('#format-data').click();
  assert.match(await page.locator('#format-status').innerText(), /HTML.*CSS.*HTML/);
  assert.ok((await page.locator('#format-status').innerText()).length < 180);
  assert.ok(await page.locator('#copy-output').isDisabled());
  await page.locator('#use-detected-type').click();
  await page.locator('#copy-output').waitFor({ state: 'visible' });
  await page.waitForFunction(() => !document.getElementById('copy-output').disabled);
  assert.equal(await page.locator('#format-type').inputValue(), 'html');
  const frame = page.frameLocator('#preview-view iframe');
  await frame.locator('h1').waitFor();
  assert.equal(await frame.locator('body').getAttribute('class'), 'report');
  assert.equal(await frame.locator('body').evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(238, 242, 246)');
  assert.equal(await frame.locator('strong').first().evaluate(el => getComputedStyle(el).color), 'rgb(8, 120, 88)');
  assert.equal(await frame.locator('#comparison').evaluate(el => getComputedStyle(el).display), 'grid');
  assert.equal(await frame.locator('#comparison').evaluate(el => getComputedStyle(el).marginTop), '22px');
  assert.equal(await frame.locator('script,iframe,[onclick],img[src^="http"]').count(), 0);
  assert.ok(await frame.locator('button').isDisabled());
  assert.ok(await frame.locator('input').isChecked());
  assert.ok(await frame.locator('input').isDisabled());
  assert.equal(await page.evaluate(() => window.__previewExecuted), undefined);
  assert.equal(await page.locator('#preview-view iframe').getAttribute('sandbox'), '');
  assert.equal(await page.locator('body').evaluate(el => getComputedStyle(el).backgroundColor), 'rgba(0, 0, 0, 0)');
  await page.locator('#expand-preview').click();
  await page.locator('#preview-width').selectOption('1440');
  const expanded = page.frameLocator('#expanded-preview iframe');
  await expanded.locator('#comparison').waitFor();
  assert.equal(await expanded.locator('#comparison').evaluate(el => getComputedStyle(el).gridTemplateColumns.split(' ').length), 2);
  assert.equal(await expanded.locator('.metrics').evaluate(el => getComputedStyle(el).gridTemplateColumns.split(' ').length), 4);
  await page.screenshot({ path: path.join(outputDir, 'html-preview-desktop.png') });
  await page.locator('#preview-width').selectOption('375');
  assert.equal(await expanded.locator('#comparison').evaluate(el => getComputedStyle(el).gridTemplateColumns.split(' ').length), 1);
  await page.keyboard.press('Escape');
  assert.ok(await page.locator('#preview-dialog').isHidden());
  await page.locator('#expanded-preview iframe').waitFor({ state: 'detached' });
  assert.ok(await page.locator('#expand-preview').evaluate(el => el === document.activeElement));

  // Import HTML as TXT by content, including a real drop event and automatic preview.
  await page.evaluate(text => {
    const transfer = new DataTransfer();
    transfer.items.add(new File([text], 'report.txt', { type: 'text/plain' }));
    document.getElementById('file-drop-zone').dispatchEvent(new DragEvent('drop', { bubbles: true, dataTransfer: transfer }));
  }, html);
  await page.waitForFunction(() => document.getElementById('import-status').textContent.includes('report.txt') && !document.getElementById('copy-output').disabled);
  assert.match(await page.locator('#import-status').innerText(), /HTML/);
  await page.frameLocator('#preview-view iframe').locator('h1').waitFor();
  assert.match(await page.locator('#format-output').inputValue(), /<style>/);
  assert.match(await page.locator('#format-output').inputValue(), /parent.__previewExecuted/); // Format/download preserves input; sanitization is preview-only.
  const source = await page.locator('#format-input').inputValue();
  const invalidFiles = [
    { name: 'huge.html', mimeType: 'text/html', buffer: Buffer.alloc(1024 * 1024 + 1), message: /1 MB/ },
    { name: 'bad.html', mimeType: 'text/html', buffer: Buffer.from([0xff, 0xfe]), message: /UTF-8/ },
    { name: 'photo.png', mimeType: 'image/png', buffer: Buffer.from('no'), message: /Hãy chọn file/ },
  ];
  for (const { message, ...file } of invalidFiles) {
    await page.locator('#text-file').setInputFiles(file);
    await page.waitForFunction(() => document.getElementById('import-status').classList.contains('error'));
    assert.match(await page.locator('#import-status').innerText(), message);
    assert.equal(await page.locator('#format-input').inputValue(), source);
  }
  for (const [type, bad] of [['json', '{"secret":"PRIVATE_INPUT",}'], ['css', '.card { color: red;'], ['html', '<div><span></div>'], ['yaml', 'key: [a,\n b']]) {
    await page.locator('#format-type').selectOption(type);
    await page.locator('#format-input').fill(bad);
    await page.locator('#format-data').click();
    await page.waitForFunction(() => document.getElementById('format-status').classList.contains('error'));
    const error = await page.locator('#format-status').innerText();
    assert.ok(error.length < 220, `${type} error must be concise`);
    assert.ok(!error.includes('PRIVATE_INPUT') && !error.includes('SyntaxError'), error);
    assert.ok(await page.locator('#copy-output').isDisabled());
  }
  await page.locator('#text-file').setInputFiles({ name: 'data.json', mimeType: 'application/json', buffer: Buffer.from('{"hello":"Việt Nam"}') });
  await page.waitForFunction(() => document.getElementById('format-type').value === 'json' && !document.getElementById('copy-output').disabled);
  assert.equal(await page.locator('#preview-view .json-tree').count(), 1);
  assert.ok(await page.locator('#expand-preview').isHidden());
  for (const width of [360, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.locator('#format-type').selectOption('html');
    await page.locator('#format-input').fill(html);
    await page.locator('#format-data').click();
    await page.waitForFunction(() => !document.getElementById('copy-output').disabled);
    await page.locator('#expand-preview').click();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `dialog overflow at ${width}`);
    await page.locator('#close-preview').click();
  }
  console.log('PASS: styled HTML document/head/body, CSS variables/IDs/inline styles, sandbox, inert controls/scripts, desktop/mobile expanded preview, mismatch hints, concise errors, import/drop/detection/UTF-8/size validation');
};
