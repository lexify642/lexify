import { sectionChunks, sectionUrls } from "@/lib/public/sitemapChunks";

// /bare-acts-sections/sitemap/<n>.xml: one URL for every section of every Act.
export const revalidate = 86400;

export async function generateSitemaps() {
  const chunks = await sectionChunks();
  return chunks.map((_, id) => ({ id }));
}

export default async function sitemap(props) {
  const id = Number(await props.id) || 0;
  return sectionUrls(id);
}
