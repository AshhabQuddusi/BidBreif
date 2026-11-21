import { copyFile, mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const pdf = dirname(require.resolve("pdfjs-dist/package.json"));
const ocr = dirname(require.resolve("tesseract.js/package.json"));
const core = dirname(createRequire(join(ocr,"package.json")).resolve("tesseract.js-core/package.json"));
const english = dirname(require.resolve("@tesseract.js-data/eng/package.json"));
const destination = "public/readers";
await mkdir(destination,{recursive:true});
const files = [
  [pdf,"build/pdf.worker.min.mjs"], [pdf,"build/pdf.renderer.min.mjs"], [ocr,"dist/worker.min.js"],
  [core,"tesseract-core-lstm.wasm.js"], [english,"4.0.0_best_int/eng.traineddata.gz"]
];
for (const [base,path] of files) await copyFile(join(base,path),join(destination,path.split("/").at(-1)));
