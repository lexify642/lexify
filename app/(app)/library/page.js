import Link from "next/link";
import { Sparkles, PenLine, BookOpenText, Gavel, BookA, ShieldAlert, FileStack, Puzzle, Scale, UserRoundSearch, Landmark } from "lucide-react";
import { db } from "@/lib/library/db";
import { n } from "@/lib/library/links";
import HeroSearch from "@/components/library/HeroSearch";

export const metadata = { title: "Research · LEXIFYI" };

const MODULES = [
  { href: "/intelligence", icon: Sparkles, t: "Case Intelligence", d: "Enter the facts — get the offences or remedies, ingredients, evidence, defences, procedure and comparable judgments." },
  { href: "/drafting", icon: PenLine, t: "Drafting Engine", d: "76 guided drafts in English, Hindi, Marathi and Gujarati with a live court-ready preview and legal checks." },
  { href: "/library/acts", icon: BookOpenText, t: "Bare Acts", d: "Central Acts, all Maharashtra Acts and the Constitution — section text, amendments and as-enacted text." },
  { href: "/library/offences", icon: ShieldAlert, t: "Element Library", d: "Ingredients to prove, evidence, defences, presumptions, punishment and classification for each offence." },
  { href: "/library/dictionary", icon: BookA, t: "Law Dictionary", d: "Legal words, Latin maxims and judicial doctrines with Hindi, Marathi and Gujarati equivalents." },
  { href: "/library/judges", icon: UserRoundSearch, t: "Judge analytics", d: "Benches, authored judgments and outcome patterns of every Supreme Court judge." },
  { href: "/legal-drafts", icon: FileStack, t: "Template Bank", d: "Ready drafts in English, Hindi, Marathi and Gujarati — open any template straight in the Drafting Engine." },
  { href: "/title-search", icon: Landmark, t: "Title Search", d: "Guided search on official portals, OCR of Index-II and 7/12, chain of title, issues and the title report." },
  { href: "/library/clauses", icon: Puzzle, t: "Clause Bank", d: "Search clauses by language, category and risk; see every template that uses a clause." },
  { href: "/library/fees", icon: Scale, t: "Court fee & limitation", d: "Maharashtra court-fee slabs with a calculator, and limitation periods with their starting point." },
];

export default async function LibraryHome() {
  const sb = await db();
  const { data: meta } = await sb.from("lx_meta").select("value").eq("key", "counts").maybeSingle();
  const c = meta?.value || {};

  const stats = [
    { icon: Landmark, n: c.lx_acts, l: "Acts & Constitution" },
    { icon: BookOpenText, n: c.lx_sections, l: "Sections & Articles" },
    { icon: Gavel, n: c.lx_judgments, l: "SC judgments" },
    { icon: BookA, n: c.lx_terms, l: "Dictionary entries" },
    { icon: FileStack, n: c.lx_templates, l: "Templates" },
    { icon: Puzzle, n: c.lx_clauses, l: "Clauses (4 languages)" },
  ];

  return (
    <>
      <div className="lx-hero">
        <div className="lx-eyebrow" style={{ color: "#a5b4fc" }}>Lexifyi Research</div>
        <h1>Indian law, connected.</h1>
        <p>Every section links to the old-law equivalent, the offence elements, dictionary terms and the clauses that rely on it.</p>
        <HeroSearch />
        <div className="lx-hero-ex">
          Try:
          {["BNSS 482", "Article 21", "138 NI Act", "302 IPC", "res judicata", "anticipatory bail"].map((x) => (
            <Link key={x} href={`/library/search?q=${encodeURIComponent(x)}`}>{x}</Link>
          ))}
        </div>
      </div>

      <div className="lx-grid c6" style={{ marginBottom: 22 }}>
        {stats.map((s) => (
          <div key={s.l} className="lx-card lx-stat">
            <div className="ic"><s.icon size={17} /></div>
            <div className="n">{s.n ? n(s.n) : "—"}</div>
            <div className="l">{s.l}</div>
          </div>
        ))}
      </div>

      <div className="lx-grid c3" style={{ marginBottom: 22 }}>
        {MODULES.map((m) => (
          <Link key={m.href} href={m.href} className="lx-card lx-module">
            <span className="ic"><m.icon size={19} /></span>
            <span><b>{m.t}</b><span>{m.d}</span></span>
          </Link>
        ))}
      </div>

    </>
  );
}
