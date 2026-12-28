// Loads Local Government Directory (LGD) codes into lgd_districts / lgd_subdistricts / lgd_villages
// for the Title Search district → taluka → village drop-downs.
//
// Source: "Local Government Directory (LGD) - Villages" on data.gov.in
//   https://www.data.gov.in/resource/local-government-directory-lgd-villages
// Licence: Government Open Data License - India (GODL). Show this attribution where the names appear:
//   "Local Government Directory, Ministry of Panchayati Raj, data.gov.in (GODL-India)".
//
// Download the CSV (or the "with PIN codes" variant) from data.gov.in, then run:
//   npm run lgd:import -- path/to/villages.csv            (Maharashtra only — the default)
//   npm run lgd:import -- path/to/villages.csv --state all (every state)
//   npm run lgd:import -- path/to/villages.csv --state 29  (one state, by LGD state code)
//
// Requires NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (service role). Safe to re-run:
// rows are upserted by their LGD code. Column headers are matched loosely, so the different
// data.gov.in / LGD portal exports all work.

try {
  process.loadEnvFile();
} catch {
  // no .env.local — fine if the variables are already set
}

import { readFile } from "node:fs/promises";
import { createClient } from "@supabase/supabase-js";

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith("--"));
const stateArg = (() => { const i = args.indexOf("--state"); return i >= 0 ? args[i + 1] : "27"; })();
if (!file) {
  console.error("Usage: npm run lgd:import -- <villages.csv> [--state 27|all]");
  process.exit(1);
}
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY before running this script.");
  process.exit(1);
}
const supabase = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });

// Minimal RFC-4180 CSV parser (quoted fields, commas and newlines inside quotes).
function parseCsv(text) {
  const rows = [];
  let row = [], field = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') q = false;
      else field += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field); field = "";
      if (row.some((x) => x.trim() !== "")) rows.push(row);
      row = [];
    } else field += c;
  }
  if (field || row.length) { row.push(field); if (row.some((x) => x.trim() !== "")) rows.push(row); }
  return rows;
}

const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]/g, "");
function col(header, ...patterns) {
  const h = header.map(norm);
  for (const p of patterns) {
    const i = h.findIndex((x) => p.test(x));
    if (i >= 0) return i;
  }
  return -1;
}

const text = (await readFile(file, "utf8")).replace(/^\uFEFF/, "");
const [header, ...body] = parseCsv(text);
const C = {
  stateCode: col(header, /^statecode$/, /^stcode/, /statelgdcode/),
  stateName: col(header, /^statenameinenglish$/, /^statename$/, /^statenameenglish/),
  districtCode: col(header, /^districtcode$/, /^dtcode/, /districtlgdcode/),
  districtName: col(header, /^districtnameinenglish$/, /^districtname$/, /^districtnameenglish/),
  districtLocal: col(header, /^districtnameinlocal/, /^districtnamelocal/),
  subCode: col(header, /^subdistrictcode$/, /^sdtcode/, /subdistrictlgdcode/, /^tehsilcode/, /^talukacode/),
  subName: col(header, /^subdistrictnameinenglish$/, /^subdistrictname$/, /^subdistrictnameenglish/, /^tehsilname/, /^talukaname/),
  subLocal: col(header, /^subdistrictnameinlocal/, /^subdistrictnamelocal/),
  villageCode: col(header, /^villagecode$/, /^vilcode/, /villagelgdcode/),
  villageName: col(header, /^villagenameinenglish$/, /^villagename$/, /^villagenameenglish/),
  villageLocal: col(header, /^villagenameinlocal/, /^villagenamelocal/),
  census: col(header, /census2011code/, /^census2011/, /censuscode/),
  pincode: col(header, /^pincode/, /^pincodes/, /^pin$/),
};
for (const k of ["stateCode", "districtCode", "districtName", "subCode", "subName", "villageCode", "villageName"]) {
  if (C[k] < 0) {
    console.error(`Could not find the "${k}" column. Headers seen:`, header.join(" | "));
    process.exit(1);
  }
}

const int = (v) => { const n = Number(String(v || "").replace(/[^0-9]/g, "")); return Number.isInteger(n) && n > 0 ? n : null; };
const get = (r, i) => (i >= 0 ? String(r[i] || "").trim() : "");
const districts = new Map(), subs = new Map(), villages = new Map();
for (const r of body) {
  const st = int(get(r, C.stateCode));
  if (stateArg !== "all" && st !== Number(stateArg)) continue;
  const dc = int(get(r, C.districtCode)), sc = int(get(r, C.subCode)), vc = int(get(r, C.villageCode));
  if (!dc || !sc || !vc) continue;
  if (!districts.has(dc)) districts.set(dc, { district_code: dc, district_name: get(r, C.districtName), district_name_local: get(r, C.districtLocal) || null, state_code: st, state_name: get(r, C.stateName) || String(st) });
  if (!subs.has(sc)) subs.set(sc, { subdistrict_code: sc, subdistrict_name: get(r, C.subName), subdistrict_name_local: get(r, C.subLocal) || null, district_code: dc });
  const pin = get(r, C.pincode).match(/\d{6}/)?.[0] || null;
  const prev = villages.get(vc);
  villages.set(vc, { village_code: vc, village_name: get(r, C.villageName), village_name_local: get(r, C.villageLocal) || null, subdistrict_code: sc, district_code: dc, census2011_code: get(r, C.census) || null, pincode: pin || prev?.pincode || null });
}
console.log(`Read ${districts.size} districts, ${subs.size} talukas/tehsils, ${villages.size} villages (state ${stateArg}).`);
if (!villages.size) {
  console.error("No rows matched. Check the --state code (Maharashtra = 27) or use --state all.");
  process.exit(1);
}

async function upsert(table, rows, conflict) {
  const list = [...rows.values()];
  for (let i = 0; i < list.length; i += 1000) {
    const { error } = await supabase.from(table).upsert(list.slice(i, i + 1000), { onConflict: conflict });
    if (error) { console.error(`${table}:`, error.message); process.exit(1); }
    process.stdout.write(`\r${table}: ${Math.min(i + 1000, list.length)}/${list.length}`);
  }
  process.stdout.write("\n");
}
await upsert("lgd_districts", districts, "district_code");
await upsert("lgd_subdistricts", subs, "subdistrict_code");
await upsert("lgd_villages", villages, "village_code");
console.log("Done. Title Search now offers district → taluka → village drop-downs.");
