(() => {
  'use strict';
  const { $, node, message, attempt, enable, download } = UtilityUI;
  let worker = null, rows = [], page = 0, generation = 0;
  function stop() { generation++; worker?.terminate(); worker = null; $('compare').disabled = false; $('cancel').disabled = true; }
  function invalidate() { stop(); rows = []; page = 0; $('diff-body').replaceChildren(); $('diff-summary').textContent = ''; $('page-info').textContent = ''; enable(['export', 'next', 'previous'], false); message(); }
  function render() {
    const visible = $('only-changes').checked ? rows.filter(row => row.type !== 'same') : rows;
    const pages = Math.max(1, Math.ceil(visible.length / 200)); page = Math.min(page, pages - 1);
    const fragment = document.createDocumentFragment();
    visible.slice(page * 200, page * 200 + 200).forEach(row => {
      const tr = node('tr', undefined, 'diff-' + row.type);
      [row.oldLine, row.newLine, { add: '+ Thêm', remove: '− Xóa', same: '= Giữ' }[row.type], row.text].forEach(value => tr.append(node('td', value)));
      fragment.append(tr);
    });
    $('diff-body').replaceChildren(fragment); $('page-info').textContent = `Trang ${page + 1}/${pages} · ${visible.length} dòng hiển thị`;
    $('previous').disabled = page === 0; $('next').disabled = page + 1 >= pages;
  }
  function compare() {
    invalidate();
    const id = generation;
    const payload = { left: $('left-input').value, right: $('right-input').value, mode: $('diff-mode').value, sortKeys: $('sort-keys').checked };
    attempt(() => {
      UtilitiesCore.checkText(payload.left); UtilitiesCore.checkText(payload.right);
      function finish(result) {
        if (id !== generation) return;
        stop();
        if (result.error) return message(result.error, true);
        rows = result.rows;
        const added = rows.filter(row => row.type === 'add').length, removed = rows.filter(row => row.type === 'remove').length;
        $('diff-summary').textContent = added || removed ? `${added} dòng thêm · ${removed} dòng xóa` : 'Hai nội dung tương đương trong chế độ đã chọn.';
        $('export').disabled = false; render(); message('Đã so sánh.');
      }
      $('compare').disabled = true; $('cancel').disabled = false; message('Đang so sánh…');
      function localFallback() {
        worker?.terminate(); worker = null;
        if (payload.left.length + payload.right.length > 64000) return finish({ error: 'Không khởi tạo được Worker. Hãy mở qua localhost/HTTPS để so sánh dữ liệu lớn.' });
        setTimeout(() => {
          if (id !== generation) return;
          try {
            const a = payload.mode === 'json' ? UtilitiesCore.canonicalJSON(payload.left, payload.sortKeys) : payload.left;
            const b = payload.mode === 'json' ? UtilitiesCore.canonicalJSON(payload.right, payload.sortKeys) : payload.right;
            finish({ rows: UtilitiesCore.diffLines(a, b, 250000) });
          } catch (error) { finish({ error: error.message }); }
        }, 0);
      }
      try {
        worker = new Worker('../assets/diff-worker.js');
        worker.onmessage = event => finish(event.data);
        worker.onerror = event => { event.preventDefault(); if (id === generation) localFallback(); };
        worker.postMessage(payload);
      } catch { localFallback(); }
    });
  }
  for (const id of ['left-input', 'right-input', 'diff-mode', 'sort-keys']) $(id).addEventListener('input', invalidate);
  $('diff-mode').onchange = () => { $('sort-keys').disabled = $('diff-mode').value !== 'json'; invalidate(); };
  $('sort-keys').disabled = true;
  $('compare').onclick = compare;
  $('cancel').disabled = true; $('cancel').onclick = () => { stop(); message('Đã hủy so sánh.'); };
  $('sample').onclick = () => { $('left-input').value = '{"id":9223372036854775807,"active":true}'; $('right-input').value = '{"active":false,"id":9223372036854775807}'; $('diff-mode').value = 'json'; $('sort-keys').disabled = false; compare(); };
  $('swap').onclick = () => { const value = $('left-input').value; $('left-input').value = $('right-input').value; $('right-input').value = value; invalidate(); };
  $('only-changes').onchange = () => { page = 0; render(); };
  $('previous').onclick = () => { page--; render(); }; $('next').onclick = () => { page++; render(); };
  $('export').onclick = () => download(rows.map(row => ({ add: '+', remove: '-', same: ' ' }[row.type]) + row.text).join('\n'), 'so-sanh.txt');
  window.addEventListener('pagehide', stop);
})();
