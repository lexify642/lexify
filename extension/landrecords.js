// Lexifyi Filing Assistant — land-record portals (Title Search).
//
// Runs on the Maharashtra land-record portals listed in config.js, and only does anything on a
// tab that Lexifyi Title Search opened. It:
//   1. fills the ordinary location fields — division, district, taluka, village, survey / gat no. —
//      choosing the matching option in each drop-down (English or Marathi names);
//   2. shows a small Lexifyi panel saying what it filled and what the advocate must do next;
//   3. on the advocate's click, sends the text of a record page they are viewing to Lexifyi.
// It never fills or reads password, OTP or CAPTCHA fields, never clicks any button or link, and
// never submits, pays or logs in. Downloaded PDFs are handed to Lexifyi by background.js.
(function () {
  if (window.__lexifyiLandRecords) return;
  window.__lexifyiLandRecords = true;
  const G = globalThis.LexGuard;
  const portal = globalThis.lexLandPortalForUrl(location.href);
  if (!portal || !G) return;

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  // Keeps letters in any script (Devanagari included) and digits.
  const norm = (s) => String(s || "").toLowerCase().normalize("NFC").replace(/[\u093c\u200c\u200d]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const DEV = "०१२३४५६७८९";
  const ascii = (s) => String(s || "").replace(/[०-९]/g, (d) => String(DEV.indexOf(d)));

  const FIELDS = [
    { key: "division", re: /division|विभाग/i, values: (f) => [f.division, f.divisionMr] },
    { key: "district", re: /district|dist\b|जिल्हा|जिल्‍हा/i, values: (f) => [f.district, f.districtMr] },
    { key: "taluka", re: /taluka|taluk|tehsil|tahsil|तालुका|तहसील/i, values: (f) => [f.taluka, f.talukaMr] },
    { key: "village", re: /village|mauje|गाव|गांव|मौजे|ग्राम/i, values: (f) => [f.village, f.villageMr] },
  ];
  const SURVEY_RE = /survey|s\.?\s?no|gat|cts|plot|सर्व्हे|सर्वे|गट|न\.?\s?भू|भूमापन|स\.?\s?नं/i;

  function describeField(el) {
    const bits = [G.describe(el)];
    const id = el.getAttribute("id");
    if (id) {
      const l = document.querySelector(`label[for="${CSS.escape(id)}"]`);
      if (l) bits.push(l.textContent);
    }
    // Text immediately before the field (table cell or label-like span)
    const cell = el.closest("td, div, li");
    const prev = cell && cell.previousElementSibling;
    if (prev) bits.push(prev.textContent);
    const p = el.previousElementSibling;
    if (p && /^(label|span|b|strong)$/i.test(p.tagName)) bits.push(p.textContent);
    return bits.join(" ").replace(/\s+/g, " ").slice(0, 300);
  }

  function visible(el) {
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return (r.width || r.height) && cs.visibility !== "hidden" && cs.display !== "none";
  }

  function findSelect(field) {
    const all = Array.from(document.querySelectorAll("select")).filter((s) => visible(s) && G.canFill(s).ok);
    return all.find((s) => field.re.test(describeField(s))) || null;
  }

  function bestOption(select, wanted) {
    const ws = wanted.map(norm).filter(Boolean);
    if (!ws.length) return -1;
    const opts = Array.from(select.options).map((o, i) => ({ i, t: norm(o.text), v: norm(o.value), o }));
    const usable = opts.filter((x) => x.t && !/^(select|choose|निवडा|--)/.test(x.t) && x.o.value !== "" && x.o.value !== "0" && x.o.value !== "-1");
    for (const w of ws) {
      const exact = usable.find((x) => x.t === w || x.v === w);
      if (exact) return exact.i;
    }
    for (const w of ws) {
      const starts = usable.filter((x) => x.t.startsWith(w) || w.startsWith(x.t));
      if (starts.length === 1) return starts[0].i;
    }
    for (const w of ws) {
      const inc = usable.filter((x) => x.t.includes(w) || w.includes(x.t)).sort((a, b) => Math.abs(a.t.length - w.length) - Math.abs(b.t.length - w.length));
      if (inc.length) return inc[0].i;
    }
    return -1;
  }

  function setValue(el, value) {
    const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    const desc = Object.getOwnPropertyDescriptor(proto, "value");
    if (desc && desc.set) desc.set.call(el, value);
    else el.value = value;
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }

  function outline(el, ok) {
    el.style.outline = `2px solid ${ok ? "#16a34a" : "#d97706"}`;
    el.style.outlineOffset = "1px";
  }

  // ------------------------------------------------------------- panel
  let panel, statusEl, sendBtn;
  function ui(task) {
    const host = document.createElement("div");
    host.style.cssText = "position:fixed;right:16px;bottom:16px;z-index:2147483647";
    const root = host.attachShadow({ mode: "closed" });
    root.innerHTML = `<style>
      .b{font:13px/1.45 system-ui,sans-serif;background:#fff;color:#111;border:1px solid #cbd5e1;border-radius:10px;box-shadow:0 6px 24px rgba(0,0,0,.18);width:300px;padding:12px}
      .t{font-weight:600;margin-bottom:4px}.m{color:#475569;font-size:12px}.s{margin:8px 0;white-space:pre-line}
      button{font:inherit;border:1px solid #cbd5e1;background:#f8fafc;border-radius:7px;padding:5px 10px;cursor:pointer;margin:4px 4px 0 0}
      button.p{background:#1d4ed8;color:#fff;border-color:#1d4ed8}</style>
      <div class="b"><div class="t">Lexifyi Title Search</div>
      <div class="m"></div><div class="s"></div>
      <button class="p" data-a="send">Send this page to Lexifyi</button><button data-a="fill">Fill again</button><button data-a="stop">Stop on this tab</button></div>`;
    root.querySelector(".m").textContent = [task.fields.village, task.fields.taluka, task.fields.district].filter(Boolean).join(", ") + (task.fields.survey ? ` — S. No. ${task.fields.survey}` : "");
    statusEl = root.querySelector(".s");
    sendBtn = root.querySelector('[data-a="send"]');
    root.addEventListener("click", (e) => {
      const a = e.target?.getAttribute?.("data-a");
      if (a === "fill") run(task, true);
      if (a === "send") sendPage();
      if (a === "stop") chrome.runtime.sendMessage({ type: "lex-ts:stop" }).finally(() => host.remove());
    });
    document.documentElement.appendChild(host);
    panel = host;
    refreshSend();
  }
  function say(text) {
    if (statusEl) statusEl.textContent = text;
  }
  function looksLikeRecord() {
    const t = document.body ? document.body.innerText : "";
    return t.length > 300 && /(7\s*\/\s*12|७\s*\/\s*१२|सातबारा|भोगवटादार|सूची\s*क्र|index\s*-?\s*(ii|2)|फेरफार|मालमत्ता\s*पत्रक|खाते\s*उतारा|property\s*card)/i.test(t);
  }
  function refreshSend() {
    if (sendBtn) sendBtn.style.display = looksLikeRecord() ? "" : "none";
  }

  async function sendPage() {
    if (!looksLikeRecord()) {
      say("This page does not look like a record yet. Open the 7/12 / Index-II first.");
      return;
    }
    say("Sending the record text to Lexifyi…");
    const text = ascii(document.body.innerText).slice(0, 60000);
    const res = await chrome.runtime.sendMessage({ type: "lex-ts:send-page", text, title: document.title }).catch((e) => ({ ok: false, error: String(e) }));
    say(res?.ok ? "Sent. It is now in Title Search → Documents in Lexifyi. For official use, also download the signed copy." : `Not sent: ${res?.error || "unknown error"}`);
  }

  // ------------------------------------------------------------- fill
  let running = false;
  async function run(task, force) {
    if (running) return;
    running = true;
    try {
      const filled = [];
      const missing = [];
      for (const f of FIELDS) {
        const wanted = f.values(task.fields).filter(Boolean);
        if (!wanted.length) continue;
        let sel = findSelect(f);
        // Cascading drop-downs fill in after the previous choice; wait a little.
        for (let i = 0; !sel && i < 10; i++) {
          await sleep(300);
          sel = findSelect(f);
        }
        if (!sel) continue; // this portal page does not ask for it
        let idx = -1;
        for (let i = 0; i < 27 && idx < 0; i++) {
          idx = bestOption(sel, wanted);
          if (idx < 0) await sleep(300);
        }
        if (idx < 0) {
          outline(sel, false);
          missing.push(f.key);
          continue;
        }
        if (sel.selectedIndex !== idx || force) {
          setValue(sel, sel.options[idx].value);
          outline(sel, true);
          filled.push(f.key);
          await sleep(900); // let the portal load the next drop-down (or post back)
        } else filled.push(f.key);
      }
      const surveyVal = task.fields.surveyOnly || task.fields.survey;
      if (surveyVal) {
        const input = Array.from(document.querySelectorAll('input[type="text"], input:not([type]), input[type="search"], input[type="number"]'))
          .find((el) => visible(el) && G.canFill(el).ok && SURVEY_RE.test(describeField(el)) && !el.value);
        if (input) {
          setValue(input, ascii(surveyVal));
          outline(input, true);
          filled.push("survey");
        }
      }
      chrome.runtime.sendMessage({ type: "lex-ts:filled", keys: filled }).catch(() => {});
      const credential = G.isCredentialPage(document);
      say(
        (filled.length ? `Filled: ${filled.join(", ")}.` : "Nothing to fill on this page.") +
          (missing.length ? `\nCould not find: ${missing.join(", ")} — choose it yourself.` : "") +
          (credential ? "\nNow enter the CAPTCHA / login yourself and click Search." : "\nCheck the selection and click Search yourself.") +
          "\nDownload the PDF when it appears — Lexifyi receives it automatically."
      );
    } finally {
      running = false;
      refreshSend();
    }
  }

  (async () => {
    const res = await chrome.runtime.sendMessage({ type: "lex-ts:task" }).catch(() => null);
    if (!res || !res.ok || !res.task || res.task.portal !== portal.key && !(portal.key.startsWith("igr") && res.task.portal.startsWith("igr"))) return;
    ui(res.task);
    await sleep(600);
    run(res.task, false);
    // Record pages are often built after load; re-check whether "Send this page" applies.
    let t = null;
    new MutationObserver(() => { clearTimeout(t); t = setTimeout(refreshSend, 700); }).observe(document.body || document.documentElement, { childList: true, subtree: true });
  })();
})();
