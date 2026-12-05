"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { Copy, KeyRound, Laptop, ShieldCheck, Download } from "lucide-react";
import { Card } from "@/components/library/ui";
import { efilingApi, fmtDateTime } from "./api";

function useCountdown(expiresAt) {
  const [left, setLeft] = useState(0);
  useEffect(() => {
    if (!expiresAt) return undefined;
    const tick = () => setLeft(Math.max(0, Math.round((new Date(expiresAt).getTime() - Date.now()) / 1000)));
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [expiresAt]);
  return left;
}

export default function ExtensionSetup() {
  const [code, setCode] = useState(null);
  const [devices, setDevices] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState("");
  const left = useCountdown(code?.expiresAt);
  // Read on the client only, so server and client render the same markup.
  const origin = useSyncExternalStore(
    () => () => {},
    () => window.location.origin,
    () => ""
  );

  const loadDevices = useCallback(async () => {
    try {
      setDevices(await efilingApi.devices());
    } catch (err) {
      setError(err.message);
      setDevices([]);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    efilingApi
      .devices()
      .then((d) => !cancelled && setDevices(d))
      .catch((err) => {
        if (cancelled) return;
        setError(err.message);
        setDevices([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Refresh the device list while a code is waiting to be used.
  useEffect(() => {
    if (!code || left === 0) return undefined;
    const t = setInterval(loadDevices, 5000);
    return () => clearInterval(t);
  }, [code, left, loadDevices]);

  async function copy(text, what) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(what);
      setTimeout(() => setCopied(""), 1500);
    } catch {
      /* clipboard blocked — the value is visible anyway */
    }
  }

  return (
    <div className="lx-split">
      <div className="lx-grid" style={{ gap: 16 }}>
        <div className="lx-note info ef-phone-note">
          The Filing Assistant runs in Chrome or Edge on a <b>computer</b> — phones and tablets can&apos;t run browser extensions. Open this page on your
          computer to install and pair it. Everything else (filings, tracking, defects) works here on your phone.
        </div>
        <Card title="1 · Install the Filing Assistant extension">
          <div className="ef-guide">
            <a className="lx-btn" href="/downloads/lexifyi-filing-assistant.zip" download style={{ marginBottom: 12 }}>
              <Download size={15} /> Download the extension (.zip)
            </a>
            <ol>
              <li>Right-click the downloaded <span className="lx-mono">lexifyi-filing-assistant.zip</span> and choose <b>Extract All</b>. Keep the extracted folder somewhere permanent (e.g. Documents) — Chrome loads it from there.</li>
              <li>
                In Chrome open <span className="lx-mono">chrome://extensions</span> (Edge: <span className="lx-mono">edge://extensions</span>) and switch on <b>Developer mode</b> (top right).
              </li>
              <li>
                Click <b>Load unpacked</b> and choose the extracted <span className="lx-mono">lexifyi-filing-assistant</span> folder (the one that contains <span className="lx-mono">manifest.json</span>).
              </li>
              <li>Click the puzzle icon in the toolbar and pin <b>Lexifyi Filing Assistant</b>. Clicking it opens the side panel.</li>
            </ol>
          </div>
        </Card>

        <Card title="2 · Pair it with your Lexifyi account">
          <ol className="ef-guide" style={{ margin: 0, paddingLeft: 20 }}>
            <li style={{ fontSize: 13.5, marginBottom: 8 }}>
              In the side panel, enter this Lexifyi address:{" "}
              <span className="lx-mono">{origin}</span>{" "}
              <button type="button" className="lx-btn ghost sm" onClick={() => copy(origin, "url")}>
                <Copy size={13} /> {copied === "url" ? "Copied" : "Copy"}
              </button>
            </li>
            <li style={{ fontSize: 13.5 }}>Then type the one-time pairing code below. Codes work once and expire after 10 minutes.</li>
          </ol>
          <div className="ef-actions" style={{ marginTop: 14 }}>
            {code && left > 0 ? (
              <>
                <span className="ef-code">{code.code}</span>
                <button type="button" className="lx-btn ghost sm" onClick={() => copy(code.code, "code")}>
                  <Copy size={13} /> {copied === "code" ? "Copied" : "Copy"}
                </button>
                <span className="lx-muted" style={{ fontSize: 12.5 }}>
                  Expires in {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}
                </span>
              </>
            ) : (
              <button
                type="button"
                className="lx-btn"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  setError("");
                  try {
                    setCode(await efilingApi.pairingCode());
                  } catch (err) {
                    setError(err.message);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                <KeyRound size={15} /> {code ? "Make a new code" : "Make a pairing code"}
              </button>
            )}
          </div>
          {error && <p className="ef-inline-err">{error}</p>}
        </Card>

        <Card title="Paired extensions" count={devices?.filter((d) => !d.revokedAt).length ?? null}>
          {devices === null ? (
            <div className="lx-empty">Loading…</div>
          ) : devices.length === 0 ? (
            <div className="lx-empty">No extension paired yet.</div>
          ) : (
            <ul className="lx-list">
              {devices.map((d) => (
                <li key={d.id} className="lx-row" style={{ alignItems: "center" }}>
                  <Laptop size={16} style={{ color: "var(--muted)" }} />
                  <div style={{ flex: 1 }}>
                    <div className="lx-row-title">
                      {d.label} {!d.mine && <span className="lx-badge">another user</span>}
                    </div>
                    <div className="lx-row-sub">
                      Paired {fmtDateTime(d.createdAt)} · last used {fmtDateTime(d.lastUsedAt)}
                      {d.extensionVersion && ` · v${d.extensionVersion}`}
                    </div>
                  </div>
                  {d.revokedAt ? (
                    <span className="lx-badge">Revoked</span>
                  ) : (
                    <button
                      type="button"
                      className="lx-btn ghost sm"
                      onClick={async () => {
                        if (!window.confirm("Revoke this extension? It will stop working until paired again.")) return;
                        try {
                          await efilingApi.revokeDevice(d.id);
                          loadDevices();
                        } catch (err) {
                          setError(err.message);
                        }
                      }}
                    >
                      Revoke
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card>
        <div className="ef-banner">
          <ShieldCheck size={20} style={{ color: "#047857" }} />
          <div style={{ fontSize: 13.5, lineHeight: 1.55 }}>
            <b>How the extension stays safe</b>
            <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
              <li>Runs only on the e-filing portal&apos;s own pages — no access to other sites.</li>
              <li>No cookie, browsing-history, tabs or debugger permissions.</li>
              <li>Never reads password, CAPTCHA, OTP or PIN fields and never clicks Submit, Pay, e-Sign, Verify or Login.</li>
              <li>Only fills empty fields unless you tick Overwrite; you click every portal button yourself.</li>
              <li>Its Lexifyi key is stored only in the browser and can be revoked here at any time.</li>
            </ul>
          </div>
        </div>
      </Card>
    </div>
  );
}
