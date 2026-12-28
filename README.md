# Trip planner

Turns the places you have saved into days that work: what to see on which day, in what order, and how to get between stops. It remembers where the car is parked, so it never tells you to drive from somewhere the car isn't.

It runs entirely in the browser. There is no server, account, API key or build step.

## What it does

- **Collects places** from screenshots (text is read on the device), pasted captions, lists and Google Maps links. It finds duplicates and asks when it is unsure.
- **Plans several days** around opening hours, bookings, priorities and pace, and says why anything did not fit.
- **Compares ways to travel** each leg: walking, driving, public transport, and park and ride in Los Angeles.
- **Tracks the car** through the day, including going back for it.
- **Uses real timetables** where a city's GTFS data has been built, with waits, changes and fares. Everything else is marked as an estimate.
- **Suggests what fits a free gap**, checked by the planner before it is shown. These are rules, not AI.
- **Hands navigation to Google Maps** through ordinary links.

## Where things are

| Folder | What it is |
|---|---|
| `app/` | The first version, and the planning engine every later version uses |
| `studies/next/` | The current version: collecting, ideas, timetables |
| `studies/next/transit/` | GTFS converter and journey router ([notes](studies/next/transit/README.md)) |
| `studies/places/` | Researched places for New York and Jaipur, with sources |
| `studies/signs/` | A proposed redesign, as a working preview |
| `studies/one/`, `daylight/`, `follow/`, `weekend/` | Earlier design directions |

## Run it

```bash
python3 studies/serve.py
```

Then open http://localhost:4180/studies/next/ and choose the Los Angeles example.

## Test it

Needs Node 22 or later.

```bash
(cd app && node --test test/*.test.js)
(cd studies && node --test test/*.test.js)
(cd studies/next && node --test test/*.test.js)
```

The Los Angeles timetable is not in the public repository, because LA Metro's terms do not allow passing its feeds on. Without it, public transport in the example shows as estimates and three tests are skipped. To build it from Metro's own files, see the [transit notes](studies/next/transit/README.md).

## Built with

Plain JavaScript modules and Web Workers, MapLibre GL, GSAP, Tesseract.js, and Python for the data tools.

## Limits

- Driving and walking times are estimates, not live traffic.
- Timetables cover LA Metro only, with no live delays.
- Place search uses OpenStreetMap's free server, which is not meant for a public launch.
- Trips are saved only in the browser.

## Data and credits

Map data and place search from OpenStreetMap contributors (ODbL), map tiles from OpenFreeMap, photographs from Wikimedia Commons with credits in the app. LA Metro data belongs to LA Metro. This project is not affiliated with it.
