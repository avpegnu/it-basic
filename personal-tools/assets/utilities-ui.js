(() => {
  'use strict';
  const { $, status, download, copy } = window.Toolbox;
  function node(tag, text, className) {
    const el = document.createElement(tag);
    if (text !== undefined) el.textContent = text;
    if (className) el.className = className;
    return el;
  }
  function message(text = '', error = false) { status('tool-status', text, error); }
  function attempt(action) { try { action(); } catch (error) { message(error.message, true); } }
  function count(value) { return `${Array.from(value).length.toLocaleString('vi-VN')} ký tự · ${value ? value.split(/\r\n|\n/).length : 0} dòng`; }
  function enable(ids, value) { for (const id of ids) $(id).disabled = !value; }
  function files() {
    document.querySelectorAll('.file-button').forEach(button => {
      const target = $(button.dataset.input), input = document.createElement('input');
      input.type = 'file'; input.accept = '.txt,.json,.csv,.md,.yaml,.yml,.html,.css'; input.hidden = true; button.after(input);
      let token = 0;
      target.addEventListener('input', () => token++);
      async function read(file) {
        const id = ++token;
        if (file.size > 1024 * 1024) return message('File vượt quá 1 MB.', true);
        try {
          const value = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
          if (id !== token) return;
          target.value = value; target.dispatchEvent(new Event('input', { bubbles: true }));
          message(`Đã nhập ${file.name}.`);
        } catch { if (id === token) message('Không đọc được file UTF-8. Đầu vào đang có được giữ nguyên.', true); }
      }
      button.onclick = () => input.click();
      input.onchange = () => { const file = input.files[0]; input.value = ''; if (file) read(file); };
      target.addEventListener('dragover', event => event.preventDefault());
      target.addEventListener('drop', event => {
        event.preventDefault();
        if (event.dataTransfer.files.length !== 1) return message('Mỗi lần hãy thả một file vào mỗi ô.', true);
        read(event.dataTransfer.files[0]);
      });
    });
    for (const type of ['dragover', 'drop']) document.addEventListener(type, event => {
      if (Array.from(event.dataTransfer?.types || []).includes('Files')) event.preventDefault();
    });
  }
  files();
  window.UtilityUI = Object.freeze({ $, node, message, attempt, count, enable, download, copy });
})();
