// Lexifyi Filing Assistant — content script.
//
// Runs only on the e-filing portal's pages (manifest content_scripts). It
// does exactly four kinds of things, each only when the side panel asks:
//   1. describe the page (portal, credential page?, which taught page),
//   2. put values into ordinary form fields (never credential fields),
//   3. put a file into a file input (DataTransfer) — never clicks Upload,
//   4. read text the advocate asked for (status list, defects, ack number).
// It contains no code that clicks, submits or navigates. Nothing is sent
// anywhere except back to the extension's own side panel.
(function () {
  if (window.__lexifyiFilingAssistant) return;
  window.__lexifyiFilingAssistant = true;

  const G = globalThis.LexGuard;
  const M = globalThis.LexMapping;
  const portal = globalThis.lexPortalForUrl(location.href);
  if (!portal) return;

  const HIGHLIGHT = { filled: "#16a34a", skipped: "#d97706", failed: "#dc2626", picked: "#2563eb" };
  const highlighted = new Set();
  const transfers = new Map();

  // ---------------------------------------------------------------- helpers
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  function cssEscape(s) {
    return window.CSS && CSS.escape ? CSS.escape(s) : String(s).replace(/["\\]/g, "\\$&");
  }

  function labelText(el) {
    return String(el.textContent || "").replace(/\s+/g, " ").replace(/[*:]+\s*$/, "").trim();
  }

  // Resolves "css:…", "id:…", "name:…", "label:…" to an element.
  function resolveTarget(target) {
    const t = String(target || "");
    const i = t.indexOf(":");
    if (i < 0) return null;
    const kind = t.slice(0, i);
    const value = t.slice(i + 1);
    try {
      if (kind === "css") return document.querySelector(value);
      if (kind === "id") return document.getElementById(value);
      if (kind === "name") return document.querySelector(`[name="${cssEscape(value)}"]`);
      if (kind === "label") return findByLabel(value);
    } catch {
      return null;
    }
    return null;
  }

  function findByLabel(text) {
    const want = M.norm(text);
    if (!want) return null;
    const labels = Array.from(document.querySelectorAll("label"));
    let label = labels.find((l) => M.norm(labelText(l)) === want) || labels.find((l) => M.norm(labelText(l)).startsWith(want));
    if (label) {
      if (label.control) return label.control;
      const inner = label.querySelector("input, select, textarea");
      if (inner) return inner;
      // Table layouts: <td><label>Name</label></td><td><input></td>
      const cell = label.closest("td, th, .form-group, .row, div");
      const next = cell && cell.nextElementSibling;
      const fromNext = next && next.querySelector("input, select, textarea");
      if (fromNext) return fromNext;
    }
    const aria = Array.from(document.querySelectorAll("input[aria-label], select[aria-label], textarea[aria-label]")).find(
      (el) => M.norm(el.getAttribute("aria-label")) === want
    );
    if (aria) return aria;
    // Plain table text cells: <td>Name *</td><td><input></td>
    const cells = Array.from(document.querySelectorAll("td, th"));
    const cell = cells.find((c) => !c.querySelector("input, select, textarea") && M.norm(labelText(c)) === want);
    const sib = cell && cell.nextElementSibling;
    return (sib && sib.querySelector("input, select, textarea")) || null;
  }

  function mark(el, color) {
    if (!el || !el.style) return;
    if (!("lexPrevOutline" in el.dataset)) el.dataset.lexPrevOutline = el.style.outline || "";
    el.style.outline = `2px solid ${color}`;
    el.style.outlineOffset = "1px";
    highlighted.add(el);
  }

  function clearMarks() {
    for (const el of highlighted) {
      if (!el.isConnected) continue;
      el.style.outline = el.dataset.lexPrevOutline || "";
      el.style.outlineOffset = "";
      delete el.dataset.lexPrevOutline;
    }
    highlighted.clear();
  }

  function fire(el, type) {
    el.dispatchEvent(new Event(type, { bubbles: true }));
  }

  // React/Angular/jQuery-safe value setter.
  function setNativeValue(el, value) {
    const proto =
      el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    const desc = Object.getOwnPropertyDescriptor(proto, "value");
    if (desc && desc.set) desc.set.call(el, value);
    else el.value = value;
  }

  function optionsOf(select) {
    return Array.from(select.options).map((o) => ({ value: o.value, text: o.text }));
  }

  async function waitForOption(select, wanted, timeoutMs) {
    const deadline = Date.now() + (timeoutMs || 0);
    for (;;) {
      const idx = M.bestOptionIndex(optionsOf(select), wanted);
      if (idx >= 0 && !M.isPlaceholderOption(select.options[idx])) return idx;
      if (Date.now() >= deadline) return -1;
      await sleep(150);
    }
  }

  function currentValueText(el) {
    if (el instanceof HTMLSelectElement) {
      const o = el.options[el.selectedIndex];
      return !o || M.isPlaceholderOption(o) ? "" : o.text;
    }
    if (el.type === "checkbox" || el.type === "radio") return el.checked ? "checked" : "";
    return String(el.value || "").trim();
  }

  // ------------------------------------------------------------- page info
  function describePage(mappings) {
    const credential = G.isCredentialPage(document);
    const text = credential ? "" : String(document.body?.innerText || "").slice(0, 20000);
    const mine = (mappings || []).filter((m) => !m.portal || m.portal === portal.key);
    const detected = credential ? null : M.detectPage(mine, { url: location.href, text });
    return {
      portalKey: portal.key,
      portalLabel: portal.label,
      url: location.href,
      title: document.title,
      credentialPage: credential,
      pageKey: detected ? detected.pageKey : null,
      mappingVersion: detected ? detected.version : null,
      mappingSource: detected ? detected.source || "lexifyi" : null,
      fileInputs: credential ? 0 : document.querySelectorAll('input[type="file"]').length,
      heading: credential ? "" : labelText(document.querySelector("h1, h2, h3, legend") || { textContent: "" }).slice(0, 120),
    };
  }

  // ------------------------------------------------------------------ fill
  async function fillOne(field, value, overwrite) {
    const label = field.label || field.key;
    const el = resolveTarget(field.target);
    if (!el) return { key: field.key, label, status: field.optional ? "skipped" : "not-found", detail: `Couldn't find ${field.target} on this page` };
    const allowed = G.canFill(el);
    if (!allowed.ok) {
      mark(el, HIGHLIGHT.failed);
      return { key: field.key, label, status: "blocked", detail: allowed.reason };
    }
    if (value === undefined || value === null || String(value).trim() === "") {
      return { key: field.key, label, status: "no-value", detail: "Empty in Lexifyi — fill it on the portal or in the filing details" };
    }

    const existing = currentValueText(el);
    const kind = field.kind || (el instanceof HTMLSelectElement ? "select" : el.type === "checkbox" ? "checkbox" : el.type === "radio" ? "radio" : "text");

    try {
      if (kind === "select") {
        const idx = await waitForOption(el, value, field.waitForOptionsMs ?? 3000);
        if (idx < 0) {
          mark(el, HIGHLIGHT.failed);
          return { key: field.key, label, status: "no-option", detail: `No option matching “${value}”` };
        }
        const wantedText = el.options[idx].text;
        if (existing && M.norm(existing) !== M.norm(wantedText) && !overwrite) {
          mark(el, HIGHLIGHT.skipped);
          return { key: field.key, label, status: "kept", detail: `Kept “${existing}” already on the portal` };
        }
        if (el.selectedIndex !== idx) {
          setNativeValue(el, el.options[idx].value);
          el.selectedIndex = idx;
          fire(el, "input");
          fire(el, "change");
        }
        mark(el, HIGHLIGHT.filled);
        return { key: field.key, label, status: "filled", detail: wantedText };
      }

      if (kind === "checkbox") {
        const want = /^(yes|true|1|y)$/i.test(String(value));
        if (el.checked !== want) {
          el.checked = want;
          fire(el, "input");
          fire(el, "change");
        }
        mark(el, HIGHLIGHT.filled);
        return { key: field.key, label, status: "filled", detail: want ? "ticked" : "unticked" };
      }

      if (kind === "radio") {
        // Target points at any radio in the group; pick the one whose value/label matches.
        const group = el.name ? Array.from(document.querySelectorAll(`input[type="radio"][name="${cssEscape(el.name)}"]`)) : [el];
        const opts = group.map((r) => ({ value: r.value, text: (r.labels && r.labels[0] ? labelText(r.labels[0]) : "") || r.value }));
        const idx = M.bestOptionIndex(opts, value);
        if (idx < 0) return { key: field.key, label, status: "no-option", detail: `No choice matching “${value}”` };
        const chosen = group[idx];
        const already = group.find((r) => r.checked);
        if (already && already !== chosen && !overwrite) {
          mark(chosen, HIGHLIGHT.skipped);
          return { key: field.key, label, status: "kept", detail: "Kept the choice already made on the portal" };
        }
        if (!G.canFill(chosen).ok) return { key: field.key, label, status: "blocked", detail: G.canFill(chosen).reason };
        if (!chosen.checked) {
          chosen.checked = true;
          fire(chosen, "input");
          fire(chosen, "change");
        }
        mark(chosen, HIGHLIGHT.filled);
        return { key: field.key, label, status: "filled", detail: opts[idx].text };
      }

      // text / textarea / date
      let v = String(value);
      if (kind === "date" || field.dateFormat) v = el.type === "date" ? M.formatDate(v, "yyyy-mm-dd") : M.formatDate(v, field.dateFormat || "dd-mm-yyyy");
      const maxLength = el.maxLength > 0 ? el.maxLength : null;
      if (maxLength && v.length > maxLength) v = v.slice(0, maxLength);
      if (existing && existing !== v && !overwrite) {
        mark(el, HIGHLIGHT.skipped);
        return { key: field.key, label, status: "kept", detail: `Kept “${existing.slice(0, 40)}” already on the portal` };
      }
      if (existing !== v) {
        setNativeValue(el, v);
        fire(el, "input");
        fire(el, "change");
        el.dispatchEvent(new Event("blur"));
      }
      mark(el, HIGHLIGHT.filled);
      return { key: field.key, label, status: "filled", detail: v.length > 60 ? `${v.slice(0, 60)}…` : v, truncated: Boolean(maxLength && String(value).length > maxLength) };
    } catch (err) {
      mark(el, HIGHLIGHT.failed);
      return { key: field.key, label, status: "error", detail: String(err && err.message ? err.message : err) };
    }
  }

  async function fillPage({ mapping, values, ctx, overwrite }) {
    if (G.isCredentialPage(document)) return { ok: false, error: "This page has a password, OTP or CAPTCHA field — the assistant stays off it." };
    clearMarks();
    const results = [];
    for (const field of mapping.fields || []) {
      const key = M.resolveKey(field.key, ctx);
      // Fields are filled in mapping order so dependent dropdowns (state →
      // district) get their options before the next field is set.
      results.push(await fillOne({ ...field, key }, values[key], overwrite));
      await sleep(40);
    }
    return { ok: true, results };
  }

  // ---------------------------------------------------------------- attach
  function b64ToBytes(b64) {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function acceptAllows(input, name, mime) {
    const accept = String(input.getAttribute("accept") || "").trim();
    if (!accept) return true;
    const lower = name.toLowerCase();
    return accept
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .some((a) => (a.startsWith(".") ? lower.endsWith(a) : a.endsWith("/*") ? mime.startsWith(a.slice(0, -1)) : a === mime));
  }

  async function attachFile({ upload, name, mime, chunks, typeLabel }) {
    if (G.isCredentialPage(document)) return { ok: false, error: "Credential page — the assistant stays off it." };
    const input = resolveTarget(upload.target);
    if (!input || !(input instanceof HTMLInputElement) || input.type !== "file") {
      return { ok: false, error: `Upload field ${upload.target} isn't on this page.` };
    }
    if (input.disabled) return { ok: false, error: "That upload field is disabled on the portal right now." };
    if (!acceptAllows(input, name, mime)) return { ok: false, error: `The portal's upload field doesn't accept this file type (${input.getAttribute("accept")}).` };

    if (upload.typeTarget) {
      const sel = resolveTarget(upload.typeTarget);
      if (!sel || !(sel instanceof HTMLSelectElement)) return { ok: false, error: "Couldn't find the document-type dropdown for this upload." };
      const wanted = upload.typeValue || typeLabel;
      const idx = await waitForOption(sel, wanted, 3000);
      if (idx < 0) {
        mark(sel, HIGHLIGHT.failed);
        return { ok: false, error: `Document type “${wanted}” isn't in the portal's list — choose it yourself, then attach again.` };
      }
      if (sel.selectedIndex !== idx) {
        setNativeValue(sel, sel.options[idx].value);
        sel.selectedIndex = idx;
        fire(sel, "input");
        fire(sel, "change");
        await sleep(200);
      }
      mark(sel, HIGHLIGHT.filled);
    }

    const parts = chunks.map(b64ToBytes);
    const file = new File(parts, name, { type: mime, lastModified: Date.now() });
    const dt = new DataTransfer();
    dt.items.add(file);
    input.files = dt.files;
    fire(input, "input");
    fire(input, "change");
    mark(input, HIGHLIGHT.filled);
    return { ok: input.files && input.files.length === 1, name, size: file.size };
  }

  // ------------------------------------------------------------------ read
  function readStatusRows(cfg) {
    if (!cfg || !cfg.rowSelector) return { ok: false, error: "This page's status list hasn't been taught yet." };
    const rows = [];
    for (const tr of document.querySelectorAll(cfg.rowSelector)) {
      const no = labelText(tr.querySelector(cfg.efilingNoCell) || { textContent: "" });
      const st = labelText(tr.querySelector(cfg.statusCell) || { textContent: "" });
      if (no && st) rows.push({ efilingNo: no, portalStatus: st });
    }
    return { ok: true, rows };
  }

  function readDefects(cfg) {
    if (!cfg || !cfg.itemSelector) return { ok: false, error: "This page's defect list hasn't been taught yet." };
    const items = Array.from(document.querySelectorAll(cfg.itemSelector))
      .map((el) => String(el.innerText || el.textContent || "").replace(/\s+/g, " ").trim())
      .filter(Boolean)
      .slice(0, 100);
    return { ok: true, items };
  }

  function readAck(cfg) {
    if (G.isCredentialPage(document)) return { ok: false, error: "Credential page." };
    const el = (cfg && cfg.textSelector && document.querySelector(cfg.textSelector)) || document.body;
    const text = String(el.innerText || "").slice(0, 8000);
    return { ok: true, suggestion: M.suggestEfilingNo(text) };
  }

  // ------------------------------------------------------------- teach mode
  let teaching = false;
  let hoverEl = null;

  function looksGenerated(id) {
    return /\d{4,}|[0-9a-f]{8}-|^(ctl|ext-|gen|ember|react|ng-)/i.test(id);
  }

  function uniqueSelector(el) {
    if (el.id && !looksGenerated(el.id) && document.querySelectorAll(`#${cssEscape(el.id)}`).length === 1) return `id:${el.id}`;
    const name = el.getAttribute("name");
    if (name && document.querySelectorAll(`[name="${cssEscape(name)}"]`).length === 1) return `name:${name}`;
    const lbl = el.labels && el.labels[0] ? labelText(el.labels[0]) : "";
    if (lbl && findByLabel(lbl) === el) return `label:${lbl}`;
    // Fallback: CSS path anchored at the nearest stable id.
    const path = [];
    let node = el;
    while (node && node.nodeType === 1 && node !== document.body) {
      if (node.id && !looksGenerated(node.id)) {
        path.unshift(`#${cssEscape(node.id)}`);
        break;
      }
      const parent = node.parentElement;
      const same = parent ? Array.from(parent.children).filter((c) => c.tagName === node.tagName) : [];
      path.unshift(same.length > 1 ? `${node.tagName.toLowerCase()}:nth-of-type(${same.indexOf(node) + 1})` : node.tagName.toLowerCase());
      node = parent;
    }
    return `css:${path.join(" > ")}`;
  }

  function onHover(e) {
    if (!teaching) return;
    const el = e.target.closest("input, select, textarea");
    if (hoverEl && hoverEl !== el) hoverEl.style.boxShadow = hoverEl.dataset.lexPrevShadow || "";
    if (el && el !== hoverEl) {
      el.dataset.lexPrevShadow = el.style.boxShadow || "";
      el.style.boxShadow = "0 0 0 3px rgba(37,99,235,.55)";
    }
    hoverEl = el;
  }

  function onPick(e) {
    if (!teaching) return;
    const el = e.target.closest("input, select, textarea");
    if (!el) return;
    // Swallow the click so picking a field never activates the portal.
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
    if (G.isSecretElement(el)) {
      chrome.runtime.sendMessage({ type: "lex:picked", error: "That's a password/OTP/CAPTCHA/Aadhaar field — Lexifyi never fills those." });
      return;
    }
    const type = String(el.getAttribute("type") || "").toLowerCase();
    const kind = el instanceof HTMLSelectElement ? "select" : el instanceof HTMLTextAreaElement ? "textarea" : type === "file" ? "file" : ["checkbox", "radio", "date"].includes(type) ? type : "text";
    mark(el, HIGHLIGHT.picked);
    chrome.runtime.sendMessage({
      type: "lex:picked",
      info: {
        target: uniqueSelector(el),
        kind,
        label: (el.labels && el.labels[0] ? labelText(el.labels[0]) : "") || el.getAttribute("placeholder") || el.getAttribute("name") || "",
        options: el instanceof HTMLSelectElement ? optionsOf(el).slice(0, 8).map((o) => o.text) : undefined,
      },
    });
  }

  function setTeaching(on) {
    teaching = on;
    if (on) {
      document.addEventListener("mouseover", onHover, true);
      document.addEventListener("click", onPick, true);
    } else {
      document.removeEventListener("mouseover", onHover, true);
      document.removeEventListener("click", onPick, true);
      if (hoverEl) hoverEl.style.boxShadow = hoverEl.dataset.lexPrevShadow || "";
      hoverEl = null;
    }
  }

  function suggestMatch() {
    const heading = labelText(document.querySelector("h1, h2, h3, legend, .card-header, .panel-heading") || { textContent: "" });
    const path = location.pathname.split("/").filter(Boolean).pop() || "";
    const query = new URLSearchParams(location.search);
    const pageParam = query.get("page") || query.get("p") || "";
    return {
      urlIncludes: [pageParam ? `page=${pageParam}` : path].filter(Boolean),
      textIncludes: heading ? [heading.slice(0, 60)] : [],
    };
  }

  // -------------------------------------------------------------- messages
  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (!msg || typeof msg.type !== "string" || !msg.type.startsWith("lex:")) return false;
    if (sender.id !== chrome.runtime.id) return false;
    (async () => {
      switch (msg.type) {
        case "lex:describe":
          return describePage(msg.mappings);
        case "lex:fill":
          return fillPage(msg);
        case "lex:attach-begin":
          transfers.set(msg.transferId, { chunks: [] });
          return { ok: true };
        case "lex:attach-chunk": {
          const t = transfers.get(msg.transferId);
          if (!t) return { ok: false, error: "Transfer expired." };
          t.chunks[msg.index] = msg.data;
          return { ok: true };
        }
        case "lex:attach-end": {
          const t = transfers.get(msg.transferId);
          transfers.delete(msg.transferId);
          if (!t) return { ok: false, error: "Transfer expired." };
          return attachFile({ upload: msg.upload, name: msg.name, mime: msg.mime, chunks: t.chunks, typeLabel: msg.typeLabel });
        }
        case "lex:read-status":
          return readStatusRows(msg.config);
        case "lex:read-defects":
          return readDefects(msg.config);
        case "lex:read-ack":
          return readAck(msg.config);
        case "lex:teach":
          setTeaching(Boolean(msg.on));
          return { ok: true, match: suggestMatch() };
        case "lex:clear":
          clearMarks();
          return { ok: true };
        default:
          return { ok: false, error: "Unknown request." };
      }
    })().then(sendResponse, (err) => sendResponse({ ok: false, error: String(err && err.message ? err.message : err) }));
    return true; // async response
  });

  // Let an open side panel know a portal page loaded.
  try {
    chrome.runtime.sendMessage({ type: "lex:page-ready", url: location.href }).catch(() => {});
  } catch {
    /* side panel not open */
  }
})();
