"use client";
// Talks to the Lexifyi Filing Assistant extension from a Lexifyi page (Title Search).
// The extension's lexifyi-bridge.js content script relays these window messages.

import { useEffect, useRef, useState } from "react";

let seq = 0;
function request(type, extra = {}, timeoutMs = 4000) {
  return new Promise((resolve) => {
    const reqId = `r${Date.now()}-${++seq}`;
    const done = (v) => { window.removeEventListener("message", onMsg); clearTimeout(timer); resolve(v); };
    function onMsg(e) {
      if (e.source !== window || e.origin !== window.location.origin) return;
      const m = e.data;
      if (m && m.source === "lexifyi-ext" && m.type === `${type}:reply` && m.reqId === reqId) done(m);
    }
    const timer = setTimeout(() => done(null), timeoutMs);
    window.addEventListener("message", onMsg);
    window.postMessage({ source: "lexifyi-app", type, reqId, ...extra }, window.location.origin);
  });
}

export function openPortalWithExtension(task) {
  return request("lex-ts:open", { task }, 6000);
}

// { status: "checking" | "missing" | "unpaired" | "ready", version } and an onEvent callback for
// "doc" (a record arrived) and "manual" (download could not be fetched: ask for the file).
export function useFilingExtension(onEvent) {
  const [ext, setExt] = useState({ status: "checking", version: null });
  const cb = useRef(onEvent);
  cb.current = onEvent;
  useEffect(() => {
    let alive = true;
    function onMsg(e) {
      if (e.source !== window || e.origin !== window.location.origin) return;
      const m = e.data;
      if (!m || m.source !== "lexifyi-ext") return;
      if (m.type === "lex-ts:doc" || m.type === "lex-ts:manual") cb.current?.(m);
    }
    window.addEventListener("message", onMsg);
    request("lex-ts:ping", {}, 2500).then((r) => {
      if (!alive) return;
      if (!r || !r.ok) setExt({ status: "missing", version: null });
      else setExt({ status: r.paired ? "ready" : "unpaired", version: r.version, baseUrl: r.baseUrl });
    });
    return () => { alive = false; window.removeEventListener("message", onMsg); };
  }, []);
  return ext;
}
