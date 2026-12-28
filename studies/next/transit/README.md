# Public transport layer

Turns a city's published timetable (GTFS) into one file, then finds journeys on the traveller's own device. There is no server, key or cost per search. The planning engine is unchanged: it asks how to get from A to B at a given minute, and this layer answers with real departures.

| File | Job |
|---|---|
| `build.py` | Converts any GTFS zip files into one compact file. Nothing in it is specific to a city. |
| `la.json` | Los Angeles, built from LA Metro's rail and bus timetables. Not in the public repository: build it with the steps below. |
| `la-extra.json` | What GTFS does not hold: fare caps, and operators that are missing. |
| `networks.json` | The cities available, and the area each covers. |
| `router.js` | Finds journeys: walking, waiting, riding, changing. |
| `travel.js` | Connects the router to the planning engine. |

## What it answers

- Scheduled departures and arrivals, for buses and trains, on the actual date
- Walks to and from stops, changes and waiting time
- Fares: $1.75 a ride, two hours of transfers, $5 a day
- Effect on the whole day, because every option is timed through the planner
- Park and ride, using the 38 station car parks already in the LA data

## What it does not know

- **Only LA Metro is included.** Metrolink, Big Blue Bus, Culver CityBus, LADOT DASH and FlyAway are missing, so some places look harder to reach than they are.
- **No delays, cancellations or closures.** It uses the timetable only.
- **Walking times are estimates** from straight-line distance.
- **Dates beyond the published timetable** use the same weekday from the current one, and the app says so.
- **A place with no Metro stop nearby**, such as Griffith Observatory, gets an estimate marked "about".
- **Whether a car park is full** is not known.
- **Other cities** use the planner's estimates until a timetable is added.

## How it was checked

1,650 journeys (2,420 rides) were searched and none had an impossible connection. 346 sampled rides were compared with Metro's own files and all matched.

## Add a city

1. Get the operator's GTFS zip files and read their terms.
2. Build the file:

   ```bash
   python3 -I build.py --id chi --name "Chicago" --out chi.json bus=path/to/bus.zip
   ```

3. Add it to `networks.json` with its area. No app code changes.

Timetables expire, so each file needs rebuilding when the operator publishes a new one.

## Options compared

| Option | Verdict |
|---|---|
| **GTFS on the device** (used) | Free to run and works offline once loaded. Files need refreshing. |
| [OpenTripPlanner](https://docs.opentripplanner.org/en/latest/System-Requirements/) | Capable, but needs a server that someone pays for and maintains. Worth revisiting for many cities at once. |
| [Mobility Database](https://mobilitydatabase.org/faq) | A free catalogue of feeds, not a router. Best way to find the next cities. Its API needs an account. |
| GTFS Realtime | Would add delays. [Metro's feed](https://developer.metro.net/api/) needs a key, which would need a small server to keep it private. |
| [Transitous](https://transitous.org/api/) | Free hosted routing, but non-commercial only. |

## Before a public launch

Review [Metro's terms](https://developer.metro.net/policies/terms-conditions/), which limit how its data is used and passed on.
