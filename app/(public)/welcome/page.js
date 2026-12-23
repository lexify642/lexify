import Link from "next/link";
import { getActs, actPath, actShort } from "@/lib/public/acts";
import { getPosts } from "@/lib/public/blog";
import { abs, BLOG_CATEGORIES, SITE_NAME } from "@/lib/public/site";
import { PostCard } from "@/components/public/PublicUi";

// Public home page. middleware.js shows it at "/" to visitors who are not
// signed in (and to search engines); signed-in staff get the dashboard there.
export const revalidate = 3600;

export const metadata = {
  title: { absolute: `${SITE_NAME}: Bare Acts, Legal Draft Formats and Law Explained` },
  alternates: { canonical: abs("/") },
};

const POPULAR = ["BNS", "BNSS", "BSA", "IPC", "CrPC", "CPC", "COI", "NI Act", "Contract Act", "HMA", "POCSO", "DV Act"];

export default async function Welcome() {
  const [acts, drafts, latest] = await Promise.all([getActs(), getPosts({ category: "drafting", limit: 6 }), getPosts({ limit: 6 })]);
  const popular = POPULAR.map((c) => acts.find((a) => (a.short_code || "").toLowerCase() === c.toLowerCase() && a.status !== "repealed") || acts.find((a) => (a.short_code || "").toLowerCase() === c.toLowerCase())).filter(Boolean);
  return (
    <>
      <div className="pb-hero">
        <div className="pb-eyebrow">For advocates, law students and everyone else</div>
        <h1>Indian law, drafts and bare acts, made simple</h1>
        <p>Every section of BNS, BNSS, BSA, IPC, CrPC, CPC and the Constitution with punishment, bail and old-law equivalents, plus legal draft formats with step-by-step guides.</p>
        <div className="pb-pills">
          <Link href="/bare-acts" className="on">Browse bare acts</Link>
          {Object.entries(BLOG_CATEGORIES).map(([k, c]) => <Link key={k} href={`/blog/category/${k}`}>{c.label}</Link>)}
        </div>
      </div>
      {popular.length > 0 && (
        <>
          <h2 className="pb-h2">Most-read bare acts</h2>
          <div className="pb-grid">
            {popular.map((a) => (
              <Link key={a.act_id} href={actPath(a)} className="pb-card">
                <span className="pb-tag">{actShort(a)}</span>
                <h3>{a.title}</h3>
                {a.section_count ? <span className="pb-meta">{a.section_count} sections</span> : null}
              </Link>
            ))}
          </div>
        </>
      )}
      {drafts.length > 0 && (
        <>
          <h2 className="pb-h2">Legal draft formats</h2>
          <div className="pb-grid">{drafts.map((p) => <PostCard key={p.slug} p={p} />)}</div>
        </>
      )}
      {latest.length > 0 && (
        <>
          <h2 className="pb-h2">Latest articles</h2>
          <div className="pb-grid">{latest.map((p) => <PostCard key={p.slug} p={p} />)}</div>
        </>
      )}
    </>
  );
}
