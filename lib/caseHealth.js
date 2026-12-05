import "server-only";
import { analyse } from "@/lib/intelligence/engine";
import { completeJson, aiConfigured } from "@/lib/ai/complete";
import { CASE_DOCS as DOCS_BY_TYPE } from "@/lib/caseDocs";

// Case health check: reads everything saved in a matter (client interview, records, drafts,
// documents, tasks, hearings, filings), runs Case Intelligence on the interview facts, and
// returns a checklist of what is in place / missing, the next documents and notices, and a strategy.


const STEPS_BY_TYPE = {
  civil: [["Send a legal notice to the opposite party", "legal notice"], ["Prepare the plaint", "plaint"], ["Interim injunction application, if urgent", "injunction"]],
  property: [["Complete the title search and report", null, "/title-search"], ["Legal notice / public notice", "notice"], ["Suit for declaration and injunction", "plaint"]],
  criminal_accused: [["Anticipatory bail (BNSS s.482) if arrest is apprehended", "anticipatory bail"], ["Regular bail (BNSS s.480 / s.483) if in custody", "bail application"], ["Discharge / quashing, if the facts do not make out the offence", "discharge"]],
  criminal_complainant: [["Complaint to the police / FIR (BNSS s.173)", "complaint"], ["Private complaint before the Magistrate (BNSS s.223) if police do not act", "criminal complaint"], ["Application under BNSS s.175(3) for directions to register FIR", "application"]],
  cheque: [["Statutory demand notice under s.138 NI Act within 30 days of the return memo", "notice 138"], ["Complaint under s.138 NI Act within 1 month after the 15-day notice period", "138 complaint"]],
  family: [["Petition before the Family Court", "petition"], ["Interim maintenance application", "maintenance"]],
  consumer: [["Notice to the opposite party", "legal notice"], ["Consumer complaint (Consumer Protection Act, 2019)", "consumer complaint"]],
  labour: [["Demand notice / representation to the employer", "notice"], ["Application / reference before the Labour authority", "application"]],
  other: [["Legal notice", "legal notice"], ["Main petition / application", "petition"]],
};

function typeOf(iv, matter) {
  const t = String(iv.matterType || "").toLowerCase();
  if (t) return t;
  const f = `${matter.filing_type || ""} ${iv.facts || ""}`.toLowerCase();
  if (/cheque|138/.test(f)) return "cheque";
  if (/fir|police|accused|bail|offence|ipc|bns/.test(f)) return "criminal";
  if (/land|plot|7\/12|sale deed|property|flat/.test(f)) return "property";
  if (/divorce|maintenance|custody|matrimon/.test(f)) return "family";
  if (/consumer|defect|deficiency/.test(f)) return "consumer";
  return "civil";
}

const yearsSince = (d) => (d ? (Date.now() - new Date(d).getTime()) / (365.25 * 864e5) : null);

export async function runHealthCheck(sb, caseNo) {
  const { data: matter } = await sb.from("matters").select("*").eq("display_no", caseNo).maybeSingle();
  if (!matter) return null;
  const [client, recs, drafts, atts, tasks, appts, filings] = await Promise.all([
    matter.client_id ? sb.from("clients").select("name,phone,address").eq("id", matter.client_id).maybeSingle().then((r) => r.data) : null,
    sb.from("matter_records").select("kind,title,data,updated_at").eq("matter_id", matter.id).order("updated_at", { ascending: false }).then((r) => r.data || []),
    sb.from("drafts").select("id,title,type,updated_at").eq("matter_id", matter.id).then((r) => r.data || []),
    sb.from("attachments").select("id,name,category").eq("linked_matter_id", matter.id).then((r) => r.data || []),
    sb.from("tasks").select("title,status,due_date").eq("matter_id", matter.id).then((r) => r.data || []),
    sb.from("appointments").select("title,event_date,status").eq("matter_id", matter.id).then((r) => r.data || []),
    sb.from("efiling_filings").select("id,status").eq("matter_id", matter.id).then((r) => r.data || []).catch(() => []),
  ]);
  const iv = recs.find((r) => r.kind === "interview")?.data || {};
  const has = (k) => recs.some((r) => r.kind === k);
  const type = typeOf(iv, matter);
  const side = iv.side || "";
  const today = new Date().toISOString().slice(0, 10);
  const checks = [];
  const add = (group, label, status, detail, action) => checks.push({ group, label, status, detail, action });

  // Client & facts
  add("Client & facts", "Client contact details", client?.phone && client?.address ? "ok" : "missing", client ? `${client.name}${client.phone ? " · " + client.phone : ""}` : "No client linked to the matter.", { label: "Edit matter", href: `/cases/${encodeURIComponent(caseNo)}?tab=client` });
  add("Client & facts", "Client interview recorded", (iv.facts || "").length >= 100 ? "ok" : (iv.facts ? "warning" : "missing"), iv.facts ? `${iv.facts.length} characters of facts` : "Take the client's interview first.", { label: "Open interview", href: `/cases/${encodeURIComponent(caseNo)}?tab=interview` });
  add("Client & facts", "Opposite party identified", iv.opponent ? "ok" : "missing", iv.opponent || "Name and address of the opposite party are not recorded.");
  add("Client & facts", "Date of incident / cause of action", iv.incidentDate ? "ok" : "missing", iv.incidentDate || "Needed for limitation and for the law in force on that date.");
  add("Client & facts", "Relief the client wants", iv.relief ? "ok" : "missing", iv.relief || "Record what the client wants out of the case.");
  add("Client & facts", "Witnesses identified", iv.witnesses ? "ok" : "warning", iv.witnesses || "No witnesses recorded.");

  // Limitation
  const yrs = yearsSince(iv.incidentDate);
  if (yrs != null && type !== "criminal") {
    add("Limitation", "Limitation period", yrs > 3 ? "warning" : "ok",
      yrs > 3 ? `${yrs.toFixed(1)} years since the cause of action — check the Article that applies; the residuary period for most suits is 3 years (Limitation Act, Art. 113). Consider s.5 / s.14 / acknowledgment (s.18).` : `${yrs.toFixed(1)} years since the cause of action.`,
      { label: "Limitation table", href: `/library/fees?tab=limitation&case=${encodeURIComponent(caseNo)}` });
  }
  if (type === "cheque" && iv.returnMemoDate) {
    const days = (Date.now() - new Date(iv.returnMemoDate).getTime()) / 864e5;
    add("Limitation", "s.138 notice window (30 days from return memo)", days <= 30 ? "warning" : (iv.noticeSent === "yes" ? "ok" : "missing"), `${Math.floor(days)} days since the return memo.`);
  }

  // Documents
  const need = DOCS_BY_TYPE[type] || DOCS_BY_TYPE.other;
  const haveDocs = new Set(iv.docsHave || []);
  const missingDocs = need.filter((d) => !haveDocs.has(d));
  add("Documents", "Documents with the client", missingDocs.length ? "missing" : "ok", missingDocs.length ? `Still to collect: ${missingDocs.join("; ")}` : "All usual documents are with the client.");
  add("Documents", "Documents uploaded to the matter", atts.length ? "ok" : "missing", atts.length ? `${atts.length} file(s) uploaded` : "No document is uploaded to this matter yet.", { label: "Documents", href: `/cases/${encodeURIComponent(caseNo)}?tab=documents` });
  if (type === "property") add("Documents", "Title search", has("title_search") ? "ok" : "missing", has("title_search") ? "A title search is saved in this matter." : "No title search yet.", { label: "Title Search", href: `/title-search?case=${encodeURIComponent(caseNo)}` });

  // Drafting & notices
  const titles = drafts.map((d) => `${d.title} ${d.type}`.toLowerCase()).join(" | ");
  add("Drafting & notices", "Vakalatnama / authority", /vakal|authority|memo of appearance/.test(titles) ? "ok" : "missing", "Needed before appearing.", { label: "Draft it", href: `/legal-drafts?q=vakalatnama` });
  if (["civil", "property", "consumer", "labour", "cheque"].includes(type)) {
    add("Drafting & notices", "Pre-litigation notice", iv.noticeSent === "yes" || /notice/.test(titles) ? "ok" : "missing",
      iv.govtParty === "yes" ? "Government is a party — notice under s.80 CPC (two months) is mandatory before suit, unless leave is taken." : "Notice not sent yet.",
      { label: "Notice templates", href: `/legal-drafts?q=${encodeURIComponent(type === "cheque" ? "notice 138" : "legal notice")}` });
  }
  add("Drafting & notices", "Drafts linked to the matter", drafts.length ? "ok" : "warning", drafts.length ? drafts.slice(0, 4).map((d) => d.title).join(", ") : "No draft is linked yet.", { label: "Drafting Engine", href: `/drafting?mode=guided&case=${encodeURIComponent(caseNo)}` });

  // Court & fees
  if (["civil", "property", "consumer", "family"].includes(type)) add("Court & fees", "Court fee computed", has("court_fee") ? "ok" : "missing", has("court_fee") ? recs.find((r) => r.kind === "court_fee").title : "No court-fee calculation saved.", { label: "Court fee", href: `/library/fees?case=${encodeURIComponent(caseNo)}` });
  add("Court & fees", "Next date / hearing", matter.hearing_date && matter.hearing_date >= today ? "ok" : "warning", matter.hearing_date ? `Next date ${matter.hearing_date}` : "No next date is set.", { label: "Calendar", href: "/calendar" });
  add("Court & fees", "Case Intelligence report", has("intelligence") ? "ok" : "warning", has("intelligence") ? "Saved in the matter." : "Not run yet — the health check runs it below.", { label: "Case Intelligence", href: `/intelligence?case=${encodeURIComponent(caseNo)}` });
  if (/filing|filed|registration/i.test(matter.stage || "") || iv.stage === "to_file") add("Court & fees", "E-filing", filings.length ? "ok" : "warning", filings.length ? `${filings.length} filing(s)` : "No e-filing started.", { label: "E-Filing", href: `/cases/${encodeURIComponent(caseNo)}/efiling` });
  if (type === "criminal") {
    add("Criminal", "FIR / crime details", iv.firNo ? "ok" : "missing", iv.firNo ? `FIR ${iv.firNo}${iv.policeStation ? ", " + iv.policeStation : ""}` : "FIR number and police station not recorded.");
    if (side === "accused") add("Criminal", "Custody status", iv.custody ? "ok" : "missing", iv.custody ? `Client is ${iv.custody}` : "Record whether the client is in custody — decides anticipatory vs regular bail.");
  }

  // Work
  const overdue = tasks.filter((t) => t.status !== "Completed" && t.due_date && t.due_date < today);
  add("Work", "Overdue tasks", overdue.length ? "missing" : "ok", overdue.length ? overdue.map((t) => t.title).slice(0, 4).join(", ") : "No overdue task.", { label: "Tasks", href: `/cases/${encodeURIComponent(caseNo)}?tab=tasks` });

  // Intelligence on the interview facts
  let intel = null;
  const facts = [iv.facts, iv.opponent ? `Opposite party: ${iv.opponent}.` : ""].filter(Boolean).join(" ");
  if (facts.length >= 30) {
    try {
      const rep = await analyse(sb, { facts, incidentDate: iv.incidentDate || null, location: iv.place || "", side: ["complainant", "accused"].includes(side) ? side : null, topElements: 3, topJudgments: 2 });
      intel = {
        governing_law: rep.governing_law,
        matches: rep.matches.slice(0, 5).map((m) => ({
          id: m.id, name: m.name, act: m.act, kind: m.kind, covered: m.covered, total: m.total,
          provisions: m.provisions.slice(0, 3).map((p) => ({ section_id: p.section_id, act: p.act, section: p.section, offence: p.offence, cognizable: p.cognizable, bailable: p.bailable, triable_by: p.triable_by, punishment: p.punishment })),
          missing: m.ingredients.filter((g) => !g.shown).map((g) => ({ ingredient: g.ingredient, evidence: g.evidence })),
          defences: m.defences.slice(0, 4).map((d) => d.defence || d.name || d.text).filter(Boolean),
        })),
      };
      for (const m of intel.matches.slice(0, 3)) {
        if (m.missing.length) add("Proof", `Ingredients not yet shown — ${m.name}`, "warning", m.missing.map((g) => `${g.ingredient}${g.evidence.length ? ` (evidence: ${g.evidence.slice(0, 2).join(", ")})` : ""}`).join("; "));
      }
    } catch (e) { console.error("[health] analyse", e?.message); }
  }

  // Next steps
  const key = type === "criminal" ? `criminal_${side === "accused" ? "accused" : "complainant"}` : type;
  const steps = (STEPS_BY_TYPE[key] || STEPS_BY_TYPE.other).map(([label, q, href]) => ({ label, href: href ? `${href}?case=${encodeURIComponent(caseNo)}` : `/legal-drafts?q=${encodeURIComponent(q)}` }));
  if (iv.govtParty === "yes" && type !== "criminal") steps.unshift({ label: "Notice under s.80 CPC to the Government (two months before suit)", href: "/legal-drafts?q=80" });
  if (missingDocs.length) steps.push({ label: `Collect: ${missingDocs.slice(0, 3).join(", ")}`, href: `/cases/${encodeURIComponent(caseNo)}?tab=documents` });

  // Optional AI strategy
  let ai = null;
  if (aiConfigured() && facts.length >= 30) {
    try {
      ai = await completeJson(`You are a senior Indian litigation advocate (Maharashtra practice). Using ONLY the facts below, give a practical strategy.
Return JSON: {"summary":"2-3 sentences","strategy":["5-8 short points"],"next_documents":["documents to draft next, in order"],"notices":["notices to send with the provision and time limit"],"risks":["main risks / weaknesses"],"questions":["questions still to ask the client"]}.
Cite only real provisions (BNS/BNSS/BSA for facts after 1-7-2024, IPC/CrPC/Evidence Act before; CPC; Limitation Act; NI Act; Specific Relief Act; TPA; MLRC). Do not invent case law.
MATTER: ${matter.parties} · ${matter.number || ""} · ${matter.court || ""} · stage ${matter.stage || ""}
CLIENT ACTS AS: ${side || "not stated"} · TYPE: ${type}
INTERVIEW: ${JSON.stringify(iv).slice(0, 6000)}
MATCHED LAW: ${JSON.stringify(intel?.matches?.map((m) => ({ name: m.name, provisions: m.provisions.map((p) => `${p.act} ${p.section}`), missing: m.missing.map((x) => x.ingredient) })) || []).slice(0, 3000)}`, { maxTokens: 1800 });
    } catch (e) { console.error("[health] ai", e?.message); }
  }

  const scored = checks.filter((c) => c.status !== "na");
  const score = Math.round((scored.filter((c) => c.status === "ok").length / Math.max(1, scored.length)) * 100);
  return {
    generatedAt: new Date().toISOString(), caseNo, type, side, score,
    counts: { ok: scored.filter((c) => c.status === "ok").length, warning: scored.filter((c) => c.status === "warning").length, missing: scored.filter((c) => c.status === "missing").length },
    checks, steps, intel, ai,
  };
}
