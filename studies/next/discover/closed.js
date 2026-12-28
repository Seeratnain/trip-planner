// Places known to have shut for good that free map data still lists as open. Never suggested, whatever a source says.
import { km } from '../../../app/js/travel.js';
import { alike } from '../collect/match.js';
export const CLOSED = [
  { name: 'Nickel Diner', lat: 34.046, lng: -118.249, source: 'https://en.wikipedia.org/wiki/Nickel_Diner', checked: '2026-12-25' },
];
export const shut = (p) => CLOSED.some((c) => km(c, p) < 0.4 && alike(c.name, p.name) >= 0.8);

const GONE = /^(disused|abandoned|demolished|removed|razed|was|closed)(:|$)/, MONTH = 2629800000;
/** Map data that says a place has gone. */
export const goneTags = (t) => Object.keys(t).some((k) => GONE.test(k)) || Boolean(t.end_date) || /^\s*(closed|off)\s*$/i.test(t.opening_hours || '');
/** When someone last confirmed it in person, or ''. */
export const checkedOn = (t) => ['check_date', 'check_date:opening_hours', 'opening_hours:check_date', 'survey:date'].map((k) => t[k]).filter((x) => /^\d{4}(-\d\d)?/.test(x || '')).sort().at(-1) || '';
/** Restaurants and shops close often and quietly, so one nobody has checked in 18 months is not recommended. */
export const recent = (date, now = Date.now(), months = 18) => Boolean(date) && now - Date.parse(date.length === 7 ? `${date}-01` : date.slice(0, 10)) < months * MONTH;
