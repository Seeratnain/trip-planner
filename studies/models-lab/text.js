// Captions, speech, categories and recommendations, tested apart from the app.
import { tf } from './readers.js'; import { extractByRules, plain } from '../next/collect/extract.js'; import { alike } from '../next/collect/match.js';
const near = (a, b) => alike(a, b) >= 0.8 || (plain(b).length > 3 && ` ${plain(a)} `.includes(` ${plain(b)} `));
const pr = (rows) => { let f = 0, w = 0, x = 0; for (const { n, got } of rows) { w += n.length; f += n.filter((a) => got.some((g) => near(g, a))).length; x += got.filter((g) => !n.some((a) => near(g, a))).length; } return { found: f, of: w, wrong: x }; };
const json = async (u) => (await fetch(u)).json();
/** A name-recognition model's pieces joined back into names. */
async function namesByModel(ner, s) { const out = await ner(s, { ignore_labels: [] }), names = []; let cur = null; for (const k of out) { const [b, tag] = k.entity.split('-'), piece = k.word; if (/LOC|ORG/.test(tag || '')) { if (piece.startsWith('##') && cur) cur += piece.slice(2); else if (cur && b === 'I') cur += (/^['’&]/.test(piece) || /['’]$/.test(cur) ? '' : ' ') + piece; else { if (cur) names.push(cur); cur = piece; } } else if (piece.startsWith('##') && cur) cur += piece.slice(2); else { if (cur) names.push(cur); cur = null; } } if (cur) names.push(cur); return names.filter((n) => n.length > 2); }
/** Names in text that was already read from pictures: [{id, lines}] in, {id: names} out. */
const kept = {};
export async function namesInText(model, shots) {
  const { pipeline } = await tf(), ner = await (kept[model] ||= pipeline('token-classification', model, { device: 'wasm', dtype: 'q8' })), out = {}, skip = /^(reels?|follow|[\d.,:]+\s*[km]?|5g.*|.*original audio.*|\S+[._]\S+)$/i, t = performance.now();
  for (const s of shots) out[s.id] = [...new Set(await namesByModel(ner, s.lines.filter((l) => !skip.test(l.trim())).join(' ')))];
  return { each: (performance.now() - t) / shots.length, out };
}
export async function captions(model) {
  const set = await json('captions.json'); let read = async (t) => extractByRules({ text: t }).names.filter((n) => n.score >= 0.5).map((n) => n.name), load = 0;
  if (model) { const t = performance.now(), { pipeline } = await tf(), ner = await pipeline('token-classification', model, { device: 'wasm', dtype: 'q8' }); load = performance.now() - t;
    read = (s) => namesByModel(ner, s); }
  const rows = [], t = performance.now(); for (const s of set) rows.push({ ...s, got: await read(s.t) }); return { load, each: (performance.now() - t) / set.length, ...pr(rows), rows: rows.map((r) => ({ want: r.n, got: r.got })) };
}
const pcm = async (url) => { const c = new OfflineAudioContext(1, 1, 16000); return (await c.decodeAudioData(await (await fetch(url)).arrayBuffer())).getChannelData(0); };
export async function speech(model, device, dtype) {
  const { pipeline } = await tf(), t = performance.now(), asr = await pipeline('automatic-speech-recognition', model, { device, dtype }), load = performance.now() - t, rows = [], set = await json('speech.json'); let audio = 0, spent = 0;
  for (const m of ['', '-music']) for (const s of set) { const a = await pcm(`clips/${s.id}${m}.wav`), t0 = performance.now(), hi = s.id === 's6', { text } = await asr(a, { language: hi ? 'hi' : 'en', task: 'transcribe' }); spent += performance.now() - t0; audio += a.length / 16; const flat = plain(text).replace(/ /g, ''); rows.push({ id: s.id + m, text: text.trim(), n: s.n, exact: s.n.filter((n) => flat.includes(plain(n).replace(/ /g, '')) || text.includes(n)).length, close: s.n.filter((n) => { const w = plain(text).split(' '), k = plain(n).split(' ').length; return w.some((_, i) => [k - 1, k, k + 1].some((j) => j > 0 && alike(w.slice(i, i + j).join(' '), n) >= 0.6)); }).length }); }
  return { load, speed: audio / spent, rows };
}
const LABELS = { museum: 'a museum or art gallery', sight: 'a famous landmark or historic building', food: 'a restaurant for a meal', park: 'a park or garden outdoors', area: 'a neighbourhood to walk around', shop: 'a shop or market for shopping', cafe: 'a cafe or bakery for coffee and sweets', bar: 'a bar or live music at night', view: 'a viewpoint with city views' };
const ASKS = [['somewhere calm to sit outside', ['outdoors', 'quiet']], ['old buildings and stories of the past', ['history']], ['live jazz tonight', ['music']], ['something sweet', ['sweet']], ['paintings and sculpture', ['art']], ['places most tourists miss', ['lesser-known']], ['great skyline views at sunset', ['views', 'sunset']], ['beautiful architecture', ['design']], ['I love bookshops', ['books']], ['a cocktail after dinner', ['drinks', 'nightlife']], ['शांत बगीचा', ['outdoors', 'quiet']], ['kuch meetha khana hai', ['sweet']]];
export async function embed(model, pre = ['', '']) {
  const { pipeline } = await tf(), t = performance.now(), fx = await pipeline('feature-extraction', model, { device: 'wasm', dtype: 'q8' }), load = performance.now() - t, vec = async (xs) => (await fx(xs, { pooling: /bge/.test(model) ? 'cls' : 'mean', normalize: true })).tolist(), dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
  const places = (await Promise.all(['new-york', 'los-angeles', 'jaipur'].map((c) => json(`../places/data/${c}.json`)))).flatMap((d) => d.places.map((p) => ({ ...p, city: d.id })));
  const t1 = performance.now(), V = await vec(places.map((p) => `${pre[1]}${p.name}. ${p.note}`)), each = (performance.now() - t1) / places.length, K = Object.keys(LABELS), LV = await vec(K.map((k) => `${pre[0]}${LABELS[k]}`));
  const best = (v) => K[LV.map((l) => dot(l, v)).reduce((b, x, i, a) => (x > a[b] ? i : b), 0)], zero = places.filter((p, i) => best(V[i]) === p.type).length;
  const knn = places.filter((p, i) => { const n = {}; places.map((_, j) => [j, dot(V[i], V[j])]).filter(([j]) => j !== i).sort((a, b) => b[1] - a[1]).slice(0, 5).forEach(([j, s]) => { n[places[j].type] = (n[places[j].type] || 0) + s; }); return Object.entries(n).sort((a, b) => b[1] - a[1])[0][0] === p.type; }).length;
  const Q = await vec(ASKS.map(([q]) => pre[0] + q)), asks = ASKS.map(([q, tags], i) => { const pool = places.map((p, j) => [p, dot(Q[i], V[j])]).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([p]) => p); return { q, hits: pool.filter((p) => tags.some((t) => p.tags.includes(t))).length, chance: 5 * places.filter((p) => tags.some((t) => p.tags.includes(t))).length / places.length, top: pool.map((p) => p.name) }; });
  return { load, each, places: places.length, zero, knn, asks };
}
/** Frames and sound from a video file, on the device. Frames are read by `reader`, at most `max` of them. */
export async function video(blob, reader, max = 8) {
  const v = document.createElement('video'); v.muted = true; v.src = URL.createObjectURL(blob); await new Promise((r, n) => { v.onloadeddata = r; v.onerror = () => n(new Error('video')); }); if (!isFinite(v.duration)) { v.currentTime = 1e6; await new Promise((r) => { v.ontimeupdate = r; }); v.ontimeupdate = null; }
  const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; const names = new Map(), t0 = performance.now(), { namesFrom } = await import('./score.js');
  for (let i = 0; i < max; i++) { v.currentTime = (v.duration * (i + 0.5)) / max; await new Promise((r) => { v.onseeked = r; }); c.getContext('2d').drawImage(v, 0, 0); const got = await reader.read(await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9))); for (const n of namesFrom(got)) names.set(plain(n), n); }
  return { ms: performance.now() - t0, seconds: v.duration, names: [...names.values()] };
}
