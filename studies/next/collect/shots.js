// The traveller's own screenshots, kept in this browser only (IndexedDB) and read on this device.
const open = () => new Promise((ok, no) => { const r = indexedDB.open('trip-next', 1); r.onupgradeneeded = () => r.result.createObjectStore('shots'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const run = async (mode, f) => { const db = await open(); return new Promise((ok, no) => { const t = db.transaction('shots', mode), q = f(t.objectStore('shots')); t.oncomplete = () => { ok(q.result); db.close(); }; t.onerror = () => { no(t.error); db.close(); }; }); };
const urls = new Map();
export async function keep(id, file) {
  const bmp = await createImageBitmap(file), k = Math.min(1, 720 / bmp.width), c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k); c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  const small = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.8)); urls.set(id, URL.createObjectURL(small)); try { await run('readwrite', (s) => s.put(small, id)); } catch { /* private window: lasts until the page closes */ } return urls.get(id);
}
export const shotUrl = (id) => urls.get(id) || '';
export async function loadShots(ids) { let any = false; for (const id of ids) if (!urls.has(id)) try { const b = await run('readonly', (s) => s.get(id)); if (b) { urls.set(id, URL.createObjectURL(b)); any = true; } } catch { /* gone */ } return any; }
export const dropShots = () => { urls.forEach((u) => URL.revokeObjectURL(u)); urls.clear(); return run('readwrite', (s) => s.clear()).catch(() => {}); };
