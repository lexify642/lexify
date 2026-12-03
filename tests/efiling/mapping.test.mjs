import { test } from "node:test";
import assert from "node:assert/strict";
import { validateMapping, resolveKey, formatDate, SECRET_FIELD_RE } from "../../lib/efiling/mapping.js";

test("valid party mapping passes", () => {
  const r = validateMapping("petitioner", {
    match: { textIncludes: ["Petitioner Details"] },
    repeat: "petitioner",
    fields: [
      { key: "party.{i}.name", target: "css:#pet_name", kind: "text" },
      { key: "party.{i}.state", target: "label:State", kind: "select", waitForOptionsMs: 4000 },
    ],
  });
  assert.equal(r.ok, true, r.errors.join("\n"));
});

test("rejects bad keys, bad targets, no match, secret fields", () => {
  const r = validateMapping("case-details", {
    fields: [
      { key: "rm -rf", target: "#x" },
      { key: "case.caseType", target: "css:#captcha_code" },
    ],
  });
  assert.equal(r.ok, false);
  assert.equal(r.errors.length, 4);
});

test("resolveKey and formatDate", () => {
  assert.equal(resolveKey("party.{i}.name", { role: "respondent", index: 2 }), "respondent.2.name");
  assert.equal(resolveKey("act.{i}.act", { index: 1 }), "act.1.act");
  assert.equal(resolveKey("court.state"), "court.state");
  assert.equal(formatDate("2026-03-09", "dd-mm-yyyy"), "09-03-2026");
  assert.equal(formatDate("2026-03-09", "dd/mm/yyyy"), "09/03/2026");
  assert.equal(formatDate("2026-03-09", "yyyy-mm-dd"), "2026-03-09");
});

test("secret field expression", () => {
  for (const t of ["css:#password", "label:Enter OTP", "css:#captcha", "label:PIN", "name:mpin", "name:aadhaar_no"]) assert.ok(SECRET_FIELD_RE.test(t), t);
  for (const t of ["label:PIN Code", "name:pincode", "css:#pin_code", "css:#footprint", "label:Name"]) assert.ok(!SECRET_FIELD_RE.test(t), t);
});
