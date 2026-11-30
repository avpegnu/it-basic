(() => {
  'use strict';
  const { $, status, imageUpload } = window.Toolbox;
  const MAX_PIXELS = 16_000_000;
  const HISTORY_PIXELS = 24_000_000;
  const base = document.createElement('canvas');
  const view = $('editor-canvas');
  let original = null, region = null, drag = null, picker = null;
  let undo = [], redo = [], revision = 0, loadId = 0, ocrJob = null;
  let pending = false, previewFits = true;
  const number = (id, fallback) => Number.isFinite($(id).valueAsNumber) ? $(id).valueAsNumber : fallback;
  const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
  function canvas(width, height) {
    const c = document.createElement('canvas');
    c.width = width; c.height = height;
    return c;
  }
  function clone(source) {
    const c = canvas(source.width, source.height);
    c.getContext('2d').drawImage(source, 0, 0);
    return c;
  }
  function remember(stack, item) {
    stack.push(item);
    let pixels = stack.reduce((sum, c) => sum + c.width * c.height, 0);
    while (stack.length > 1 && (stack.length > 8 || pixels > HISTORY_PIXELS)) {
      const removed = stack.shift();
      pixels -= removed.width * removed.height;
    }
  }
  function cancelOcr(message = '') {
    if (ocrJob) {
      ocrJob.cancelled = true;
      ocrJob.worker?.terminate().catch(() => {});
      ocrJob = null;
    }
    $('cancel-ocr').hidden = true;
    $('read-text').disabled = !region;
    status('ocr-status', message);
  }
  function syncRegion() {
    if (region) {
      for (const key of ['x', 'y', 'w', 'h']) $('region-' + key).value = region[key];
    }
    for (const id of ['apply-text', 'crop', 'pixelate', 'cover']) $(id).disabled = !region;
    $('read-text').disabled = !region || !!ocrJob;
    const outline = $('selection-outline');
    outline.hidden = !region;
    if (region) Object.assign(outline.style, {
      left: `${100 * region.x / base.width}%`, top: `${100 * region.y / base.height}%`,
      width: `${100 * region.w / base.width}%`, height: `${100 * region.h / base.height}%`,
    });
  }
  function select(rect) {
    cancelOcr();
    picker = null;
    region = rect;
    syncRegion(); render();
  }
  function refresh() {
    revision++;
    cancelOcr();
    region = null; picker = null; drag = null;
    $('output-width').value = base.width;
    $('output-height').value = base.height;
    $('image-info').textContent = `${base.width} × ${base.height} px`;
    $('undo').disabled = !undo.length; $('redo').disabled = !redo.length;
    syncRegion(); render();
  }
  function mutate(action, message) {
    if (!original) return;
    remember(undo, clone(base)); redo = [];
    action(); refresh();
    status('editor-status', message);
  }
  function replaceBase(source) {
    base.width = source.width; base.height = source.height;
    base.getContext('2d').drawImage(source, 0, 0);
  }
  function font(size) {
    return `${$('bold-text').checked ? 'bold' : 'normal'} ${size}px ${$('font-family').value}`;
  }
  function textLayout(ctx) {
    const text = $('replacement').value;
    const padding = Math.min(4, Math.floor(region.h / 10));
    const width = Math.max(1, region.w - 2 * padding);
    const height = Math.max(1, region.h - 2 * padding);
    let size = clamp(number('font-size', 32), 4, 1000), lines;
    if ($('single-line').checked) {
      lines = [text.replace(/\s*\n\s*/g, ' ')];
      ctx.font = font(size);
      const measured = ctx.measureText(lines[0]).width;
      size = Math.min(size, size * width / Math.max(1, measured), height / 1.2);
    } else {
      ctx.font = font(size);
      lines = [];
      // Split long words too, so they never silently spill outside the chosen region.
      for (const paragraph of text.split('\n')) {
        let line = '';
        for (const char of Array.from(paragraph)) {
          if (line && ctx.measureText(line + char).width > width) {
            lines.push(line.trimEnd()); line = char.trimStart();
          } else line += char;
        }
        lines.push(line);
      }
    }
    return { size, lines, padding, fits: size >= 4 && lines.length * size * 1.2 <= height + 0.01 };
  }
  function drawText(ctx) {
    const layout = textLayout(ctx);
    const { size, lines, padding } = layout;
    ctx.save();
    ctx.beginPath(); ctx.rect(region.x, region.y, region.w, region.h); ctx.clip();
    if ($('erase-background').checked) {
      ctx.fillStyle = $('fill-color').value;
      ctx.fillRect(region.x, region.y, region.w, region.h);
    }
    ctx.font = font(size);
    ctx.fillStyle = $('text-color').value;
    ctx.textAlign = $('text-align').value;
    ctx.textBaseline = 'middle';
    const x = ctx.textAlign === 'center' ? region.x + region.w / 2 :
      ctx.textAlign === 'right' ? region.x + region.w - padding : region.x + padding;
    const firstY = region.y + region.h / 2 - (lines.length - 1) * size * 1.2 / 2;
    lines.forEach((line, i) => ctx.fillText(line, x, firstY + i * size * 1.2));
    ctx.restore();
    return layout;
  }
  function render() {
    if (!original) return;
    view.width = base.width; view.height = base.height;
    const ctx = view.getContext('2d'); ctx.drawImage(base, 0, 0);
    pending = !!(region && $('live-preview').checked && ($('replacement').value || $('erase-background').checked));
    previewFits = true;
    if (pending) {
      const layout = drawText(ctx); previewFits = layout.fits;
      $('preview-note').textContent = layout.fits ?
        `Đang xem trước · cỡ chữ thực tế ${Math.round(layout.size * 10) / 10} px. Bấm Áp dụng chữ & nền để lưu vào ảnh.` :
        'Chữ chưa vừa vùng. Hãy mở rộng vùng, giảm cỡ chữ hoặc bật Giữ một dòng.';
    } else $('preview-note').textContent = region ? 'Vùng đã chọn. Chọn thao tác ở bên phải.' : 'Chọn một vùng trên ảnh để bắt đầu.';
    $('preview-note').classList.toggle('error', !previewFits);
    if (previewFits && $('editor-status').textContent.startsWith('Chữ chưa vừa vùng.')) status('editor-status');
    // Export is deliberately blocked while a visible text preview has not been applied.
    $('download-image').disabled = pending;
  }
  async function loadImage(file) {
    const id = ++loadId;
    cancelOcr(); picker = null;
    if (!/^image\/(png|jpeg|webp|bmp|x-ms-bmp)$/i.test(file.type) &&
        !(!file.type && /\.(png|jpe?g|webp|bmp)$/i.test(file.name))) {
      return status('editor-status', 'Hãy chọn ảnh PNG, JPEG, WebP hoặc BMP.', true);
    }
    if (file.size > 20 * 1024 * 1024) return status('editor-status', 'Ảnh vượt quá 20 MB.', true);
    status('editor-status', 'Đang mở ảnh…');
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      await new Promise((resolve, reject) => { image.onload = resolve; image.onerror = reject; image.src = url; });
      if (id !== loadId) return;
      if (!image.naturalWidth || image.naturalWidth > 8192 || image.naturalHeight > 8192 || image.naturalWidth * image.naturalHeight > MAX_PIXELS) {
        return status('editor-status', 'Ảnh vượt quá 16 triệu pixel hoặc cạnh dài hơn 8.192 px. Hãy giảm kích thước trước.', true);
      }
      const loaded = canvas(image.naturalWidth, image.naturalHeight);
      loaded.getContext('2d').drawImage(image, 0, 0);
      original = loaded; replaceBase(original); undo = []; redo = [];
      $('replacement').value = '';
      $('export-name').value = (file.name || 'anh').replace(/\.[^.]+$/, '') + '-da-sua';
      $('editor-workspace').hidden = false;
      refresh(); status('editor-status', 'Đã mở ảnh. Kéo chọn vùng hoặc nhập tọa độ để chỉnh sửa.');
    } catch {
      if (id === loadId) status('editor-status', 'Không đọc được ảnh này. Ảnh đang chỉnh vẫn được giữ.', true);
    } finally { URL.revokeObjectURL(url); }
  }
  function point(event) {
    const rect = view.getBoundingClientRect();
    return { x: clamp(Math.floor((event.clientX - rect.left) * base.width / rect.width), 0, base.width - 1),
      y: clamp(Math.floor((event.clientY - rect.top) * base.height / rect.height), 0, base.height - 1) };
  }
  view.addEventListener('pointerdown', event => {
    if (event.button !== 0 || !original) return;
    const p = point(event);
    if (picker) {
      const rgba = base.getContext('2d').getImageData(p.x, p.y, 1, 1).data;
      $(picker).value = '#' + Array.from(rgba).slice(0, 3).map(c => c.toString(16).padStart(2, '0')).join('');
      picker = null; render();
      status('editor-status', 'Đã lấy màu từ ảnh.'); return;
    }
    cancelOcr(); drag = p;
    view.setPointerCapture(event.pointerId);
    select({ ...p, w: 1, h: 1 });
  });
  view.addEventListener('pointermove', event => {
    if (!drag) return;
    const p = point(event);
    region = { x: Math.min(drag.x, p.x), y: Math.min(drag.y, p.y), w: Math.abs(p.x - drag.x) + 1, h: Math.abs(p.y - drag.y) + 1 };
    syncRegion(); render();
  });
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) view.addEventListener(event, () => { drag = null; });
  $('set-region').onclick = () => {
    const values = ['x', 'y', 'w', 'h'].map(key => number('region-' + key, NaN));
    if (values.some(n => !Number.isInteger(n)) || values[0] < 0 || values[1] < 0 || values[2] < 1 || values[3] < 1 || values[0] + values[2] > base.width || values[1] + values[3] > base.height) {
      return status('editor-status', 'Tọa độ phải là số nguyên và toàn bộ vùng phải nằm trong ảnh.', true);
    }
    select(Object.fromEntries(['x', 'y', 'w', 'h'].map((key, i) => [key, values[i]])));
    status('editor-status', 'Đã chọn vùng theo tọa độ.');
  };
  $('clear-selection').onclick = () => { select(null); status('editor-status', 'Đã bỏ chọn vùng.'); };
  for (const id of ['replacement', 'font-family', 'font-size', 'text-color', 'fill-color', 'text-align', 'bold-text', 'single-line', 'erase-background', 'live-preview']) $(id).addEventListener('input', render);
  for (const [button, target] of [['pick-text', 'text-color'], ['pick-fill', 'fill-color']]) $(button).onclick = () => {
    picker = picker === target ? null : target;
    status('editor-status', picker ? 'Bấm vào một điểm trên ảnh để lấy màu. Bấm lại nút hoặc Escape để hủy.' : 'Đã hủy lấy màu.');
  };
  $('apply-text').onclick = () => {
    if (!region) return;
    if (!textLayout(base.getContext('2d')).fits) return status('editor-status', 'Chữ chưa vừa vùng. Hãy mở rộng vùng hoặc giảm cỡ chữ.', true);
    mutate(() => drawText(base.getContext('2d')), 'Đã áp dụng chữ và nền. Có thể chọn vùng tiếp theo hoặc tải ảnh.');
  };
  $('cover').onclick = () => region && mutate(() => {
    const ctx = base.getContext('2d'); ctx.fillStyle = $('fill-color').value;
    ctx.fillRect(region.x, region.y, region.w, region.h);
  }, 'Đã phủ màu vùng chọn.');
  $('crop').onclick = () => region && mutate(() => {
    const c = canvas(region.w, region.h);
    c.getContext('2d').drawImage(base, region.x, region.y, region.w, region.h, 0, 0, region.w, region.h);
    replaceBase(c);
  }, 'Đã cắt ảnh theo vùng chọn.');
  $('pixelate').onclick = () => region && mutate(() => {
    const size = clamp(number('pixel-size', 16), 4, 100);
    const c = canvas(Math.max(1, Math.ceil(region.w / size)), Math.max(1, Math.ceil(region.h / size)));
    c.getContext('2d').drawImage(base, region.x, region.y, region.w, region.h, 0, 0, c.width, c.height);
    const ctx = base.getContext('2d'); ctx.save(); ctx.imageSmoothingEnabled = false;
    ctx.clearRect(region.x, region.y, region.w, region.h);
    ctx.drawImage(c, region.x, region.y, region.w, region.h); ctx.restore();
  }, 'Đã che vùng bằng ô pixel. Muốn che kín nội dung, dùng Phủ màu nền.');
  $('rotate').onclick = () => mutate(() => {
    const c = canvas(base.height, base.width), ctx = c.getContext('2d');
    ctx.translate(c.width, 0); ctx.rotate(Math.PI / 2); ctx.drawImage(base, 0, 0); replaceBase(c);
  }, 'Đã xoay phải 90°.');
  $('flip').onclick = () => mutate(() => {
    const c = canvas(base.width, base.height), ctx = c.getContext('2d');
    ctx.translate(c.width, 0); ctx.scale(-1, 1); ctx.drawImage(base, 0, 0); replaceBase(c);
  }, 'Đã lật ngang.');
  for (const dimension of ['width', 'height']) $('output-' + dimension).addEventListener('input', () => {
    if (!$('lock-ratio').checked || !original) return;
    const other = dimension === 'width' ? 'height' : 'width';
    $('output-' + other).value = Math.max(1, Math.round(number('output-' + dimension, 1) * base[other] / base[dimension]));
  });
  $('resize').onclick = () => {
    const w = number('output-width', NaN), h = number('output-height', NaN);
    if (![w, h].every(n => Number.isInteger(n) && n >= 1 && n <= 8192) || w * h > MAX_PIXELS) return status('editor-status', 'Kích thước phải từ 1 đến 8.192 px và tổng không quá 16 triệu pixel.', true);
    if (w === base.width && h === base.height) return;
    mutate(() => {
      const c = canvas(w, h), ctx = c.getContext('2d');
      ctx.imageSmoothingQuality = 'high'; ctx.drawImage(base, 0, 0, w, h); replaceBase(c);
    }, 'Đã đổi kích thước ảnh.');
  };
  function history(from, to) {
    if (!from.length) return;
    remember(to, clone(base)); replaceBase(from.pop()); refresh(); status('editor-status', 'Đã khôi phục bước chỉnh sửa.');
  }
  $('undo').onclick = () => history(undo, redo);
  $('redo').onclick = () => history(redo, undo);
  $('reset').onclick = () => mutate(() => replaceBase(original), 'Đã trở về ảnh gốc. Có thể hoàn tác bước này.');
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') { picker = null; cancelOcr('Đã hủy.'); }
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName)) return;
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
      event.preventDefault(); event.shiftKey ? history(redo, undo) : history(undo, redo);
    }
  });
  $('export-format').onchange = () => { $('quality-label').hidden = $('export-format').value === 'image/png'; };
  $('download-image').onclick = async () => {
    if (!original || pending) return;
    const format = $('export-format').value, output = clone(base);
    if (format === 'image/jpeg') {
      const ctx = output.getContext('2d'); ctx.globalCompositeOperation = 'destination-over'; ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, output.width, output.height);
    }
    const name = ($('export-name').value.trim().replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-').replace(/\.(png|jpe?g|webp)$/i, '') || 'anh-da-sua');
    const exportRevision = revision;
    try {
      const blob = await new Promise(resolve => output.toBlob(resolve, format, clamp(number('export-quality', 0.9), 0.1, 1)));
      if (!blob) throw new Error('empty blob');
      const extension = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' }[blob.type];
      if (!extension) throw new Error('unsupported format');
      const url = URL.createObjectURL(blob), link = document.createElement('a');
      link.href = url; link.download = name + '.' + extension; document.body.append(link); link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      if (exportRevision === revision) status('editor-status', blob.type === format ? 'Đã xuất ảnh.' : 'Trình duyệt không hỗ trợ định dạng đã chọn; đã xuất PNG.');
    } catch { status('editor-status', 'Không xuất được ảnh. Hãy thử giảm kích thước hoặc chọn PNG.', true); }
  };
  $('read-text').onclick = async () => {
    if (!region || ocrJob) return;
    if (location.protocol === 'file:') return status('ocr-status', 'OCR cần HTTP/HTTPS hoặc localhost. Các thao tác chỉnh ảnh khác vẫn dùng được.', true);
    if (!window.Tesseract || typeof WebAssembly === 'undefined') return status('ocr-status', 'OCR chưa tải được hoặc trình duyệt chưa hỗ trợ WebAssembly.', true);
    const source = canvas(region.w, region.h);
    source.getContext('2d').drawImage(base, region.x, region.y, region.w, region.h, 0, 0, region.w, region.h);
    const current = { cancelled: false, worker: null, revision }; ocrJob = current;
    $('read-text').disabled = true; $('cancel-ocr').hidden = false;
    status('ocr-status', 'Đang tải OCR Việt–Anh…');
    const local = path => new URL('../assets/vendor/' + path, location.href).href;
    try {
      const worker = await window.Tesseract.createWorker('vie+eng', 1, {
        workerPath: local('tesseract/worker.min.js'), corePath: local('tesseract'), langPath: local('tessdata'), workerBlobURL: false, cacheMethod: 'none',
        logger: event => {
          if (ocrJob === current && !current.cancelled && event.status === 'recognizing text') status('ocr-status', `Đang đọc chữ… ${Math.round(event.progress * 100)}%`);
        },
        errorHandler: () => {
          if (ocrJob === current) { cancelOcr(); status('ocr-status', 'Không khởi tạo được OCR. Hãy thử lại.', true); }
        },
      });
      current.worker = worker;
      if (current.cancelled || ocrJob !== current) return;
      await worker.setParameters({ preserve_interword_spaces: '1', user_defined_dpi: '300' });
      const result = await worker.recognize(source);
      if (current.cancelled || ocrJob !== current || revision !== current.revision) return;
      $('replacement').value = result.data.text.trim().slice(0, 2000); render();
      status('ocr-status', result.data.text.trim() ? 'Đã đọc chữ. Kiểm tra nội dung, chọn font và màu để khớp ảnh.' : 'Không tìm thấy chữ. Thử chọn vùng rộng hơn hoặc nhập thủ công.');
    } catch {
      if (!current.cancelled && ocrJob === current) status('ocr-status', 'Không đọc được chữ. Bạn có thể nhập nội dung thủ công.', true);
    } finally {
      if (current.worker) await current.worker.terminate().catch(() => {});
      if (ocrJob === current) { ocrJob = null; $('cancel-ocr').hidden = true; syncRegion(); }
    }
  };
  $('cancel-ocr').onclick = () => cancelOcr('Đã hủy OCR.');
  // Editing text while OCR runs must never be overwritten by an older OCR result.
  $('replacement').addEventListener('input', () => { if (ocrJob) cancelOcr('Đã hủy OCR để giữ nội dung bạn đang nhập.'); });
  imageUpload($('image-input'), $('drop-zone'), loadImage);
  window.addEventListener('pagehide', () => { loadId++; cancelOcr(); });
})();
