import { test } from "node:test";
import assert from "node:assert/strict";
import { checkDraft, detectType, isMostlyEnglish, timeline } from "../../lib/draftCheck/check.js";
import { TYPES } from "../../lib/draftCheck/rules.js";

const NDA = `NON-DISCLOSURE AGREEMENT
This Agreement is made on 5th March 2026 between A Pvt. Ltd. and B LLP for the purpose of evaluating a supply arrangement.
"Confidential Information" means all information disclosed in any form.
It does not include information in the public domain or independently developed.
The obligations shall survive for a period of 3 years.
The Receiving Party shall not compete with the Disclosing Party in any similar business for two years after termination of this Agreement.
Disputes shall be referred to arbitration at Mumbai. The arbitrator shall be appointed by the Company.
Signed on ____________`;
const labels = (l) => l.map((x) => x.label);

test("detects the document type", () => {
  assert.equal(detectType(NDA), "nda");
  assert.equal(detectType("DEED OF SALE. This sale deed is made between vendor and vendee."), "sale");
  assert.equal(detectType("I am the testator. This is my last will and testament. I bequeath"), "will");
  assert.equal(detectType("Hello, this is a letter about lunch."), "");
});

test("finds missing clauses and risky wording in an NDA", () => {
  const r = checkDraft(NDA, "nda");
  assert.ok(labels(r.found).includes("Definition of confidential information"));
  assert.ok(labels(r.missing).includes("Governing law"));
  assert.ok(labels(r.missing).includes("Return or destruction"));
  const risk = labels(r.risks);
  for (const l of ["Arbitration seat not named", "One side appoints the arbitrator", "Non-compete after the contract ends", "1 blank still to fill"]) assert.ok(risk.includes(l), l);
});

test("a good clause raises no arbitration risk", () => {
  const r = checkDraft("Loan agreement. All disputes shall be finally resolved by arbitration. The seat of arbitration shall be Delhi. There shall be a sole arbitrator appointed by mutual consent of the Lender and the Borrower.", "loan");
  assert.deepEqual(labels(r.risks), []);
});

test("three-arbitrator wording is not mistaken for an even number", () => {
  const r = checkDraft("The seat of arbitration is Delhi. Three arbitrators: each party appoints one and the two arbitrators shall appoint the third.", "loan");
  assert.ok(!labels(r.risks).includes("Even number of arbitrators"));
});

test("every type runs on empty and odd input", () => {
  for (const t of TYPES) { assert.ok(checkDraft("", t.key)); assert.ok(checkDraft("$1 (( [ \\ ".repeat(50), t.key)); }
  assert.equal(checkDraft("x", "nope"), null);
});

test("timeline reads Indian dates, sorts and removes repeats", () => {
  const t = timeline("The notice was sent on 10.10.2025 by post. The cheque dated 02/10/2025 was returned. The agreement was signed on the 5th day of March, 2024 at Pune. On June 7, 2025 Mr. Rao paid Rs. 5,000. Case No. 12/2024 and 31/02/2025 are not dates.");
  assert.deepEqual(t.map((e) => e.date), ["2024-03-05", "2025-06-07", "2025-10-02", "2025-10-10"]);
  assert.match(t[1].event, /Mr\. Rao paid Rs\. 5,000/);
  assert.match(t[3].event, /^The notice was sent/);
});

test("language check", () => {
  assert.equal(isMostlyEnglish("हा करारनामा आज रोजी करण्यात आला"), false);
  assert.equal(isMostlyEnglish(NDA), true);
});
