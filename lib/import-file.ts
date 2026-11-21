import { scanSensitive } from "./intake";

async function readImage(input: Blob | HTMLCanvasElement): Promise<string> {
  const {createWorker, OEM} = await import("tesseract.js");
  const base = new URL("/readers/",window.location.origin).href;
  const worker = await createWorker("eng", OEM.LSTM_ONLY, {
    workerPath:base+"worker.min.js",corePath:base+"tesseract-core-lstm.wasm.js",
    langPath:base,cacheMethod:"none",workerBlobURL:false
  });
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    const result = await Promise.race([
      worker.recognize(input),
      new Promise<never>((_,reject)=>{timeout=setTimeout(()=>reject(new Error("Reading timed out. Try a clearer scan or paste its text.")),45000);})
    ]);
    return result.data.text;
  } finally { clearTimeout(timeout); await worker.terminate(); }
}

export async function readDocument(file:File):Promise<string> {
  if (file.size > 8*1024*1024 || !file.size) throw new Error("Select a nonempty synthetic document under 8 MB.");
  const ext = file.name.split(".").pop()?.toLowerCase();
  let text = "";
  if (ext === "txt") text = await file.text();
  else if (ext === "pdf") {
    const pdfjs = await import("pdfjs-dist");
    pdfjs.GlobalWorkerOptions.workerSrc="/readers/pdf.worker.min.mjs";
    pdfjs.GlobalWorkerOptions.rendererSrc="/readers/pdf.renderer.min.mjs";
    const loading = pdfjs.getDocument({data:await file.arrayBuffer(),useSystemFonts:true});
    const pdf = await loading.promise;
    try {
      if (pdf.numPages > 6) throw new Error("Choose a synthetic document of six pages or fewer.");
      for (let i=1;i<=pdf.numPages;i++) {
        const page = await pdf.getPage(i);
        const content = await page.getTextContent();
        let pageText = content.items.map(item=>"str" in item ? item.str+(item.hasEOL ? "\n":" ") : "").join("");
        if (pageText.trim().length < 12) {
          const native = page.getViewport({scale:1});
          const viewport = page.getViewport({scale:Math.min(2,2000/Math.max(native.width,native.height))});
          const canvas = document.createElement("canvas");
          canvas.width=Math.ceil(viewport.width); canvas.height=Math.ceil(viewport.height);
          await page.render({canvas,viewport}).promise;
          pageText = await readImage(canvas);
        }
        text += pageText + "\n";
        page.cleanup();
      }
    } finally { await loading.destroy(); }
  } else if (["png","jpg","jpeg"].includes(ext ?? "")) {
    const bitmap = await createImageBitmap(file);
    const pixels = bitmap.width * bitmap.height;
    bitmap.close();
    if (pixels > 12_000_000) throw new Error("Resize this scan to 12 megapixels or less and retry.");
    text = await readImage(file);
  } else throw new Error("Choose a TXT, PDF, PNG or JPEG document.");
  if (text.trim().length < 8) throw new Error("The document is unreadable. Upload a clearer copy or paste its transcription.");
  if (text.length > 18000) throw new Error("The document exceeds 18,000 characters. Import a shorter excerpt.");
  if (scanSensitive(text)) throw new Error("A phone or Social Security number was detected. Use a synthetic document.");
  return text.trim();
}
