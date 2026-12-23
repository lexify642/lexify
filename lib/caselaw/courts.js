// The 25 High Courts, with the codes the open eCourts dataset files them under.
// Safe to import from client and server code.
export const HIGH_COURTS = [
  { code: "9_13", name: "Allahabad High Court" },
  { code: "28_2", name: "Andhra Pradesh High Court" },
  { code: "27_1", name: "Bombay High Court" },
  { code: "19_16", name: "Calcutta High Court" },
  { code: "22_18", name: "Chhattisgarh High Court" },
  { code: "7_26", name: "Delhi High Court" },
  { code: "18_6", name: "Gauhati High Court" },
  { code: "24_17", name: "Gujarat High Court" },
  { code: "2_5", name: "Himachal Pradesh High Court" },
  { code: "1_12", name: "Jammu & Kashmir and Ladakh High Court" },
  { code: "20_7", name: "Jharkhand High Court" },
  { code: "29_3", name: "Karnataka High Court" },
  { code: "32_4", name: "Kerala High Court" },
  { code: "23_23", name: "Madhya Pradesh High Court" },
  { code: "33_10", name: "Madras High Court" },
  { code: "14_25", name: "Manipur High Court" },
  { code: "17_21", name: "Meghalaya High Court" },
  { code: "21_11", name: "Orissa High Court" },
  { code: "10_8", name: "Patna High Court" },
  { code: "3_22", name: "Punjab & Haryana High Court" },
  { code: "8_9", name: "Rajasthan High Court" },
  { code: "11_24", name: "Sikkim High Court" },
  { code: "36_29", name: "Telangana High Court" },
  { code: "16_20", name: "Tripura High Court" },
  { code: "5_15", name: "Uttarakhand High Court" },
];

export const FIRST_YEAR = 1950;
export const courtByCode = (code) => HIGH_COURTS.find((c) => c.code === code) || null;

export function yearOptions(from = FIRST_YEAR, now = new Date()) {
  const out = [];
  for (let y = now.getFullYear(); y >= from; y--) out.push(y);
  return out;
}

/** The Supreme Court's reported judgments are open data too; `year` is the volume year. */
export function supremeCourtPdf(j) {
  if (!j?.pdf || !j?.year || !/^[\w.() -]+\.pdf$/i.test(j.pdf)) return null;
  return `https://indian-supreme-court-judgments.s3.ap-south-1.amazonaws.com/data/pdf/year=${j.year}/english/${encodeURIComponent(j.pdf)}`;
}
