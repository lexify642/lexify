// Lexifyi Filing Assistant — safety guard.
//
// The extension must never touch credential fields or anything that
// submits, pays, signs or verifies. This file holds those rules in one place
// and is loaded before content.js. The content script additionally contains
// no code that clicks or submits anything at all.
(function (root) {
  // Same expression as lib/efiling/mapping.js SECRET_FIELD_RE (tests keep them in sync).
  const SECRET_FIELD_RE = /(password|passwd|captcha|mpin|otp(?![a-z])|(^|[^a-z])pin(?![a-z]|[_\- ]?code)|aadhaar|aadhar)/i;

  // Credential fields: the presence of one makes the whole page off-limits.
  // (Aadhaar is never filled, but an Aadhaar box on a party form doesn't
  // make that form a credential page.)
  const CREDENTIAL_FIELD_RE = /(password|passwd|captcha|mpin|otp(?![a-z])|(^|[^a-z])pin(?![a-z]|[_\- ]?code))/i;

  // Words that mark an action element (button/link) the extension must never activate.
  const FORBIDDEN_ACTION_RE = /\b(submit|final|otp|verify|pay|payment|e-?sign|sign|log\s?in|captcha|proceed to pay)\b/i;

  function describe(el) {
    if (!el || !el.getAttribute) return "";
    const parts = [
      el.getAttribute("name"),
      el.getAttribute("id"),
      el.getAttribute("placeholder"),
      el.getAttribute("aria-label"),
      el.getAttribute("autocomplete"),
      el.getAttribute("title"),
    ];
    try {
      if (el.labels) for (const l of el.labels) parts.push(l.textContent);
    } catch {
      /* not labelable */
    }
    return parts.filter(Boolean).join(" ");
  }

  function isCredentialElement(el) {
    if (!el) return false;
    const type = String(el.getAttribute?.("type") || "").toLowerCase();
    if (type === "password") return true;
    const ac = String(el.getAttribute?.("autocomplete") || "").toLowerCase();
    if (ac === "one-time-code" || ac === "current-password" || ac === "new-password") return true;
    return CREDENTIAL_FIELD_RE.test(describe(el));
  }

  function isSecretElement(el) {
    if (!el) return false;
    const type = String(el.getAttribute?.("type") || "").toLowerCase();
    if (type === "password") return true;
    const ac = String(el.getAttribute?.("autocomplete") || "").toLowerCase();
    if (ac === "one-time-code" || ac === "current-password" || ac === "new-password") return true;
    return SECRET_FIELD_RE.test(describe(el));
  }

  function isActionElement(el) {
    if (!el || !el.tagName) return false;
    const tag = el.tagName.toLowerCase();
    const type = String(el.getAttribute("type") || "").toLowerCase();
    return tag === "button" || tag === "a" || (tag === "input" && ["submit", "button", "image", "reset"].includes(type));
  }

  function isForbiddenAction(el) {
    if (!isActionElement(el)) return false;
    const text = `${el.textContent || ""} ${el.getAttribute("value") || ""} ${describe(el)}`;
    return FORBIDDEN_ACTION_RE.test(text);
  }

  function isVisible(el) {
    if (!el || !el.getBoundingClientRect) return false;
    const r = el.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) return false;
    const cs = root.getComputedStyle ? root.getComputedStyle(el) : null;
    return !cs || (cs.visibility !== "hidden" && cs.display !== "none");
  }

  // A page with any visible password / OTP / CAPTCHA input is treated as a
  // credential page: the assistant does nothing on it.
  function isCredentialPage(doc) {
    const inputs = doc.querySelectorAll("input, textarea");
    for (const el of inputs) {
      if (isCredentialElement(el) && isVisible(el)) return true;
    }
    return false;
  }

  // Elements the fill engine may write to.
  function canFill(el) {
    if (!el || !el.tagName) return { ok: false, reason: "not found" };
    const tag = el.tagName.toLowerCase();
    if (!["input", "select", "textarea"].includes(tag)) return { ok: false, reason: "not a form field" };
    const type = String(el.getAttribute("type") || "text").toLowerCase();
    if (["submit", "button", "image", "reset", "hidden"].includes(type)) return { ok: false, reason: "not a fillable field" };
    if (isSecretElement(el)) return { ok: false, reason: "password/OTP/CAPTCHA/Aadhaar field — Lexifyi never fills these" };
    if (el.disabled) return { ok: false, reason: "field is disabled" };
    return { ok: true };
  }

  const api = { SECRET_FIELD_RE, CREDENTIAL_FIELD_RE, FORBIDDEN_ACTION_RE, isSecretElement, isCredentialElement, isForbiddenAction, isActionElement, isCredentialPage, canFill, describe };
  root.LexGuard = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
