import { test } from "node:test";
import assert from "node:assert/strict";
import { splitParties, packFromMatter, normalizePack, buildFillValues, findAadhaarLike } from "../../lib/efiling/pack.js";

test("splitParties handles vs / v. / versus and & Anr.", () => {
  assert.deepEqual(splitParties("Ramesh Patil & Anr. vs State of Maharashtra"), {
    petitioners: ["Ramesh Patil"],
    respondents: ["State of Maharashtra"],
  });
  assert.deepEqual(splitParties("A Kumar and B Kumar v. XYZ Ltd"), { petitioners: ["A Kumar", "B Kumar"], respondents: ["XYZ Ltd"] });
  assert.deepEqual(splitParties("Sunita Desai Versus Union of India"), { petitioners: ["Sunita Desai"], respondents: ["Union of India"] });
  assert.deepEqual(splitParties(""), { petitioners: [], respondents: [] });
});

test("packFromMatter pre-fills from matter, client and advocate", () => {
  const pack = packFromMatter(
    {
      parties: "Ramesh Patil vs State Bank of India",
      court: "Civil Judge Senior Division, Pune",
      city: "Pune",
      case_details: { caseType: "Special Civil Suit", suitValuation: "1500000", sections: "CPC Order 37; Contract Act 73", reliefSought: "Recovery" },
    },
    { client: { name: "Ramesh Patil", phone: "9876543210", address: "Kothrud, Pune" }, advocate: { full_name: "Adv. Meera Joshi", email: "m@x.in" } }
  );
  assert.equal(pack.petitioners[0].name, "Ramesh Patil");
  assert.equal(pack.petitioners[0].mobile, "9876543210");
  assert.equal(pack.respondents[0].kind, "organisation");
  assert.equal(pack.court.state, "Maharashtra");
  assert.equal(pack.case.caseType, "Special Civil Suit");
  assert.equal(pack.case.valuation, "1500000");
  assert.equal(pack.advocate.name, "Adv. Meera Joshi");
  assert.deepEqual(pack.acts, [
    { act: "CPC Order", section: "37" },
    { act: "Contract Act", section: "73" },
  ]);
});

test("respondent-side filing puts the client among respondents", () => {
  const pack = packFromMatter({ parties: "XYZ Ltd vs Ramesh Patil", case_details: {} }, { client: { name: "Ramesh Patil", phone: "9" }, filingSide: "respondent" });
  assert.equal(pack.respondents[0].name, "Ramesh Patil");
  assert.equal(pack.respondents[0].mobile, "9");
  assert.equal(pack.petitioners[0].name, "XYZ Ltd");
});

test("normalizePack drops unknown keys and coerces types", () => {
  const p = normalizePack({ court: { state: " MH ", evil: "x" }, case: { urgent: "yes" }, petitioners: [{ name: "A", kind: "alien" }], acts: "nope" });
  assert.equal(p.court.state, "MH");
  assert.equal(p.court.evil, undefined);
  assert.equal(p.case.urgent, true);
  assert.equal(p.petitioners[0].kind, "individual");
  assert.deepEqual(p.acts, []);
});

test("buildFillValues flattens into mapping keys", () => {
  const v = buildFillValues({ petitioners: [{ name: "A" }, { name: "B" }], respondents: [{ name: "C" }], acts: [{ act: "BNS", section: "318" }], case: { urgent: true } });
  assert.equal(v["petitioner.1.name"], "B");
  assert.equal(v["respondent.0.name"], "C");
  assert.equal(v["act.0.section"], "318");
  assert.equal(v["petitioner.count"], "2");
  assert.equal(v["case.urgent"], "yes");
});

test("findAadhaarLike flags 12-digit IDs but not phone numbers or PINs", () => {
  assert.deepEqual(findAadhaarLike({ a: "2345 6789 0123" }), ["a"]);
  assert.deepEqual(findAadhaarLike({ a: "9876543210", b: "411038", c: "+91 9876543210" }), []);
});
