import Link from "next/link";
import { notFound } from "next/navigation";
import { db, inList } from "@/lib/library/db";
import { Crumbs, Card, Empty, StatusBadge } from "@/components/library/ui";
import { hrefFor, shortCategory } from "@/lib/library/links";
import CopyButton from "@/components/library/CopyButton";
import DownloadDocx from "@/components/library/DownloadDocx";

function ids(s) { return String(s || "").split(/[,;\s]+/).map((x) => x.trim()).filter(Boolean); }

export default async function TemplatePage({ params, searchParams }) {
  const id = decodeURIComponent((await params).id);
  const sp = await searchParams;
  const sb = await db();
  const { data: t } = await sb.from("lx_templates").select("*").eq("template_id", id).maybeSingle();
  if (!t) notFound();
  const original = t.duplicate_of ? (await sb.from("lx_templates").select("template_id,name").eq("template_id", ids(t.duplicate_of)[0]).maybeSingle()).data : null;
  const clauseIds = t.clause_ids || [];
  const clauses = await inList(sb, "lx_clauses", "clause_id", clauseIds, "clause_id,name,category,type,text,law_update_note,risk_level");
  const ordered = clauseIds.map((c) => clauses.get(c)).filter(Boolean);
  const versions = [["Hindi", t.hindi_ids], ["Marathi", t.marathi_ids], ["Gujarati", t.gujarati_ids]].filter(([, v]) => v);
  // English version for a translated template
  const { data: english } = t.language !== "English"
    ? await sb.from("lx_templates").select("template_id,name").or(`hindi_ids.ilike.%${id}%,marathi_ids.ilike.%${id}%,gujarati_ids.ilike.%${id}%`).limit(1)
    : { data: null };
  const full = ordered.map((c) => c.text).join("\n\n");
  const view = sp.view === "clauses" ? "clauses" : "draft";
  const notes = ordered.filter((c) => c.law_update_note);

  return (
    <>
      <Crumbs items={[{ label: "Research", href: "/library" }, { label: "Template Bank", href: `/library/templates?lang=${t.language}` }, { label: t.template_id }]} />
      <div className="lx-head">
        <div>
          <div className="lx-eyebrow">{t.language} · {t.builder_document || t.document_type}</div>
          <h1>{t.name}</h1>
          <div className="lx-chips" style={{ marginTop: 10 }}>
            {t.law_area && <span className="lx-badge teal">{t.law_area}</span>}
            <span className="lx-badge">{ordered.length} clauses</span>
            <StatusBadge status={t.review_status} />
          </div>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <CopyButton text={full} label="Copy draft" />
          <DownloadDocx title={t.name} text={full} />
        </div>
      </div>
      {original && <div className="lx-note" style={{ marginBottom: 16 }}>This is a duplicate of <Link href={hrefFor.template(original.template_id)} style={{ textDecoration: "underline" }}>{original.name}</Link>.</div>}
      {notes.length > 0 && (
        <div className="lx-note" style={{ marginBottom: 16 }}>
          <b>Law update:</b> {notes.length} clause{notes.length > 1 ? "s" : ""} in this draft carry a note about new laws — check them before filing.
        </div>
      )}
      <div className="lx-split">
        <div>
          <div className="lx-tabs">
            <Link className={`lx-tab${view === "draft" ? " on" : ""}`} href={`?view=draft`}>Assembled draft</Link>
            <Link className={`lx-tab${view === "clauses" ? " on" : ""}`} href={`?view=clauses`}>Clause by clause</Link>
          </div>
          {!ordered.length ? <Empty>No clauses are linked to this template.</Empty> : view === "draft" ? (
            <section className="lx-card" style={{ padding: "44px 56px", maxWidth: 860 }}>
              <div className="lx-text" style={{ fontSize: 15.5 }}>{full}</div>
            </section>
          ) : (
            <section className="lx-card lx-card-pad">
              <ol className="lx-list" style={{ counterReset: "c" }}>
                {ordered.map((c, i) => (
                  <li key={c.clause_id + i} style={{ padding: "12px 0" }}>
                    <div style={{ display: "flex", gap: 10, alignItems: "baseline", marginBottom: 6 }}>
                      <span className="lx-mono" style={{ color: "#94a3b8" }}>{i + 1}.</span>
                      <Link href={hrefFor.clause(c.clause_id)} className="lx-row-title">{c.name || c.type}</Link>
                      <span className="lx-badge" style={{ marginLeft: "auto" }}>{c.category}</span>
                    </div>
                    <div className="lx-text small">{c.text}</div>
                    {c.law_update_note && <div className="lx-note" style={{ marginTop: 8 }}>{c.law_update_note}</div>}
                  </li>
                ))}
              </ol>
            </section>
          )}
        </div>
        <aside className="lx-grid lx-sticky">
          <Card title="Other languages">
            {!versions.length && !english?.length ? <p className="lx-muted" style={{ margin: 0, fontSize: 13 }}>No translated version linked.</p> : (
              <div className="lx-chips">
                {english?.map((e) => <Link key={e.template_id} className="lx-chip" href={hrefFor.template(e.template_id)}>English</Link>)}
                {versions.map(([l, v]) => ids(v).slice(0, 3).map((x) => <Link key={x} className="lx-chip" href={hrefFor.template(x)}>{l}</Link>))}
              </div>
            )}
          </Card>
          <Card title="Details">
            <dl className="lx-kv" style={{ gridTemplateColumns: "96px 1fr" }}>
              <dt>Template ID</dt><dd className="lx-mono">{t.template_id}</dd>
              {t.engine_id && <><dt>Engine ID</dt><dd className="lx-mono">{t.engine_id}</dd></>}
              <dt>Folder</dt><dd style={{ fontSize: 12.5 }}>{shortCategory(t.category)}</dd>
              {t.document_type && <><dt>Type</dt><dd>{t.document_type}</dd></>}
            </dl>
          </Card>
          <div className="lx-note info">Fill the blanks (……) with your client's details. Templates are drafting aids — read every clause against the facts and current law before use.</div>
        </aside>
      </div>
    </>
  );
}
