import Link from "next/link";
import { db, pageOf, likeSafe } from "@/lib/library/db";
import { Crumbs, Head, Pager, Empty } from "@/components/library/ui";
import { hrefFor, n } from "@/lib/library/links";

export const metadata = { title: "Judges · LEXIFYI" };

export default async function JudgesPage({ searchParams }) {
  const sp = await searchParams;
  const { page, per, from, to } = pageOf(sp, 40);
  const q = likeSafe(sp.q);
  const sb = await db();
  let query = sb.from("lx_judges").select("*", { count: "exact" });
  if (q) query = query.ilike("name", `%${q}%`);
  query = sp.sort === "recent" ? query.order("last_year", { ascending: false }) : query.order("judgments", { ascending: false });
  const { data, count } = await query.range(from, to);
  return (
    <>
      <Crumbs items={[{ label: "Legal Research", href: "/library" }, { label: "Judges" }]} />
      <Head eyebrow="Analytics" title="Supreme Court judges" sub="Every judge in the judgment database, with the number of judgments they sat on and authored, and their outcome patterns by subject." />
      <form className="lx-search" action="/library/judges">
        <input className="lx-input grow" name="q" defaultValue={sp.q || ""} placeholder="Judge name" />
        <select className="lx-select" name="sort" defaultValue={sp.sort || ""}><option value="">Most judgments</option><option value="recent">Most recent</option></select>
        <button className="lx-btn">Search</button>
      </form>
      <section className="lx-card">
        {!data?.length ? <Empty>No judges found.</Empty> : (
          <table className="lx-table">
            <thead><tr><th>Judge</th><th>Judgments</th><th>Authored</th><th>Years on record</th></tr></thead>
            <tbody>{data.map((j) => (
              <tr key={j.judge_id}>
                <td><Link className="lx-row-title" href={hrefFor.judge(j.judge_id)}>{j.name}</Link></td>
                <td>{n(j.judgments)}</td><td>{n(j.authored)}</td><td>{j.first_year}–{j.last_year}</td>
              </tr>
            ))}</tbody>
          </table>
        )}
      </section>
      <Pager base="/library/judges" params={{ q: sp.q, sort: sp.sort }} page={page} per={per} total={count} />
    </>
  );
}
