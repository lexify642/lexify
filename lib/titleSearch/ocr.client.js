"use client";
// Reads an uploaded PDF or image entirely in the browser. Nothing is uploaded to a server here.
// 1. PDFs with a text layer (e-registration Index-II, digitally signed 7/12) → pdf.js text.
// 2. Scanned PDFs / photos → render to canvas → Tesseract OCR in Marathi + English.

const PDFJS_VERSION = "4.10.38";
const MAX_PAGES = 15;

async function pdfjs() {
  const lib = await import("pdfjs-dist");
  lib.GlobalWorkerOptions.workerSrc = `https://cdn.jsdelivr.net/npm/pdfjs-dist@${PDFJS_VERSION}/build/pdf.worker.min.mjs`;
  return lib;
}

let workerPromise = null;
async function ocrWorker(onProgress) {
  if (!workerPromise) {
    workerPromise = (async () => {
      const { createWorker } = await import("tesseract.js");
      return createWorker(["mar", "eng"], 1, { logger: (m) => m.status === "recognizing text" && onProgress?.(m.progress) });
    })();
  }
  return workerPromise;
}

async function ocrImage(source, onProgress) {
  const w = await ocrWorker(onProgress);
  const { data } = await w.recognize(source);
  return data.text || "";
}

// Text layer of an e-PDF: rebuild lines from item positions.
function textFromItems(items) {
  const rows = new Map();
  for (const it of items) {
    if (!it.str) continue;
    const y = Math.round(it.transform[5] / 3) * 3;
    if (!rows.has(y)) rows.set(y, []);
    rows.get(y).push({ x: it.transform[4], s: it.str });
  }
  return [...rows.entries()].sort((a, b) => b[0] - a[0])
    .map(([, r]) => r.sort((a, b) => a.x - b.x).map((c) => c.s).join(" ").replace(/\s+/g, " ").trim())
    .filter(Boolean).join("\n");
}

// Devanagari in many government PDFs uses legacy fonts with no Unicode map → garbage. Detect and OCR instead.
function looksUsable(t) {
  const letters = (t.match(/[A-Za-zऀ-ॿ]/g) || []).length;
  return t.length > 80 && letters / t.length > 0.35;
}

export async function readFile(file, { onStatus, forceOcr = false } = {}) {
  const isPdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);
  if (!isPdf) {
    onStatus?.("Reading image (OCR, Marathi + English)…");
    const text = await ocrImage(file, (p) => onStatus?.(`OCR ${Math.round(p * 100)}%`));
    return { text, method: "ocr", pages: 1 };
  }
  const lib = await pdfjs();
  const pdf = await lib.getDocument({ data: await file.arrayBuffer() }).promise;
  const n = Math.min(pdf.numPages, MAX_PAGES);
  if (!forceOcr) {
    let text = "";
    for (let i = 1; i <= n; i++) {
      onStatus?.(`Reading text layer, page ${i}/${n}…`);
      const page = await pdf.getPage(i);
      text += textFromItems((await page.getTextContent()).items) + "\n\n";
    }
    if (looksUsable(text)) return { text, method: "text", pages: pdf.numPages };
  }
  let text = "";
  for (let i = 1; i <= n; i++) {
    onStatus?.(`OCR page ${i}/${n} (Marathi + English)…`);
    const page = await pdf.getPage(i);
    const vp = page.getViewport({ scale: 2 });
    const canvas = document.createElement("canvas");
    canvas.width = vp.width; canvas.height = vp.height;
    await page.render({ canvasContext: canvas.getContext("2d"), viewport: vp }).promise;
    text += (await ocrImage(canvas, (p) => onStatus?.(`OCR page ${i}/${n}: ${Math.round(p * 100)}%`))) + "\n\n";
    canvas.width = 0; canvas.height = 0;
  }
  return { text, method: "ocr", pages: pdf.numPages };
}
