import "server-only";
import PLAYBOOK_BNS from "./data/playbook_bns.json";
import { match, expand, words } from "./matcher";

// JavaScript port of LEGAL INTELLIGENCE/lexifyi_engine.py analyse_facts():
// facts → offences / causes of action → law on the incident date → ingredients checked
// against the facts → defences, presumptions, procedure → similar Supreme Court judgments
// with a fact comparison → optional judge profile and prosecution/defence playbook.

const NEW_LAW_DATE = "2024-07-01";
const OLD_FOR = { BNS: "IPC", BNSS: "CRPC", BSA: "IEA" };

const SIDES = { complainant: "complainant", victim: "complainant", wife: "complainant", plaintiff: "complainant", prosecution: "complainant",
  accused: "accused", husband: "accused", defendant: "accused", respondent: "accused", defence: "accused" };
const PB_NAMES = { "P-EV": "Evidence required", "P-SUP": "Supporting evidence", "P-DOC": "Documents to collect", "P-X": "Cross-examination", "P-DEF": "Expected defence & answer",
  "P-REM": "Remedies", "D-DEF": "Possible defences", "D-EV": "Evidence required", "D-SUP": "Supporting evidence", "D-DOC": "Documents to collect", "D-X": "Cross-examination", "D-REM": "Remedies" };

function pairCases(c) {
  if (!c) return [];
  if (Array.isArray(c)) return c.map((x) => ({ name: String(x) }));
  const names = String(c.names || "").split(/,\s(?=[A-Z])/).map((x) => x.trim()).filter(Boolean);
  const ids = String(c.ids || "").split(/,\s*/).map((x) => x.trim()).filter(Boolean);
  if (names.length === ids.length) return names.map((name, i) => ({ name, id: /INSC/.test(ids[i]) ? ids[i] : null }));
  return names.map((name) => ({ name }));
}

function playbook(elementId, side) {
  const [, act, key] = elementId.split(":");
  if (act !== "BNS") return null;
  const b = PLAYBOOK_BNS[key];
  if (!b) return null;
  const sd = SIDES[side] || null;
  return {
    offence: b.offence,
    rows: b.rows.map((r) => ({
      id: r.row_id, act_section: `${r.act} – s. ${r.section}`, section_id: r.section_id, classification: r.classification, notes: r.notes,
      sides: (sd ? [sd] : ["complainant", "accused"]).map((s) => ({
        side: s,
        groups: Object.entries(r[s] || {}).map(([tag, items]) => ({ title: PB_NAMES[tag] || tag, items })),
        cases: pairCases(r["cases_" + s]),
      })),
    })),
  };
}

async function sectionTexts(sb, ids) {
  if (!ids.length) return new Map();
  const { data } = await sb.from("lx_sections").select("section_id,act_id,number,title,text").in("section_id", ids.slice(0, 60));
  return new Map((data || []).map((s) => [s.section_id, s]));
}

async function counterparts(sb, sids) {
  if (!sids.length) return [];
  const [a, b] = await Promise.all([
    sb.from("lx_correspondence").select("old_section_id,new_section_id").in("new_section_id", sids),
    sb.from("lx_correspondence").select("old_section_id,new_section_id").in("old_section_id", sids),
  ]);
  return [...new Set([...(a.data || []).map((r) => r.old_section_id), ...(b.data || []).map((r) => r.new_section_id)].filter(Boolean))];
}

export async function judgeLookup(sb, name) {
  if (!name || name.trim().length < 3) return null;
  const { data } = await sb.from("lx_judges").select("*").ilike("name", `%${name.trim()}%`).order("judgments", { ascending: false }).limit(1);
  return data?.[0] || null;
}

const J_COLS = "jid,title,citation,decision_date,year,bench,subject,outcome,times_cited,catchwords";

// Full-text search over all judgments with ~14 OR-ed words matched thousands
// of rows and ran past the database's 8-second limit — repeated for every
// matched offence, the whole analysis then overran the server time limit
// ("Analysis failed"). Candidates now come from judgments that actually
// cite the matched sections (indexed lookup) and are ranked here by overlap
// with the facts; any failure just means "no comparable judgments" instead
// of a failed report.
async function candidateJudgments(sb, facts, sids, uset) {
  let rows = [];
  if (sids.length) {
    const { data: js } = await sb.from("lx_judgment_sections").select("jid").in("section_id", sids.slice(0, 40)).limit(5000);
    const pool = [...new Set((js || []).map((r) => r.jid))];
    if (pool.length) {
      const chunks = [];
      for (let i = 0; i < Math.min(pool.length, 1200); i += 150) chunks.push(pool.slice(i, i + 150));
      const parts = await Promise.all(chunks.map((ids) => sb.from("lx_judgments").select(J_COLS).in("jid", ids)));
      rows = parts.flatMap((p) => p.data || []);
    }
  }
  return rows
    .map((r) => {
      const jset = new Set(words(`${r.title || ""} ${r.subject || ""} ${r.catchwords || ""}`));
      let score = 0;
      for (const w of uset) if (jset.has(w)) score++;
      return { r, score: score + Math.log10(1 + (r.times_cited || 0)) / 4 };
    })
    .filter((x) => x.score >= 1)
    .sort((a, b) => b.score - a.score)
    .map((x) => x.r);
}

async function similarJudgments(sb, facts, el, sids, judgeJids, top) {
  const uset = new Set([...expand(facts).base, ...expand(facts).extra]);
  let rows = await candidateJudgments(sb, facts, sids, uset);
  if (judgeJids) rows = rows.filter((r) => judgeJids.has(r.jid));
  rows = rows.slice(0, top);
  if (!rows.length) return [];
  const { data: full } = await sb.from("lx_judgments").select("jid,headnote,catchwords").in("jid", rows.map((r) => r.jid));
  const fm = new Map((full || []).map((r) => [r.jid, r]));
  return rows.map((r) => {
    const jt = `${fm.get(r.jid)?.headnote || ""} ${r.subject || ""}`;
    const jset = new Set(words(jt));
    const common = [...uset].filter((w) => jset.has(w)).sort().slice(0, 12);
    const onlyUser = [...new Set(expand(facts).base)].filter((w) => !jset.has(w)).slice(0, 8);
    const ing = (el?.ingredients || []).map((g) => {
      const iw = new Set(words(g.ingredient));
      const inUser = [...iw].filter((w) => uset.has(w)).length >= 2;
      const inJ = [...iw].filter((w) => jset.has(w)).length >= 2;
      return { n: g.no, in_your_facts: inUser, in_judgment: inJ };
    });
    return {
      jid: r.jid, title: r.title, citation: r.citation, date: r.decision_date, year: r.year, bench: r.bench, outcome: r.outcome, subject: r.subject,
      times_cited: r.times_cited, headnote: (fm.get(r.jid)?.headnote || "").slice(0, 900),
      comparison: { common_facts: common, only_in_your_case: onlyUser, ingredients: ing },
    };
  });
}

export async function analyse(sb, { facts, incidentDate, location, judge, side, kinds = ["offence", "civil"], topElements = 5, topJudgments = 5 }) {
  const report = { input: { facts, incidentDate, location, judge, side }, governing_law: null, matches: [], judge: null };
  const before = incidentDate && incidentDate < NEW_LAW_DATE;
  if (incidentDate) {
    report.governing_law = {
      old: !!before,
      text: before
        ? "Facts occurred before 1 July 2024: the substantive offence is governed by the IPC (and the Evidence Act for proof). Investigation, inquiry or trial begun on or after 1 July 2024 follows the BNSS (savings in BNSS s. 531)."
        : "Facts occurred on or after 1 July 2024: the Bharatiya Nyaya Sanhita, Bharatiya Nagarik Suraksha Sanhita and Bharatiya Sakshya Adhiniyam apply.",
      cite: "BNS s. 358; BNSS s. 531; BSA s. 170 (repeal and savings)",
    };
  }
  const { found, lay, maha } = match(facts, { kinds, topEach: topElements, location });
  report.understood = { lay_terms: lay, maharashtra: maha };

  let judgeJids = null;
  if (judge) {
    const j = await judgeLookup(sb, judge);
    if (j) {
      const [{ data: stats }, { data: jj }] = await Promise.all([
        sb.from("lx_judge_stats").select("*").eq("judge_id", j.judge_id),
        sb.from("lx_judgment_judges").select("jid").eq("judge_id", j.judge_id).limit(5000),
      ]);
      judgeJids = new Set((jj || []).map((r) => r.jid));
      report.judge = { ...j, stats: stats || [] };
    } else report.judge = { not_found: judge };
  }

  // Elements are independent: look them up in parallel (order is kept).
  report.matches = await Promise.all(found.map(async (r) => {
    const el = r.el;
    const sids = [...new Set(el.rows.map((x) => x.section_id).filter(Boolean))];
    const other = await counterparts(sb, sids);
    const texts = await sectionTexts(sb, [...sids, ...other]);
    const law = sids.map((sid) => texts.get(sid)).filter(Boolean).map((s) => ({ section_id: s.section_id, number: s.number, title: s.title, text: (s.text || "").slice(0, 1400) }));
    const oldLaw = other.map((sid) => texts.get(sid)).filter(Boolean).map((s) => ({ section_id: s.section_id, number: s.number, title: s.title, act_id: s.act_id, text: (s.text || "").slice(0, 900) }));
    const applicableIsOld = before && OLD_FOR[el.act];
    return {
      id: el.id, name: el.name, act: el.act, kind: el.kind, score: Math.round(r.score * 10) / 10, triggers: r.triggers,
      covered: r.covered, total: el.ingredients.length,
      provisions: el.rows,
      law, old_law: oldLaw, applicable_note: applicableIsOld
        ? `Incident before 1-7-2024: charge under the ${OLD_FOR[el.act] === "CRPC" ? "CrPC" : OLD_FOR[el.act]} counterpart${el.rows[0]?.old_equivalent ? ` (s. ${el.rows[0].old_equivalent})` : ""}; the ${el.act} provision is shown for reference.`
        : null,
      ingredients: r.coverage.map(({ g, common }) => ({
        n: g.no, ingredient: g.ingredient, shown: common.length > 0, terms: common,
        evidence: (g.evidence || "").split(";").map((x) => x.trim()).filter(Boolean), cite: g.cite,
      })),
      defences: [...el.defences.map((d) => ({ ...d, general: false })), ...el.generalDefences.map((d) => ({ ...d, general: true }))],
      presumptions: [...el.presumptions, ...el.generalPresumptions],
      practice_points: el.rows[0]?.practice_points || null,
      related: el.rows[0]?.related || null,
      playbook: side ? playbook(el.id, side) : null,
      judgments: await similarJudgments(sb, facts, el, [...sids, ...other], judgeJids, topJudgments).catch((err) => {
        console.error("[intelligence] judgments", err);
        return [];
      }),
    };
  }));
  return report;
}
