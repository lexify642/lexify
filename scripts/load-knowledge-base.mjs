// Lexifyi – load the legal knowledge base into Supabase.
//
// Run from the lexify-main folder:   node scripts/load-knowledge-base.mjs
// Options:  --skip-backup   --only lx_acts,lx_sections   --no-clear-old
//
// What it does
//   1. Backs up every table in the public schema to  Desktop\LEXIFYI SUPABASE BACKUP <date>\<table>.json
//   2. Empties the OLD reference tables that held wrong / sample data
//      (legal_cases, legal_case_ai_analysis, legal_case_citations, cases, case_analysis, clauses, _prisma_migrations).
//      User logins (auth), profiles and your firm records (matters, clients, tasks, appointments, messages, drafts) are NOT touched.
//   3. Loads data\knowledge-base\*.jsonl.gz into the lx_* tables (replacing what is there), in batches.
//
// Needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local (the key never leaves your computer).

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import zlib from 'node:zlib';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
for (const line of fs.readFileSync(path.join(root, '.env.local'), 'utf8').split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
}
const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!URL_ || !KEY) { console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local'); process.exit(1); }
const db = createClient(URL_, KEY, { auth: { persistSession: false } });

const args = process.argv.slice(2);
const only = (args.find(a => a.startsWith('--only')) || '').split('=')[1]?.split(',');
const DATA = path.join(root, 'data', 'knowledge-base');

// load order matters (sections need acts)
const ORDER = ['lx_acts', 'lx_sections', 'lx_section_events', 'lx_correspondence', 'lx_judges', 'lx_judgments', 'lx_judgment_judges',
  'lx_judgment_sections', 'lx_judgment_citations', 'lx_judge_stats', 'lx_terms', 'lx_term_sections', 'lx_term_judgments',
  'lx_offences', 'lx_ingredients', 'lx_defences', 'lx_presumptions', 'lx_templates', 'lx_clauses', 'lx_clause_sections',
  'lx_fee_bands', 'lx_limitation', 'lx_meta'];
const KEYS = { lx_acts: 'act_id', lx_sections: 'section_id', lx_section_events: 'event_id', lx_judges: 'judge_id', lx_judgments: 'jid',
  lx_terms: 'term_id', lx_offences: 'element_id', lx_templates: 'template_id', lx_clauses: 'clause_id', lx_fee_bands: 'band_id',
  lx_limitation: 'lim_id', lx_meta: 'key', lx_judgment_judges: 'jid', lx_judgment_sections: 'jid', lx_judgment_citations: 'jid',
  lx_term_sections: 'term_id', lx_term_judgments: 'term_id', lx_clause_sections: 'clause_id', lx_correspondence: 'id',
  lx_judge_stats: 'judge_id', lx_ingredients: 'element_id', lx_defences: 'element_id', lx_presumptions: 'element_id' };
const OLD_TABLES = ['legal_case_ai_analysis', 'legal_case_citations', 'legal_cases', 'case_analysis', 'cases', 'clauses', '_prisma_migrations'];
const BIG = new Set(['lx_sections', 'lx_judgments', 'lx_clauses']);

async function retry(fn, label, tries = 5) {
  for (let i = 1; ; i++) {
    const { error, data } = await fn();
    if (!error) return data;
    if (i >= tries) throw new Error(`${label}: ${error.message}`);
    await new Promise(r => setTimeout(r, 1500 * i));
  }
}

async function backup() {
  const stamp = new Date().toISOString().slice(0, 10);
  const dir = path.join(os.homedir(), 'Desktop', `LEXIFYI SUPABASE BACKUP ${stamp}`);
  fs.mkdirSync(dir, { recursive: true });
  const tables = ['profiles', 'matters', 'clients', 'tasks', 'appointments', 'messages', 'drafts', 'attachments',
    'legal_draft_categories', 'legal_draft_subtypes', 'deed_clause_options', ...OLD_TABLES];
  for (const t of tables) {
    const rows = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await db.from(t).select('*').range(from, from + 999);
      if (error) { if (from === 0) console.log(`  backup ${t}: skipped (${error.message})`); break; }
      rows.push(...data);
      if (data.length < 1000) break;
    }
    if (rows.length || fs.existsSync(path.join(dir, t + '.json')) === false) fs.writeFileSync(path.join(dir, t + '.json'), JSON.stringify(rows, null, 1));
    console.log(`  backup ${t}: ${rows.length} rows`);
  }
  console.log('Backup saved in', dir);
}

async function clearOld() {
  for (const t of OLD_TABLES) {
    const r = await db.from(t).delete({ count: 'exact' }).not('id', 'is', null);
    console.log(`  cleared ${t}: ${r.error ? 'skipped (' + r.error.message + ')' : r.count + ' rows'}`);
  }
}

async function emptyTable(t) {
  const k = KEYS[t];
  await retry(() => db.from(t).delete().not(k, 'is', null), `empty ${t}`);
}

async function load(t) {
  const file = path.join(DATA, t + '.jsonl.gz');
  if (!fs.existsSync(file)) { console.log(`  ${t}: file missing, skipped`); return; }
  await emptyTable(t);
  const rl = readline.createInterface({ input: fs.createReadStream(file).pipe(zlib.createGunzip()), crlfDelay: Infinity });
  const size = BIG.has(t) ? 400 : 2000;
  let batch = [], n = 0;
  const flush = async () => {
    if (!batch.length) return;
    const rows = batch; batch = [];
    await retry(() => db.from(t).insert(rows), `${t} rows ${n}`);
    n += rows.length;
    process.stdout.write(`\r  ${t}: ${n}`);
  };
  for await (const line of rl) {
    if (!line.trim()) continue;
    batch.push(JSON.parse(line));
    if (batch.length >= size) await flush();
  }
  await flush();
  process.stdout.write('\n');
}

const t0 = Date.now();
if (!args.includes('--skip-backup')) { console.log('1. Backing up current data…'); await backup(); }
if (!args.includes('--no-clear-old') && !only) { console.log('2. Clearing old reference data…'); await clearOld(); }
console.log('3. Loading the knowledge base…');
for (const t of ORDER) if (!only || only.includes(t)) await load(t);
const { data: size } = await db.rpc('lx_db_size').then(r => r, () => ({}));
console.log(`Done in ${Math.round((Date.now() - t0) / 60000)} min.` + (size ? ` Database size: ${size}` : ''));
