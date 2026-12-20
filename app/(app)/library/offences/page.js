import Link from "next/link";
import { db, pageOf, likeSafe } from "@/lib/library/db";
import { Crumbs, Head, Pager, Empty, withParams } from "@/components/library/ui";
import { hrefFor } from "@/lib/library/links";

export const metadata = { title: "Offences & Elements · Legal Research · LEXIFYI" };
const ACTS = ["BNS", "BNSS", "BSA", "POCSO", "NDPS", "SCST", "PWDVA", "DPA", "NIA", "CPC", "HMA", "TPA", "ICA", "MLRC"];

export default async function OffencesPage({ searchParams }) {
  const sp = await searchParams;
  const { page, per, from, to } = pageOf(sp, 40);
  const q = likeSafe(sp.q);
  const sb = await db();
  let query = sb.from("lx_offences").select("element_id,act,section,section_id,offence,punishment,cognizable,bailable,triable_by,old_equivalent", { count: "exact" });
  if (sp.act) query = query.eq("act", sp.act);
  if (q) query = query.or(`offence.ilike.%${q}%,section.ilike.${q}%,old_equivalent.ilike.%${q}%`);
  if (sp.c) query = query.ilike("cognizable", `${sp.c}%`);
  if (sp.b) query = query.ilike("bailable", `${sp.b}%`);
  const { data, count } = await query.order("act").order("element_id").range(from, to);
  const params = { q: sp.q, act: sp.act, c: sp.c, b: sp.b };

  return (
    <>
      <Crumbs items={[{ label: "Legal Research", href: "/library" }, { label: "Offences & Elements" }]} />
      <Head eyebrow="Trial preparation" title="Offences & Elements" sub="For each offence and cause of action: the ingredients the prosecution or plaintiff must prove, the evidence that proves them, available defences, statutory presumptions, punishment and classification." />
      <form className="lx-search" action="/library/offences">
        <input className="lx-input grow" name="q" defaultValue={sp.q || ""} placeholder="Offence (cheating, theft, dowry death…), section number or old IPC section" />
        <select className="lx-select" name="c" defaultValue={sp.c || ""}><option value="">Cognizable?</option><option value="Cognizable">Cognizable</option><option value="Non">Non-cognizable</option></select>
        <select className="lx-select" name="b" defaultValue={sp.b || ""}><option value="">Bailable?</option><option value="Bailable">Bailable</option><option value="Non">Non-bailable</option></select>
        {sp.act && <input type="hidden" name="act" value={sp.act} />}
        <button className="lx-btn">Search</button>
      </form>
      <div className="lx-chips" style={{ marginBottom: 14 }}>
        <Link className={`lx-chip${!sp.act ? " on" : ""}`} href={withParams("/library/offences", { q: sp.q })}>All Acts</Link>
        {ACTS.map((a) => <Link key={a} className={`lx-chip${sp.act === a ? " on" : ""}`} href={withParams("/library/offences", { q: sp.q }, { act: a })}>{a}</Link>)}
      </div>
      <section className="lx-card">
        {!data?.length ? <Empty>No entries match.</Empty> : (
          <table className="lx-table">
            <thead><tr><th style={{ width: 110 }}>Provision</th><th>Offence / cause of action</th><th style={{ width: 230 }}>Classification</th><th style={{ width: 140 }}>Old law</th></tr></thead>
            <tbody>{data.map((o) => (
              <tr key={o.element_id}>
                <td className="lx-mono" style={{ color: "#3b5bdb" }}>{o.act} {o.section}</td>
                <td><Link className="lx-row-title" href={hrefFor.offence(o.element_id)}>{o.offence}</Link>{o.punishment && <div className="lx-row-sub">{o.punishment.slice(0, 160)}</div>}</td>
                <td style={{ fontSize: 12.5 }}>{[o.cognizable, o.bailable, o.triable_by].filter(Boolean).join(" · ")}</td>
                <td style={{ fontSize: 12.5 }}>{o.old_equivalent}</td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </section>
      <Pager base="/library/offences" params={params} page={page} per={per} total={count} />
    </>
  );
}
