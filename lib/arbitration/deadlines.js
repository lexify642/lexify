// Time limits under the Arbitration and Conciliation Act, 1996. Pure functions.
// Dates are plain "YYYY-MM-DD" strings, so time zones never move a deadline.

const ACT = "CEN-1996-26";
const s = (n) => ({ label: `Section ${n}`, id: `${ACT}:S${n.match(/^\d+[A-Z]*/)[0]}` });

const parse = (d) => (/^\d{4}-\d{2}-\d{2}$/.test(d || "") && !isNaN(Date.parse(`${d}T00:00:00Z`)) ? new Date(`${d}T00:00:00Z`) : null);
const iso = (d) => d.toISOString().slice(0, 10);

export function addDays(date, days) {
  const d = parse(date); if (!d) return null;
  d.setUTCDate(d.getUTCDate() + days);
  return iso(d);
}

/** Calendar months: 31 January + 1 month = last day of February. */
export function addMonths(date, months) {
  const d = parse(date); if (!d) return null;
  const day = d.getUTCDate();
  d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + months);
  d.setUTCDate(Math.min(day, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()));
  return iso(d);
}

export const daysBetween = (a, b) => Math.round((parse(b) - parse(a)) / 86400000);
export const isWeekend = (d) => [0, 6].includes(parse(d)?.getUTCDay());

export const FIELDS = [
  { key: "interim", label: "Interim order before arbitration", help: "Date a court granted protection under section 9" },
  { key: "request", label: "Request for arbitration received", help: "Date the other side received the notice invoking arbitration" },
  { key: "constituted", label: "Learned of the tribunal or a ground to object", help: "Date you came to know, for a challenge to an arbitrator" },
  { key: "appointed", label: "Arbitrators got notice of appointment", help: "Date all arbitrators received it in writing" },
  { key: "pleadings", label: "Pleadings completed", help: "Date the claim and defence were complete" },
  { key: "award", label: "Signed award received", help: "Date the party itself received the signed copy" },
  { key: "corrected", label: "Correction request decided", help: "Only if a request under section 33 was made" },
  { key: "order", label: "Appealable order made", help: "Date of the order under appeal (section 37)" },
];

/** Every deadline that follows from the dates given, earliest first. */
export function deadlines(input = {}) {
  const { international, fastTrack, commercial = true, highCourt } = input;
  const out = [];
  const add = (date, title, section, why, extra = {}) => { if (date) out.push({ date, title, section: section.label, sectionId: section.id, why, ...extra }); };

  if (parse(input.interim)) add(addDays(input.interim, 90), "Begin the arbitration", s("9(2)"),
    "Arbitral proceedings must begin within 90 days of the interim order, or within any longer time the court allows.");
  if (parse(input.request)) add(addDays(input.request, 30), "Agree on the arbitrator, or go to court", s("11(4)"),
    "If the other side has not appointed or agreed within 30 days of receiving the request, an application for appointment can be made. Check whether your clause sets its own procedure and time.", { kind: "from" });
  if (parse(input.constituted)) add(addDays(input.constituted, 15), "Challenge an arbitrator", s("13(2)"),
    "Send written reasons to the tribunal within 15 days of learning of its constitution or of the ground for challenge. The parties may have agreed a different procedure.");
  if (parse(input.appointed)) {
    add(addMonths(input.appointed, 6), "Complete the claim and defence", s("23(4)"), "The statements of claim and defence are to be completed within six months of the arbitrators receiving written notice of appointment.");
    if (fastTrack) add(addMonths(input.appointed, 6), "Fast track award due", s("29B(4)"), "A fast track award is due within six months of the tribunal entering upon the reference. This uses the date of appointment; adjust it if the tribunal entered upon the reference on another day.");
  }
  if (parse(input.pleadings) && !fastTrack && !parse(input.award)) {
    if (international) {
      add(addMonths(input.pleadings, 12), "Award expected", s("29A(1)"), "In an international commercial arbitration 12 months is a target, not a limit that ends the mandate.", { kind: "target" });
    } else {
      add(addMonths(input.pleadings, 12), "Award due", s("29A(1)"), "The award is due within 12 months of the completion of pleadings.");
      add(addMonths(input.pleadings, 18), "Last date with the parties' consent", s("29A(3)"), "The parties can agree to one extension of up to six months. After that the mandate ends unless the court extends it.");
    }
  }
  if (parse(input.award)) {
    add(addDays(input.award, 30), "Ask for a correction or additional award", s("33"), "Within 30 days of receiving the award, unless the parties agreed another period.");
    const from = parse(input.corrected) && input.corrected >= input.award ? input.corrected : input.award;
    const basis = from === input.award ? "receiving the signed award" : "the decision on the section 33 request";
    const three = addMonths(from, 3);
    add(three, "Apply to set aside the award", s("34(3)"), `Three months from ${basis}. Prior notice to the other side is required by section 34(5).`);
    add(addDays(three, 30), "Outer limit to set aside, with sufficient cause", s("34(3)"), "The court can excuse a delay of up to 30 days and no more. Do not plan around this date.", { kind: "outer" });
    add(three, "Enforcement can begin", s("36"), "Once the time to set aside has passed, the award is enforceable like a decree. A pending challenge does not stay it by itself: the court must order a stay.", { kind: "from" });
  }
  if (parse(input.order)) {
    if (commercial) add(addDays(input.order, 60), "File the section 37 appeal", { label: "Section 13, Commercial Courts Act", id: "CEN-2016-4:S13" },
      "Sixty days from the order in a commercial dispute of specified value. Delay is excused only for a short period and for good cause (Government of Maharashtra v. Borse Brothers, 2021 INSC 194).", { caseId: "2021INSC194" });
    else add(addDays(input.order, highCourt === false ? 30 : 90), "File the section 37 appeal", s("37"),
      highCourt === false ? "Thirty days for an appeal to a court other than a High Court (Limitation Act, Article 116)." : "Ninety days for an appeal to a High Court from another court (Limitation Act, Article 116). An appeal within the same High Court is 30 days (Article 117).");
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

export function status(date, today = new Date().toISOString().slice(0, 10)) {
  const d = daysBetween(today, date);
  if (d < 0) return { tone: "red", text: `${-d} day${d === -1 ? "" : "s"} ago` };
  if (d === 0) return { tone: "red", text: "Today" };
  return { tone: d <= 14 ? "amber" : "", text: `In ${d} day${d === 1 ? "" : "s"}` };
}
