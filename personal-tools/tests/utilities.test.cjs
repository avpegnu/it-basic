const { test } = require('node:test');
const assert = require('node:assert/strict');
const core = require('../assets/utilities-core.js');

test('Myers diff reconstructs both inputs and produces minimal edits, including empty/trailing lines', () => {
  let state = 42;
  const random = n => { state = (state * 1664525 + 1013904223) >>> 0; return state % n; };
  for (let run = 0; run < 300; run++) {
    const a = Array.from({ length: random(15) }, () => String(random(5))).join('\n');
    const b = Array.from({ length: random(15) }, () => String(random(5))).join('\n');
    const rows = core.diffLines(a, b), left = a.split('\n'), right = b.split('\n');
    assert.deepEqual(rows.filter(row => row.type !== 'add').map(row => row.text), left);
    assert.deepEqual(rows.filter(row => row.type !== 'remove').map(row => row.text), right);
    const dp = Array.from({ length: left.length + 1 }, () => new Uint16Array(right.length + 1));
    for (let i = 1; i <= left.length; i++) for (let j = 1; j <= right.length; j++) dp[i][j] = left[i - 1] === right[j - 1] ? dp[i - 1][j - 1] + 1 : Math.max(dp[i - 1][j], dp[i][j - 1]);
    assert.equal(rows.filter(row => row.type !== 'same').length, left.length + right.length - 2 * dp[left.length][right.length]);
    assert.deepEqual(rows.filter(r => r.oldLine !== '').map(r => r.oldLine), left.map((_, i) => i + 1));
  }
  assert.ok(core.diffLines('a\r\nb\r\n', 'a\nb\n').every(row => row.type === 'same'));
  assert.throws(() => core.diffLines('a\nb', 'c\nd', 1), /giới hạn/);
});
test('JSON comparison preserves exact numeric values, object keys and array order', () => {
  assert.equal(core.canonicalJSON('{"b":2.370,"a":9223372036854775807}'), core.canonicalJSON('{"a":9223372036854775807,"b":237e-2}'));
  assert.equal(core.canonicalJSON('[1e9000,-0,1.0]'), core.canonicalJSON('[10e8999,0,1]'));
  assert.notEqual(core.canonicalJSON('[9223372036854775807]'), core.canonicalJSON('[9223372036854775808]'));
  assert.notEqual(core.canonicalJSON('[1,2]'), core.canonicalJSON('[2,1]'));
  assert.notEqual(core.canonicalJSON('{"a":1,"b":2}', false), core.canonicalJSON('{"b":2,"a":1}', false));
  assert.throws(() => core.canonicalJSON('{"a":1,"a":2}'), /JSON/);
  assert.notEqual(core.canonicalJSON('{"2":1,"1":2}', false), core.canonicalJSON('{"1":2,"2":1}', false));
  assert.throws(() => core.parseJSON('{"__proto__":1,"__pr\\u006fto__":2}'), /JSON/);
  assert.throws(() => core.canonicalJSON('['.repeat(110) + '1' + ']'.repeat(110)), /quá sâu/);
});
test('JSON tables distinguish missing/null and preserve large integers, nested objects, dangerous keys', () => {
  const data = core.tableData(String.raw`[{"id":9223372036854775807,"x":null,"__proto__":{"hello":true}},{"id":2,"note":"a,b\n\"x\""}]`);
  assert.deepEqual(data.columns, ['id', 'x', '__proto__', 'note']);
  assert.equal(data.rows[0][0], '9223372036854775807'); assert.equal(data.rows[0][1], 'null'); assert.equal(data.rows[1][1], '');
  assert.equal(data.rows[0][2], '{"hello":true}'); assert.equal({}.hello, undefined);
  assert.throws(() => core.tableData('[1,2]'), /object/);
  assert.throws(() => core.tableData('null'), /object/);
  const csv = core.csv(['key'], [['=SUM(A1)'], ['\t@x'], ['-1'], ['a,"b"\n']], true);
  assert.ok(csv.startsWith('\ufeff')); assert.match(csv, /'=SUM/); assert.match(csv, /'\t@x/); assert.match(csv, /'\-1/); assert.match(csv, /a,""b""\n/);
  assert.doesNotMatch(core.csv(['key'], [['=1']], false), /'=1/);
});
test('text transformations have explicit order, preserve Unicode and do not treat content as markup', () => {
  assert.equal(core.textTransform(' a \r\n\r\na\nA\n Việt Nam ', { trim: true, blank: true, duplicate: true, case: 'upper', sort: 'none' }), 'A\nA\nVIỆT NAM');
  assert.equal(core.textTransform('<script>\n😀\n😀', { duplicate: true, case: 'none', sort: 'none' }), '<script>\n😀');
  assert.equal(core.textTransform('\n', { case: 'none', sort: 'none' }), '\n');
});
test('timestamps handle units, negative fractions, leap days, explicit offsets and rejected rollover', () => {
  assert.deepEqual(core.parseInstant('-0.001', 'seconds'), { milliseconds: '-1', seconds: '-0.001', iso: '1969-12-31T23:59:59.999Z' });
  assert.equal(core.parseInstant('2026-12-01T08:30:00+07:00', 'iso').iso, '2026-12-01T01:30:00.000Z');
  assert.equal(core.parseInstant('2000-02-29T00:00Z', 'iso').iso, '2000-02-29T00:00:00.000Z');
  assert.equal(core.parseInstant('0001-01-01T00:00Z', 'iso').iso, '0001-01-01T00:00:00.000Z');
  for (const value of ['2026-02-29T00:00Z', '1900-02-29T00:00Z', '2026-04-31T00:00Z', '2026-12-01T24:00Z', '2026-12-01T00:00', '01/12/2026', '2026-12-01T00:00+25:00']) assert.throws(() => core.parseInstant(value, 'iso'));
  assert.throws(() => core.parseInstant('123.5', 'milliseconds'), /số nguyên/);
  assert.throws(() => core.parseInstant('8640000000000001', 'milliseconds'), /phạm vi/);
  assert.equal(core.parseInstant('-8640000000000000', 'milliseconds').milliseconds, '-8640000000000000');
  assert.throws(() => core.parseInstant('1e9', 'seconds'));
});
test('URL cleaning retains duplicate keys, original escaping, unknown parameters and fragments', () => {
  const input = 'https://example.com/a?q=a%20b&q=%2f&utm_source=mail&&ref=x&%75tm_medium=z&fbclid=abc#hi';
  assert.equal(core.cleanURL(input), 'https://example.com/a?q=a%20b&q=%2f&&ref=x#hi');
  assert.equal(core.cleanURL('https://example.com/'), 'https://example.com/');
  assert.deepEqual(Array.from(core.parseURL(input).searchParams.getAll('q')), ['a b', '/']);
  for (const invalid of ['javascript:alert(1)', 'file:///tmp/a', '/a', 'example.com', 'https://[bad']) assert.throws(() => core.parseURL(invalid));
  assert.throws(() => core.parseURL('https://example.com/' + 'a'.repeat(66000)), /64 KB/);
});
test('JSON parser roundtrips generated documents and rejects invalid syntax without leaking input', () => {
  const lossless = require('../assets/vendor/lossless-json.js');
  let state = 17;
  const random = n => { state = (state * 1103515245 + 12345) >>> 0; return state % n; };
  function value(depth = 0) {
    const kind = random(depth > 3 ? 4 : 6);
    if (kind === 0) return null;
    if (kind === 1) return random(2) === 1;
    if (kind === 2) return (random(100000) - 50000) / 100;
    if (kind === 3) return ['Việt Nam 😀', 'a\n\tb\\"', '\u0000', '\ud800'][random(4)];
    if (kind === 4) return Array.from({ length: random(5) }, () => value(depth + 1));
    return Object.fromEntries(['__proto__', 'constructor', '2', 'a"b', 'name'].slice(0, random(6)).map(key => [key, value(depth + 1)]));
  }
  for (let i = 0; i < 300; i++) {
    const text = JSON.stringify(value());
    assert.equal(lossless.stringify(core.parseJSON(text)), text);
  }
  for (const text of ['', 'undefined', 'NaN', '01', '+1', '1e', '1.', '[1,]', '{"a":1,}', '{"a":1 "b":2}', 'true false', '"unterminated', '"a\nb"', '{"__proto__":0,"__proto__":1}']) {
    assert.throws(() => core.parseJSON(text), /JSON không hợp lệ/);
  }
});
