(() => {
  'use strict';
  const { $, node, message, attempt } = UtilityUI;
  const MAX_TOTAL = 100 * 1024 * 1024;
  let entries = [], serial = 0, task = 0, busy = false, uploading = false;
  const size = bytes => `${(bytes / 1024).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} KB`;
  function release(entry) { if (entry.thumb) URL.revokeObjectURL(entry.thumb); entry.thumb = null; entry.blob = null; }
  function summary() {
    const ready = entries.filter(e => e.blob);
    $('batch-summary').textContent = `${entries.length} ảnh · gốc ${size(entries.reduce((n, e) => n + e.file.size, 0))} · ${ready.length} kết quả (${size(ready.reduce((n, e) => n + e.blob.size, 0))})`;
    $('process-images').disabled = busy || uploading || !entries.length;
    $('export-all').disabled = busy || uploading || !ready.length;
    $('cancel').disabled = !busy;
    $('drop-zone').disabled = busy || uploading;
  }
  function save(blob, name) {
    const url = URL.createObjectURL(blob), link = node('a'); link.href = url; link.download = name; document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function render() {
    const fragment = document.createDocumentFragment();
    entries.forEach(entry => {
      const row = node('li', undefined, 'batch-row');
      if (entry.thumb) { const image = node('img'); image.src = entry.thumb; image.alt = ''; row.append(image); }
      const info = node('div', undefined, 'batch-info'); info.append(node('strong', entry.file.name), node('span', `${entry.width} × ${entry.height} px · ${size(entry.file.size)}`));
      if (entry.detail) info.append(node('span', entry.detail)); row.append(info);
      const remove = node('button', 'Xóa', 'button secondary'); remove.type = 'button'; remove.disabled = busy || uploading;
      remove.onclick = () => { release(entry); entries = entries.filter(e => e !== entry); render(); }; row.append(remove);
      if (entry.blob) { const download = node('button', 'Tải ảnh', 'button primary'); download.type = 'button'; download.onclick = () => save(entry.blob, entry.outputName); row.append(download); }
      fragment.append(row);
    });
    $('batch-list').replaceChildren(fragment); summary();
  }
  function invalidate() { task++; uploading = false; for (const entry of entries) { release(entry); entry.detail = ''; } busy = false; $('batch-progress').hidden = true; render(); message('Thiết lập đã đổi. Bấm Xử lý ảnh để tạo kết quả mới.'); }
  async function decode(file) {
    const url = URL.createObjectURL(file), image = new Image();
    try {
      await new Promise((resolve, reject) => { image.onload = resolve; image.onerror = () => reject(new Error('Không đọc được ảnh.')); image.src = url; });
      if (!image.naturalWidth || image.naturalWidth > 8192 || image.naturalHeight > 8192 || image.naturalWidth * image.naturalHeight > 16000000) throw new Error('Ảnh vượt quá 16 triệu pixel hoặc cạnh 8.192 px.');
      return image;
    } finally { URL.revokeObjectURL(url); }
  }
  async function addFiles(files) {
    if (busy || uploading) return message('Hãy chờ hoặc hủy tác vụ hiện tại trước khi thêm ảnh.', true);
    uploading = true; const current = ++task, errors = []; summary();
    try {
      for (const file of files) {
        if (current !== task) return;
        try {
          if (entries.length >= 30) { errors.push('Tối đa 30 ảnh.'); break; }
          if (!/^image\/(png|jpeg|webp|bmp|x-ms-bmp)$/i.test(file.type) && !(!file.type && /\.(png|jpe?g|webp|bmp)$/i.test(file.name))) throw new Error('Chỉ nhận PNG, JPEG, WebP, BMP.');
          if (file.size > 20 * 1024 * 1024) throw new Error('Ảnh vượt quá 20 MB.');
          if (entries.reduce((n, e) => n + e.file.size, 0) + file.size > MAX_TOTAL) throw new Error('Tổng ảnh vượt quá 100 MB.');
          const image = await decode(file);
          if (current !== task) return;
          entries.push({ id: ++serial, file, width: image.naturalWidth, height: image.naturalHeight, blob: null, detail: '' });
          image.src = '';
        } catch (error) { errors.push(`${file.name}: ${error.message}`); }
      }
    } finally { if (current === task) { uploading = false; render(); message(errors.length ? errors.join('\n') : 'Đã thêm ảnh. Chọn thiết lập rồi bấm Xử lý ảnh.', !!errors.length); } }
  }
  $('drop-zone').onclick = () => $('batch-input').click();
  $('batch-input').onchange = () => { const files = Array.from($('batch-input').files); $('batch-input').value = ''; addFiles(files); };
  $('drop-zone').ondragover = event => { event.preventDefault(); $('drop-zone').classList.add('drag-over'); };
  $('drop-zone').ondragleave = () => $('drop-zone').classList.remove('drag-over');
  $('drop-zone').ondrop = event => { event.preventDefault(); $('drop-zone').classList.remove('drag-over'); addFiles(Array.from(event.dataTransfer.files)); };
  for (const id of ['image-format', 'max-edge', 'image-quality', 'jpeg-background']) $(id).addEventListener('input', invalidate);
  $('image-format').addEventListener('change', () => { $('image-quality').disabled = $('image-format').value === 'image/png'; $('jpeg-background').disabled = $('image-format').value !== 'image/jpeg'; });
  $('jpeg-background').disabled = true;
  $('clear-images').onclick = () => { task++; busy = uploading = false; entries.forEach(release); entries = []; $('batch-progress').hidden = true; render(); message('Đã xóa danh sách ảnh.'); };
  $('cancel').onclick = () => { task++; busy = false; $('batch-progress').hidden = true; render(); message('Đã hủy. Các ảnh đã xử lý vẫn tải được.'); };
  const toBlob = (canvas, format, quality) => new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Không mã hóa được ảnh.')), format, quality));
  $('process-images').onclick = async () => {
    if (busy || uploading || !entries.length) return;
    const edge = $('max-edge').valueAsNumber, quality = $('image-quality').valueAsNumber;
    if (!Number.isInteger(edge) || edge < 1 || edge > 8192 || !Number.isFinite(quality) || quality < 0.1 || quality > 1) return message('Cạnh tối đa phải là số nguyên từ 1 đến 8.192 px; chất lượng từ 0,1 đến 1.', true);
    entries.forEach(entry => { release(entry); entry.detail = ''; });
    const current = ++task, format = $('image-format').value, background = $('jpeg-background').value;
    busy = true; $('batch-progress').hidden = false; $('batch-progress').value = 0; render(); let totalOutput = 0, errors = [];
    for (let i = 0; i < entries.length; i++) {
      if (current !== task) return;
      const entry = entries[i]; let image, c;
      try {
        image = await decode(entry.file); if (current !== task) return;
        const scale = Math.min(1, edge / Math.max(entry.width, entry.height));
        c = document.createElement('canvas'); c.width = Math.max(1, Math.round(entry.width * scale)); c.height = Math.max(1, Math.round(entry.height * scale));
        const ctx = c.getContext('2d'); ctx.imageSmoothingQuality = 'high';
        if (format === 'image/jpeg') { ctx.fillStyle = background; ctx.fillRect(0, 0, c.width, c.height); }
        ctx.drawImage(image, 0, 0, c.width, c.height);
        const blob = await toBlob(c, format, quality); if (current !== task) return;
        if (totalOutput + blob.size > MAX_TOTAL) throw new Error('Tổng kết quả vượt quá 100 MB. Hãy giảm kích thước hoặc chất lượng.');
        const ext = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' }[blob.type]; if (!ext) throw new Error('Trình duyệt trả về định dạng không hỗ trợ.');
        const thumb = document.createElement('canvas'); thumb.width = 80; thumb.height = Math.max(1, Math.round(80 * c.height / c.width));
        // Bound both thumbnail dimensions even for very tall images.
        if (thumb.height > 80) { thumb.width = Math.max(1, Math.round(80 * c.width / c.height)); thumb.height = 80; }
        thumb.getContext('2d').drawImage(c, 0, 0, thumb.width, thumb.height);
        const thumbBlob = await toBlob(thumb, 'image/png', 1); if (current !== task) return;
        entry.blob = blob; totalOutput += blob.size;
        entry.thumb = URL.createObjectURL(thumbBlob);
        entry.outputName = `${String(entry.id).padStart(2, '0')}-${entry.file.name.replace(/\.[^.]+$/, '').replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-').slice(0, 90)}.${ext}`;
        const change = entry.file.size ? (blob.size / entry.file.size - 1) * 100 : 0;
        entry.detail = `${c.width} × ${c.height} px · ${size(blob.size)} · ${change >= 0 ? '+' : ''}${change.toFixed(1)}%${blob.type !== format ? ' · trình duyệt dùng PNG thay định dạng đã chọn' : ''}`;
      } catch (error) { if (current === task) { entry.detail = error.message; errors.push(entry.file.name); } }
      finally { if (image) image.src = ''; if (c) c.width = c.height = 0; }
      if (current !== task) return;
      $('batch-progress').value = (i + 1) / entries.length * 100; render();
      await new Promise(resolve => setTimeout(resolve, 0));
    }
    if (current === task) { busy = false; $('batch-progress').hidden = true; render(); message(errors.length ? `Không xử lý được ${errors.length} ảnh. Xem lỗi ở từng ảnh; các ảnh còn lại vẫn tải được.` : 'Đã xử lý xong. Xem dung lượng rồi tải từng ảnh hoặc ZIP.', !!errors.length); }
  };
  $('export-all').onclick = async () => {
    if (busy || uploading) return;
    const files = entries.filter(e => e.blob).map(e => ({ name: e.outputName, blob: e.blob })); if (!files.length) return;
    const current = ++task; busy = true; render(); $('batch-progress').hidden = false;
    try {
      const zip = await window.createImageZip(files, () => current !== task, value => { if (current === task) $('batch-progress').value = value * 100; });
      if (current === task) { save(zip, 'anh-da-xu-ly.zip'); message('Đã tạo ZIP.'); }
    } catch (error) { if (current === task) message(error.message, true); }
    finally { if (current === task) { busy = false; $('batch-progress').hidden = true; render(); } }
  };
  window.addEventListener('pagehide', () => { task++; entries.forEach(release); });
  summary();
})();
