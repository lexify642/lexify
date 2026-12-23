import "server-only";
import { asyncBufferFromUrl, parquetMetadataAsync, parquetReadObjects } from "hyparquet";
import { courtByCode } from "./courts.js";
import { hcPdfPath, parseQuery, pdfFileName, scoreRow } from "./match.js";

// High Court judgments are read live from the open "Indian High Court Judgments"
// dataset on AWS (about 19 million, refreshed daily, CC-BY-4.0), one court-year
// at a time. Nothing is copied into our database.
export const HC_BUCKET = "https://indian-high-court-judgments.s3.ap-south-1.amazonaws.com/";
const COLUMNS = ["title", "description", "judge", "pdf_link", "cnr", "decision_date", "disposal_nature", "order_type"];
const KEEP = 400; // best matches kept per search
const TIMEOUT = 50_000;

const cache = new Map(); // finished searches, so paging does not read the files again
function remember(key, value) {
  cache.set(key, value);
  if (cache.size > 30) cache.delete(cache.keys().next().value);
  return value;
}

async function listFiles(court, year, signal) {
  const r = await fetch(`${HC_BUCKET}?list-type=2&prefix=metadata/parquet/year=${year}/court=${court}/`, { signal, cache: "no-store" });
  if (!r.ok) throw new Error(`High Court index ${r.status}`);
  return [...(await r.text()).matchAll(/<Key>([^<]+\.parquet)<\/Key>/g)].map((m) => m[1]);
}

async function readFile(key, signal, visit) {
  const file = await asyncBufferFromUrl({ url: HC_BUCKET + key, requestInit: { signal, cache: "no-store" } });
  const metadata = await parquetMetadataAsync(file);
  const has = new Set(metadata.schema.map((s) => s.name));
  const rows = await parquetReadObjects({ file, metadata, columns: COLUMNS.filter((c) => has.has(c)) });
  for (const row of rows) visit(row);
}

/**
 * Search one High Court for one year.
 * Looks at the case title (number and parties), the judges and the opening lines
 * of each judgment. The dataset has no full text to search.
 */
export async function searchHighCourt({ court, year, q = "", judge = "", page = 1, per = 20 }) {
  const c = courtByCode(court);
  if (!c || !/^(19|20)\d{2}$/.test(String(year))) throw new Error("Unknown court or year");
  const key = JSON.stringify([court, year, q.trim().toLowerCase(), judge.trim().toLowerCase()]);
  let found = cache.get(key);
  if (!found) {
    const signal = AbortSignal.timeout(TIMEOUT);
    const query = parseQuery(q);
    const files = await listFiles(court, year, signal);
    let scanned = 0, total = 0, rows = [], partTotal = 0, part = []; // part: only some of the words
    const seen = new Set();
    // Website records first: they carry the opening lines. The "mobile" files repeat many
    // of them and also hold interim orders, so only their judgments are used.
    const passes = [files.filter((f) => !f.includes("-mobile")), files.filter((f) => f.includes("-mobile"))];
    for (const group of passes) {
      const queue = [...group];
      await Promise.all(Array.from({ length: 3 }, async () => {
        for (let f = queue.shift(); f; f = queue.shift()) {
          const mobile = f.includes("-mobile");
          const bench = f.match(/bench=([^/]+)/)?.[1];
          await readFile(f, signal, (row) => {
            if (mobile && !/judg/i.test(row.order_type || "")) return;
            const file = pdfFileName(row.pdf_link);
            const day = row.decision_date instanceof Date && !isNaN(row.decision_date) ? row.decision_date.toISOString().slice(0, 10) : null;
            const id = `${row.cnr}|${day}`;
            if (mobile && seen.has(id)) return;
            seen.add(id);
            scanned++;
            const { all, score } = scoreRow(row, query, judge);
            if (!score || (!all && total)) return;
            if (all) total++; else partTotal++;
            (all ? rows : part).push({
              score, date: day, title: row.title || row.cnr, judge: row.judge || "", opening: row.description || "",
              disposal: row.disposal_nature || "", cnr: row.cnr || "", bench, file: hcPdfPath({ year, court, bench, file }) ? file : null,
            });
            if (rows.length > KEEP * 4) rows = best(rows);
            if (part.length > KEEP * 4) part = best(part);
          });
        }
      }));
    }
    found = remember(key, { rows: best(total ? rows : part), total: total || partTotal, partial: !total && partTotal > 0, scanned, terms: query.all });
  }
  return { ...found, rows: found.rows.slice((page - 1) * per, page * per), shown: found.rows.length, court: c };
}

function best(rows) {
  return rows.sort((a, b) => b.score - a.score || (b.date || "").localeCompare(a.date || "")).slice(0, KEEP);
}
