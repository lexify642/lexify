"use client";
// Reads .xlsx / .csv in the browser → { sheetNames, read(name) → { headers, rows: [{header: value}] } }.
function parseCsv(text) {
  const rows = []; let row = [], cur = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"' && text[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; }
    else if (ch === '"') q = true;
    else if (ch === ",") { row.push(cur); cur = ""; }
    else if (ch === "\n" || ch === "\r") { if (ch === "\r" && text[i + 1] === "\n") i++; row.push(cur); rows.push(row); row = []; cur = ""; }
    else cur += ch;
  }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  return rows.filter((r) => r.some((c) => c !== ""));
}

const cellValue = (cell) => {
  let v = cell.value;
  if (v && typeof v === "object") {
    if (v instanceof Date) return v.toISOString().slice(0, 10);
    if (v.richText) return v.richText.map((x) => x.text).join("");
    if ("result" in v) return v.result ?? "";
    if ("text" in v) return v.text;
    if (v.hyperlink) return v.hyperlink;
    return cell.text;
  }
  return v ?? "";
};

export async function openSheetFile(file) {
  if (/\.csv$/i.test(file.name)) {
    const grid = parseCsv(await file.text());
    const headers = (grid[0] || []).map((h) => String(h).trim());
    const rows = grid.slice(1).map((r) => Object.fromEntries(headers.map((h, i) => [h, r[i] ?? ""])));
    return { sheetNames: ["CSV"], read: () => ({ headers, rows }) };
  }
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await file.arrayBuffer());
  return {
    sheetNames: wb.worksheets.map((w) => w.name),
    read(name) {
      const ws = wb.getWorksheet(name) || wb.worksheets[0];
      const hdr = [];
      ws.getRow(1).eachCell({ includeEmpty: false }, (cell, i) => { hdr[i] = String(cell.text || "").trim(); });
      const rows = [];
      ws.eachRow({ includeEmpty: false }, (r, n) => {
        if (n === 1) return;
        const o = {};
        hdr.forEach((h, i) => { if (h) o[h] = cellValue(r.getCell(i)); });
        if (Object.values(o).some((x) => x !== "" && x !== null)) rows.push(o);
      });
      return { headers: hdr.filter(Boolean), rows };
    },
  };
}

export async function downloadSheet(name, columns, rows) {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(name.slice(0, 31));
  ws.columns = columns.map((c) => ({ header: c.header, key: c.key, width: Math.min(60, Math.max(12, c.header.length + 4)) }));
  ws.getRow(1).font = { bold: true };
  rows.forEach((r) => ws.addRow(r));
  const buf = await wb.xlsx.writeBuffer();
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
  a.download = `${name}.xlsx`; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}
