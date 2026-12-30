# City packs

A city is data, not code. Three have packs: New York, Los Angeles and Jaipur. Seventeen more are listed and work with places people bring themselves.

## The files
| File | What it holds |
|---|---|
| `cities.js` | One line per city. `pack: true` switches its suggestions on. |
| `seeds/<city>.txt` | Our choices and our words: name, search words, type, area, minutes, tags, note. Written by a person. |
| `data/<city>.json` | Built from the seeds: position, hours, address, website, photograph with credit, sources, dates. |
| `confirmed.txt` | Places a person confirmed by reading a page, with the page and the date. |
| `stories/<city>.json` | The editorial layer Discover is built from: themes and neighbourhoods, each naming places in the pack. |

## Adding a city
1. Write 45 to 60 seeds. Aim for 15 sights, 12 places to eat, 5 for the evening, 5 shops, 10 neighbourhoods and parks, and at least 8 tagged `lesser-known`.
2. `python3 -I build.py boston` finds each one in OpenStreetMap, Wikidata and Wikimedia Commons. `--add` looks up only new seeds.
3. `python3 -I check.py boston` asks each place's own website whether it is open. `--missing` asks only about unconfirmed ones.
4. Read a page yourself for the ones that refuse, add them to `confirmed.txt`, then `python3 -I confirm.py`.
5. Write `stories/boston.json`, at least six stories of three places or more.
6. `python3 -I report.py boston`. When nothing says STOP, set `pack: true`.

## Rules
- Hours nobody published stay empty. The product says "Hours not known".
- Food, cafes, bars and shops are suggested only once confirmed. After 120 days the report asks for a new check.
- A photograph needs an author, a licence and a page, and must show that place. A picture of a similar dish elsewhere does not count.
- Themes describe what places are. They never say best, most popular or trending: we have no data for that.

## Sources
| Source | Good for | Terms to respect |
|---|---|---|
| OpenStreetMap through Nominatim (used now) | Position, hours, address | Open Database Licence: credit, and share improvements to the data. The public server allows at most one request a second and discourages bulk work. Fine for one hand-picked city at a time, not for all of India. |
| Wikidata and Wikimedia Commons (used now) | Closures, websites, photographs | Each photograph has its own licence. Weak for restaurants. |
| Overture Maps, places | Finding candidates in bulk, and whether a business has closed | CDLA Permissive 2.0 or Apache 2.0, by record. Free download. Its closed flag was refreshed for the US in 2026; I found nothing on how good it is for India. |
| Foursquare Open Source Places | A second opinion on closures | Apache 2.0. Now needs a free account, so it needs the owner's decision. |
| Wikivoyage listings | Lists of candidates, by district | CC BY-SA: its words can be used only with credit and under the same licence. We write our own. |

**Next step for scale:** take candidates and closures from an Overture download, keep choosing and writing by hand, and keep the website check. No paid service is needed.

## Suggested order
1. **San Francisco, Chicago, Boston**: good open data and useful public transport.
2. **Delhi, Mumbai, Bengaluru**: strong demand, but plan more hand-checking. In Jaipur almost no place had a website in the map data, so food had to be confirmed one by one.
3. **Las Vegas, Miami, Seattle, Washington DC, Phoenix and Tempe**
4. **Goa, Hyderabad, Chennai, Kolkata, Ahmedabad, Chandigarh**
This order is a judgement, not a measurement.
