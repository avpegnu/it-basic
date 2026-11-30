(() => {
  "use strict";
  const { $, status, copy, download, shortcut } = window.Toolbox;
  const data = window.ToolData;
  const tabs = [$("preview-tab"), $("source-tab")];
  let revision = 0;
  let valid = false;
  let selectedView = "preview";
  let previewDocument = "";
  let suggestedType = null;
  let importRevision = 0;

  function view(name, focus = false) {
    selectedView = name;
    tabs.forEach((tab) => {
      const active = tab.id === `${name}-tab`;
      tab.setAttribute("aria-selected", String(active));
      tab.tabIndex = active ? 0 : -1;
      $(tab.getAttribute("aria-controls")).hidden = !active;
      if (focus && active) tab.focus();
    });
  }
  tabs.forEach((tab, index) => {
    tab.addEventListener("click", () => view(index ? "source" : "preview"));
    tab.addEventListener("keydown", (event) => {
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key))
        return;
      event.preventDefault();
      view(
        event.key === "Home"
          ? "preview"
          : event.key === "End"
            ? "source"
            : index
              ? "preview"
              : "source",
        true,
      );
    });
  });
  function invalidate() {
    revision++;
    suggestedType = null;
    $("use-detected-type").hidden = true;
    valid = false;
    previewDocument = "";
    $("expand-preview").hidden = true;
    $("preview-help").hidden = true;
    if ($("preview-dialog").open) $("preview-dialog").close();
    $("expanded-preview").replaceChildren();
    $("format-output").value = "";
    $("preview-view").replaceChildren();
    const empty = document.createElement("p");
    empty.className = "preview-placeholder";
    empty.textContent = "Chưa có dữ liệu";
    $("preview-view").append(empty);
    $("copy-output").disabled = $("download-output").disabled = true;
    $("format-result-panel").setAttribute("aria-busy", "false");
    status("format-status");
  }
  function tree(value) {
    let count = 0;
    function node(value, key, depth) {
      count++;
      const primitive =
        value === null ||
        typeof value !== "object" ||
        window.LosslessJSON.isLosslessNumber(value);
      const label = document.createElement("span");
      if (key !== null) {
        const keyElement = document.createElement("span");
        keyElement.className = "tree-key";
        keyElement.textContent = `${key}: `;
        label.append(keyElement);
      }
      if (primitive) {
        const span = document.createElement("span");
        span.className = `tree-${value === null ? "null" : window.LosslessJSON.isLosslessNumber(value) ? "number" : typeof value}`;
        span.textContent = data.stringifyJSON(value, 0);
        label.append(span);
        const line = document.createElement("div");
        line.className = "tree-leaf";
        line.append(label);
        return line;
      }
      const entries = Object.entries(value);
      const details = document.createElement("details");
      const summary = document.createElement("summary");
      const type = document.createElement("span");
      type.className = "tree-type";
      type.textContent = Array.isArray(value)
        ? `Array (${entries.length})`
        : `Object (${entries.length})`;
      label.append(type);
      summary.append(label);
      details.append(summary);
      let loaded = false;
      function expand() {
        if (loaded || !details.open) return;
        loaded = true;
        const children = document.createElement("div");
        children.className = "tree-children";
        let visible = 0;
        for (const [key, item] of entries) {
          if (visible >= 200 || count >= 2500 || depth >= 40) break;
          children.append(node(item, key, depth + 1));
          visible++;
        }
        if (visible < entries.length) {
          const more = document.createElement("p");
          more.className = "field-help";
          more.textContent = "Đã giới hạn cây xem trước. Xem đầy đủ ở tab Mã.";
          children.append(more);
        }
        details.append(children);
      }
      details.addEventListener("toggle", expand);
      if (depth < 2) {
        details.open = true;
        expand();
      }
      return details;
    }
    const container = document.createElement("div");
    container.className = "json-tree";
    container.append(node(value, null, 0));
    return container;
  }

  function previewFrame(source) {
    const frame = document.createElement("iframe");
    frame.title = "Xem trước nội dung";
    frame.setAttribute("sandbox", "");
    frame.referrerPolicy = "no-referrer";
    frame.className = "document-preview";
    frame.srcdoc = source;
    return frame;
  }

  function documentPreview(html, preserveStyles = false) {
    // Preserve document/head/body and their styles. The sandbox and the first
    // CSP in the generated head isolate CSS and block all active/remote content.
    const clean = window.DOMPurify.sanitize(html, {
      WHOLE_DOCUMENT: true,
      USE_PROFILES: { html: true },
      FORBID_TAGS: [
        "script", "form", "iframe", "object", "embed", "link", "meta", "base",
        ...(!preserveStyles ? ["style"] : []),
      ],
      FORBID_ATTR: ["srcset", "autofocus", "name", "target", "formaction", "action", "ping", "download"],
    });
    const doc = new DOMParser().parseFromString(clean, "text/html");
    doc.querySelectorAll("a, area").forEach(link => link.removeAttribute("href"));
    doc.querySelectorAll("button, input, textarea, select").forEach(control => {
      control.disabled = true;
    });
    doc.querySelectorAll("[contenteditable]").forEach(node => node.removeAttribute("contenteditable"));
    doc.querySelectorAll("[src], [poster], [background]").forEach(node => {
      for (const attr of ["src", "poster", "background"]) {
        if (!node.hasAttribute(attr)) continue;
        if (node.tagName !== "IMG" || attr !== "src" ||
            !/^data:image\/(png|jpeg|webp|gif|avif);base64,/i.test(node.getAttribute(attr))) {
          node.removeAttribute(attr);
        }
      }
    });
    const charset = doc.createElement("meta");
    charset.setAttribute("charset", "utf-8");
    const policy = doc.createElement("meta");
    policy.httpEquiv = "Content-Security-Policy";
    policy.content = "default-src 'none'; script-src 'none'; img-src data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'";
    const viewport = doc.createElement("meta");
    viewport.name = "viewport";
    viewport.content = "width=device-width, initial-scale=1";
    doc.head.prepend(charset, policy, viewport);
    if (!preserveStyles) {
      const style = doc.createElement("style");
      style.textContent = "body{font:14px/1.8 system-ui,sans-serif;color:#222d28;margin:20px;overflow-wrap:anywhere}h1,h2,h3{line-height:1.4}h1{font-size:26px}h2{font-size:21px}pre{background:#f3f5f0;padding:14px;border-radius:6px;white-space:pre-wrap}code{font:12px/1.7 ui-monospace,monospace}blockquote{border-left:3px solid #245b45;margin-left:0;padding-left:16px;color:#69736d}table{border-collapse:collapse;display:block;overflow:auto}td,th{border:1px solid #dfe5db;padding:7px 12px}img{max-width:100%}a{color:#245b45}";
      doc.head.append(style);
    }
    previewDocument = "<!doctype html>" + doc.documentElement.outerHTML;
    $("expand-preview").hidden = false;
    $("preview-help").hidden = false;
    return previewFrame(previewDocument);
  }

  function sizeExpandedPreview() {
    const frame = $("expanded-preview").querySelector("iframe");
    if (frame) frame.style.width = $("preview-width").value === "auto" ? "100%" : $("preview-width").value + "px";
  }
  $("expand-preview").addEventListener("click", () => {
    if (!previewDocument) return;
    $("expanded-preview").replaceChildren(previewFrame(previewDocument));
    sizeExpandedPreview();
    $("preview-dialog").showModal();
  });
  $("preview-width").addEventListener("change", sizeExpandedPreview);
  $("close-preview").addEventListener("click", () => $("preview-dialog").close());
  $("preview-dialog").addEventListener("close", () => $("expanded-preview").replaceChildren());

  const typeNames = { json: "JSON", yaml: "YAML", markdown: "Markdown", html: "HTML", css: "CSS" };
  function detectType(text) {
    const start = text.trimStart();
    if (/^(?:<!doctype\s+html\b|<html\b|<head\b|<body\b|<(?:article|main|section|div|style|h[1-6]|p)\b)/i.test(start)) return "html";
    if (/^[{[]/.test(start)) {
      try { data.parseJSON(text); return "json"; } catch { /* avoid guessing broken JSON as another format */ }
    }
    if (/^(?:#{1,6}\s|```|\[[^\]]+\]\()/m.test(start)) return "markdown";
    if (/^(?:---\s*\n)?[\w-]+:\s+[^{}]+/m.test(start) && !/[{}]/.test(start)) return "yaml";
    return null;
  }
  function formatError(error, type, source) {
    let line = error.loc?.start?.line || (error.mark ? error.mark.line + 1 : null) ||
      Number(error.message?.match(/\((\d+):\d+\)/)?.[1]) ||
      Number(error.message?.match(/line (\d+)/i)?.[1]);
    let column = error.loc?.start?.column || (error.mark ? error.mark.column + 1 : null);
    const offset = error.message?.match(/(?:at )?position (\d+)/i)?.[1];
    if (!line && offset !== undefined) {
      const before = source.slice(0, Math.min(Number(offset), source.length));
      line = before.split("\n").length;
      column = before.length - before.lastIndexOf("\n");
    }
    const at = line ? ` tại dòng ${line}${column ? `, cột ${column}` : ""}` : "";
    if (type === "json") return `JSON không hợp lệ${at}. Kiểm tra dấu ngoặc, dấu phẩy và dấu nháy kép.`;
    if (type === "yaml") return `YAML không hợp lệ${at}. Kiểm tra thụt lề, dấu hai chấm và các key trùng nhau.`;
    if (type === "css") return `CSS không hợp lệ${at}. Kiểm tra selector, dấu ngoặc nhọn và giá trị thuộc tính.`;
    if (type === "html") return `HTML không hợp lệ${at}. Kiểm tra thẻ đóng/mở và dấu nháy của thuộc tính.`;
    return `Không định dạng được ${typeNames[type]}${at}. Kiểm tra cú pháp đầu vào.`;
  }
  async function format(minify = false) {
    invalidate();
    const id = revision;
    const source = $("format-input").value;
    if (!source.trim())
      return status("format-status", "Chưa có dữ liệu đầu vào.", true);
    if (new TextEncoder().encode(source).length > 1024 * 1024)
      return status("format-status", "Dữ liệu vượt quá 1 MB.", true);
    $("format-result-panel").setAttribute("aria-busy", "true");
    const type = $("format-type").value;
    const detected = detectType(source);
    if (detected && detected !== type && (detected === "html" || type === "css")) {
      suggestedType = detected;
      $("use-detected-type").textContent = `Dùng định dạng ${typeNames[detected]}`;
      $("use-detected-type").hidden = false;
      $("format-result-panel").setAttribute("aria-busy", "false");
      return status("format-status", `Đầu vào có vẻ là ${typeNames[detected]}, nhưng đang chọn ${typeNames[type]}. Hãy đổi định dạng sang ${typeNames[detected]}.`, true);
    }
    try {
      const indent = $("indent-size").value;
      let output, preview;
      if (type === "json") {
        const parsed = data.parseJSON(source);
        output = data.stringifyJSON(
          parsed,
          minify ? 0 : indent === "tab" ? "\t" : Number(indent),
        );
        preview = tree(parsed);
      } else {
        const parsed = type === "yaml" ? data.parseYAML(source) : null;
        output = await window.prettier.format(source, {
          parser: type,
          plugins: Object.values(window.prettierPlugins),
          tabWidth: indent === "tab" ? 2 : Number(indent),
          useTabs: indent === "tab",
          embeddedLanguageFormatting: "off",
          proseWrap: "preserve",
        });
        if (id !== revision) return;
        if (type === "markdown")
          preview = documentPreview(window.marked.parse(output));
        else if (type === "html") preview = documentPreview(output, true);
        else if (type === "yaml") preview = tree(parsed);
        else {
          preview = document.createElement("pre");
          preview.className = "code-preview";
          preview.textContent = output;
        }
      }
      if (id !== revision) return;
      $("format-output").value = output;
      $("preview-view").replaceChildren(preview);
      $("copy-output").disabled = $("download-output").disabled = false;
      valid = true;
      if (minify) view("source");
      else view(selectedView);
      status("format-status", minify ? "Đã minify JSON." : "Đã định dạng.");
    } catch (error) {
      if (id === revision) status("format-status", formatError(error, type, source), true);
    } finally {
      if (id === revision)
        $("format-result-panel").setAttribute("aria-busy", "false");
    }
  }
  function modeChanged() {
    $("minify-data").hidden = $("format-type").value !== "json";
    invalidate();
  }
  $("format-type").addEventListener("change", modeChanged);
  $("indent-size").addEventListener("change", invalidate);
  $("format-input").addEventListener("input", invalidate);
  $("format-data").addEventListener("click", () => format());
  $("minify-data").addEventListener("click", () => format(true));
  $("clear-data").addEventListener("click", () => {
    $("format-input").value = "";
    invalidate();
    $("format-input").focus();
  });
  $("load-sample").addEventListener("click", () => {
    const samples = {
      json: '{"name":"Personal Tools","version":1,"active":true,"tools":["QR","OCR","Format"],"settings":{"language":"vi","theme":"light"}}',
      markdown:
        '# Personal Tools\n\n## Công cụ\n\n- **QR**: đọc và tạo mã\n- **OCR**: ảnh → văn bản\n\n| Định dạng | Preview |\n| --- | --- |\n| JSON | Cây dữ liệu |\n| Markdown | Văn bản |\n\n```json\n{"hello":"Xin chào"}\n```\n',
      yaml: "name: Personal Tools\nversion: 1\nactive: true\ntools:\n - QR\n - OCR\n - Format\n",
      html: "<article><h1>Xin chào!</h1><p>Đây là <strong>HTML preview</strong>.</p><ul><li>QR</li><li>OCR</li></ul></article>",
      css: ".card{display:flex;gap:16px;padding:24px;background:#fff;border-radius:12px}.card h2{font-size:24px;color:#245b45}",
    };
    $("format-input").value = samples[$("format-type").value];
    format();
  });
  $("copy-output").addEventListener(
    "click",
    () => valid && copy($("format-output"), "format-status"),
  );
  $("download-output").addEventListener("click", () => {
    if (!valid) return;
    const type = $("format-type").value;
    download(
      $("format-output").value,
      `formatted.${type === "markdown" ? "md" : type}`,
    );
  });
  $("load-file").addEventListener("click", () => $("text-file").click());
  $("use-detected-type").addEventListener("click", () => {
    if (!suggestedType) return;
    $("format-type").value = suggestedType;
    modeChanged();
    format();
  });
  async function importFile(file) {
    const token = ++importRevision;
    if (!/\.(json|md|markdown|yml|yaml|html|htm|css|txt)$/i.test(file.name)) return status("import-status", "Hãy chọn file JSON, Markdown, YAML, HTML, CSS hoặc TXT.", true);
    if (file.size > 1024 * 1024) return status("import-status", "File vượt quá 1 MB. Hãy chọn file nhỏ hơn.", true);
    const inputRevision = revision;
    status("import-status", "Đang đọc file…");
    try {
      const text = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
      if (token !== importRevision || inputRevision !== revision) return;
      const ext = file.name.split(".").pop().toLowerCase();
      const type = { json: "json", md: "markdown", markdown: "markdown", yml: "yaml", yaml: "yaml", html: "html", htm: "html", css: "css" }[ext] || detectType(text);
      if (type) $("format-type").value = type;
      $("format-input").value = text;
      modeChanged();
      status("import-status", `Đã nhập ${file.name} · ${typeNames[$("format-type").value]}.`);
      format();
    } catch {
      if (token === importRevision && inputRevision === revision) status("import-status", "Không đọc được file UTF-8. Hãy lưu file với encoding UTF-8 rồi thử lại.", true);
    }
  }
  $("text-file").addEventListener("change", () => {
    const file = $("text-file").files[0];
    $("text-file").value = "";
    if (file) importFile(file);
  });
  const dropZone = $("file-drop-zone");
  dropZone.addEventListener("click", () => $("text-file").click());
  dropZone.addEventListener("dragover", event => { event.preventDefault(); dropZone.classList.add("drag-over"); });
  dropZone.addEventListener("dragleave", () => dropZone.classList.remove("drag-over"));
  dropZone.addEventListener("drop", event => {
    event.preventDefault(); dropZone.classList.remove("drag-over");
    const files = event.dataTransfer.files;
    if (files.length !== 1) return status("import-status", "Mỗi lần chỉ nhập một file.", true);
    importFile(files[0]);
  });
  for (const event of ["dragover", "drop"]) document.addEventListener(event, e => {
    if (Array.from(e.dataTransfer?.types || []).includes("Files")) e.preventDefault();
  });
  shortcut($("format-input"), () => format());
})();
