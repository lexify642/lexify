import Link from "next/link";
import { ChevronRight, ChevronLeft } from "lucide-react";

export function Crumbs({ items }) {
  return (
    <nav className="lx-crumbs" aria-label="Breadcrumb">
      {items.map((c, i) => (
        <span key={i} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
          {i > 0 && <ChevronRight size={12} />}
          {c.href ? <Link href={c.href}>{c.label}</Link> : <span>{c.label}</span>}
        </span>
      ))}
    </nav>
  );
}

export function Head({ eyebrow, title, sub, children }) {
  return (
    <div className="lx-head">
      <div>
        {eyebrow && <div className="lx-eyebrow">{eyebrow}</div>}
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
      {children && <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>{children}</div>}
    </div>
  );
}

export function Card({ title, count, children, pad = true, style, id }) {
  return (
    <section className={`lx-card${pad ? " lx-card-pad" : ""}`} style={style} id={id}>
      {title && (
        <h2>
          {title} {count != null && <span className="count">{Number(count).toLocaleString("en-IN")}</span>}
        </h2>
      )}
      {children}
    </section>
  );
}

export function Empty({ children }) {
  return <div className="lx-empty">{children}</div>;
}

/** Build a URL keeping current params but overriding some. */
export function withParams(base, params, over = {}) {
  const u = new URLSearchParams();
  Object.entries({ ...params, ...over }).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== "") u.set(k, v);
  });
  const s = u.toString();
  return s ? `${base}?${s}` : base;
}

export function Pager({ base, params, page, per, total }) {
  const pages = Math.max(1, Math.ceil((total || 0) / per));
  if (pages <= 1) return null;
  return (
    <div className="lx-pager">
      {page > 1 ? (
        <Link className="lx-btn ghost sm" href={withParams(base, params, { page: page - 1 })}><ChevronLeft size={14} /> Prev</Link>
      ) : <span />}
      <span>Page {page} of {pages.toLocaleString("en-IN")} · {Number(total).toLocaleString("en-IN")} results</span>
      {page < pages ? (
        <Link className="lx-btn ghost sm" href={withParams(base, params, { page: page + 1 })}>Next <ChevronRight size={14} /></Link>
      ) : <span />}
    </div>
  );
}

/** Renders text that contains only <mark>…</mark> tags from Postgres ts_headline, safely. */
export function Marked({ text }) {
  if (!text) return null;
  const parts = String(text).split(/(<mark>|<\/mark>)/);
  let on = false;
  return (
    <>
      {parts.map((p, i) => {
        if (p === "<mark>") { on = true; return null; }
        if (p === "</mark>") { on = false; return null; }
        return on ? <mark key={i}>{p}</mark> : <span key={i}>{p}</span>;
      })}
    </>
  );
}

export function OutcomeBadge({ outcome }) {
  if (!outcome) return null;
  const o = outcome.toLowerCase();
  const cls = /allow|grant|set aside|quash/.test(o) ? "green" : /dismiss|reject|refus/.test(o) ? "red" : /part/.test(o) ? "amber" : "";
  return <span className={`lx-badge ${cls}`}>{outcome}</span>;
}

export function StatusBadge({ status }) {
  if (!status) return null;
  const s = String(status).toLowerCase();
  const cls = /verified|approved|checked|ok|final/.test(s) ? "green" : /review|pending|draft/.test(s) ? "amber" : /error|wrong|outdated/.test(s) ? "red" : "";
  return <span className={`lx-badge ${cls}`}>{status}</span>;
}

export function DataNotLoaded() {
  return (
    <div className="lx-note">
      The legal knowledge base is still being loaded into the database (or this record is not in it yet). Run
      <b> LOAD-KNOWLEDGE-BASE.bat</b> in the website folder if you have not done so, then refresh this page.
    </div>
  );
}
