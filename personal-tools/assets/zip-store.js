/* ZIP32 STORE: image data is already compressed; UTF-8 names and CRC32. */
(() => {
  'use strict';
  const table = Uint32Array.from({ length: 256 }, (_, n) => {
    for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
    return n >>> 0;
  });
  window.createImageZip = async function (files, shouldCancel, progress) {
    const parts = [], central = []; let offset = 0;
    for (let i = 0; i < files.length; i++) {
      if (shouldCancel()) throw new Error('Đã hủy tạo ZIP.');
      const bytes = new Uint8Array(await files[i].blob.arrayBuffer()), name = new TextEncoder().encode(files[i].name);
      let crc = 0xffffffff;
      for (let start = 0; start < bytes.length; start += 1024 * 1024) {
        const end = Math.min(start + 1024 * 1024, bytes.length);
        for (let j = start; j < end; j++) crc = table[(crc ^ bytes[j]) & 255] ^ (crc >>> 8);
        await new Promise(resolve => setTimeout(resolve, 0));
        if (shouldCancel()) throw new Error('Đã hủy tạo ZIP.');
      }
      crc = (crc ^ 0xffffffff) >>> 0;
      const local = new Uint8Array(30 + name.length), lv = new DataView(local.buffer);
      lv.setUint32(0, 0x04034b50, true); lv.setUint16(4, 20, true); lv.setUint16(6, 0x800, true);
      lv.setUint16(12, 33, true); lv.setUint32(14, crc, true); lv.setUint32(18, bytes.length, true); lv.setUint32(22, bytes.length, true); lv.setUint16(26, name.length, true); local.set(name, 30);
      const directory = new Uint8Array(46 + name.length), dv = new DataView(directory.buffer);
      dv.setUint32(0, 0x02014b50, true); dv.setUint16(4, 20, true); dv.setUint16(6, 20, true); dv.setUint16(8, 0x800, true);
      dv.setUint16(14, 33, true); dv.setUint32(16, crc, true); dv.setUint32(20, bytes.length, true); dv.setUint32(24, bytes.length, true); dv.setUint16(28, name.length, true); dv.setUint32(42, offset, true); directory.set(name, 46);
      parts.push(local, bytes); central.push(directory); offset += local.length + bytes.length; progress((i + 1) / files.length);
    }
    const centralSize = central.reduce((sum, bytes) => sum + bytes.length, 0), end = new Uint8Array(22), view = new DataView(end.buffer);
    view.setUint32(0, 0x06054b50, true); view.setUint16(8, files.length, true); view.setUint16(10, files.length, true); view.setUint32(12, centralSize, true); view.setUint32(16, offset, true);
    return new Blob([...parts, ...central, end], { type: 'application/zip' });
  };
})();
