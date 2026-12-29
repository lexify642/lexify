// Lexifyi — cause list matching (pure functions, no browser or server code, so it can be tested).
//
// Input: the cause list as text lines with page and position (from pdf.js in the browser),
// and the firm's matters. Output: which matters are listed, at which item number, in which court,
// on which page — plus lines naming the advocates the user typed.
//
// Matching, strongest first:
//   CNR      - the 16-character CNR of the matter appears in the item
//   number   - case type + number + year match (e.g. "WP/1234/2023" = "W.P. No. 1234 of 2023")
//   numyear  - number + year match but the case type differs or is missing (shown as "check")
//   parties  - first name of each side appears in the item (shown as "check")
//   advocate - a name the user typed appears in the item

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

export function normalizeYear(y) {
  const n = parseInt(y, 10);
  if (Number.isNaN(n)) return null;
  if (String(y).length === 2) return n >= 50 ? 1900 + n : 2000 + n;
  return n;
}

export function typeKey(t) {
  return String(t || "").toUpperCase().replace(/\bNOS?\b\.?/g, "").replace(/[^A-Z]/g, "");
}

// Every "TYPE number/year" style case number in a piece of text.
const CASE_NO_RE = /\b([A-Z][A-Za-z.]{0,12}(?:[.\s]{0,2}\(?[A-Za-z]{1,6}\)?){0,3})\s*(?:No\.?|Nos\.?|NO\.?)?\s*[/\-:]?\s*(\d{1,6})\s*(?:\/|\bof\b|\bOF\b|-)\s*((?:19|20)\d{2}|\d{2})\b/g;

export function caseNumbers(text) {
  const out = [];
  const s = String(text || "");
  for (const m of s.matchAll(CASE_NO_RE)) {
    const type = typeKey(m[1]);
    const num = parseInt(m[2], 10);
    const year = normalizeYear(m[3]);
    if (!num || !year || year < 1950 || year > 2100) continue;
    out.push({ type, num, year, raw: m[0].trim() });
  }
  return out;
}

export function cnrs(text) {
  return [...String(text || "").toUpperCase().replace(/[\s-]/g, "").matchAll(/[A-Z]{4}\d{12}/g)].map((m) => m[0]);
}

function typeCompatible(a, b) {
  if (!a || !b) return false;
  if (a === b) return true;
  const short = a.length <= b.length ? a : b, long = a.length <= b.length ? b : a;
  return long.startsWith(short) && short.length >= 2;
}

// Keys a matter can be found by.
export function matterKeys(m) {
  const d = m.caseDetails || {};
  const texts = [m.number, d.registrationNumber, d.filingNumber, d.caseNumber, d.caseNo].filter(Boolean).join(" ; ");
  const parties = String(m.parties || "");
  const sides = parties.split(/\s+(?:v\.?|vs\.?|versus|V\/s\.?)\s+/i);
  const firstWord = (s) => (String(s || "").replace(/\b(the|m\/s|shri|smt|state|union|of|and|ors|anr|others|another|ltd|limited|pvt)\b\.?/gi, " ").match(/[A-Za-z\u0900-\u097F]{4,}/) || [""])[0].toLowerCase();
  return {
    numbers: caseNumbers(texts),
    cnr: (cnrs(d.cnrNumber || d.cnr || "")[0]) || null,
    p1: firstWord(sides[0]), p2: firstWord(sides[1]),
  };
}

// Group text lines into items. A new item starts at a line that begins with a serial number
// ("12", "12.", "12)") followed by text, near the left edge of the page.
export function splitItems(lines) {
  const items = []; let cur = null; let court = ""; let bench = "";
  const COURT_RE = /\b(COURT\s*(?:NO|HALL|ROOM)\.?\s*[:\-]?\s*\d+[A-Z]?|COURT\s+ROOM\s+NO\.?\s*\d+|COURT\s+NO\s*\d+)/i;
  const BENCH_RE = /\b(HON'?BLE|CORAM|BEFORE)\b/i;
  const lefts = lines.filter((l) => l.text.length > 8).map((l) => l.x0).sort((a, b) => a - b);
  const leftEdge = lefts.length ? lefts[Math.floor(lefts.length * 0.1)] : 0;
  for (const l of lines) {
    const t = l.text.trim();
    if (!t) continue;
    const cm = t.match(COURT_RE);
    if (cm && t.length < 120) { court = cm[1].replace(/\s+/g, " ").toUpperCase(); }
    if (BENCH_RE.test(t) && t.length < 200 && !/^\d/.test(t)) bench = t;
    const im = t.match(/^(\d{1,4})\s*[.)\]]?\s+(\S.*)$/);
    if (im && l.x0 <= leftEdge + 40 && parseInt(im[1], 10) < 5000) {
      cur = { item: parseInt(im[1], 10), court, bench, page: l.page, lines: [l], text: t };
      items.push(cur); continue;
    }
    if (cur && l.page === cur.page) { cur.lines.push(l); cur.text += " " + t; }
    else if (cur && l.page !== cur.page && !cm) { cur.lines.push(l); cur.text += " " + t; }
  }
  return items;
}

export function matchCauseList(lines, matters, advocateNames = []) {
  const items = splitItems(lines);
  const keyed = matters.map((m) => ({ m, k: matterKeys(m) }));
  const advs = advocateNames.map((a) => a.trim()).filter((a) => a.length >= 4);
  const results = [];
  for (const it of items) {
    const txt = it.text; const low = txt.toLowerCase();
    const nums = caseNumbers(txt); const cs = cnrs(txt);
    for (const { m, k } of keyed) {
      let kind = null;
      if (k.cnr && cs.includes(k.cnr)) kind = "cnr";
      if (!kind) {
        for (const a of k.numbers) {
          for (const b of nums) {
            if (a.num === b.num && a.year === b.year) {
              if (typeCompatible(a.type, b.type)) { kind = "number"; break; }
              if (!kind) kind = "numyear";
            }
          }
          if (kind === "number") break;
        }
      }
      if (!kind && k.p1 && k.p2 && low.includes(k.p1) && low.includes(k.p2)) kind = "parties";
      if (kind) results.push({ matterNo: m.no, parties: m.parties, kind, sure: kind === "cnr" || kind === "number", item: it.item, court: it.court, bench: it.bench, page: it.page, text: txt.slice(0, 600), lines: it.lines });
    }
    for (const a of advs) {
      if (low.includes(a.toLowerCase()) && !results.some((r) => r.item === it.item && r.page === it.page)) {
        results.push({ matterNo: null, parties: "", kind: "advocate", sure: false, advocate: a, item: it.item, court: it.court, bench: it.bench, page: it.page, text: txt.slice(0, 600), lines: it.lines });
      }
    }
  }
  const order = { cnr: 0, number: 1, numyear: 2, parties: 3, advocate: 4 };
  return { items: items.length, results: results.sort((a, b) => order[a.kind] - order[b.kind] || a.page - b.page || a.item - b.item) };
}

// The date the list is for, from the first lines of the first page. Returns "YYYY-MM-DD" or "".
export function listDate(lines) {
  const head = lines.filter((l) => l.page === 1).slice(0, 40).map((l) => l.text).join(" ");
  let m = head.match(/\b(\d{1,2})[./-](\d{1,2})[./-]((?:19|20)\d{2})\b/);
  if (m) return iso(+m[3], +m[2], +m[1]);
  m = head.match(/\b(\d{1,2})(?:st|nd|rd|th)?[\s-]+([A-Za-z]{3,9})[\s,-]+((?:19|20)\d{2})\b/);
  if (m) { const mo = monthNo(m[2]); if (mo) return iso(+m[3], mo, +m[1]); }
  m = head.match(/\b([A-Za-z]{3,9})\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+((?:19|20)\d{2})\b/);
  if (m) { const mo = monthNo(m[1]); if (mo) return iso(+m[3], mo, +m[2]); }
  return "";
}
function monthNo(s) { const i = MONTHS.findIndex((x) => x.startsWith(String(s).toLowerCase().slice(0, 3))); return i >= 0 ? i + 1 : 0; }
function iso(y, mo, d) { if (mo < 1 || mo > 12 || d < 1 || d > 31) return ""; return `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`; }

export function courtRoom(court) {
  const m = String(court || "").match(/(\d+[A-Z]?)\s*$/);
  return m ? m[1] : "";
}
