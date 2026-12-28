// Reads the words in a screenshot on this device with Tesseract (open source, free). The picture is never uploaded.
// The reader itself, about 5 MB, is fetched the first time someone adds a screenshot.
const LIB = 'https://cdn.jsdelivr.net/npm/tesseract.js@6.0.1/dist/tesseract.esm.min.js';
let ready = null, progress = () => {};
const start = () => (ready ||= import(LIB).then(({ default: T }) => T.createWorker('eng', 1, { logger: (m) => m.status === 'recognizing text' && progress(m.progress) })).catch((e) => { ready = null; throw e; }));
/** {text, lines: [{text, confidence, height, top}]} */
export async function readWords(file, onProgress = () => {}) {
  const w = await start(); progress = onProgress;
  const bmp = await createImageBitmap(file), k = Math.min(2, Math.max(0.5, 1300 / bmp.width)), c = document.createElement('canvas'); c.width = bmp.width * k; c.height = bmp.height * k; const g = c.getContext('2d'); g.drawImage(bmp, 0, 0, c.width, c.height);
  const { data } = await w.recognize(c, {}, { text: true, blocks: true });
  const lines = (data.blocks || []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines)).map((l) => ({ text: l.text.trim(), confidence: l.confidence, height: l.bbox.y1 - l.bbox.y0, top: l.bbox.y0 / c.height })).filter((l) => l.text && l.confidence > 35);
  return { text: data.text, lines };
}
export async function stopReading() { if (!ready) return; const w = await ready.catch(() => null); ready = null; w?.terminate(); }
