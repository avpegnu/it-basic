/* Pure transformations shared by the browser tools and their tests. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./vendor/lossless-json.js'));
  else root.UtilitiesCore = factory(root.LosslessJSON);
})(typeof self !== 'undefined' ? self : globalThis, function (lossless) {
  'use strict';
  function checkText(text, max = 1024 * 1024) {
    if (new TextEncoder().encode(text).length > max) throw new Error(`Dữ liệu vượt quá ${max === 65536 ? '64 KB' : '1 MB'}. Hãy chia thành phần nhỏ hơn.`);
    return text;
  }
  const jsonKeyOrder = new WeakMap();
  function parseJSON(text) {
    checkText(text);
    // Keep every number lexeme and define object keys as own properties. In
    // particular, __proto__ is JSON data, never an assignment to a prototype.
    let index = 0, nodes = 0;
    const numeric = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y;
    function fail() { throw new Error('JSON không hợp lệ: kiểm tra dấu ngoặc, dấu phẩy, dấu nháy kép và key trùng nhau.'); }
    function whitespace() { while (index < text.length && /[ \t\r\n]/.test(text[index])) index++; }
    function string() {
      const start = index++;
      while (index < text.length) {
        if (text[index] === '\\') index += 2;
        else if (text[index++] === '"') {
          try { return JSON.parse(text.slice(start, index)); } catch { fail(); }
        }
      }
      fail();
    }
    function value(depth) {
      if (++nodes > 50000 || depth > 100) throw new Error('JSON quá sâu hoặc có quá nhiều phần tử (tối đa 100 cấp, 50.000 node).');
      whitespace();
      if (text[index] === '"') return string();
      if (text[index] === '{') {
        index++; whitespace(); const result = {}; jsonKeyOrder.set(result, []);
        if (text[index] === '}') { index++; return result; }
        while (index < text.length) {
          whitespace(); if (text[index] !== '"') fail();
          const key = string(); if (Object.hasOwn(result, key)) fail();
          whitespace(); if (text[index++] !== ':') fail();
          Object.defineProperty(result, key, { value: value(depth + 1), enumerable: true, writable: true, configurable: true });
          jsonKeyOrder.get(result).push(key);
          whitespace(); const separator = text[index++];
          if (separator === '}') return result;
          if (separator !== ',') fail();
        }
        fail();
      }
      if (text[index] === '[') {
        index++; whitespace(); const result = [];
        if (text[index] === ']') { index++; return result; }
        while (index < text.length) {
          result.push(value(depth + 1)); whitespace(); const separator = text[index++];
          if (separator === ']') return result;
          if (separator !== ',') fail();
        }
        fail();
      }
      for (const [literal, result] of [['true', true], ['false', false], ['null', null]]) {
        if (text.startsWith(literal, index)) { index += literal.length; return result; }
      }
      numeric.lastIndex = index; const match = numeric.exec(text);
      if (!match) fail();
      index = numeric.lastIndex; return new lossless.LosslessNumber(match[0]);
    }
    const result = value(0); whitespace(); if (index !== text.length) fail(); return result;
  }
  function numberKey(value) {
    const match = /^(-?)(\d+)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/.exec(value);
    let digits = (match[2] + (match[3] || '')).replace(/^0+/, '');
    if (!digits) return '0';
    let exponent = BigInt(match[4] || '0') - BigInt((match[3] || '').length);
    const trailing = digits.length - digits.replace(/0+$/, '').length;
    exponent += BigInt(trailing); digits = digits.slice(0, digits.length - trailing);
    if (exponent >= -20n && exponent <= 20n && digits.length < 100) {
      const point = digits.length + Number(exponent);
      if (point <= 0) return match[1] + '0.' + '0'.repeat(-point) + digits;
      if (point >= digits.length) return match[1] + digits + '0'.repeat(point - digits.length);
      return match[1] + digits.slice(0, point) + '.' + digits.slice(point);
    }
    return match[1] + digits + 'e' + exponent;
  }
  function canonicalJSON(text, sortKeys = true) {
    // Serialize directly so integer-like keys retain source order when requested.
    function visit(value, depth) {
      const pad = '  '.repeat(depth), nextPad = pad + '  ';
      if (lossless.isLosslessNumber(value)) return numberKey(value.value);
      if (Array.isArray(value)) return value.length ? '[\n' + value.map(item => nextPad + visit(item, depth + 1)).join(',\n') + '\n' + pad + ']' : '[]';
      if (value && typeof value === 'object') {
        const keys = [...(jsonKeyOrder.get(value) || Object.keys(value))]; if (sortKeys) keys.sort();
        return keys.length ? '{\n' + keys.map(key => nextPad + JSON.stringify(key) + ': ' + visit(value[key], depth + 1)).join(',\n') + '\n' + pad + '}' : '{}';
      }
      return JSON.stringify(value);
    }
    return visit(parseJSON(text), 0);
  }
  // Myers shortest edit script, with a strict work/memory budget instead of an
  // approximate fallback. Common prefixes/suffixes keep ordinary config diffs cheap.
  function diffLines(left, right, budget = 2_000_000) {
    checkText(left); checkText(right);
    const a = left.replace(/\r\n/g, '\n').split('\n'), b = right.replace(/\r\n/g, '\n').split('\n');
    if (a.length + b.length > 20000) throw new Error('Tối đa 20.000 dòng cho cả hai bên.');
    let prefix = 0, suffix = 0;
    while (prefix < a.length && prefix < b.length && a[prefix] === b[prefix]) prefix++;
    while (suffix < a.length - prefix && suffix < b.length - prefix && a[a.length - 1 - suffix] === b[b.length - 1 - suffix]) suffix++;
    const x = a.slice(prefix, a.length - suffix), y = b.slice(prefix, b.length - suffix);
    const trace = []; let frontier = new Map([[1, 0]]), work = 0, edits = null;
    outer: for (let d = 0; d <= x.length + y.length; d++) {
      if ((work += frontier.size) > budget) break;
      trace.push(new Map(frontier));
      for (let k = -d; k <= d; k += 2) {
        if (++work > budget) break outer;
        const down = k === -d || (k !== d && (frontier.get(k - 1) ?? -1) < (frontier.get(k + 1) ?? -1));
        let i = down ? (frontier.get(k + 1) || 0) : (frontier.get(k - 1) || 0) + 1;
        let j = i - k;
        while (i < x.length && j < y.length && x[i] === y[j]) { i++; j++; if (++work > budget) break outer; }
        frontier.set(k, i);
        if (i >= x.length && j >= y.length) {
          edits = [];
          for (let depth = d; depth >= 0; depth--) {
            const v = trace[depth], diagonal = i - j;
            const previousK = diagonal === -depth || (diagonal !== depth && (v.get(diagonal - 1) ?? -1) < (v.get(diagonal + 1) ?? -1)) ? diagonal + 1 : diagonal - 1;
            const previousX = v.get(previousK) || 0, previousY = previousX - previousK;
            while (i > previousX && j > previousY) { edits.push({ type: 'same', text: x[--i] }); j--; }
            if (depth) {
              if (i === previousX) edits.push({ type: 'add', text: y[--j] });
              else edits.push({ type: 'remove', text: x[--i] });
            }
          }
          edits.reverse(); break outer;
        }
      }
    }
    if (!edits) throw new Error('Hai nội dung quá khác nhau để so sánh trong giới hạn tài nguyên. Hãy chia nhỏ dữ liệu.');
    const result = a.slice(0, prefix).map(text => ({ type: 'same', text }));
    result.push(...edits, ...a.slice(a.length - suffix).map(text => ({ type: 'same', text })));
    let oldLine = 0, newLine = 0;
    return result.map(row => ({ ...row, oldLine: row.type === 'add' ? '' : ++oldLine, newLine: row.type === 'remove' ? '' : ++newLine }));
  }
  function textTransform(text, options) {
    checkText(text);
    let lines = text.replace(/\r\n/g, '\n').split('\n');
    if (options.trim) lines = lines.map(line => line.trim());
    if (options.blank) lines = lines.filter(line => line.trim().length);
    if (options.duplicate) lines = Array.from(new Set(lines));
    let output = lines.join('\n');
    if (options.case === 'upper') output = output.toLocaleUpperCase('vi');
    if (options.case === 'lower') output = output.toLocaleLowerCase('vi');
    if (options.sort !== 'none') {
      const collator = new Intl.Collator('vi', { sensitivity: 'variant' });
      lines = output.split('\n').sort(collator.compare);
      if (options.sort === 'desc') lines.reverse();
      output = lines.join('\n');
    }
    return output;
  }
  function tableData(text) {
    const rows = parseJSON(text);
    if (!Array.isArray(rows) || !rows.every(row => row && typeof row === 'object' && !Array.isArray(row) && !lossless.isLosslessNumber(row))) throw new Error('Cần một mảng các object JSON, ví dụ [{"name":"An"}].');
    if (rows.length > 10000) throw new Error('Tối đa 10.000 hàng.');
    const columns = Array.from(new Set(rows.flatMap(row => Object.keys(row))));
    if (columns.length > 100 || rows.length * columns.length > 200000) throw new Error('Bảng quá lớn: tối đa 100 cột và 200.000 ô.');
    function cell(value) {
      if (lossless.isLosslessNumber(value)) return value.value;
      return typeof value === 'string' ? value : lossless.stringify(value);
    }
    return { columns, rows: rows.map(row => columns.map(key => Object.hasOwn(row, key) ? cell(row[key]) : '')) };
  }
  function csv(columns, rows, protect = true) {
    function cell(value) {
      let text = String(value);
      // Leading whitespace/control characters can hide spreadsheet formulas.
      if (protect && /^[\s\u0000-\u001f]*[=+\-@]/.test(text)) text = "'" + text;
      return '"' + text.replaceAll('"', '""') + '"';
    }
    return '\ufeff' + [columns, ...rows].map(row => row.map(cell).join(',')).join('\r\n');
  }
  function parseInstant(text, mode) {
    const value = text.trim(); let ms;
    if (value.length > 128) throw new Error('Giá trị thời gian quá dài (tối đa 128 ký tự).');
    if (mode !== 'iso') {
      const match = /^([+-]?)(\d+)(?:\.(\d{1,3}))?$/.exec(value);
      if (!match || (mode === 'milliseconds' && match[3])) throw new Error(mode === 'milliseconds' ? 'Unix mili giây phải là số nguyên.' : 'Unix giây cần là số, tối đa 3 chữ số thập phân.');
      ms = BigInt(match[2]) * (mode === 'seconds' ? 1000n : 1n);
      if (mode === 'seconds') ms += BigInt((match[3] || '').padEnd(3, '0'));
      if (match[1] === '-') ms = -ms;
      if (ms > 8640000000000000n || ms < -8640000000000000n) throw new Error('Thời gian ngoài phạm vi Date hỗ trợ.');
      ms = Number(ms);
    } else {
      const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(Z|[+-]\d{2}:\d{2})$/.exec(value);
      if (!match) throw new Error('Cần ISO có múi giờ rõ ràng, ví dụ 2026-12-01T08:30:00+07:00 hoặc 2026-12-01T01:30:00Z.');
      const [, year, month, day, hour, minute, second = '0', fraction = '', zone] = match;
      const y = Number(year), m = Number(month), d = Number(day);
      const leap = y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0);
      const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
      if (m < 1 || m > 12 || d < 1 || d > days[m - 1] || +hour > 23 || +minute > 59 || +second > 59) throw new Error('Ngày hoặc giờ không hợp lệ (kiểm tra tháng, ngày và năm nhuận).');
      let offset = 0;
      if (zone !== 'Z') {
        const hours = Number(zone.slice(1, 3)), minutes = Number(zone.slice(4));
        if (hours > 23 || minutes > 59) throw new Error('Độ lệch múi giờ không hợp lệ.');
        offset = (hours * 60 + minutes) * (zone[0] === '+' ? 1 : -1);
      }
      const date = new Date(0); date.setUTCFullYear(y, m - 1, d); date.setUTCHours(+hour, +minute, +second, Number(fraction.padEnd(3, '0')));
      ms = date.getTime() - offset * 60000;
    }
    const date = new Date(ms);
    if (!Number.isFinite(date.getTime())) throw new Error('Thời gian không hợp lệ.');
    const integer = BigInt(ms), abs = integer < 0n ? -integer : integer;
    const seconds = (integer < 0n ? '-' : '') + abs / 1000n + (abs % 1000n ? '.' + String(abs % 1000n).padStart(3, '0').replace(/0+$/, '') : '');
    return { milliseconds: String(ms), seconds, iso: date.toISOString() };
  }
  function parseURL(text) {
    checkText(text, 65536);
    if (!/^https?:\/\//i.test(text.trim())) throw new Error('Cần URL đầy đủ bắt đầu bằng http:// hoặc https://.');
    try { return new URL(text.trim()); } catch { throw new Error('URL không hợp lệ. Kiểm tra tên miền, cổng và mã hóa.'); }
  }
  const tracking = /^(utm_.+|fbclid|gclid|dclid|msclkid|igshid|mc_cid|mc_eid|_ga)$/i;
  function cleanURL(text) {
    const url = parseURL(text);
    // Filter the original encoded pairs, preserving untouched query encoding/order.
    if (!url.search) return url.href;
    const pairs = url.search.slice(1).split('&').filter(pair => !tracking.test(new URLSearchParams(pair).keys().next().value || ''));
    url.search = pairs.length ? '?' + pairs.join('&') : '';
    return url.href;
  }
  return Object.freeze({ checkText, parseJSON, canonicalJSON, diffLines, textTransform, tableData, csv, parseInstant, parseURL, cleanURL });
});
