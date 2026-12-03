import Link from "next/link";
import { db, likeSafe } from "@/lib/library/db";
import { Crumbs, Head, Empty, withParams } from "@/components/library/ui";
import { hrefFor } from "@/lib/library/links";

export const metadata = { title: "IPC → BNS converter · LEXIFYI" };
const PAIRS = [["IPC", "BNS", "Indian Penal Code → Bharatiya Nyaya Sanhita"], ["CRPC", "BNSS", "CrPC → Bharatiya Nagarik Suraksha Sanhita"], ["IEA", "BSA", "Evidence Act → Bharatiya Sakshya Adhiniyam"]];

export default async function ConverterPage({ searchParams }) {
  const sp = await searchParams;
  const pair = PAIRS.find((p) => p[0] === sp.from || p[1] === sp.from) || PAIRS[0];
  const dir = sp.dir === "new" ? "new" : "old";
  const q = likeSafe(sp.q);
  const sb = await db();
  let query = sb.from("lx_correspondence").select("*").eq("old_act", pair[0]);
  if (q) {
    query = /^\d/.test(q)
      ? query.ilike(dir === "old" ? "old_section" : "new_section", `${q}%`)
      : query.or(`subject.ilike.%${q}%,note.ilike.%${q}%`);
  }
  const { data } = await query.order("id").limit(q ? 100 : 600);

  return (
    <>
      <Crumbs items={[{ label: "Research", href: "/library" }, { label: "Old ↔ new criminal laws" }]} />
      <Head eyebrow="Criminal law reform · in force from 1 July 2024" title="Old ↔ new criminal law converter"
        sub="Official correspondence between IPC/CrPC/Evidence Act and BNS/BNSS/BSA. Search by old or new section number, or by subject. Every number opens the full text." />
      <div className="lx-tabs">
        {PAIRS.map((p) => <Link key={p[0]} className={`lx-tab${p[0] === pair[0] ? " on" : ""}`} href={withParams("/library/converter", { dir }, { from: p[0] })}>{p[2]}</Link>)}
      </div>
      <form className="lx-search" action="/library/converter">
        <input type="hidden" name="from" value={pair[0]} />
        <select className="lx-select" name="dir" defaultValue={dir}><option value="old">I have the old section ({pair[0]})</option><option value="new">I have the new section ({pair[1]})</option></select>
        <input className="lx-input grow" name="q" defaultValue={sp.q || ""} placeholder={`Section number (e.g. ${pair[0] === "IPC" ? "420" : pair[0] === "CRPC" ? "438" : "65B"}) or subject (e.g. cheating)`} />
        <button className="lx-btn">Convert</button>
      </form>
      <section className="lx-card">
        {!data?.length ? <Empty>No match. Check the section number or try a subject word.</Empty> : (
          <table className="lx-table">
            <thead><tr><th style={{ width: 120 }}>{pair[0] === "CRPC" ? "CrPC" : pair[0]}</th><th style={{ width: 120 }}>{pair[1]}</th><th>Subject</th><th style={{ width: "34%" }}>Note</th></tr></thead>
            <tbody>{data.map((c) => (
              <tr key={c.id}>
                <td className="lx-mono">{c.old_section_id ? <Link style={{ color: "#64748b" }} href={hrefFor.section(c.old_section_id)}>s. {c.old_section}</Link> : c.old_section ? `s. ${c.old_section}` : "—"}</td>
                <td className="lx-mono">{c.new_section_id ? <Link style={{ color: "#3b5bdb", fontWeight: 600 }} href={hrefFor.section(c.new_section_id)}>s. {c.new_section}</Link> : c.new_section ? `s. ${c.new_section}` : <span className="lx-badge red">Omitted</span>}</td>
                <td>{c.subject}</td>
                <td style={{ fontSize: 12.5, color: "#475569" }}>{c.note}</td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </section>
    </>
  );
}
