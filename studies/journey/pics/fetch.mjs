// Makes our own small copies of the freely licensed photographs the app uses, so no page waits on Wikimedia.
// node studies/journey/pics/fetch.mjs            Needs Google Chrome and puppeteer-core (PUPPETEER=<path to its folder>).
// Asks for one file at a time with a pause, keeps what it already has, and stops if Wikimedia says it is busy.
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, unlinkSync, writeFileSync } from 'fs';
import { createHash } from 'crypto';
import { fileURLToPath, pathToFileURL } from 'url';
const here = new URL('.', import.meta.url), dir = fileURLToPath(here), masters = process.env.MASTERS || `${dir}.masters`; mkdirSync(masters, { recursive: true });
globalThis.fetchReal = fetch; globalThis.fetch = async (u) => (String(u).startsWith('file:') ? { json: async () => JSON.parse(readFileSync(fileURLToPath(u))) } : fetchReal(u, { headers: { 'User-Agent': 'trip-planner-prototype/0.1' } }));
const { CITIES, READY, load } = await import(new URL('../data.js', here)), { TRIP_PHOTOS } = await import(new URL('../trip-photos.js', here));
// 1920 is kept only for the cities' covers and the photographs that open the front page
const OPENERS = new Set(['los-angeles:echo-park-lake', 'new-york:dumbo', 'own:patrika', 'jaipur:hawa-mahal']);
const all = new Map(), file = (src) => src.split('/').pop().replace(/^\d+px-/, '').split('?')[0], add = (p, big) => { if (!p?.src?.includes('wikimedia.org')) return; const f = file(p.src), had = all.get(f); all.set(f, { ...(had || p), big: big || had?.big }); };
for (const c of CITIES) add(c.cover, true); for (const t of Object.values(TRIP_PHOTOS)) for (const [id, p] of Object.entries(t)) add(p, OPENERS.has(id)); for (const id of READY) for (const p of (await load(id)).list) add(p.photo, false);
const FREE = /^(CC0|CC BY(-SA)? |Public domain)/, list = [...all].filter(([, p]) => FREE.test(p.license || '')), skipped = [...all].filter(([, p]) => !FREE.test(p.license || '')).map(([f, p]) => `${f}: ${p.license}`);
const idOf = (f) => createHash('sha1').update(f).digest('hex').slice(0, 10), nap = (ms) => new Promise((r) => setTimeout(r, ms)); let fetched = 0;
for (const [f, p] of list) {
  const out = `${masters}/${idOf(f)}`; if (existsSync(out)) continue; const w = [1920, 1280, 960, 500].find((x) => x < p.w && (p.big || x <= 1280)) || 500;
  for (let i = 0; ; i++) { const r = await fetch(p.src.replace(/\/\d+px-/, `/${w}px-`)); if (r.ok) { writeFileSync(out, Buffer.from(await r.arrayBuffer())); fetched += 1; break; } if (i > 3 || ![429, 503].includes(r.status)) { console.log(`skipped ${f}: ${r.status}`); break; } await nap(30000 * (i + 1)); }
  if (fetched % 20 === 0) console.log(`${fetched} fetched`); await nap(1200);
}
const { default: pp } = await import(pathToFileURL(`${process.env.PUPPETEER}/lib/puppeteer/puppeteer-core.js`)), b = await pp.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' }), g = await b.newPage(); const made = {}, want = new Set();
for (const [f, p] of list) {
  const m = `${masters}/${idOf(f)}`; if (!existsSync(m)) continue; const id = idOf(f), buf = readFileSync(m), sizes = p.big ? [330, 500, 960, 1280, 1920] : [330, 500, 960, 1280];
  const got = await g.evaluate(async (b64, sizes, quality) => { const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)), bmp = await createImageBitmap(new Blob([bin])), out = []; for (const w of sizes) { if (w > bmp.width) continue; const c = document.createElement('canvas'); c.width = w; c.height = Math.round((bmp.height * w) / bmp.width); const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(bmp, 0, 0, c.width, c.height); out.push([w, c.toDataURL('image/webp', w > 960 ? quality - 0.1 : quality).split(',')[1]]); } return out; }, buf.toString('base64'), sizes, 0.72);
  for (const [w, d] of got) { const name = `${w}px-${id}.webp`; writeFileSync(dir + name, Buffer.from(d, 'base64')); want.add(name); } made[f] = [id, ...got.map(([w]) => w)];
}
await b.close(); for (const f of readdirSync(dir)) if (f.endsWith('.webp') && !want.has(f)) unlinkSync(dir + f);
writeFileSync(`${dir}list.js`, `// Our own copies: Wikimedia file name, then our name and the widths we keep. Written by fetch.mjs.\nexport const OWN = ${JSON.stringify(made).replace(/\],/g, '],\n')};\n`);
writeFileSync(`${dir}CREDITS.md`, `# Photograph credits\n\nEvery file here is a smaller WebP copy of a photograph from Wikimedia Commons, resized and otherwise unchanged. Each copy keeps the licence of its original, including share-alike where it applies.\n\n| Our file | Author | Licence | Original |\n|---|---|---|---|\n${list.filter(([f]) => made[f]).map(([f, p]) => `| ${made[f][0]} | ${String(p.by).replace(/\|/g, '/').replace(/\s+/g, ' ')} | ${p.license} | [Commons](${p.page.replace(/\(/g, '%28').replace(/\)/g, '%29')}) |`).join('\n')}\n`);
const mb = [...want].reduce((s, f) => s + statSync(dir + f).size, 0) / 1e6; console.log(`${Object.keys(made).length} of ${all.size} photographs, ${want.size} files, ${mb.toFixed(1)} MB. Not free to copy: ${skipped.join('; ') || 'none'}`);
