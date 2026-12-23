import "server-only";
import { likeSafe } from "@/lib/library/db";

export const SC_OUTCOMES = ["Allowed", "Dismissed", "Partly allowed", "Disposed of", "Remanded"];
export const SORTS = [["relevance", "Most relevant"], ["cited", "Most cited"], ["latest", "Latest first"]];
const COLS = "jid,title,citation,neutral_citation,decision_date,year,bench,subject,outcome,times_cited,pdf";

/** Supreme Court search. `limited` is true when migration 0014 has not been run yet. */
export async function searchSupremeCourt(sb, { q, from, to, section, act, outcome, subject, sort = "relevance", lim = 20, off = 0 } = {}) {
  const { data, error } = await sb.rpc("lx_find_judgments", {
    p_q: q || null, p_yr_from: from || null, p_yr_to: to || null, p_section: section || null, p_act: act || null,
    p_outcome: outcome || null, p_subject: subject || null, p_sort: sort, p_lim: lim, p_off: off,
  });
  if (!error) return { rows: data || [], total: Number(data?.[0]?.total || 0), limited: false };
  if (!["PGRST202", "42883"].includes(error.code)) throw new Error(error.message);

  // The function is not installed: search case names and subjects only.
  let query = sb.from("lx_judgments").select(COLS, { count: "exact" });
  for (const w of likeSafe(q).replace(/["-]/g, " ").split(/\s+/).filter((w) => w.length > 1 && w.toLowerCase() !== "or").slice(0, 6)) {
    query = query.or(`title.ilike.%${w}%,subject.ilike.%${w}%`);
  }
  if (section || act) {
    const links = sb.from("lx_judgment_sections").select("jid");
    const { data: linked } = await (section ? links.eq("section_id", section) : links.like("section_id", `${likeSafe(act)}:%`)).limit(300);
    query = query.in("jid", (linked || []).map((x) => x.jid));
  }
  if (from) query = query.gte("year", from);
  if (to) query = query.lte("year", to);
  if (outcome) query = query.eq("outcome", outcome);
  if (subject) query = query.eq("subject", subject);
  if (sort === "latest") query = query.order("decision_date", { ascending: false, nullsFirst: false });
  else query = query.order("times_cited", { ascending: false, nullsFirst: false });
  const r = await query.range(off, off + lim - 1);
  if (r.error) throw new Error(r.error.message);
  return { rows: r.data || [], total: r.count || 0, limited: true };
}
