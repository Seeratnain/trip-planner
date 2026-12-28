// Words in, place names out. Plain rules, no AI: each name comes with how sure the rule is and the words it came from.
//
// To use a more capable reader later, register one with the same shape:
//   readers.use({ id: 'my-model', reads: ['text', 'image'], async extract({ text, lines, image, kind }) { return { names: [{ name, score, words }], cities: [] }; } })
// Nothing else changes: matching, questions, duplicates and sources work from this result alone.
const PIN = /[\u{1F4CD}\u{1F4CC}\u{1F5FA}\u{1F6A9}]\uFE0F?/u, EMOJI = /[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\uFE0F\u200D]/gu;
const CHROME = /^(follow(ing|ed)?|message|reels?|posts?|share|save[d]?|send|like[sd]?|liked by .*|repl(y|ies)|comments?|view (all )?.*(comments?|repl(y|ies)|insights).*|add (a )?comment.*|see (more|translation|original).*|\.*\s*more|original audio.*|suggested for you|sponsored|for you|explore|search|home|profile|inbox|shop|live|friends|discover|stories|your story|edited|translated.*|paid partnership.*|part \d+|link in bio.*|swipe.*|tap .*|comment .* (for|to) .*|(sound|audio) (on|off)|\d+[\d.,:]*\s*(k|m|s|sec|h|d|w|min|hours?|days?|weeks?|likes?|views?|comments?|replies|am|pm)?( ago)?|(january|february|march|april|may|june|july|august|september|october|november|december) \d+.*|\d+\/\d+|lte|5g|4g|wi-?fi)$/i;
const SMALL = new Set('of the and de la del le les el los las da do di du von van at in on & y e a for'.split(' '));
const NOT_NAMES = /^(day \d+|monday|tuesday|wednesday|thursday|friday|saturday|sunday|today|tomorrow|breakfast|lunch|dinner|brunch|morning|afternoon|evening|night|things to do.*|places to .*|best .*|top \d+.*|hidden gems?.*|must[- ](see|visit|do|try).*|where to .*|(my )?(favou?rite|perfect|ultimate) .*|\d+ .*(places|spots|things|days|hours|gems|cafes|restaurants).*|itinerary.*|.*\bitinerary|save this.*|weekend in .*|(\d+ )?(days?|hours?) in .*|cost.*|price.*|free|tips?|note|address|location|hours|open.*|closed.*|i|we|you|this|it|my|so|here|there)$/i;
const LEAD = 'at|visit|visiting|try|trying|called|inside|went to|go to|head to|stop at|stopped at|stop by|dinner at|lunch at|breakfast at|brunch at|coffee at|sunset at|sunrise at|drinks at|views? (?:from|at)|explore|exploring|check out|walk (?:along|through|around)';

export const plain = (s) => s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/&/g, ' and ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const tidy = (s) => s.replace(EMOJI, ' ').replace(/^[^\p{L}\p{N}@#"'“]+/u, '').replace(/[\s,.;:!?"”'|~*_=<>«»-]+$/u, '').replace(/^["“'«]+/, '').replace(/\s+/g, ' ').trim();
/** "Bottega Louie - get the macarons" and "The Broad (free!)" keep only the name. */
const nameOnly = (s) => tidy(tidy(s).split(/\s+[-–—|]\s+|\s*[([]|:\s|\s+[•·]\s+|\s{3,}|[!?]\s/)[0]);
const looksNamed = (s) => { const w = s.split(' ').filter((x) => !SMALL.has(x.toLowerCase())); return w.length > 0 && w.length <= 7 && w.filter((x) => /^[\p{Lu}\p{N}]/u.test(x)).length / w.length >= 0.7; };
const usable = (s) => s.length >= 3 && s.length <= 60 && /\p{L}{2}/u.test(s) && !CHROME.test(s) && !NOT_NAMES.test(s) && !/^[@#]/.test(s) && !/^https?:/i.test(s);
const titled = (s) => (s === s.toUpperCase() && /[A-Z]{4}/.test(s) ? s.toLowerCase().replace(/(^|[\s'-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase()) : s);

/** A short line that is just a place's name. */
export const isName = (l) => { const n = nameOnly(l); return usable(n) && looksNamed(n) && n.length < 45; };

/** What every reader returns: {names: [{name, score, words}], cities: [name]}. Best first. */
export function extractByRules({ text = '', lines = null, kind = 'caption' }) {
  const rows = (lines || text.split(/\r?\n/).map((t) => ({ text: t }))).filter((l) => l.text?.trim()), out = new Map(), cities = [];
  const mid = rows.map((l) => l.height || 0).sort((a, b) => a - b)[rows.length >> 1] || 0;
  const add = (name, score, words) => { name = titled(name); if (!usable(name)) return; const k = plain(name); if (!out.has(k) || out.get(k).score < score) out.set(k, { name, score, words: words.trim() }); };
  for (const l of rows) {
    const raw = l.text.trim(), big = mid && l.height > mid * 1.35 ? 0.12 : 0, sure = l.confidence == null || l.confidence > 60 ? 0 : -0.25;
    for (const m of raw.matchAll(/#(\p{L}{4,})/gu)) cities.push(m[1]);
    const body = tidy(raw.replace(/#[\p{L}\p{N}_]+/gu, ' ')); if (!body || CHROME.test(body)) continue;
    if (kind === 'list') { const n = nameOnly(raw.replace(/^(?:[-*•]|\d+[.)])\s+/, '')); if (n.length > 1) out.set(plain(n), { name: n, score: 0.9, words: raw }); continue; }
    const pin = raw.match(PIN);
    if (pin) {
      const said = nameOnly(raw.slice(pin.index + pin[0].length).replace(/^\s*(location|address|where)\s*:/i, '')), [first, ...rest] = said.split(/,\s*/); add(first, 0.95 + sure, raw); if (rest.length) cities.push(rest.find((x) => /^\p{L}/u.test(x) && !/^[A-Z]{2}\b/.test(x)) || ''); continue;
    }
    const item = raw.replace(EMOJI, '').trim().match(/^(?:(?:stop|spot|place|no\.?)\s*)?#?\d{1,2}\s*[.):\-–]\s*(.+)$/i) || raw.trim().match(/^[-*•–]\s+(.+)$/); if (item) { const n = nameOnly(item[1]).split(/,\s*/)[0]; if (looksNamed(n)) { add(n, 0.85 + big + sure, raw); continue; } }
    const whole = nameOnly(raw), comma = whole.split(/,\s*/);
    if (comma.length === 2 && looksNamed(comma[0]) && looksNamed(comma[1]) && whole.length < 60) { add(comma[0], 0.85 + big + sure, raw); cities.push(comma[1]); continue; }
    if (looksNamed(whole) && whole.length < 45) { add(whole, (whole.includes(' ') ? 0.62 : 0.4) + big + sure, raw); }
    for (const m of body.matchAll(new RegExp(`\\b(?:${LEAD})\\s+((?:[Tt]he\\s+)?\\p{Lu}[\\p{L}\\p{N}'’.&-]*(?:\\s+(?:(?:of|the|and|de|la|del|&)\\s+)?\\p{Lu}[\\p{L}\\p{N}'’.&-]*)*)`, 'gu'))) add(nameOnly(m[1]), 0.66 + sure, raw);
  }
  const names = [...out.values()].map((n) => ({ ...n, score: Math.max(0, Math.min(1, n.score)) })).sort((a, b) => b.score - a.score);
  // A name inside a longer one from the same source is the same place said twice.
  return { names: names.filter((n) => !names.some((o) => o !== n && o.score >= n.score && plain(o.name) !== plain(n.name) && ` ${plain(o.name)} `.includes(` ${plain(n.name)} `))), cities: [...new Set(cities.map(tidy).filter((c) => c.length > 2))] };
}

const rules = { id: 'rules', reads: ['text'], extract: async (input) => extractByRules(input) };
let active = rules;
export const readers = { use: (r) => { active = r; }, reset: () => { active = rules; }, get current() { return active; },
  /** A reader that fails or finds nothing hands over to the rules. */
  async extract(input) { if (active !== rules) try { const got = await active.extract(input); if (got?.names?.length) return { ...got, by: active.id }; } catch { /* fall through */ } return { ...extractByRules(input), by: 'rules' }; } };
