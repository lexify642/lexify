import { test } from "node:test";
import assert from "node:assert/strict";
import { caseNumbers, cnrs, matchCauseList, listDate, splitItems, courtRoom } from "../../lib/causeList/match.js";

const L = (page, x0, text) => ({ page, x0, y0: 0, x1: 500, y1: 10, text });

test("case numbers in different styles normalise to the same key", () => {
  const a = caseNumbers("WP/1234/2023")[0];
  const b = caseNumbers("W.P. No. 1234 of 2023")[0];
  const c = caseNumbers("WP 1234/23")[0];
  assert.deepEqual([a.num, a.year], [1234, 2023]);
  assert.deepEqual([b.num, b.year], [1234, 2023]);
  assert.deepEqual([c.num, c.year], [1234, 2023]);
  assert.equal(a.type, "WP"); assert.equal(b.type, "WP");
});

test("CNR is found even with spaces", () => {
  assert.deepEqual(cnrs("CNR: MHAU01 0012342023"), ["MHAU010012342023"]);
});

test("items are split by serial number and carry the court number", () => {
  const lines = [L(1, 40, "HIGH COURT OF JUDICATURE AT BOMBAY, BENCH AT NAGPUR"), L(1, 40, "Daily cause list for 30/12/2026"),
    L(1, 60, "COURT NO. 5"), L(1, 40, "1 WP/1234/2023 Ramesh Patil v. State of Maharashtra Adv. K. Jain"),
    L(1, 70, "for respondent AGP"), L(1, 40, "2 CRA 12/2024 Suresh v. State")];
  const items = splitItems(lines);
  assert.equal(items.length, 2);
  assert.equal(items[0].court, "COURT NO. 5"); assert.equal(courtRoom(items[0].court), "5");
  assert.equal(listDate(lines), "2026-12-30");
});

test("matters match by number, CNR, parties and advocate", () => {
  const lines = [L(1, 60, "COURT NO. 5"), L(1, 40, "1 W.P. No. 1234 of 2023 Ramesh Patil v. State of Maharashtra"),
    L(1, 40, "2 CRA 12/2024 Suresh Kale v. Ganesh More CNR MHAU010000122024"),
    L(1, 40, "3 FA 77/2020 Laxmi Deshmukh v. Ravindra Jadhav"), L(1, 40, "4 SA 9/2019 X v. Y Adv. Kushal Jain")];
  const matters = [
    { no: "LX-1", number: "WP/1234/2023", parties: "Ramesh Patil v. State of Maharashtra", caseDetails: {} },
    { no: "LX-2", number: "", parties: "Suresh Kale v. Ganesh More", caseDetails: { cnrNumber: "MHAU010000122024" } },
    { no: "LX-3", number: "", parties: "Laxmi Deshmukh v. Ravindra Jadhav", caseDetails: {} },
    { no: "LX-4", number: "FA/55/2021", parties: "Nobody v. None", caseDetails: {} },
  ];
  const { results } = matchCauseList(lines, matters, ["Kushal Jain"]);
  const by = Object.fromEntries(results.map((r) => [r.matterNo || "adv", r]));
  assert.equal(by["LX-2"].kind, "cnr");
  assert.equal(by["LX-1"].kind, "number"); assert.equal(by["LX-1"].item, 1);
  assert.equal(by["LX-3"].kind, "parties"); assert.equal(by["LX-3"].sure, false);
  assert.equal(by["LX-4"], undefined);
  assert.equal(by.adv.item, 4);
});
