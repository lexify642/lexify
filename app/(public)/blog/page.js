import Link from "next/link";
import { getPosts } from "@/lib/public/blog";
import { BLOG_CATEGORIES, abs } from "@/lib/public/site";
import { Breadcrumbs, PostCard } from "@/components/public/PublicUi";

export const revalidate = 3600;

export const metadata = {
  title: "Legal Blog: Draft Formats, Bare Acts Explained and Law Q&A",
  description: "Legal draft formats with step-by-step guides (bail application, legal notice, affidavit, agreements), sections of BNS, BNSS, IPC and CrPC explained, and answers to common legal questions in India.",
  alternates: { canonical: abs("/blog") },
};

export default async function BlogHome() {
  const posts = await getPosts();
  return (
    <>
      <Breadcrumbs items={[{ label: "Blog" }]} />
      <div className="pb-hero">
        <div className="pb-eyebrow">LEXIFYI Blog</div>
        <h1>Legal drafts, bare acts and law, explained</h1>
        <p>Formats you can use today, sections of Indian law in plain English, and answers to the legal questions people ask most.</p>
        <div className="pb-pills">
          <Link href="/blog" className="on">All</Link>
          {Object.entries(BLOG_CATEGORIES).map(([k, c]) => <Link key={k} href={`/blog/category/${k}`}>{c.label}</Link>)}
        </div>
      </div>
      {!posts.length ? <p>New articles are on the way.</p> : <div className="pb-grid">{posts.map((p) => <PostCard key={p.slug} p={p} />)}</div>}
    </>
  );
}
