// Lexifyi Filing Assistant — bridge between Lexifyi web pages and the extension (Title Search).
//
// Runs on Lexifyi pages only. It passes two kinds of request from the page to the service worker —
// "is the extension here?" (ping) and "open this land-record portal for this title search" (open) —
// and passes back notices that a document has arrived. It reads nothing from the page.
(function () {
  if (window.__lexifyiBridge) return;
  window.__lexifyiBridge = true;
  const ALLOWED = new Set(["lex-ts:ping", "lex-ts:open"]);

  window.addEventListener("message", (e) => {
    if (e.source !== window || e.origin !== location.origin) return;
    const m = e.data;
    if (!m || m.source !== "lexifyi-app" || !ALLOWED.has(m.type)) return;
    chrome.runtime
      .sendMessage({ type: m.type, task: m.task })
      .then((res) => window.postMessage({ source: "lexifyi-ext", type: `${m.type}:reply`, reqId: m.reqId, ...(res || { ok: false }) }, location.origin))
      .catch(() => window.postMessage({ source: "lexifyi-ext", type: `${m.type}:reply`, reqId: m.reqId, ok: false, error: "Extension not reachable." }, location.origin));
  });

  chrome.runtime.onMessage.addListener((msg, sender) => {
    if (sender.id !== chrome.runtime.id || !msg || !/^lex-ts:(doc|manual)$/.test(msg.type)) return;
    window.postMessage({ source: "lexifyi-ext", type: msg.type, id: msg.id || null, kind: msg.kind || null, capture: msg.capture || null, fileName: msg.fileName || null, reason: msg.reason || null }, location.origin);
  });

  window.postMessage({ source: "lexifyi-ext", type: "lex-ts:hello", version: chrome.runtime.getManifest().version }, location.origin);
})();
