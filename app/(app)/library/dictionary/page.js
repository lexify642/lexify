import Link from "next/link";
import { db, pageOf, likeSafe } from "@/lib/library/db";
import { Crumbs, Head, Pager, Empty, withParams } from "@/components/library/ui";
import { hrefFor } from "@/lib/library/links";

export const metadata = { title: "Law Dictionary · LEXIFYI" };
const KINDS = [["", "All"], ["word", "Legal words"], ["maxim", "Maxims & phrases"], ["concept", "Doctrines"]];
const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");

export default async function DictionaryPage({ searchParams }) {
  const sp = await searchParams;
  const { page, per, from, to } = pageOf(sp, 30);
  const q = likeSafe(sp.q);
  const sb = await db();
  let query = sb.from("lx_terms").select("term_id,kind,term,meaning,explanation,hindi,marathi,gujarati", { count: "exact" });
  if (sp.kind) query = query.eq("kind", sp.kind);
  if (q) query = query.or(`term.ilike.%${q}%,hindi.ilike.%${q}%,marathi.ilike.%${q}%,gujarati.ilike.%${q}%`);
  else if (sp.letter) query = query.ilike("term", `${sp.letter}%`);
  const { data, count } = await query.order("term").range(from, to);
  const params = { q: sp.q, kind: sp.kind, letter: sp.letter };

  return (
    <>
      <Crumbs items={[{ label: "Legal Research", href: "/library" }, { label: "Law Dictionary" }]} />
      <Head eyebrow="Reference" title="Law Dictionary" sub="Legal words, Latin maxims and doctrines from Supreme Court judgments — meaning, a plain explanation, an illustration and the Hindi, Marathi and Gujarati equivalents." />
      <form className="lx-search" action="/library/dictionary">
        <input className="lx-input grow" name="q" defaultValue={sp.q || ""} placeholder="Search a term in English, हिंदी, मराठी or ગુજરાતી" />
        <select className="lx-select" name="kind" defaultValue={sp.kind || ""}>{KINDS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        <button className="lx-btn">Search</button>
      </form>
      <div className="lx-chips" style={{ marginBottom: 14 }}>
        {LETTERS.map((l) => <Link key={l} className={`lx-chip${sp.letter === l ? " on" : ""}`} href={withParams("/library/dictionary", { kind: sp.kind }, { letter: l })}>{l}</Link>)}
      </div>
      <section className="lx-card lx-card-pad">
        {!data?.length ? <Empty>No entries found.</Empty> : (
          <ul className="lx-list">
            {data.map((t) => (
              <li key={t.term_id}>
                <Link className="lx-row" href={hrefFor.term(t.term_id)}>
                  <span style={{ minWidth: 0 }}>
                    <div className="lx-row-title">{t.term} {t.kind !== "word" && <span className={`lx-badge ${t.kind === "maxim" ? "violet" : "teal"}`} style={{ marginLeft: 6 }}>{t.kind === "maxim" ? "Maxim" : "Doctrine"}</span>}</div>
                    <div className="lx-row-sub">{(t.meaning || t.explanation || "").slice(0, 220)}</div>
                  </span>
                  <span className="lx-row-meta" style={{ maxWidth: 260 }}>{[t.hindi, t.marathi, t.gujarati].filter(Boolean).join(" · ").slice(0, 80)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
      <Pager base="/library/dictionary" params={params} page={page} per={per} total={count} />
    </>
  );
}
