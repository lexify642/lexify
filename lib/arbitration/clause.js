// Builds an arbitration clause for Indian contracts. Pure functions.
// The checklist behind it is adapted from "indian-contracts-drafting-litigation"
// (MIT, © 2026 Rushikesh R. Mahajan). See THIRD_PARTY_NOTICES.md.

export const RULES = [
  { key: "adhoc", label: "No institution (ad hoc)" },
  { key: "MCIA", label: "MCIA, Mumbai", name: "the Mumbai Centre for International Arbitration", rules: "the MCIA Rules" },
  { key: "DIAC", label: "DIAC, Delhi", name: "the Delhi International Arbitration Centre", rules: "the DIAC (Arbitration Proceedings) Rules" },
  { key: "IIAC", label: "IIAC, New Delhi", name: "the India International Arbitration Centre", rules: "the arbitration regulations of the India International Arbitration Centre" },
  { key: "SIAC", label: "SIAC, Singapore", name: "the Singapore International Arbitration Centre", rules: "the SIAC Rules" },
  { key: "ICC", label: "ICC", name: "the International Chamber of Commerce", rules: "the ICC Rules of Arbitration" },
  { key: "LCIA", label: "LCIA, London", name: "the London Court of International Arbitration", rules: "the LCIA Rules" },
];

export const DEFAULTS = { seat: "", venue: "", rules: "adhoc", arbitrators: "1", language: "English", law: "India", negotiate: "30", mediate: false, fastTrack: false, confidential: true, interim: true, foreignSeat: false };

export function buildClause(o) {
  const v = { ...DEFAULTS, ...o };
  const seat = v.seat.trim() || "[seat of arbitration]";
  const inst = RULES.find((r) => r.key === v.rules && r.key !== "adhoc");
  const days = Math.min(180, Math.max(0, parseInt(v.negotiate, 10) || 0));
  const c = [];

  if (days || v.mediate) {
    c.push(`${days ? `The Parties shall first try to settle any dispute arising out of or in connection with this Agreement by good faith discussions between their senior representatives for ${days} days from a written notice of the dispute.` : "A Party shall give written notice of any dispute arising out of or in connection with this Agreement."}${v.mediate ? " If it is not settled, the Parties shall refer the dispute to mediation under the Mediation Act, 2023." : ""} Nothing in this sub-clause prevents a Party from seeking urgent interim relief.`);
  }
  c.push(`Any dispute, controversy or claim arising out of or in connection with this Agreement, including any question about its existence, validity, interpretation, breach or termination${c.length ? ", that is not so settled," : ""} shall be referred to and finally resolved by arbitration ${inst ? `administered by ${inst.name} in accordance with ${inst.rules} in force when the arbitration begins, which are deemed to be incorporated by reference in this clause` : v.foreignSeat ? "in accordance with the arbitration law of the seat" : "in accordance with the Arbitration and Conciliation Act, 1996"}.`);
  c.push(`The seat of the arbitration shall be ${seat}. ${v.venue.trim() && v.venue.trim().toLowerCase() !== v.seat.trim().toLowerCase() ? `Hearings may be held at ${v.venue.trim()} as a convenient venue, which shall not change the seat.` : "Hearings may be held at any other place or by video conference for convenience, which shall not change the seat."}${v.foreignSeat ? "" : ` The courts at ${seat} shall have exclusive jurisdiction over all applications arising out of the arbitration.`}`);
  if (v.arbitrators === "3") c.push(`The tribunal shall consist of three arbitrators. The claimant and the respondent shall each nominate one arbitrator, and the two so nominated shall nominate the presiding arbitrator within 30 days of the second nomination. ${inst ? `Any nomination not made in time shall be made by ${inst.name}.` : v.foreignSeat ? "Any appointment not made in time shall be made by the appointing authority under the law of the seat." : "Any appointment not made in time shall be made under section 11 of the Arbitration and Conciliation Act, 1996."}`);
  else c.push(`The tribunal shall consist of a sole arbitrator appointed by mutual written agreement of the Parties. ${inst ? `If they do not agree within 30 days of a request, the arbitrator shall be appointed by ${inst.name}.` : v.foreignSeat ? "If they do not agree within 30 days of a request, the arbitrator shall be appointed under the law of the seat." : "If they do not agree within 30 days of a request, the arbitrator shall be appointed under section 11 of the Arbitration and Conciliation Act, 1996."}`);
  c.push("Every arbitrator shall be independent and impartial and shall disclose in writing any circumstance likely to give rise to justifiable doubts on that score.");
  c.push(`The language of the arbitration shall be ${v.language.trim() || "English"}. This Agreement is governed by the laws of ${v.law.trim() || "India"}, and this arbitration agreement is governed by ${v.foreignSeat ? "the law of the seat" : "the laws of India"}.`);
  if (v.fastTrack && !v.foreignSeat) c.push("The Parties agree to the fast track procedure in section 29B of the Arbitration and Conciliation Act, 1996.");
  if (v.interim) c.push(v.foreignSeat
    ? "A Party may apply to any competent court for interim relief in aid of the arbitration. The Parties do not exclude sections 9, 27 and 37(1)(a) and 37(3) of the Arbitration and Conciliation Act, 1996."
    : `A Party may apply to the courts at ${seat} for interim relief under section 9 of the Arbitration and Conciliation Act, 1996 before or during the arbitration.`);
  if (v.confidential) c.push("The Parties shall keep the arbitration, its documents and the award confidential, except where disclosure is needed to enforce or challenge the award or is required by law.");
  c.push("The award shall be reasoned, final and binding on the Parties. The tribunal shall decide the costs of the arbitration. This clause survives the termination of this Agreement.");
  return `DISPUTE RESOLUTION\n\n${c.map((x, i) => `${i + 1}. ${x}`).join("\n\n")}`;
}

/** Points to settle before using the clause. Cases are ones in the LEXIFYI database. */
export function clauseNotes(o) {
  const v = { ...DEFAULTS, ...o };
  const out = [];
  if (!v.seat.trim()) out.push({ level: "miss", text: "Name the seat. It decides which court supervises the arbitration.", caseId: "2019INSC1349", caseName: "BGS SGS Soma v. NHPC" });
  if (v.foreignSeat) out.push({ level: "info", text: "Two Indian parties can choose a foreign seat, but the award is then enforced as a foreign award.", caseId: "2021INSC264", caseName: "PASL Wind Solutions v. GE Power" });
  out.push({ level: "info", text: "Do not let one party alone appoint the sole arbitrator.", caseId: "2019INSC1285", caseName: "Perkins Eastman v. HSCC" });
  out.push({ level: "info", text: "Some disputes cannot be arbitrated, such as criminal, matrimonial and insolvency matters.", caseId: "2020INSC697", caseName: "Vidya Drolia v. Durga Trading" });
  if (v.fastTrack && v.arbitrators === "3") out.push({ level: "warn", text: "Fast track normally uses a sole arbitrator and written submissions. Three arbitrators will slow it down." });
  if (v.rules !== "adhoc") out.push({ level: "info", text: "Compare this with the institution's current model clause before signing." });
  out.push({ level: "info", text: "The agreement should be properly stamped. An unstamped one can be impounded until duty is paid." });
  return out;
}
