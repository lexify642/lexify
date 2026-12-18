import Link from "next/link";
import { getActs, actPath, actShort } from "@/lib/public/acts";
import { abs } from "@/lib/public/site";
import { Breadcrumbs, JsonLd } from "@/components/public/PublicUi";

export const revalidate = 86400;

export const metadata = {
  title: "Bare Acts of India: All Central Acts, BNS, BNSS, BSA, IPC, CrPC and the Constitution",
  description: "Read every bare act of India free, section by section: Bharatiya Nyaya Sanhita (BNS), BNSS, BSA, IPC, CrPC, CPC, Indian Contract Act, the Constitution of India and Maharashtra state acts, with old-law equivalents.",
  alternates: { canonical: abs("/bare-acts") },
};

const GROUPS = [
  { key: "central", label: "Central Acts in force", test: (a) => a.jurisdiction === "central" && a.status !== "repealed" },
  { key: "constitution", label: "Constitution of India", test: (a) => a.jurisdiction === "constitution" },
  { key: "maharashtra", label: "Maharashtra State Acts", test: (a) => a.jurisdiction === "maharashtra" && a.status !== "repealed" },
  { key: "repealed", label: "Repealed Acts (for old cases)", test: (a) => a.status === "repealed" },
];

export default async function BareActsHome() {
  const acts = await getActs();
  const groups = GROUPS.map((g) => ({ ...g, acts: acts.filter(g.test) })).filter((g) => g.acts.length);
  return (
    <>
      <Breadcrumbs items={[{ label: "Bare Acts" }]} />
      <div className="pb-hero">
        <div className="pb-eyebrow">Free bare acts</div>
        <h1>Bare Acts of India, section by section</h1>
        <p>{acts.length.toLocaleString("en-IN")} Acts with the full current text of every section, amendment history and the matching section in the old or new law (IPC ↔ BNS, CrPC ↔ BNSS, Evidence Act ↔ BSA).</p>
        <div className="pb-pills">{groups.map((g) => <a key={g.key} href={`#${g.key}`}>{g.label} ({g.acts.length})</a>)}</div>
      </div>
      {groups.map((g) => (
        <section key={g.key} id={g.key}>
          <h2 className="pb-h2">{g.label}</h2>
          <div className="pb-actlist">
            {g.acts.map((a) => (
              <Link key={a.act_id} href={actPath(a)}>
                <b>{a.title}</b>
                <small>{[a.short_code, a.section_count ? `${a.section_count} sections` : null, a.status === "repealed" ? "Repealed" : null].filter(Boolean).join(" · ")}</small>
              </Link>
            ))}
          </div>
        </section>
      ))}
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "CollectionPage",
          name: "Bare Acts of India",
          url: abs("/bare-acts"),
          hasPart: acts.slice(0, 200).map((a) => ({ "@type": "Legislation", name: a.title, alternateName: actShort(a), url: abs(actPath(a)) })),
        }}
      />
    </>
  );
}
