import "server-only";
import { getActs, withSectionSlugs, sectionPath } from "./acts";
import { publicDb, readAll, abs } from "./site";

// Section pages are split into sitemaps of whole Acts (Google allows 50,000 URLs per file).
const PER_FILE = 40000;

export async function sectionChunks() {
  const acts = await getActs();
  const chunks = [[]];
  let n = 0;
  for (const a of acts) {
    const c = Math.max(1, a.section_count || 50);
    if (n + c > PER_FILE && chunks[chunks.length - 1].length) { chunks.push([]); n = 0; }
    chunks[chunks.length - 1].push(a);
    n += c;
  }
  return chunks;
}

export async function sectionUrls(chunkIndex) {
  const chunk = (await sectionChunks())[chunkIndex] || [];
  const sb = publicDb();
  if (!sb || !chunk.length) return [];
  const out = [];
  for (let i = 0; i < chunk.length; i += 40) {
    const group = chunk.slice(i, i + 40);
    const rows = await readAll(() => sb.from("lx_sections").select("section_id,act_id,seq,kind,number").in("act_id", group.map((a) => a.act_id)).order("act_id").order("seq"));
    for (const act of group) {
      const secs = withSectionSlugs(rows.filter((r) => r.act_id === act.act_id));
      for (const s of secs) out.push({ url: abs(sectionPath(act, s)), changeFrequency: "monthly", priority: act.status === "repealed" ? 0.4 : 0.7 });
    }
  }
  return out;
}
