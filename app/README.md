# Day planner

Turns saved places into day plans that respect opening hours, bookings and where the car is parked.

Run it: `python3 -m http.server 4173`, then open http://localhost:4173. Test it: `npm test` (Node 22+). Nothing to install or build.

- `js/planner.js` picks days, order and transport. It tracks the car through each day.
- `js/travel.js` estimates travel times. Replace its functions to use a live routing service.
- `js/places.js` does place search, list import and Google Maps links.
- `data/la.js` is the Los Angeles pack: rail lines, stations and parking. Another city means another file like it, added to `PACKS` in `js/app.js` and `js/planner.worker.js`.

## Before real users
- **Travel times are estimates** from distance and time of day. They are not live traffic or timetables.
- **Place search uses OpenStreetMap's free server.** Read its [usage policy](https://operations.osmfoundation.org/policies/nominatim/): one request a second across all your users, no search-as-you-type, attribution required, and access can be withdrawn. Use a paid or self-hosted service for a public launch. It is one setting, `SEARCH.url` in `js/places.js`.
- **Parking data** came from LA Metro's page on 2026-12-24. Rates and closures change, and the app cannot see whether a lot is full.
- Station positions are from OpenStreetMap contributors (ODbL). The base map is OpenFreeMap.
- Trips are saved only in the browser. There are no accounts or sharing.
