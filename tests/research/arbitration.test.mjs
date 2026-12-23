import { test } from "node:test";
import assert from "node:assert/strict";
import { addMonths, daysBetween, deadlines, status } from "../../lib/arbitration/deadlines.js";
import { buildClause, clauseNotes } from "../../lib/arbitration/clause.js";

const on = (list, title) => list.find((d) => d.title === title)?.date;

test("months are calendar months and clamp to the month end", () => {
  assert.equal(addMonths("2025-11-30", 3), "2026-02-28");
  assert.equal(addMonths("2023-11-30", 3), "2024-02-29");
  assert.equal(addMonths("2025-10-05", 3), "2026-01-05");
  assert.equal(daysBetween("2025-03-01", "2025-03-31"), 30);
});

test("set-aside: three months, then thirty days and no more", () => {
  const l = deadlines({ award: "2026-01-15" });
  assert.equal(on(l, "Apply to set aside the award"), "2026-04-15");
  assert.equal(on(l, "Outer limit to set aside, with sufficient cause"), "2026-05-15");
  assert.equal(on(l, "Ask for a correction or additional award"), "2026-02-14");
});

test("a decided section 33 request restarts the set-aside period", () => {
  const l = deadlines({ award: "2026-01-15", corrected: "2026-03-01" });
  assert.equal(on(l, "Apply to set aside the award"), "2026-06-01");
  assert.equal(on(l, "Ask for a correction or additional award"), "2026-02-14");
});

test("award time limit depends on the kind of arbitration", () => {
  assert.equal(on(deadlines({ pleadings: "2026-01-10" }), "Award due"), "2027-01-10");
  assert.equal(on(deadlines({ pleadings: "2026-01-10" }), "Last date with the parties' consent"), "2027-07-10");
  const intl = deadlines({ pleadings: "2026-01-10", international: true });
  assert.equal(intl.length, 1); assert.equal(intl[0].kind, "target");
  assert.equal(on(deadlines({ appointed: "2026-01-10", fastTrack: true, pleadings: "2026-03-01" }), "Fast track award due"), "2026-07-10");
});

test("appeal periods", () => {
  const f = (o) => deadlines({ order: "2026-01-01", ...o })[0].date;
  assert.equal(f({}), "2026-03-02");
  assert.equal(f({ commercial: false, highCourt: true }), "2026-04-01");
  assert.equal(f({ commercial: false, highCourt: false }), "2026-01-31");
});

test("bad dates are ignored and status reads well", () => {
  assert.deepEqual(deadlines({ award: "2026-13-40", order: "" }), []);
  assert.equal(status("2026-01-01", "2026-01-02").text, "1 day ago");
  assert.equal(status("2026-01-03", "2026-01-02").text, "In 1 day");
});

test("clause names the seat, keeps venue separate and never mixes regimes", () => {
  const c = buildClause({ seat: "Mumbai", venue: "Pune", rules: "MCIA", arbitrators: "3" });
  assert.match(c, /seat of the arbitration shall be Mumbai/);
  assert.match(c, /Pune as a convenient venue, which shall not change the seat/);
  assert.match(c, /three arbitrators/);
  const f = buildClause({ seat: "Singapore", rules: "SIAC", foreignSeat: true, fastTrack: true });
  assert.doesNotMatch(f, /29B|courts at Singapore shall have exclusive/);
  assert.equal(clauseNotes({})[0].level, "miss");
});
