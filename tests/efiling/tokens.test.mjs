import { test } from "node:test";
import assert from "node:assert/strict";
import { generateToken, looksLikeToken, hashSecret, generatePairingCode, normalizePairingCode, compareVersions } from "../../lib/efiling/tokens.js";

test("tokens are prefixed, random and hash deterministically", () => {
  const a = generateToken();
  const b = generateToken();
  assert.ok(looksLikeToken(a));
  assert.notEqual(a, b);
  assert.equal(hashSecret(a), hashSecret(a));
  assert.equal(hashSecret(a).length, 64);
  assert.ok(!looksLikeToken("Bearer nope"));
});

test("pairing codes normalise and reject ambiguous characters", () => {
  const code = generatePairingCode();
  assert.match(code, /^[A-Z2-9]{5}-[A-Z2-9]{5}$/);
  assert.equal(normalizePairingCode(code.toLowerCase().replace("-", " ")), code);
  assert.equal(normalizePairingCode("ABCDE-FGH10"), null); // 1 and 0 are not in the alphabet
  assert.equal(normalizePairingCode("short"), null);
});

test("compareVersions", () => {
  assert.equal(compareVersions("1.0.0", "1.0.0"), 0);
  assert.equal(compareVersions("1.2.0", "1.10.0"), -1);
  assert.equal(compareVersions("2.0", "1.9.9"), 1);
});
