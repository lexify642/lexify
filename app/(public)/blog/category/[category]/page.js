import Link from "next/link";
import { notFound } from "next/navigation";
import { getPosts } from "@/lib/public/blog";
import { BLOG_CATEGORIES, abs } from "@/lib/public/site";
import { Breadcrumbs, PostCard } from "@/components/public/PublicUi";

export const revalidate = 3600;
export const dynamicParams = false;
export function generateStaticParams() {
  return Object.keys(BLOG_CATEGORIES).map((category) => ({ category }));
}

export async function generateMetadata({ params }) {
  const { category } = await params;
  const c = BLOG_CATEGORIES[category];
  if (!c) return {};
  return { title: c.label, description: c.blurb, alternates: { canonical: abs(`/blog/category/${category}`) } };
}

export default async function BlogCategory({ params }) {
  const { category } = await params;
  const c = BLOG_CATEGORIES[category];
  if (!c) notFound();
  const posts = await getPosts({ category });
  return (
    <>
      <Breadcrumbs items={[{ label: "Blog", href: "/blog" }, { label: c.label }]} />
      <div className="pb-hero">
        <h1>{c.label}</h1>
        <p>{c.blurb}</p>
        <div className="pb-pills">
          <Link href="/blog">All</Link>
          {Object.entries(BLOG_CATEGORIES).map(([k, x]) => <Link key={k} href={`/blog/category/${k}`} className={k === category ? "on" : ""}>{x.label}</Link>)}
        </div>
      </div>
      {!posts.length ? <p>New articles are on the way.</p> : <div className="pb-grid">{posts.map((p) => <PostCard key={p.slug} p={p} />)}</div>}
    </>
  );
}
