(() => {
  'use strict';
  const { $, message, attempt, enable, copy, download } = UtilityUI;
  function invalidate() { $('time-output').value = ''; enable(['copy', 'export'], false); message(); }
  function convert() { invalidate(); attempt(() => {
    const result = UtilitiesCore.parseInstant($('time-input').value, $('time-mode').value);
    const date = new Date(Number(result.milliseconds));
    const zone = $('time-zone').value;
    const display = new Intl.DateTimeFormat('vi-VN', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', fractionalSecondDigits: 3, timeZoneName: 'longOffset', hourCycle: 'h23' }).format(date);
    $('time-output').value = `Unix giây: ${result.seconds}\nUnix mili giây: ${result.milliseconds}\nISO UTC: ${result.iso}\n${zone}: ${display}`;
    enable(['copy', 'export'], true); message('Đã chuyển đổi.');
  }); }
  $('convert-time').onclick = convert;
  for (const id of ['time-input', 'time-mode', 'time-zone']) $(id).addEventListener('input', invalidate);
  $('now').onclick = () => { $('time-mode').value = 'milliseconds'; $('time-input').value = String(Date.now()); convert(); };
  $('sample').onclick = () => { $('time-mode').value = 'iso'; $('time-input').value = '2026-12-01T08:30:00+07:00'; convert(); };
  $('copy').onclick = () => copy($('time-output'), 'tool-status');
  $('export').onclick = () => download($('time-output').value, 'thoi-gian.txt');
})();
