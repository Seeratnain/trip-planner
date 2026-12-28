// Reads the common shapes of OpenStreetMap opening_hours. Anything it is not sure of is "not known", never a guess.
const DAY = { su: 0, mo: 1, tu: 2, we: 3, th: 4, fr: 5, sa: 6 };
const mins = (h, m) => Number(h) * 60 + Number(m);
/** Seven days, Sunday first: {open, close}, 'closed', or null for not known. The whole answer is null if any part cannot be read. */
export function readHours(text) {
  if (!text) return null; const t = text.trim().toLowerCase(); if (t === '24/7') return Array(7).fill({ open: 0, close: 1440 });
  const week = Array(7).fill(null); let any = false;
  // "Mo-Th 11:00-23:00, Fr 10:00-23:00" means two rules. Rules for single dates (holidays) do not describe an ordinary day, so they are left out here.
  for (const raw of t.replace(/(\d)\s*,\s*(?=(?:mo|tu|we|th|fr|sa|su)\b)/g, '$1; ').split(/\s*;\s*/).filter((x) => x && !/^(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|easter|week)\b/.test(x))) {
    const m = raw.match(/^((?:(?:mo|tu|we|th|fr|sa|su|ph)(?:\s*-\s*(?:mo|tu|we|th|fr|sa|su))?\s*,?\s*)*)\s*:?\s*(off|closed|(?:\d{1,2}:\d{2}\s*-\s*\d{1,2}:\d{2}\+?\s*,?\s*)+)$/); if (!m) return null;
    const days = new Set(); let holiday = false;
    for (const part of m[1].split(',').map((x) => x.trim()).filter(Boolean)) { if (part === 'ph') { holiday = true; continue; } const [a, b] = part.split(/\s*-\s*/); let d = DAY[a]; if (d == null || (b && DAY[b] == null)) return null; days.add(d); while (b && d !== DAY[b]) { d = (d + 1) % 7; days.add(d); } }
    if (!days.size && holiday) continue; if (!days.size) for (let d = 0; d < 7; d++) days.add(d);
    let value = 'closed';
    if (!/off|closed/.test(m[2])) { const spans = [...m[2].matchAll(/(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})/g)].map((x) => { const a = mins(x[1], x[2]); let b = mins(x[3], x[4]); if (b <= a) b += 1440; return { open: a, close: b }; }); value = spans.length === 1 ? spans[0] : { open: spans[0].open, close: spans[0].close, spans }; }
    for (const d of days) week[d] = value; any = true;
  }
  if (!any) return null; return week.map((d) => d ?? 'closed');
}
/** The planner keeps one opening and closing time per place. Take the day in question; closed days are separate. */
export function hoursFor(text, weekday) {
  const week = readHours(text); if (!week) return { known: false, open: null, close: null, closedDays: [] };
  const day = week[weekday] === 'closed' ? week.find((d) => d !== 'closed') : week[weekday];
  return { known: true, open: day?.open ?? null, close: day?.close ?? null, spans: day?.spans || null, closed: week[weekday] === 'closed', closedDays: week.flatMap((d, i) => (d === 'closed' ? [i] : [])) };
}
