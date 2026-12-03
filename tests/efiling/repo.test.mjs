// Run from the app root with: node --conditions=react-server --test tests/efiling/
// (the react-server condition makes the "server-only" guard a no-op).
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyStatusSync, recordStatus } from "../../lib/efiling/repo.js";
import { fakeSupabase } from "./fakeSupabase.mjs";

const profile = { id: "u1", full_name: "Adv. Test", email: "t@x" };

function seed() {
  return fakeSupabase({
    efiling_filings: [
      { id: "f1", status: "submitted", portal: "ecourts", efiling_no: "EF1", portal_status_label: null, submitted_at: "2026-12-01" },
      { id: "f2", status: "registered", portal: "ecourts", efiling_no: "EF2", portal_status_label: "Registered", submitted_at: "2026-11-01" },
      { id: "f3", status: "pending_scrutiny", portal: "ecourts", efiling_no: "EF3", portal_status_label: "Pending for Scrutiny", submitted_at: "2026-11-01" },
    ],
    efiling_status_events: [],
  });
}

test("status sync updates only known filings and records the portal wording", async () => {
  const sb = seed();
  const r = await applyStatusSync(sb, {
    profile,
    rows: [
      { efilingNo: "EF1", portalStatus: "Defective - objections raised" },
      { efilingNo: "UNKNOWN", portalStatus: "Registered" },
    ],
  });
  assert.deepEqual({ matched: r.matched, changed: r.changed }, { matched: 1, changed: 1 });
  const f1 = sb.db.efiling_filings.find((f) => f.id === "f1");
  assert.equal(f1.status, "defective");
  assert.equal(f1.portal_status_label, "Defective - objections raised");
  assert.ok(f1.last_synced_at);
  assert.equal(sb.db.efiling_status_events.length, 1);
  assert.equal(sb.db.efiling_status_events[0].source, "extension");
});

test("a closed filing is never moved backwards by a sync", async () => {
  const sb = seed();
  await applyStatusSync(sb, { profile, rows: [{ efilingNo: "EF2", portalStatus: "Pending for Scrutiny" }] });
  assert.equal(sb.db.efiling_filings.find((f) => f.id === "f2").status, "registered");
});

test("unchanged status just stamps last_synced_at, no event", async () => {
  const sb = seed();
  const r = await applyStatusSync(sb, { profile, rows: [{ efilingNo: "EF3", portalStatus: "Pending for Scrutiny" }] });
  assert.equal(r.changed, 0);
  assert.equal(sb.db.efiling_status_events.length, 0);
  assert.ok(sb.db.efiling_filings.find((f) => f.id === "f3").last_synced_at);
});

test("unrecognised wording is kept as-is without guessing a status", async () => {
  const sb = seed();
  const r = await applyStatusSync(sb, { profile, rows: [{ efilingNo: "EF3", portalStatus: "Sent to Hon'ble Judge chamber" }] });
  assert.equal(r.unrecognised.length, 1);
  const f3 = sb.db.efiling_filings.find((f) => f.id === "f3");
  assert.equal(f3.status, "pending_scrutiny");
  assert.equal(f3.portal_status_label, "Sent to Hon'ble Judge chamber");
});

test("recordStatus stamps submitted_at once and rejects unknown statuses", async () => {
  const sb = fakeSupabase({ efiling_filings: [{ id: "f9", status: "in_progress", submitted_at: null }], efiling_status_events: [] });
  await recordStatus(sb, sb.db.efiling_filings[0], { status: "submitted", profile, note: "x" });
  assert.ok(sb.db.efiling_filings[0].submitted_at);
  await assert.rejects(() => recordStatus(sb, sb.db.efiling_filings[0], { status: "bogus", profile }));
});
