// Packs the Filing Assistant browser extension (./extension) into public/downloads so the
// E-Filing → Extension tab can offer it as a one-click download. Runs before every build.
import { readdir, readFile, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import JSZip from "jszip";

const root = path.resolve("extension");
const out = path.resolve("public/downloads/lexifyi-filing-assistant.zip");
const zip = new JSZip();
const folder = zip.folder("lexifyi-filing-assistant");

async function add(dir, rel = "") {
  for (const ent of await readdir(dir, { withFileTypes: true })) {
    if (ent.name.startsWith(".")) continue;
    const full = path.join(dir, ent.name);
    const r = rel ? `${rel}/${ent.name}` : ent.name;
    if (ent.isDirectory()) await add(full, r);
    else folder.file(r, await readFile(full));
  }
}

try {
  await add(root);
  await mkdir(path.dirname(out), { recursive: true });
  await writeFile(out, await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" }));
  console.log("[extension] packed", out);
} catch (err) {
  console.warn("[extension] could not pack the extension:", err.message);
}
