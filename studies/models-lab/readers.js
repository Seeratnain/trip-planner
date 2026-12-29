// Candidate screenshot readers for the comparison. Nothing in the app imports this file.
// Every reader: { id, label, licence, needs, load(opts) -> { read(blob) -> { lines?, names?, text } , free() } }
const TF = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.4.0';
const V = new URL('./vendor/', import.meta.url).href;
export const tf = () => import(TF);
const toLines = (items, h) => items.map((i) => ({ text: i.text.trim(), confidence: (i.score ?? 1) * 100, height: Math.max(...i.poly.map((p) => p[1])) - Math.min(...i.poly.map((p) => p[1])), top: Math.min(...i.poly.map((p) => p[1])) / h, y: Math.min(...i.poly.map((p) => p[1])), x: Math.min(...i.poly.map((p) => p[0])), w: Math.max(...i.poly.map((p) => p[0])) - Math.min(...i.poly.map((p) => p[0])) })).filter((l) => l.text && l.confidence > 35);

const tesseract = (id, label, langs, needs) => ({ id, label, licence: 'Apache-2.0', needs, async load() {
  const { default: T } = await import('https://cdn.jsdelivr.net/npm/tesseract.js@6.0.1/dist/tesseract.esm.min.js'), w = await T.createWorker(langs, 1);
  return { async read(blob) { // same steps as studies/next/collect/ocr.js
    const bmp = await createImageBitmap(blob), k = Math.min(2, Math.max(0.5, 1300 / bmp.width)), c = document.createElement('canvas'); c.width = bmp.width * k; c.height = bmp.height * k; c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    const { data } = await w.recognize(c, {}, { text: true, blocks: true });
    const lines = (data.blocks || []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines)).map((l) => ({ text: l.text.trim(), confidence: l.confidence, height: l.bbox.y1 - l.bbox.y0, top: l.bbox.y0 / c.height, y: l.bbox.y0, x: l.bbox.x0, w: l.bbox.x1 - l.bbox.x0 })).filter((l) => l.text && l.confidence > 35);
    return { text: data.text, lines };
  }, free: () => w.terminate() };
} });

const paddle = (id, label, det, rec, backend, limit) => ({ id, label, licence: 'Apache-2.0', needs: backend === 'webgpu' ? 'webgpu' : 'any', async load() {
  const { PaddleOCR } = await import('./vendor/paddle.js'), asset = (m) => ({ url: `${V}${m}.tar` });
  const make = (r) => PaddleOCR.create({ textDetectionModelName: det, textDetectionModelAsset: asset(det), textRecognitionModelName: r, textRecognitionModelAsset: asset(r), ortOptions: { backend, wasmPaths: V, numThreads: 1, simd: true } });
  const ocrs = []; for (const r of [].concat(rec)) ocrs.push(await make(r));
  return { async read(blob) {
    const res = []; for (const o of ocrs) res.push((await o.predict(blob, limit ? { textDetLimitSideLen: limit, textDetLimitType: 'max' } : {}))[0]);
    // With two scripts, keep whichever recogniser was surer of each line.
    const items = res[0].items.map((it, i) => { const other = res[1]?.items.find((x) => Math.abs(x.poly[0][1] - it.poly[0][1]) < 6 && Math.abs(x.poly[0][0] - it.poly[0][0]) < 6); return other && /\p{Script=Devanagari}/u.test(other.text) && other.score > it.score ? other : it; });
    const lines = toLines(items, res[0].image.height).sort((a, b) => a.top - b.top); return { lines, text: lines.map((l) => l.text).join('\n') };
  }, free: () => Promise.all(ocrs.map((o) => o.dispose())) };
} });

const florence = { id: 'florence', label: 'Florence-2 base', licence: 'MIT', needs: 'webgpu', async load() {
  const { Florence2ForConditionalGeneration, AutoProcessor, RawImage } = await tf(), id = 'onnx-community/Florence-2-base-ft';
  const [model, proc] = await Promise.all([Florence2ForConditionalGeneration.from_pretrained(id, { device: 'webgpu', dtype: { embed_tokens: 'fp16', vision_encoder: 'fp16', encoder_model: 'q4', decoder_model_merged: 'q4' } }), AutoProcessor.from_pretrained(id)]);
  return { async read(blob) {
    const image = await RawImage.fromBlob(blob), task = '<OCR_WITH_REGION>', inputs = await proc(image, proc.construct_prompts(task));
    const ids = await model.generate({ ...inputs, max_new_tokens: 400 }), raw = proc.batch_decode(ids, { skip_special_tokens: false })[0], out = proc.post_process_generation(raw, task, image.size)[task];
    const lines = (out.labels || []).map((t, i) => { const q = out.quad_boxes?.[i] || out['quad_boxes']?.[i] || [], ys = q.filter((_, j) => j % 2); return { text: t.replace(/<\/?s>/g, '').trim(), confidence: 90, height: ys.length ? Math.max(...ys) - Math.min(...ys) : 20, top: ys.length ? Math.min(...ys) / image.height : 0 }; }).filter((l) => l.text);
    return { lines, text: lines.map((l) => l.text).join('\n'), raw };
  }, free: () => model.dispose() };
} };

const ASK = 'List the names of the real places (restaurants, sights, parks, shops) written in this image, one per line. If no place is named, answer NONE.';
const smol = (id, label, repo) => ({ id, label, licence: 'Apache-2.0', needs: 'webgpu', async load() {
  const { AutoModelForImageTextToText, AutoProcessor, RawImage } = await tf();
  const [model, proc] = await Promise.all([AutoModelForImageTextToText.from_pretrained(repo, { device: 'webgpu', dtype: { embed_tokens: 'fp16', vision_encoder: 'q4', decoder_model_merged: 'q4' } }), AutoProcessor.from_pretrained(repo)]);
  return { async read(blob) {
    const image = await RawImage.fromBlob(blob), prompt = proc.apply_chat_template([{ role: 'user', content: [{ type: 'image' }, { type: 'text', text: ASK }] }], { add_generation_prompt: true });
    const inputs = await proc(prompt, [image]), ids = await model.generate({ ...inputs, max_new_tokens: 120, do_sample: false, repetition_penalty: 1.1 });
    const text = proc.batch_decode(ids.slice(null, [inputs.input_ids.dims.at(-1), null]), { skip_special_tokens: true })[0].trim();
    const names = /^none\b/i.test(text) ? [] : [...new Set(text.split(/\n|,(?=\s*[A-Z])|;/).map((s) => s.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').replace(/[.\s]+$/, '').trim()).filter((s) => s.length > 2 && s.length < 60))];
    return { text, names };
  }, free: () => model.dispose() };
} });

// The best pairing in the tests: PP-OCRv6 tiny reads, then the app's rules and a name model both pick out names.
const pair = { id: 'pair', label: 'PP-OCRv6 tiny with a name model (best so far)', licence: 'Apache-2.0 and MIT', needs: 'any', async load() {
  const eye = await readers.find((r) => r.id === 'paddle-tiny-960').load(), { namesInText } = await import('./text.js'), { namesFrom } = await import('./score.js'), ner = 'Xenova/bert-base-NER';
  await namesInText(ner, [{ id: 'warm', lines: ['Paris'] }]);
  return { async read(blob) { const got = await eye.read(blob), more = (await namesInText(ner, [{ id: 'x', lines: got.lines.map((l) => l.text) }])).out.x.filter((n) => !n.startsWith('##')); return { ...got, names: [...new Set([...namesFrom(got), ...more])] }; }, free: () => eye.free() };
} };

export const readers = [
  pair,
  tesseract('tesseract', 'Tesseract, English (in the app now)', 'eng', 'any'),
  tesseract('tesseract-hi', 'Tesseract, English and Hindi', ['eng', 'hin'], 'any'),
  paddle('paddle-tiny', 'PP-OCRv6 tiny', 'PP-OCRv6_tiny_det', 'PP-OCRv6_tiny_rec', 'wasm'),
  paddle('paddle-small', 'PP-OCRv6 small', 'PP-OCRv6_small_det', 'PP-OCRv6_small_rec', 'wasm'),
  paddle('paddle-small-gpu', 'PP-OCRv6 small, WebGPU', 'PP-OCRv6_small_det', 'PP-OCRv6_small_rec', 'webgpu'),
  paddle('paddle-hi', 'PP-OCRv6 small and Hindi', 'PP-OCRv6_small_det', ['PP-OCRv6_small_rec', 'devanagari_PP-OCRv5_mobile_rec'], 'wasm'),
  paddle('paddle-small-960', 'PP-OCRv6 small, capped at 960', 'PP-OCRv6_small_det', 'PP-OCRv6_small_rec', 'wasm', 960),
  paddle('paddle-tiny-960', 'PP-OCRv6 tiny, capped at 960', 'PP-OCRv6_tiny_det', 'PP-OCRv6_tiny_rec', 'wasm', 960),
  paddle('paddle-small-1280', 'PP-OCRv6 small, capped at 1280', 'PP-OCRv6_small_det', 'PP-OCRv6_small_rec', 'wasm', 1280),
  paddle('paddle-mix-960', 'PP-OCRv6 tiny finder, small reader, capped at 960', 'PP-OCRv6_tiny_det', 'PP-OCRv6_small_rec', 'wasm', 960),
  florence, smol('smol-256', 'SmolVLM 256M', 'HuggingFaceTB/SmolVLM-256M-Instruct'), smol('smol-500', 'SmolVLM 500M', 'HuggingFaceTB/SmolVLM-500M-Instruct'),
];
