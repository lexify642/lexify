import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { db, likeSafe } from "@/lib/library/db";
import { Crumbs, Head, Card, Empty, Marked } from "@/components/library/ui";
import { hrefFor, n } from "@/lib/library/links";

export async function generateMetadata({ params }) {
  const { id } = await params;
  const sb = await db();
  const { data } = await sb.from("lx_acts").select("title").eq("act_id", decodeURIComponent(id)).maybeSingle();
  return { title: `${data?.title || "Act"} · LEXIFYI` };
}

export default async function ActPage({ params, searchParams }) {
  const id = decodeURIComponent((await params).id);
  const sp = await searchParams;
  const sb = await db();
  const { data: act } = await sb.from("lx_acts").select("*").eq("act_id", id).maybeSingle();
  if (!act) notFound();

  const { data: secs } = await sb.from("lx_sections").select("section_id,seq,kind,number,title,chapter").eq("act_id", id).order("seq").limit(3000);
  const q = likeSafe(sp.q);
  const { data: hits } = q ? await sb.rpc("lx_search_sections", { p_q: q, p_act: id, p_lim: 40, p_off: 0 }) : { data: null };
  const { count: events } = await sb.from("lx_section_events").select("event_id", { count: "exact", head: true }).eq("act_id", id);
  const { data: replaced } = act.replaced_by ? await sb.from("lx_acts").select("act_id,title").eq("act_id", act.replaced_by).maybeSingle() : { data: null };
  const { data: replaces } = await sb.from("lx_acts").select("act_id,title").eq("replaced_by", id);
  const isCoi = act.jurisdiction === "constitution";

  // group the table of contents by chapter / Part
  const groups = [];
  (secs || []).forEach((s) => {
    const ch = s.chapter || "";
    if (!groups.length || groups[groups.length - 1].ch !== ch) groups.push({ ch, items: [] });
    groups[groups.length - 1].items.push(s);
  });

  return (
    <>
      <Crumbs items={[{ label: "Research", href: "/library" }, { label: "Bare Acts", href: "/library/acts" }, { label: act.short_code || act.title }]} />
      <Head eyebrow={`${act.jurisdiction === "maharashtra" ? "Maharashtra" : isCoi ? "Constitution" : "Central"} · ${act.year || ""}`} title={act.title}
        sub={[act.act_no, act.date_of_assent && `Assent / enactment: ${act.date_of_assent}`, act.ministry].filter(Boolean).join(" · ")}>
        {act.source_pdf && /^https?:/.test(act.source_pdf) && <a className="lx-btn ghost" href={act.source_pdf} target="_blank" rel="noreferrer">Official PDF <ExternalLink size={14} /></a>}
        {act.marathi_pdf && /^https?:/.test(act.marathi_pdf) && <a className="lx-btn ghost" href={act.marathi_pdf} target="_blank" rel="noreferrer">मराठी PDF <ExternalLink size={14} /></a>}
      </Head>

      {act.status === "repealed" && (
        <div className="lx-note" style={{ marginBottom: 16 }}>
          <b>Repealed.</b> {act.status_note}{" "}
          {replaced && <>See <Link href={hrefFor.act(replaced.act_id)} style={{ textDecoration: "underline" }}>{replaced.title}</Link>. </>}
          {["CEN-1860-45", "CEN-1974-2", "CEN-1872-1"].includes(id) && <>Use the <Link href="/library/converter" style={{ textDecoration: "underline" }}>IPC/CrPC/IEA → BNS/BNSS/BSA converter</Link>.</>}
        </div>
      )}
      {replaces?.length > 0 && (
        <div className="lx-note info" style={{ marginBottom: 16 }}>
          This Act replaced: {replaces.map((r, i) => <span key={r.act_id}>{i > 0 && ", "}<Link href={hrefFor.act(r.act_id)} style={{ textDecoration: "underline" }}>{r.title}</Link></span>)}
        </div>
      )}

      <div className="lx-split left">
        <aside className="lx-card lx-card-pad lx-sticky">
          <h3>Contents <span className="count">{n(secs?.length)}</span></h3>
          <div className="lx-toc">
            {groups.map((g, gi) => (
              <div key={gi}>
                {g.ch && <div className="ch">{g.ch}</div>}
                {g.items.map((s) => (
                  <Link key={s.section_id} href={hrefFor.section(s.section_id)}>
                    <span className="lx-mono" style={{ minWidth: 38, color: "#3b5bdb" }}>{s.kind === "PREAMBLE" ? "—" : s.number}</span>
                    <span>{s.title || (s.kind === "PREAMBLE" ? "Preamble" : "")}</span>
                  </Link>
                ))}
              </div>
            ))}
          </div>
        </aside>
        <div className="lx-grid">
          <form className="lx-search" action={`/library/acts/${encodeURIComponent(id)}`} style={{ margin: 0 }}>
            <input className="lx-input grow" name="q" defaultValue={sp.q || ""} placeholder={`Search inside ${act.short_code || "this Act"}…`} />
            <button className="lx-btn">Search</button>
          </form>
          {hits && (
            <Card title={`Results for “${sp.q}”`} count={hits.length}>
              {!hits.length ? <Empty>No section of this Act contains those words.</Empty> : (
                <ul className="lx-list">
                  {hits.map((h) => (
                    <li key={h.section_id}>
                      <Link className="lx-row" href={hrefFor.section(h.section_id)}>
                        <span className="lx-num">{isCoi ? "Art." : "s."} {h.number}</span>
                        <span><div className="lx-row-title">{h.title}</div><div className="lx-row-sub"><Marked text={h.snippet} /></div></span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )}
          <div className="lx-grid c3">
            <div className="lx-card lx-stat"><div className="n">{n(secs?.length)}</div><div className="l">{isCoi ? "Articles" : "Sections"}</div></div>
            <div className="lx-card lx-stat"><div className="n">{n(groups.filter((g) => g.ch).length)}</div><div className="l">{isCoi ? "Parts" : "Chapters"}</div></div>
            <div className="lx-card lx-stat"><div className="n">{n(events)}</div><div className="l">Recorded amendments</div></div>
          </div>
          {!secs?.length && <Empty>Section text for this Act is not in the database yet.</Empty>}
          <Card title="Browse">
            <p className="lx-muted" style={{ margin: 0 }}>Pick a {isCoi ? "Article" : "section"} from the contents to read its text with amendments, the judgments that apply it, offence elements, dictionary terms and the drafting clauses that cite it.</p>
          </Card>
        </div>
      </div>
    </>
  );
}
