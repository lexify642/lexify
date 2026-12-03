import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { SECRET_FIELD_RE, validateMapping } from "../../lib/efiling/mapping.js";
import { suggestEfilingNo, PAGE_KEYS } from "../../lib/efiling/portals.js";

const require = createRequire(import.meta.url);
const guard = require("../../extension/guard.js");
const core = require("../../extension/mapping-core.js");
const { BUILTIN_MAPPINGS } = require("../../extension/builtin-mappings.js");
const { portalForUrl } = require("../../extension/config.js");

test("extension guard uses the same secret-field rule as the server", () => {
  assert.equal(guard.SECRET_FIELD_RE.source, SECRET_FIELD_RE.source);
});

test("credential-page rule never matches Aadhaar or PIN code fields", () => {
  for (const s of ["Aadhaar No.", "pet_aadhaar", "PIN Code", "pincode"]) assert.ok(!guard.CREDENTIAL_FIELD_RE.test(s), s);
  for (const s of ["Password", "Enter OTP", "captcha", "MPIN"]) assert.ok(guard.CREDENTIAL_FIELD_RE.test(s), s);
});

test("forbidden action words", () => {
  for (const s of ["Final Submit", "Pay Now", "e-Sign", "Verify OTP", "Login", "Proceed to Pay", "Submit"]) assert.ok(guard.FORBIDDEN_ACTION_RE.test(s), s);
  for (const s of ["Add Petitioner", "Save & Next", "Upload", "Next"]) assert.ok(!guard.FORBIDDEN_ACTION_RE.test(s), s);
});

test("e-filing number suggestion matches the server's", () => {
  for (const t of ["eFiling No: SYN12345678902026", "E-Filing Number - EF/2026/1234567", "nothing"]) {
    assert.equal(core.suggestEfilingNo(t), suggestEfilingNo("ecourts", t));
  }
});

test("option matching handles portal wording", () => {
  const opts = (list) => list.map((t, i) => ({ value: String(i), text: t }));
  assert.equal(core.bestOptionIndex(opts(["-- Select --", "Individual", "Organisation"]), "organisation"), 2);
  assert.equal(core.bestOptionIndex(opts(["-- Select --", "S/o", "D/o"]), "D/o"), 2);
  assert.equal(core.bestOptionIndex(opts(["Plaint", "Vakalatnama", "Affidavit"]), "Vakalatnama / Memo of appearance"), 1);
  assert.equal(core.bestOptionIndex(opts(["R.C.S. - Regular Civil Suit", "S.C.S. - Special Civil Suit"]), "Special Civil Suit"), 1);
  assert.equal(core.bestOptionIndex(opts(["Civil Court Senior Division, Pune", "Civil Court Junior Division, Pune"]), "Civil Court Junior Division, Pune"), 1);
  assert.equal(core.bestOptionIndex(opts(["Mumbai City", "Pune"]), "Nagpur"), -1);
  assert.ok(core.isPlaceholderOption({ value: "", text: "-- Select --" }));
  assert.ok(!core.isPlaceholderOption({ value: "MH", text: "Maharashtra" }));
});

test("every built-in practice mapping passes the server validator and is detectable", () => {
  for (const m of BUILTIN_MAPPINGS) {
    assert.ok(PAGE_KEYS.some((p) => p.key === m.pageKey), m.pageKey);
    const r = validateMapping(m.pageKey, m.mapping);
    assert.equal(r.ok, true, `${m.pageKey}: ${r.errors.join("; ")}`);
  }
  const page = { url: "http://localhost:3000/efiling-test/portal.html?page=respondent", text: "Respondent Details Name Address" };
  assert.equal(core.detectPage(BUILTIN_MAPPINGS, page).pageKey, "respondent");
  assert.equal(core.detectPage(BUILTIN_MAPPINGS, { url: "x", text: "nothing" }), null);
});

test("portal recognition is limited to configured origins", () => {
  assert.equal(portalForUrl("https://efiling.ecourts.gov.in/maha/efiling")?.key, "ecourts");
  assert.equal(portalForUrl("http://localhost:3000/efiling-test/portal.html")?.key, "synthetic");
  assert.equal(portalForUrl("http://localhost:3000/cases"), null);
  assert.equal(portalForUrl("https://evil.example/efiling.ecourts.gov.in"), null);
});
