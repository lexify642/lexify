"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Search, BookOpenText, Gavel, BookA, FileStack, ShieldAlert, Hash, CornerDownLeft, Loader2 } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { hrefFor, KIND_LABEL } from "@/lib/library/links";

const EVENT = "lexifyi:open-search";
export function openCommandPalette() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(EVENT));
}

const ICONS = { section: Hash, act: BookOpenText, judgment: Gavel, term: BookA, maxim: BookA, concept: BookA, template: FileStack, offence: ShieldAlert };
const ORDER = ["section", "act", "offence", "judgment", "term", "maxim", "concept", "template"];

// Global Ctrl+K search over the whole knowledge base (lx_search_all in Supabase).
export default function CommandPalette() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [rows, setRows] = useState([]);
  const [busy, setBusy] = useState(false);
  const [sel, setSel] = useState(0);
  const inputRef = useRef(null);

  useEffect(() => {
    const onOpen = () => setOpen(true);
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setOpen((o) => !o); }
      if (e.key === "/" && !/input|textarea|select/i.test(document.activeElement?.tagName || "") && !document.activeElement?.isContentEditable) {
        e.preventDefault(); setOpen(true);
      }
    };
    window.addEventListener(EVENT, onOpen);
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener(EVENT, onOpen); window.removeEventListener("keydown", onKey); };
  }, []);

  useEffect(() => { if (open) setTimeout(() => inputRef.current?.focus(), 10); else { setQ(""); setRows([]); } }, [open]);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) { setRows([]); return; }
    let live = true;
    setBusy(true);
    const t = setTimeout(async () => {
      const { data, error } = await createSupabaseBrowserClient().rpc("lx_search_all", { p_q: term, p_lim: 5 });
      if (!live) return;
      setBusy(false);
      if (error) { setRows([]); return; }
      // de-duplicate (a section can come from the direct-hit and the full-text branch)
      const seen = new Set();
      const out = (data || []).filter((r) => (seen.has(r.kind + r.id) ? false : seen.add(r.kind + r.id)));
      out.sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || b.rank - a.rank);
      setRows(out);
      setSel(0);
    }, 180);
    return () => { live = false; clearTimeout(t); };
  }, [q]);

  const groups = useMemo(() => {
    const g = [];
    rows.forEach((r, i) => {
      const last = g[g.length - 1];
      if (!last || last.kind !== r.kind) g.push({ kind: r.kind, items: [] });
      g[g.length - 1].items.push({ ...r, i });
    });
    return g;
  }, [rows]);

  function go(r) {
    if (!r) return;
    setOpen(false);
    router.push(hrefFor[r.kind]?.(r.id) || "/library");
  }
  function seeAll() {
    setOpen(false);
    router.push(`/library/search?q=${encodeURIComponent(q.trim())}`);
  }

  if (!open) return null;
  return (
    <div className="lx-cmdk-backdrop" onMouseDown={(e) => e.target === e.currentTarget && setOpen(false)}>
      <div className="lx-cmdk" role="dialog" aria-label="Search the legal library">
        <div className="lx-cmdk-input">
          {busy ? <Loader2 size={18} className="lx-spin" /> : <Search size={18} color="#64748b" />}
          <input
            ref={inputRef}
            value={q}
            placeholder='Try "BNSS 482", "Article 21", "302 IPC", "res judicata", "sale deed"'
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") setOpen(false);
              if (e.key === "ArrowDown") { e.preventDefault(); setSel((s) => Math.min(s + 1, rows.length - 1)); }
              if (e.key === "ArrowUp") { e.preventDefault(); setSel((s) => Math.max(s - 1, 0)); }
              if (e.key === "Enter") { e.preventDefault(); rows[sel] ? go(rows[sel]) : q.trim() && seeAll(); }
            }}
          />
          <span className="lx-kbd">Esc</span>
        </div>
        <div className="lx-cmdk-list">
          {q.trim().length < 2 && (
            <div className="lx-empty">Search all Bare Acts, the Constitution, Supreme Court judgments, the law dictionary, offences and drafting templates.</div>
          )}
          {q.trim().length >= 2 && !busy && rows.length === 0 && <div className="lx-empty">No matches. Press Enter to run a full search.</div>}
          {groups.map((g) => (
            <div key={g.kind + g.items[0].i}>
              <div className="lx-cmdk-group">{KIND_LABEL[g.kind] || g.kind}</div>
              {g.items.map((r) => {
                const Icon = ICONS[r.kind] || Hash;
                return (
                  <button key={r.kind + r.id} type="button" className={`lx-cmdk-item${r.i === sel ? " sel" : ""}`} onMouseEnter={() => setSel(r.i)} onClick={() => go(r)}>
                    <Icon size={16} color="#3b5bdb" style={{ flex: "none" }} />
                    <span style={{ minWidth: 0 }}>
                      <div className="t">{r.title}</div>
                      {r.subtitle && <div className="s">{r.subtitle}</div>}
                    </span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>
        <div className="lx-cmdk-foot">
          <span><span className="lx-kbd">↑↓</span> move</span>
          <span><span className="lx-kbd"><CornerDownLeft size={10} /></span> open</span>
          {q.trim() && <button type="button" className="lx-btn ghost sm" style={{ marginLeft: "auto" }} onClick={seeAll}>See all results</button>}
        </div>
      </div>
    </div>
  );
}
