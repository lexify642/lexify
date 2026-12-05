"use client";
import { FileDown } from "lucide-react";

// Builds a simple Word file in the browser (docx package is already a dependency).
export default function DownloadDocx({ title, text, font = "Times New Roman", label = "Word" }) {
  async function go() {
    const { Document, Packer, Paragraph, TextRun, HeadingLevel, AlignmentType } = await import("docx");
    const paras = String(text || "").split(/\n/).map((line) =>
      new Paragraph({ children: [new TextRun({ text: line, font, size: 24 })], spacing: { after: 120, line: 360 }, alignment: AlignmentType.JUSTIFIED }));
    const doc = new Document({
      sections: [{
        properties: { page: { margin: { top: 1440, bottom: 1440, left: 1440, right: 1440 } } },
        children: [new Paragraph({ heading: HeadingLevel.HEADING_1, alignment: AlignmentType.CENTER, children: [new TextRun({ text: title, bold: true, font, size: 28 })], spacing: { after: 240 } }), ...paras],
      }],
    });
    const blob = await Packer.toBlob(doc);
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${title.replace(/[^\wऀ-૿ -]+/g, "").slice(0, 80) || "draft"}.docx`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  return <button type="button" className="lx-btn sm" onClick={go}><FileDown size={14} /> {label}</button>;
}
