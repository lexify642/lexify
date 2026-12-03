import { test } from "node:test";
import assert from "node:assert/strict";
import { mapPortalLabel, suggestEfilingNo, PORTAL_OPTIONS } from "../../lib/efiling/portals.js";
import { remindersForFiling } from "../../lib/efiling/reminders.js";

test("portal labels map to Lexifyi statuses (first rule wins)", () => {
  assert.equal(mapPortalLabel("ecourts", "Pending for Scrutiny"), "pending_scrutiny");
  assert.equal(mapPortalLabel("ecourts", "Defective - objections raised"), "defective");
  assert.equal(mapPortalLabel("ecourts", "Deficit Court Fee"), "deficit_court_fee");
  assert.equal(mapPortalLabel("ecourts", "Case Registered"), "registered");
  assert.equal(mapPortalLabel("ecourts", "Re-filed after cure"), "refiled");
  assert.equal(mapPortalLabel("ecourts", "Submitted"), "submitted");
  assert.equal(mapPortalLabel("ecourts", "Something new"), null);
  assert.equal(mapPortalLabel("ecourts", ""), null);
});

test("e-filing number suggestion", () => {
  assert.equal(suggestEfilingNo("ecourts", "Your eFiling No: MHPU010012342026 has been generated."), "MHPU010012342026");
  assert.equal(suggestEfilingNo("ecourts", "E-Filing Number - EF/2026/1234567"), "EF/2026/1234567");
  assert.equal(suggestEfilingNo("ecourts", "nothing here"), null);
});

test("synthetic dev portal is hidden from the picker", () => {
  assert.ok(!PORTAL_OPTIONS.some((p) => p.value === "synthetic"));
});

const NOW = new Date("2026-12-10T10:00:00Z");

test("defective with a near cure date is urgent", () => {
  const r = remindersForFiling({ status: "defective", openDefects: 2, defectDueDate: "2026-12-11", lastSyncedAt: "2026-12-10T00:00:00Z" }, NOW);
  assert.equal(r[0].action, "cure-defects");
  assert.equal(r[0].level, "urgent");
});

test("stale pending scrutiny asks for a status check", () => {
  const r = remindersForFiling({ status: "pending_scrutiny", efilingNo: "X1", lastSyncedAt: "2026-12-01T00:00:00Z" }, NOW);
  assert.ok(r.some((x) => x.action === "check-status"));
});

test("submitted without e-filing number is flagged; registered without CNR too", () => {
  assert.ok(remindersForFiling({ status: "submitted", lastSyncedAt: NOW.toISOString() }, NOW).some((x) => x.action === "enter-efiling-no"));
  assert.ok(remindersForFiling({ status: "registered" }, NOW).some((x) => x.action === "enter-cnr"));
  assert.deepEqual(remindersForFiling({ status: "registered", cnr: "MHPU010012342026" }, NOW), []);
});

test("deficit fee shows amount and due date", () => {
  const r = remindersForFiling({ status: "deficit_court_fee", deficitFeeAmount: 2500, deficitFeeDue: "2026-12-20", lastSyncedAt: NOW.toISOString() }, NOW);
  assert.match(r[0].text, /2,500/);
  assert.equal(r[0].dueDate, "2026-12-20");
});
