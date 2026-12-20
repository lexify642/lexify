import Link from "next/link";
import { db, pageOf, likeSafe } from "@/lib/library/db";
import { Crumbs, Head, Pager, Empty, withParams } from "@/components/library/ui";
import { n } from "@/lib/library/links";

export const metadata = { title: "Bare Acts · Legal Research · LEXIFYI" };

const JUR = [["", "All"], ["central", "Central"], ["maharashtra", "Maharashtra"], ["constitution", "Constitution"]];
const STATUS = [["", "Any status"], ["in_force", "In force"], ["repealed", "Repealed"]];

export default async function ActsPage({ searchParams }) {
  const sp = await searchParams;
  const { page, per, from, to } = pageOf(sp, 40);
  const q = likeSafe(sp.q);
  const sort = sp.sort || "year";
  const sb = await db();
  let query = sb.from("lx_acts").select("act_id,title,year,act_no,jurisdiction,status,status_note,short_code,section_count", { count: "exact" });
  if (q) query = query.or(`title.ilike.%${q}%,short_code.ilike.${q},act_no.ilike.%${q}%`);
  if (sp.j) query = query.eq("jurisdiction", sp.j);
  if (sp.status) query = query.eq("status", sp.status);
  if (sp.from) query = query.gte("year", Number(sp.from));
  if (sp.to) query = query.lte("year", Number(sp.to));
  query = sort === "title" ? query.order("title") : query.order("year", { ascending: false }).order("title");
  const { data: acts, count } = await query.range(from, to);
  const params = { q: sp.q, j: sp.j, status: sp.status, from: sp.from, to: sp.to, sort: sp.sort };

  return (
    <>
      <Crumbs items={[{ label: "Legal Research", href: "/library" }, { label: "Bare Acts" }]} />
      <Head eyebrow="Statutes" title="Bare Acts" sub="Central Acts, Maharashtra State Acts and the Constitution of India, section by section, with amendment history." />
      <form className="lx-search" action="/library/acts">
        <input className="lx-input grow" name="q" defaultValue={sp.q || ""} placeholder="Act title, short name (BNS, CPC, MLRC) or Act number" />
        <select className="lx-select" name="j" defaultValue={sp.j || ""}>{JUR.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        <select className="lx-select" name="status" defaultValue={sp.status || ""}>{STATUS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        <input className="lx-input" style={{ width: 92 }} name="from" defaultValue={sp.from || ""} placeholder="From yr" inputMode="numeric" />
        <input className="lx-input" style={{ width: 92 }} name="to" defaultValue={sp.to || ""} placeholder="To yr" inputMode="numeric" />
        <select className="lx-select" name="sort" defaultValue={sort}><option value="year">Newest first</option><option value="title">A → Z</option></select>
        <button className="lx-btn">Search</button>
      </form>
      <div className="lx-chips" style={{ marginBottom: 14 }}>
        {["BNS", "BNSS", "BSA", "CPC", "NI Act", "Contract Act", "TP Act", "Limitation Act", "MLRC", "COI"].map((c) => (
          <Link key={c} className="lx-chip" href={withParams("/library/acts", {}, { q: c })}>{c}</Link>
        ))}
      </div>
      <section className="lx-card">
        {!acts?.length ? <Empty>No Acts match these filters.</Empty> : (
          <table className="lx-table">
            <thead><tr><th>Act</th><th style={{ width: 90 }}>Year</th><th style={{ width: 130 }}>Jurisdiction</th><th style={{ width: 110 }}>Sections</th><th style={{ width: 110 }}>Status</th></tr></thead>
            <tbody>
              {acts.map((a) => (
                <tr key={a.act_id}>
                  <td>
                    <Link href={`/library/acts/${encodeURIComponent(a.act_id)}`} className="lx-row-title">{a.title}</Link>
                    <div className="lx-row-sub">{[a.short_code, a.act_no].filter(Boolean).join(" · ")}</div>
                  </td>
                  <td>{a.year}</td>
                  <td style={{ textTransform: "capitalize" }}>{a.jurisdiction}</td>
                  <td>{n(a.section_count)}</td>
                  <td>{a.status === "repealed" ? <span className="lx-badge red" title={a.status_note || ""}>Repealed</span> : <span className="lx-badge green">In force</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
      <Pager base="/library/acts" params={params} page={page} per={per} total={count} />
    </>
  );
}
