// Every full Google Maps address someone might copy: a place, a search, a pin or directions. The original parser handles places and plain lines; this adds the rest.
import { parseLine } from '../../../app/js/places.js';

const HOST = /^(?:https?:\/\/)?(?:www\.)?(?:google\.[a-z.]{2,6}\/maps|maps\.google\.[a-z.]{2,6})(?=[/?#]|$)/i;
const POINT = /^\s*(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)\s*$/;
const read = (s) => { try { return decodeURIComponent(s.replace(/\+/g, ' ')).trim(); } catch { return ''; } };
/** "Joe's Pizza, 7 Carmine St, New York" is a name and an address; "350 5th Ave, New York" is only an address. */
export function splitQuery(q) { const [first, ...rest] = q.split(/,\s*/); return rest.length && /\p{L}{2}/u.test(first) && !/^\d+\s/.test(first) ? { name: first.trim(), address: rest.join(', ') } : { name: q, address: '' }; }

export function readLine(line) {
  const text = line.trim().replace(/^(?:[-–•*]|\d{1,2}[.)])\s+/, ''); if (!HOST.test(text)) return parseLine(line);
  const link = /^https?:/i.test(text) ? text : `https://${text}`; let url; try { url = new URL(link); } catch { return parseLine(line); }
  if (/\/place\/[^/@]/.test(url.pathname)) return parseLine(link);
  const q = url.searchParams, dir = url.pathname.match(/\/dir\/(.+)/)?.[1].split('/').filter((x) => x && !/^(@|data=|am=)/.test(x));
  const said = q.get('query') || q.get('q') || q.get('destination') || q.get('daddr') || read(url.pathname.match(/\/search\/([^/@]+)/)?.[1] || '') || read(dir?.at(-1) || '');
  if (!said) return { kind: 'short', text }; // only a map view: no place is named
  const at = said.replace(/^(loc|place_id):/i, '').match(POINT);
  if (at && Math.abs(at[1]) <= 90 && Math.abs(at[2]) <= 180) return { kind: 'point', name: 'Saved place', lat: +at[1], lng: +at[2], link };
  // The @ in a search link is where the map was looking, not where the place is, so the name is looked up instead.
  return { kind: 'name', ...splitQuery(said), link };
}
