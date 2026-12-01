(() => {
  'use strict';
  const { $, node, message, attempt, enable, copy, download } = UtilityUI;
  let current = null;
  function invalidate() { current = null; $('url-result').hidden = true; $('url-output').value = ''; enable(['copy', 'export', 'reuse'], false); message(); }
  function queryRow(key = '', value = '') {
    const row = node('div', undefined, 'query-row');
    for (const [title, content] of [['Tên', key], ['Giá trị', value]]) {
      const label = node('label', title), input = node('input'); input.type = 'text'; input.value = content; label.append(input); row.append(label);
      input.oninput = () => { $('url-output').value = ''; enable(['copy', 'export', 'reuse'], false); message('Query đang sửa. Bấm Áp dụng query để tạo URL kết quả.'); };
    }
    const remove = node('button', 'Xóa', 'button secondary'); remove.type = 'button'; remove.onclick = () => { row.remove(); $('url-output').value = ''; enable(['copy', 'export', 'reuse'], false); message('Bấm Áp dụng query để lưu việc xóa tham số.'); }; row.append(remove); $('query-rows').append(row);
  }
  function show(url) {
    current = url; $('url-result').hidden = false;
    const fragment = document.createDocumentFragment();
    for (const [key, value] of [['Giao thức', url.protocol], ['Hostname', url.hostname], ['Cổng', url.port || '(mặc định)'], ['Đường dẫn', url.pathname], ['Hash', url.hash], ['Username', url.username], ['Mật khẩu', url.password]]) fragment.append(node('dt', key), node('dd', value || '(trống)'));
    $('url-parts').replaceChildren(fragment); $('query-rows').replaceChildren(); url.searchParams.forEach((value, key) => queryRow(key, value));
    $('url-output').value = url.href; enable(['copy', 'export', 'reuse'], true);
  }
  function draft() {
    const url = new URL(current.href), params = new URLSearchParams();
    const rows = Array.from($('query-rows').children);
    if (rows.length > 500) throw new Error('Tối đa 500 tham số.');
    for (const row of rows) { const inputs = row.querySelectorAll('input'); params.append(inputs[0].value, inputs[1].value); }
    url.search = params.toString(); UtilitiesCore.checkText(url.href, 65536); return url;
  }
  $('url-input').addEventListener('input', invalidate);
  $('parse-url').onclick = () => { invalidate(); attempt(() => { const url = UtilitiesCore.parseURL($('url-input').value); if (Array.from(url.searchParams).length > 500) throw new Error('Tối đa 500 tham số.'); show(url); message('Đã phân tích.'); }); };
  $('apply-query').onclick = () => attempt(() => { if (current) { show(draft()); message('Đã áp dụng query.'); } });
  $('add-query').onclick = () => { if ($('query-rows').children.length >= 500) return message('Tối đa 500 tham số.', true); queryRow(); $('url-output').value = ''; enable(['copy', 'export', 'reuse'], false); };
  $('clean-tracking').onclick = () => attempt(() => {
    if (!current) return;
    // Retain original pair encoding when no query edits are pending.
    const url = $('url-output').value ? current : draft();
    show(new URL(UtilitiesCore.cleanURL(url.href))); message('Đã loại bỏ tracking phổ biến.');
  });
  $('sample').onclick = () => { $('url-input').value = 'https://example.com/search?q=Vi%E1%BB%87t%20Nam&q=hello&utm_source=mail&ref=docs#ket-qua'; $('parse-url').click(); };
  $('copy').onclick = () => copy($('url-output'), 'tool-status'); $('export').onclick = () => download($('url-output').value, 'duong-dan.txt');
  $('reuse').onclick = () => { $('url-input').value = $('url-output').value; $('parse-url').click(); };
})();
