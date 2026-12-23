import { test } from "node:test";
import assert from "node:assert/strict";
import { hcPdfPath, hasTerm, highlight, parseQuery, pdfFileName, scoreRow } from "../../lib/caselaw/match.js";
import { HIGH_COURTS, supremeCourtPdf } from "../../lib/caselaw/courts.js";
import { keywords, plainSearches, sectionRefs } from "../../lib/research/query.js";
import { excerpt, quoteIsReal, unknownCases, verifyAnswer } from "../../lib/research/verify.js";
import complete from "../../lib/ai/complete.js";

test("25 High Courts, no duplicates", () => {
  assert.equal(HIGH_COURTS.length, 25);
  assert.equal(new Set(HIGH_COURTS.map((c) => c.code)).size, 25);
});

test("search words, phrases and exclusions", () => {
  assert.deepEqual(parseQuery('Lotus v. "public policy" -tax'), { all: ["lotus", "public policy"], not: ["tax"] });
  assert.ok(hasTerm("monthly rental dues", "rent")); assert.ok(!hasTerm("current dues", "rent"));
  const row = { title: "ARB.P./884/2024 of INDIABULLS Vs HIRIYAPPA", description: "petition for appointment of arbitrator", judge: "MANOJ KUMAR OHRI" };
  assert.ok(scoreRow(row, parseQuery("indiabulls"), "").score > scoreRow(row, parseQuery("appointment"), "").score);
  assert.equal(scoreRow(row, parseQuery("indiabulls"), "Sharma").score, 0);
  assert.equal(scoreRow(row, parseQuery("indiabulls -petition"), "").score, 0);
  assert.equal(scoreRow(row, parseQuery("indiabulls bail"), "").all, false);
  assert.ok(scoreRow(row, parseQuery("arb.p./884/2024"), "ohri").all);
  assert.ok(scoreRow(row, parseQuery(""), "ohri").all);
  // Case-number codes stand for the kind of case.
  const is = (title, q) => scoreRow({ title, description: "", judge: "" }, parseQuery(q), "").all;
  for (const [t, q] of [["O.M.P.(I) (COMM.)/4/2025 of A Vs B", "arbitration"], ["CARBP/12/2026 of A Vs B", "arbitrator"], ["BA/2457/2025 of A Vs State", "bail"], ["ABA/7/2025 of A Vs State", "anticipatory bail"], ["W.P.(C)/9/2025 of A Vs B", "writ"]]) assert.ok(is(t, q), t);
  assert.ok(!is("FAO/4/2025 of Bansal Vs Omprakash", "bail")); assert.ok(!is("CS/1/2025 of A Vs B", "arbitration"));
  assert.deepEqual(highlight("Bail (granted)", ["(granted"]).filter((x) => x.on).map((x) => x.t), ["(granted"]);
});

test("PDF links are built only from well-formed parts", () => {
  assert.equal(pdfFileName("court/cnrorders/dhcdb/orders/DLHC01_1_2025-02-06.pdf#x"), "DLHC01_1_2025-02-06.pdf");
  assert.equal(hcPdfPath({ year: "2025", court: "7_26", bench: "dhcdb", file: "A_1.pdf" }), "data/pdf/year=2025/court=7_26/bench=dhcdb/A_1.pdf");
  for (const bad of [{ file: "../../x.pdf" }, { bench: "a/b" }, { year: "20255" }, { court: "7_26/.." }, { file: "x.exe" }]) {
    assert.equal(hcPdfPath({ year: "2025", court: "7_26", bench: "dhcdb", file: "A.pdf", ...bad }), null);
  }
  assert.equal(supremeCourtPdf({ year: 2020, pdf: "a/b.pdf" }), null);
});

test("question to searches", () => {
  const q = "Can a court condone delay in a section 34 petition of the Arbitration Act?";
  assert.ok(keywords(q).includes("condone"));
  assert.ok(plainSearches(q).at(-1).includes(" or "));
  assert.deepEqual(sectionRefs("Is section 138 of the Negotiable Instruments Act compoundable?"), [{ number: "138", act: "Negotiable Instruments Act" }]);
  assert.deepEqual(sectionRefs("bail under s. 480 BNSS and Article 21"), [{ number: "480", act: "BNSS" }, { number: "21", act: "COI" }]);
});

const SOURCES = [
  { n: 1, title: "Section 34, The Arbitration and Conciliation Act, 1996", text: "An application for setting aside may not be made after three months have elapsed from the date on which the party received the arbitral award." },
  { n: 2, title: "Union of India v. Popular Construction Co", text: "HELD: The words but not thereafter amount to an express exclusion." },
];

test("quotes must be word for word", () => {
  assert.ok(quoteIsReal("may not be made after three months have elapsed", SOURCES[0].text));
  assert.ok(quoteIsReal("An application for setting aside … received the arbitral award", SOURCES[0].text));
  assert.ok(!quoteIsReal("may not be made after four months have elapsed", SOURCES[0].text));
  assert.ok(!quoteIsReal("made after", SOURCES[0].text));
});

test("invented sources, cases and quotes are caught", () => {
  const r = verifyAnswer({
    answer: [{ text: "The limit is three months [1, 9]." }, { text: "Courts agree in general." }, { text: "See Ramesh Traders v. Zenith Mills [2]." }, { text: "Union of India v. Popular Construction holds so [2]." }],
    quotes: [{ source: 1, quote: "three months have elapsed from the date" }, { source: 2, quote: "this sentence was made up entirely" }, { source: 7, quote: "three months have elapsed from the date" }],
    open: "x",
  }, SOURCES);
  assert.equal(r.paragraphs[0].text, "The limit is three months [1].");
  assert.equal(r.paragraphs[0].weak, null);
  assert.match(r.paragraphs[1].weak, /No source/);
  assert.match(r.paragraphs[2].weak, /Ramesh Traders/);
  assert.equal(r.paragraphs[3].weak, null);
  assert.equal(r.dropped, 2); assert.equal(r.quotes[1].length, 1);
  assert.deepEqual(unknownCases("no case here", SOURCES), []);
  assert.deepEqual(verifyAnswer(null, SOURCES).paragraphs, []);
});

test("long headnotes are cut to the relevant parts", () => {
  const long = Array.from({ length: 200 }, (_, i) => (i === 150 ? "The seat decides the court." : `Sentence number ${i} about nothing much.`)).join("\n");
  const e = excerpt(long, ["seat"], 600);
  assert.ok(e.length <= 700); assert.match(e, /The seat decides/);
});

test("Claude replies that start with thinking are read correctly", () => {
  const { anthropicText } = complete;
  assert.equal(anthropicText({ content: [{ type: "thinking", thinking: "" }, { type: "text", text: "{}" }] }), "{}");
  assert.throws(() => anthropicText({ stop_reason: "max_tokens", content: [] }));
});
