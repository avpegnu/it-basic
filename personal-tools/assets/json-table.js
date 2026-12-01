(() => {
  'use strict';
  const { $, node, message, attempt, enable, download } = UtilityUI;
  let data = null, filtered = [], searchable = [], page = 0, timer;
  function invalidate() {
    clearTimeout(timer); data = null; filtered = []; searchable = [];
    $('data-table').tHead.replaceChildren(); $('data-table').tBodies[0].replaceChildren();
    $('table-summary').textContent = ''; $('page-info').textContent = ''; $('sort-column').replaceChildren(new Option('Giữ thứ tự đầu vào', ''));
    enable(['export', 'table-search', 'previous', 'next'], false); message();
  }
  function render() {
    if (!data) return;
    const pages = Math.max(1, Math.ceil(filtered.length / 100)); page = Math.min(page, pages - 1);
    const fragment = document.createDocumentFragment();
    filtered.slice(page * 100, page * 100 + 100).forEach(index => {
      const tr = node('tr'); data.rows[index].forEach(value => tr.append(node('td', value))); fragment.append(tr);
    });
    $('data-table').tBodies[0].replaceChildren(fragment);
    $('table-summary').textContent = `${filtered.length}/${data.rows.length} hàng · ${data.columns.length} cột`;
    $('page-info').textContent = `Trang ${page + 1}/${pages}`;
    $('previous').disabled = page === 0; $('next').disabled = page + 1 >= pages;
  }
  function filter() {
    if (!data) return;
    const query = $('table-search').value.toLocaleLowerCase('vi');
    filtered = data.rows.map((_, i) => i).filter(i => searchable[i].includes(query));
    const column = $('sort-column').value;
    if (column !== '') {
      const collator = new Intl.Collator('vi', { sensitivity: 'variant' }), direction = $('sort-direction').value === 'desc' ? -1 : 1;
      filtered.sort((a, b) => direction * collator.compare(data.rows[a][+column], data.rows[b][+column]) || a - b);
    }
    page = 0; render();
  }
  $('build-table').onclick = () => { invalidate(); attempt(() => {
    data = UtilitiesCore.tableData($('table-input').value);
    $('table-search').value = '';
    const header = node('tr'); data.columns.forEach((key, i) => { const th = node('th', key); th.scope = 'col'; header.append(th); $('sort-column').append(new Option(key, String(i))); });
    $('data-table').tHead.append(header);
    searchable = data.rows.map(row => row.join('\n').toLocaleLowerCase('vi'));
    enable(['table-search'], true); enable(['export'], data.columns.length > 0); filter(); message('Đã tạo bảng.');
  }); };
  $('table-input').addEventListener('input', invalidate);
  $('table-search').oninput = () => { clearTimeout(timer); timer = setTimeout(filter, 150); };
  $('sort-column').onchange = filter; $('sort-direction').onchange = filter;
  $('previous').onclick = () => { page--; render(); }; $('next').onclick = () => { page++; render(); };
  $('export').onclick = () => { clearTimeout(timer); filter(); if (data) download(UtilitiesCore.csv(data.columns, filtered.map(i => data.rows[i]), $('safe-csv').checked), 'bang-du-lieu.csv', 'text/csv;charset=utf-8'); };
  $('sample').onclick = () => { $('table-input').value = '[{"id":9223372036854775807,"name":"Việt Anh","score":2.370,"note":null},{"id":2,"name":"An","extra":{"active":true}}]'; $('build-table').click(); };
})();
