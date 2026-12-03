import { test } from "node:test";
import assert from "node:assert/strict";
import { buildChecklist } from "../../lib/efiling/checklist.js";

const goodParty = { name: "A", address: "x", state: "Maharashtra", district: "Pune", age: "40", relativeName: "B", pincode: "411001", mobile: "9876543210" };
const goodPack = {
  court: { state: "Maharashtra", district: "Pune", establishment: "Civil Court Senior Division Pune" },
  case: { caseType: "S.C.S.", valuation: "100000" },
  petitioners: [goodParty],
  respondents: [{ ...goodParty, name: "C" }],
  acts: [{ act: "CPC", section: "26" }],
  advocate: { name: "Adv X", enrollmentNo: "MAH/1/2010" },
};
const docs = [
  { docGroup: "main", name: "plaint.pdf", size: 1000, mimeCategory: "pdf" },
  { docGroup: "vakalatnama", name: "vakalat.pdf", size: 1000, mimeCategory: "pdf" },
];

test("a complete pack is ready (only the verify-limits warning)", () => {
  const c = buildChecklist({ pack: goodPack, documents: docs });
  assert.equal(c.ready, true);
  assert.equal(c.errors, 0);
  assert.ok(c.items.some((i) => i.id === "verify-limits"));
});

test("missing main document, wrong type and oversize are errors", () => {
  const c = buildChecklist({
    pack: goodPack,
    documents: [
      { docGroup: "annexure", name: "photo.jpg", size: 1000, mimeCategory: "image" },
      { docGroup: "annexure", name: "big.pdf", size: 50 * 1024 * 1024, mimeCategory: "pdf" },
    ],
  });
  assert.equal(c.ready, false);
  const ids = c.items.filter((i) => i.level === "error").map((i) => i.id);
  assert.ok(ids.includes("doc-missing-main"));
  assert.ok(ids.includes("doc-0-type"));
  assert.ok(ids.includes("doc-1-size"));
});

test("parties without address/state are errors; aadhaar blocks", () => {
  const c = buildChecklist({ pack: { ...goodPack, petitioners: [{ name: "A", remarks: "", address: "", state: "" }], case: { ...goodPack.case, remarks: "Aadhaar 2345 6789 0123" } }, documents: docs });
  const ids = c.items.filter((i) => i.level === "error").map((i) => i.id);
  assert.ok(ids.includes("petitioner-0-address"));
  assert.ok(ids.includes("petitioner-0-place"));
  assert.ok(ids.includes("privacy-aadhaar"));
});

test("empty pack lists the basic errors", () => {
  const c = buildChecklist({ pack: {}, documents: [] });
  const ids = c.items.map((i) => i.id);
  for (const id of ["court-est", "case-type", "petitioner-none", "respondent-none", "doc-none", "doc-missing-main"]) assert.ok(ids.includes(id), id);
});
