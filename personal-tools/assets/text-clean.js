(() => {
  'use strict';
  const { $, message, attempt, count, enable, copy, download } = UtilityUI;
  function invalidate() { $('text-output').value = ''; $('output-count').textContent = ''; $('input-count').textContent = count($('text-input').value); enable(['copy', 'export', 'reuse'], false); message(); }
  for (const id of ['text-input', 'trim-lines', 'remove-blank', 'remove-duplicate', 'letter-case', 'sort-lines']) $(id).addEventListener('input', invalidate);
  $('transform').onclick = () => { invalidate(); attempt(() => {
    $('text-output').value = UtilitiesCore.textTransform($('text-input').value, { trim: $('trim-lines').checked, blank: $('remove-blank').checked, duplicate: $('remove-duplicate').checked, case: $('letter-case').value, sort: $('sort-lines').value });
    $('output-count').textContent = count($('text-output').value); enable(['copy', 'export', 'reuse'], true); message('Đã xử lý văn bản.');
  }); };
  $('sample').onclick = () => { $('text-input').value = '  Xin chào  \n\nViệt Nam\nXin chào\nviệt nam\n'; invalidate(); $('transform').click(); };
  $('copy').onclick = () => copy($('text-output'), 'tool-status');
  $('export').onclick = () => download($('text-output').value, 'van-ban.txt');
  $('reuse').onclick = () => { $('text-input').value = $('text-output').value; invalidate(); };
  invalidate();
})();
