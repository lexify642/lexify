import Link from "next/link";
import { db, likeSafe } from "@/lib/library/db";
import { Crumbs, Head, Empty, withParams } from "@/components/library/ui";
import FeeCalculator from "@/components/library/FeeCalculator";

export const metadata = { title: "Court fee & limitation · LEXIFYI" };

export default async function FeesPage({ searchParams }) {
  const sp = await searchParams;
  const tab = sp.tab === "limitation" ? "limitation" : "fee";
  const sb = await db();
  const { data: tables } = await sb.from("lx_fee_bands").select("jurisdiction,fee_table,legal_basis").eq("band_no", 1).order("jurisdiction").limit(500);
  let lim = null;
  if (tab === "limitation") {
    const q = likeSafe(sp.q);
    let query = sb.from("lx_limitation").select("*");
    if (q) query = query.or(`proceeding.ilike.%${q}%,provision.ilike.%${q}%,category.ilike.%${q}%`);
    if (sp.cat) query = query.eq("category", sp.cat);
    lim = (await query.order("category").order("lim_id").limit(400)).data;
  }
  const cats = ["Limitation Act – Contracts", "Limitation Act – Tort", "Limitation Act – Immovable property", "Limitation Act – Appeals", "Limitation Act – Applications in specified cases", "Civil Suits", "Criminal", "Family", "Consumer", "Rent control", "Land revenue", "Tax", "Arbitration"];

  return (
    <>
      <Crumbs items={[{ label: "Legal Research", href: "/library" }, { label: "Court fee & limitation" }]} />
      <Head eyebrow="Calculators" title="Court fee & limitation" sub="Ad-valorem court fee by State and forum, linked to the matter and client, and limitation periods with the event from which time runs." />
      <div className="lx-tabs">
        <Link className={`lx-tab${tab === "fee" ? " on" : ""}`} href="/library/fees">Court fee calculator</Link>
        <Link className={`lx-tab${tab === "limitation" ? " on" : ""}`} href="/library/fees?tab=limitation">Limitation periods</Link>
      </div>
      {tab === "fee" ? <FeeCalculator tables={tables || []} caseNo={sp.case || ""} /> : (
        <>
          <form className="lx-search" action="/library/fees">
            <input type="hidden" name="tab" value="limitation" />
            <input className="lx-input grow" name="q" defaultValue={sp.q || ""} placeholder="Suit / appeal / application — e.g. specific performance, money lent, appeal from decree" />
            <button className="lx-btn">Search</button>
          </form>
          <div className="lx-chips" style={{ marginBottom: 14 }}>
            {cats.map((c) => <Link key={c} className={`lx-chip${sp.cat === c ? " on" : ""}`} href={withParams("/library/fees", { tab: "limitation" }, { cat: c })}>{c.replace("Limitation Act – ", "")}</Link>)}
          </div>
          <section className="lx-card">
            {!lim?.length ? <Empty>No entries.</Empty> : (
              <table className="lx-table">
                <thead><tr><th>Proceeding</th><th style={{ width: 110 }}>Period</th><th style={{ width: "28%" }}>Time runs from</th><th style={{ width: 170 }}>Provision</th></tr></thead>
                <tbody>{lim.map((l) => (
                  <tr key={l.lim_id}>
                    <td><div className="lx-row-title" style={{ fontWeight: 500 }}>{l.proceeding}</div><div className="lx-row-sub">{l.category}{l.state_ut && l.state_ut !== "All States/UTs" ? ` · ${l.state_ut}` : ""}{l.condonation ? ` · Delay condonable: ${l.condonation}` : ""}</div></td>
                    <td><b>{l.period_text}</b></td>
                    <td style={{ fontSize: 13 }}>{l.time_begins_from}</td>
                    <td style={{ fontSize: 12.5 }}>{l.provision}{l.status && <div><span className="lx-badge amber" style={{ marginTop: 4 }}>{l.status.slice(0, 40)}</span></div>}</td>
                  </tr>
                ))}</tbody>
              </table>
            )}
          </section>
        </>
      )}
    </>
  );
}
