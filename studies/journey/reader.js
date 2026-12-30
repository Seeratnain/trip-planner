// The better free reader from ../models-lab (PP-OCRv6 tiny, Apache-2.0), used only by the Collect prototypes. It runs on this device; the picture is never uploaded.
// About 47 MB before compression, fetched the first time a screenshot is added. If it cannot start, the small reader takes over. The rest of the app still uses the small reader in ../next/collect/ocr.js.
let ready = null;
const start = () => (ready ||= import('../models-lab/readers.js').then(({ readers }) => readers.find((r) => r.id === 'paddle-tiny-960').load()).catch(async () => { const old = await import('../next/collect/ocr.js'); return { read: (file) => old.readWords(file), free: () => old.stopReading() }; }));
export async function readWords(file, onProgress = () => {}) { const r = await start(), got = await r.read(file); onProgress(1); return got; }
export async function stopReading() { if (!ready) return; const r = await ready.catch(() => null); ready = null; await r?.free(); }
