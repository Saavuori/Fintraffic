# Fintraffic Changelog

All notable changes to this project will be documented in this file. Fintraffic consolidates the standalone Marinetraffic (Meri), railway (Raide) and tieliikenne (Tie) apps into one; entries up to v0.2.0 predate the consolidation and describe the marine app.

## [v0.27.0] - 2026-12-22

### Added
- **Road traffic is drawn along the road**: each measurement station now colours the stretch of road it can speak for, one ribbon per direction on the side that direction drives, wider where there are more vehicles. The stretch follows the official road network, ends halfway to the next station and fades out by 5 km, because a station measures one point and the map should not claim more than that. Until now all of this was one two-tone disc, and the numbers only existed in the panel.
- **Speed, volume and destination on the map**: every station has an arrow per direction, labelled with more as you zoom in: speed, then vehicles per hour, then the town it leads to, the share of the road's capacity in use and whether traffic is speeding up or slowing down against the last full hour.
- **Colour traffic by speed, volume or load**, with a legend. Load shows a road filling up before its speed drops.
- **Old readings say so**: a station that has gone quiet keeps serving its last values, sometimes for hours. After 30 minutes its arrows fade, its label gives the age instead of the reading and its ribbon disappears.

### Changed
- **The station panel is grouped by direction and lane** instead of listing twenty-odd raw sensors, which remain under "All sensors". Stations go by their readable names once those are fetched.
- **The road map starts with traffic, road works and incidents**; the other layers are one tap away. All nine at once hid the traffic. Picking a search result switches its layer on.

### Fixed
- **Volume was labelled "/5 min" but is vehicles per hour**: the sensors count over five minutes and report scaled up to an hour, so the old label overstated traffic twelvefold.
- **The two directions were on the wrong sides of the road**: direction 1 was drawn to the left of its own direction of travel. Some twenty stations also publish a road bearing that points the wrong way, so the bearing now comes from the road itself.
- **An empty road no longer shows as congested**: with nobody passing, a station repeats the last vehicle's speed, so one slow vehicle at night could colour a road red until the next came along.

### Notes
- New upstream: Väylävirasto's open road-address network (`avoinapi.vaylapilvi.fi`, CC BY 4.0, credited on the map). It is fetched road by road on a cold start, which takes a minute or two while ribbons fill in, and then weekly. Station names and directions need one Digitraffic request per station, also weekly. Both are kept in Redis for 30 days.

## [v0.26.3] - 2026-11-30

### Changed
- **GitHub Actions updated**: `renovatebot/github-action` v46.3.8 → v47.0.0.

## [v0.26.1] - 2026-10-20

### Changed
- **The app now lives at liikenne.saavuori.live**: the README badge and deploy notes, the changelog site's back link and `deploy/install.sh`'s default health-check domain all point at the new address. The shared Caddy serves both names, so `liikenne.duckdns.org` and every link to it keep working.
- **GitHub Actions updated**: `renovatebot/github-action` v46.3.6 → v46.3.8.
- **Go modules updated**: `github.com/prometheus/client_golang` 1.24.1 → 1.25.0, `github.com/redis/go-redis/v9` 9.22.0 → 9.23.0, `golang.org/x/sync` 0.23.0 → 0.24.0, `github.com/prometheus/client_model` 0.6.2 → 0.6.3, `github.com/prometheus/common` 0.70.1 → 0.72.0, `github.com/prometheus/procfs` 0.21.1 → 0.22.0, `go.uber.org/atomic` 1.11.0 → 1.12.0, `golang.org/x/net` 0.57.0 → 0.59.0, and 1 more.
- **Frontend packages updated**: `lucide-react` 1.18.0 → 1.58.0, `maplibre-gl` 6.0.0 → 6.14.0, `react` 19.2.6 → 19.3.1, `react-dom` 19.2.6 → 19.3.1, `@types/node` 26.1.1 → 26.6.5, `@vitejs/plugin-react` 6.0.1 → 6.1.2, `eslint` 10.3.0 → 10.12.0, `typescript-eslint` 8.64.0 → 8.71.2, and 2 more.

## [v0.26.0] - 2026-10-04

### Added
- **Ilma, a fourth mode for air traffic**: every aircraft over Finland on the same live map as ships, trains and roads, with its own tab in the mode switcher and the phone's dock. Digitraffic has no open feed for Finnish airspace, so positions come from community ADS-B networks instead: [adsb.fi](https://adsb.fi), run from Finland and so densest exactly here, with [adsb.lol](https://adsb.lol) taking over whenever adsb.fi fails. The backend polls them every 10 s as two 250 NM circles that together reach from Hanko to Utsjoki, merges the overlap, and drops surface vehicles, stale positions and anything well outside Finland.
- **Aircraft drawn as they fly**: each aircraft is a top-down silhouette turned to its track, coloured and shaped by kind (airline flights, general aviation, helicopters, military and state), with its callsign from regional zoom and its flight level once zoomed in. Between polls the map projects every aircraft forward along its track, so a jet glides across the map instead of jumping two kilometres every ten seconds. Aircraft on the ground fade back, and a 7500/7600/7700 squawk or a transponder emergency gets a red ring.
- **Flight details and trails**: selecting an aircraft draws its last 30 minutes, coloured by altitude so a climb-out or an approach reads at a glance, and shows altitude in feet and metres, ground speed in knots and km/h, vertical rate, track, type, registration, operator, squawk and whether the position came from ADS-B or multilateration. Search finds flights by callsign, registration, type, airline or ICAO address, and offers the aircraft nearest the middle of the map before anything is typed.
- **Finnish airports**: the scheduled airports and the main airfields are on the map; selecting one lists the traffic on its ground or low overhead within 25 km — arrivals on final, departures climbing out, aircraft taxiing.

### Notes
- New endpoints `/api/ilma/aircraft`, `/api/ilma/aircraft/{hex}/trail` and `/api/ilma/airports` (see docs/API.md), and `/api/health` reports `modes.ilma` with `active_aircraft`, `aircraft_poll_age_sec`, `source` and `trails`. No new configuration or keys: both networks are keyless. adsb.fi's open data is for personal, non-commercial use, and both networks are credited in the map attribution.

## [v0.25.0] - 2026-10-03

### Added
- **Road weather layer in Tie**: all ~510 active Digitraffic road weather stations now sit on the map as hexagons, graded green / amber / red by the worst of three signals: Digitraffic's own road-weather warning, the measured road condition (ice, snow, frost, slush) and surface friction where the station has a friction sensor. Until now the backend fetched this feed every three minutes but only used it to attach the nearest station's readings to a weather camera, so roughly four in five stations were never seen. Selecting a station shows road surface and air temperature, condition, warning, friction, humidity, wind, precipitation and visibility; stations are searchable too.
- **Maintenance vehicles layer in Tie**: snowploughs, gritters, graders and other road-maintenance vehicles from Digitraffic's maintenance tracking, each with the road it has covered in the last hour. Vehicles and trails are coloured by what they are doing (ploughing, salting/sanding, other); a vehicle that reports a heading is drawn as an arrow, and one that has gone quiet fades. Digitraffic splits each vehicle's route into few-minute segments, so the backend joins them into continuous trails, about 25 times fewer features to send. The feed covers every reporting domain, not just the state-road default, so municipal fleets appear when they report.

### Changed
- **Weather readings read in English and include friction and warning**: the weather block on a camera now shows the coded readings as "Wet" or "Beware" rather than a bare number with the Finnish description, and carries the two new readings.

### Notes
- `/api/health` reports `weather_stations` and `maintenance_vehicles` under `modes.tie`, both -1 until their first successful poll.

## [v0.24.0] - 2026-10-03

### Added
- **Raide station names on the map**: stations used to be bare pins and dots, with the name only in a hover popup, which didn't help on a phone at all. Full stations are now labelled from the opening country-wide view, and smaller stopping points get their names from zoom 10, once there is room. Each label moves to whichever side of its marker is free, and the names of full stations take priority over the moving train-number labels, so busy hubs like Helsinki and Pasila stay readable. Clicking a name opens that station's departure board, the same as clicking its marker, and the Stations toggle hides the names along with the markers.

## [v0.23.1] - 2026-10-03

### Fixed
- **Map credit starts as the small ⓘ, not a line of text**: the OpenStreetMap/CARTO
  attribution was meant to sit folded behind an ⓘ button, but MapLibre's compact
  control opens expanded and only folds after the first drag, so every map greeted
  you with "© CARTO, © OpenStreetMap contributors" across the corner. It now starts
  folded on Meri, Raide and Tie; one tap on the ⓘ still shows the full credit.

## [v0.23.0] - 2026-10-03

### Added
- **Every vessel category has its own icon**: Passenger (ship), Cargo (container), Tanker (droplet), High-speed (bolt), Tug / Special (ship's wheel), Sailing / Pleasure (sailboat), Military (shield) and Other (question mark). Each icon sits inside the category's colour in the desktop category list and in the phone filter pills. The filters used to rely on colour alone, and some neighbouring hues (military olive and "other" slate) were hard to tell apart, more so with colour blindness. Hidden categories go hollow but keep their icon, so you can still see what you're turning back on.

### Changed
- **One round map button, everywhere**: the phone's settings and filter buttons now match search and locate. They had been drawn dimmer and at a heavier glyph size, so the top-right pair looked like a different kind of control from the locate button below them. The theme pill, locate, settings launcher and filter toggle are now one shared `MapButton` (one size per layout, one 18px glyph, one colour, one lit state), and only each button's placement is set per caller. On a phone, locate now lines up in the same column as the two buttons above it.

### Fixed
- **Raide's train-type icons are visible**: the pictograms meant to match the map markers sat inside a 10px swatch on desktop, and the phone filter pills dropped them whenever a colour was present. Both places now use one shared swatch, large enough to read the glyph, with the glyph drawn dark or light to suit the fill.

## [v0.22.0] - 2026-10-03

### Added
- **Vessel panel shows where a ship's position comes from**: a new "Source" row reads "Digitraffic" or "aisstream.io", so a class B boat filled in from aisstream can be told apart from the class A traffic Digitraffic publishes. Each vessel in the `/api/meri/stream` snapshot and deltas now carries a `source` field (`digitraffic` or `aisstream`). Replayed positions don't carry it, so the row is hidden during fleet replay.

### Fixed
- **The aisstream.io key now actually reaches the backend**: the compose file passed the key as `AISSTREAM_API_KEY=${AISSTREAM_API_KEY:-}`, relying on Compose to fill it from the `.env` file beside it. On the production host that left it empty, so the class B feed stayed off (`aisstream_enabled: false` in `/api/health`) even with the key stored. The backend now loads `.env` directly with `env_file`, and the interpolated entry is gone, since an empty `environment:` value would override `env_file` anyway. `install.sh` already creates `.env` (mode 600) before starting the stack, so it always exists.

## [v0.21.0] - 2026-10-03

### Added
- **Direct links to a vessel**: Meri's address bar now follows the selected ship (`/?vessel=<MMSI>`), so the URL on screen is always a link to it. Opening such a link starts in Meri — whatever mode was last used — with the ship selected, and flies the map to it as soon as its first position arrives. A share button beside the vessel's name (and a "Share link to this vessel" row in the phone's details) copies the link, or opens the system share sheet on a phone.

## [v0.20.0] - 2026-10-03

### Changed
- **Floating glass across the whole app, the same language as ratikka**: every surface over the map now floats. It sits inset from the screen edge, is rounded on every corner, and has a blurred, see-through background with a soft drop shadow and a one-pixel highlight along its top edge. On desktop the filter and detail rails no longer hang off the screen edges. The mode switcher, theme and locate buttons, replay launcher, version badge and selected-train/-road cards are pills. The active mode tab takes that mode's own colour (teal, green, blue) instead of always teal. On a phone the opaque "instrument" surfaces are gone: the tab bar is a floating glass dock lifted off the bottom edge. Pages, the filter drop-down, the vessel bar and the sheet it unfolds into are glass cards inset from the edges. The search pill, launchers, filter chips and the docked track-replay bar match them. The whole look is one shared token set (`--glass-*`, `--float-gap`, `--radius-xl`/`--radius-pill` in `tokens.css`), so a new surface picks it up by using those tokens.
- **Readers who ask for less transparency get the same shapes on solid ground**: with `prefers-reduced-transparency`, or in a browser without `backdrop-filter`, the glass falls back to the opaque surfaces the phone used before. A see-through panel over a busy map is only readable when what is behind it is blurred.

### Fixed
- **The map credit on phones sat behind the tab bar**: MapLibre's own margin rule outranked the phone override, so the ⓘ attribution was painted under the bottom bar, where the opaque bar hid it. It now sits above the dock.
- **A stray "‹ ship name" button at the top of the desktop filter rail**: selecting anything on desktop (a ship, a train, a station or a road sensor) put the phone's back-to-selection row, unstyled, above the filters. That row undoes the phone's swap between filters and selection. Desktop shows both rails side by side and has no swap to undo, so the row now renders only on a phone.

## [v0.19.1] - 2026-10-03

### Changed
- **GitHub Actions updated**: `renovatebot/github-action` v46.3.1 → v46.3.3.
- **Frontend packages updated**: `lucide-react` 1.18.0 → 1.48.0, `maplibre-gl` 6.0.0 → 6.11.2, `@types/node` 26.1.1 → 26.6.2, `eslint` 10.3.0 → 10.11.0, `typescript-eslint` 8.64.0 → 8.70.1, `vite` 8.0.12 → 8.3.1, `vitest` 5.0.0 → 5.0.2.

## [v0.19.0] - 2026-10-03

### Added
- **Class B boats on the sea map**: Digitraffic only publishes class A AIS, so leisure craft and small work and fishing boats with class B transponders never appeared, even though they make up much of the summer traffic in the archipelago. With an [aisstream.io](https://aisstream.io) key set (`AISSTREAM_API_KEY`), the backend now also subscribes to aisstream's class B position reports and static data for the Baltic and puts those boats on the map with names, types and hull sizes as their reports arrive. They get trails and replay like any other vessel, and the "Sailing / Pleasure" filter covers them. On a midday test in October this added about 150 boats to the roughly 800 Digitraffic ships. Digitraffic stays the only source for every ship it reports, so the two feeds never fight over a position, and aisstream's static data only fills fields Digitraffic leaves empty. The vessel panel shows hull size from aisstream when Digitraffic has none, and shows "Not reported (class B)" in place of AIS's meaningless "Undefined" status.

### Notes
- **Ops: the aisstream.io key is a secret and lives only on the host**: the compose file reads it from `~/fintraffic/.env` (mode 600) via `${AISSTREAM_API_KEY:-}`; `AISSTREAM_API_KEY=… ./install.sh` stores it there once, and the update cron reuses it. Without a key the feed is simply off. `/api/health` reports `aisstream_enabled` / `aisstream_connected` / `aisstream_vessels` under `modes.meri` without ever degrading the mode, and `/metrics` counts messages by type in `fintraffic_meri_aisstream_messages_received_total`.

## [v0.18.8] - 2026-09-24

### Changed
- **Raide and Tie map clicks always reach the current handler**: both maps registered their click handlers once and called the selection callbacks from the first render. Nothing misbehaves today because the parents pass stable callbacks, but a callback that ever depended on state would have gone stale without a sound. They now read every callback through one ref, which also clears the frontend's remaining lint warnings.

### Fixed
- **A visitor leaving no longer fails everyone else's port and vessel lookups**: the meri proxy coalesces concurrent requests for the same upstream payload into one fetch, but that fetch ran on the context of whichever request started it. If that visitor closed the tab mid-fetch, every other request waiting on the same key got a 502. The shared fetch now outlives the request that began it, still bounded by the client's 30-second timeout.
- **The meri response cache stops growing forever**: expired entries were never removed, and the keys include what visitors type into the URL (an MMSI, a port locode), so every key ever asked for stayed in memory until the next restart. Expired entries are now swept every ten minutes.
- **Recorded tracks respect their point cap**: thinning a long track down to its limit could return one point too many (ten points into five came back as six). The picks are now spread evenly from the first fix to the last and never exceed the cap.
- **Charging-network paging is URL-safe**: the AFIR page cursor was pasted into the URL unescaped. Today's cursors happen to be plain letters, but a `+`, `/` or `=` would have reached the server as a different cursor. It is now query-escaped, and running into the page cap is logged instead of silently dropping the remaining stations.

## [v0.18.7] - 2026-09-22

### Changed
- **Frontend packages updated**: `vitest` 4.1.9 → 5.0.0.

## [v0.18.6] - 2026-09-22

### Changed
- **GitHub Actions updated**: `paulhatch/semantic-version` v6.0.3 → v6.0.4, `renovatebot/github-action` v46.2.2 → v46.3.1.
- **Go modules updated**: `golang.org/x/sync` 0.22.0 → 0.23.0, `modernc.org/sqlite` 1.56.0 → 1.59.0, `modernc.org/libc` 1.74.4 → 1.75.7, `modernc.org/memory` 1.11.0 → 1.12.1.
- **Frontend packages updated**: `lucide-react` 1.18.0 → 1.47.0, `maplibre-gl` 6.0.0 → 6.10.0, `react` 19.2.6 → 19.3.0, `react-dom` 19.2.6 → 19.3.0, `@types/node` 26.1.1 → 26.6.1, `@types/react` 19.2.14 → 19.3.0, `@types/react-dom` 19.2.3 → 19.3.0, `@vitejs/plugin-react` 6.0.1 → 6.1.1, and 6 more.

## [v0.18.4] - 2026-08-23

### Changed
- **GitHub Actions updated**: `renovatebot/github-action` v46.2.0 → v46.2.2.
- **Go modules updated**: `github.com/redis/go-redis/v9` 9.21.0 → 9.22.0, `modernc.org/sqlite` 1.55.0 → 1.56.0, `modernc.org/libc` 1.74.3 → 1.74.4.
- **Frontend packages updated**: `lucide-react` 1.18.0 → 1.31.0, `maplibre-gl` 6.0.0 → 6.3.0, `@types/node` 26.1.1 → 26.2.0, `eslint` 10.3.0 → 10.8.1, `eslint-plugin-react-refresh` 0.5.2 → 0.5.4, `globals` 17.6.0 → 17.11.0, `typescript-eslint` 8.64.0 → 8.67.0, `vite` 8.0.12 → 8.2.1.

## [v0.18.3] - 2026-08-06

### Changed
- **The phone's ship headline is name-first**: the folded bar and the page title crammed the rose, the name over the ship type, a two-line readout and two buttons into a 247px column, which left the name — the one thing tapping a ship is for — about 40px: "RESCUE JENNY WIHURI" rendered as "RES…" on the bar and as "R…" at the top of its own details page. The name now takes the whole line, with only the rose before it and the close button after, and the meta line beneath carries the type, the call sign and the speed-over-course readout — still mono and tabular, still pulsing on change, holding the line's right edge while the type gives way first. A 20-character name fits, the bar and the page header stay the same two rows in the same places, and unfolding still moves nothing.
- **Track history is a row of the vessel page**: the toggle's 40px beside the headline was five characters of the name, and a switch is not what a glance at the bar is for. On the phone it now sits under the voyage line as a labelled row that draws the recorded track and docks the transport along the bottom of the map, exactly as before; the window chips stay in that transport. The desktop pill keeps its inline toggle.

## [v0.18.2] - 2026-08-05

### Changed
- **GitHub Actions updated**: `renovatebot/github-action` v46.1.20 → v46.2.0.
- **Go modules updated**: `modernc.org/sqlite` 1.54.0 → 1.55.0.
- **Frontend packages updated**: `lucide-react` 1.18.0 → 1.28.0, `maplibre-gl` 6.0.0 → 6.1.0, `@types/node` 26.1.1 → 26.1.2, `@types/react` 19.2.14 → 19.2.18, `@types/react-dom` 19.2.3 → 19.2.4, `@vitejs/plugin-react` 6.0.1 → 6.0.5, `globals` 17.6.0 → 17.8.0, `vite` 8.0.12 → 8.2.0.

## [v0.18.1] - 2026-08-05

### Fixed
- **The `[Unreleased]` guard reads only headings**: the changelog job grepped `CHANGELOG.md` for the placeholder anywhere in the file, and v0.15.0's own entry — which names the `Reject [Unreleased] placeholder` step it reworked — tripped the guard the moment the fold wrote that prose onto `main`. Every PR checked after the fold failed over text it never touched, starting with Renovate's #44. The grep is now anchored to the `## [` heading form, the only place a placeholder version can actually do harm.

## [v0.18.0] - 2026-07-25

### Added
- **Half-day and full-day fleet replay**: the transport offered 1, 3 and 6 hours, which stops short of the span most questions about a day's traffic actually cover — a morning peak, or where a ship has been since it appeared. 12h and 24h join them, up to the day the server already allows; a wide window is thinned rather than refused, and the bar says "history capped" when it was. The row wraps instead of overflowing where five buttons and the transport won't share a line.

### Changed
- **Meri's theme switch is a corner pill**: dark and light were a pair of labelled buttons partway down the settings rail, which is a long way to go for a control whose whole job is one flip — and the rail had to be open to reach it. On desktop it is now the same round icon Tie has carried in the top-right corner of the map, a sun or a moon for whichever way it would take you, one click from anywhere. The phone keeps the pair of buttons in its settings panel: the corners there belong to the map and the tab bar.
- **Meri's replay starts from the map**: "Replay recorded movement" was the last row in the settings rail, filed under layers it has nothing to do with — it does not draw a layer, it takes over the whole map. On desktop it now sits in its own glass section along the bottom edge, in the exact place the transport bar appears once it is running, so entering replay expands the section in place instead of moving the controls somewhere new. It steps aside while that bar is up. The phone's settings panel keeps the row.
- **The map credit moved to the corner opposite**: the attribution ⓘ shared the bottom-left with the version badge on desktop. It now sits in the bottom-right, beside the locate button, and still unfolds into the full OpenStreetMap and CARTO credit when clicked. Unchanged on phones.
- **The phone's ship bar unfolds instead of opening**: the bar on the map showed a dot, the name and the numbers inline; tapping it swapped that for a page whose own title row was a bigger, better version of the same thing — so the bar visibly went away and something else arrived in its place. Both now render one component: the bearing arrow, the name over the ship type, and the speed-over-course readout, at the same size, in the same column, on the same row of the screen, with the track-history and close buttons in the same two slots. Opening adds what is underneath and moves nothing, and there is no drop animation left to read as a second window.
- **The call sign is up with the name**: it was a row in the identity list, four characters at the bottom of the page — but it is how a ship is addressed, not reference trivia. It now shares the type line in the headline, in the mono face, and keeps its place when the column runs short (the ship type gives way first). On a 375px-wide phone that line has room for the call sign and little else; wider phones show both.
- **The ship page's lower half**: below the voyage line it was eight identical full-width rows — heading, draught, MMSI, IMO, call sign, size, position, fix age — behind a second "More details" fold, which meant expanding the bar and then expanding again. The fold is gone, and what it held is now two blocks: what the ship is *doing* as four tiles read across as well as down, then what the ship *is* — the numbers you copy out rather than watch — two to a row, in half the height. Speed and course stay in the headline above and aren't repeated.

### Removed
- **Follow vessel**: the crosshair kept the map centred on one ship, which meant the map moved on its own and any drag silently switched it back off. Track history answers the same question — where has it been, where is it heading — without taking the map away from you. The button, the chase cam it drove and the fly-to that started it are all gone.
- **Tie's legend**: the filter panel ended in a colour key that restated every visible layer — four rows for the measurement stations, three for parking, four for charging — plus a paragraph on what half a station dot means. The markers already carry their colour in the layer toggle beside their name, and every one of them opens its own live detail on a click, so the key was a second, staler copy of what the map was already saying.

## [v0.17.0] - 2026-07-25

### Added
- **Search opens with the nearest**: the "Nearest" list was a section inside the settings panel, which is the wrong place for it — reaching it meant covering the map with a panel and scrolling past the filters, and by then you had lost the thing you were pointing at. It is what the search box offers the moment it unfolds, before anything is typed: the five ships or trains closest to the middle of the map, each with its distance, one tap away. Typing replaces them with matches as before. The map's opening view seeds it, so the offer is there on the first tap rather than only after something has panned the map.
- **Filtering without leaving the map**: hiding a ship category or a train type meant opening the settings page, scrolling to the list, tapping, and closing the page again — with the map gone for the whole of it, which is the one thing you need to see to know whether the filter did what you wanted. A button under the settings launcher now shows the mode's kinds as small pills down the right edge of the map — ship categories, train types, road layers, each with its marker's colour or glyph and its live count — and tapping one takes effect under it. A dot on the button says when what you are looking at is a subset, and a "Show all" pill puts everything back. The phone's settings page no longer lists them; the desktop rail still does, and both drive the same state.
- **Raide and Tie search from the map**: only Meri had search on the map; the other two kept theirs inside the panel, which meant opening the filters to look for a train. All three now carry the same folded search button over the map, with the box moving back into the rail on desktop and in landscape.
- **A docked transport for a ship's recorded track**: with track history on, the phone gets the replay controls across the bottom of the screen, resting on the tab bar. The scrubber is the control you actually drag, and it now runs the full width instead of the slot left over inside a card. Desktop keeps unfolding it in the top card, where there is room beside the ship's name.

### Changed
- **The phone's bottom sheet is gone**: every mobile panel was a draggable sheet with peek/half/full snap points, which meant the bottom of the screen was permanently spoken for. The map was whatever was left over, every control docked down there had to be pushed clear of a height that changed under the finger, and each panel body had to be authored twice — once for the single row a peek shows and once for the rest. What replaces it is shaped by what each panel is for: the settings drop from the top edge as a rounded glass panel, sized to what they hold, so the map stays lit underneath while you change what it draws; a station, a port or a webcam takes the screen, because it is the thing you asked for and there is nothing behind it to keep. Filters open from a launcher button on the map and close from the panel's own title bar. Held sideways the panels are still side rails, and desktop still has both.
- **The phone's search bar rests as its icon**: the floating field ran the full width of the screen across the top of the map whether or not anyone was searching — a band of chrome over the one thing the app is for, and empty of anything readable until you typed in it. It now sits as a single round button in the corner, unfolds into the full field when tapped, and folds back when left empty (Escape, or the icon again, closes it early). A standing query keeps it open, since the results underneath it are the point.
- **Selecting a ship keeps the map**: tapping a vessel handed the screen to a page describing it, which is the one thing a map cannot spare — you tapped a marker to see where it is. What comes up now is a bar in the map's top strip, in the gap between the search button and the settings and filter ones: the ship's name, its speed and its course, and nothing else a glance doesn't need. Tapping it unfolds it downward, in the same column, into the rest — what the ship is doing, where it is headed and when it arrives, the follow and track-history controls, and its identity behind one more fold. Tapping the same row folds it back: one row, one gesture, both directions. It stops well short of the bottom, so the docked transport and a band of map stay under it, the search and filter buttons stay reachable on either side, and everything the fold holds fits without the panel scrolling. The bar's own X drops the selection.
- **The map's own controls stop moving**: the locate button, the attribution and the fleet-replay bar were rebased on the active sheet's live height, so they slid up and down with every drag. With nothing anchored to the bottom edge any more they keep a fixed offset above the tab bar.
- **The filter page's title is back on phones**: the sheet hid it because the one visible row was too expensive to spend on a name the tab bar already carried. A page has room, and the title bar is what carries the way out.

### Removed
- **The draggable sheet, and everything that served it**: snap points and drag gestures, the per-view resting heights, the sheet heights published to CSS for the map controls to dodge, and the camera padding that re-framed the map into the band a sheet left visible. A page needs none of it — while it is up there is no map to re-frame, and while it is down there is nothing to dodge.

## [v0.16.0] - 2026-07-25

### Added
- **A typographic system, app-wide**: Barlow Semi Condensed carries the interface — a signage face, and semi-condensed fits roughly a sixth more characters per row, which is why long vessel and place names stop ellipsing on a 375px screen. JetBrains Mono has exactly one job: values a sensor reported (speeds, delays, times, coordinates, MMSI) and the boards they line up in. If a number was measured it is monospaced; if it was written it is not.
- **`prefers-reduced-motion` support**, which the app had none of.

### Changed
- **The phone UI is no longer the desktop app in a drawer**: every mobile surface was a desktop rail — 210px filter, 320px detail, authored for a mouse — pushed into a bottom sheet. Selecting anything unmounted the filters entirely, so changing a map layer meant closing what you were reading; controls were mouse-sized (30px layer toggles, 20px replay chips); the sheet rested at a fixed 56% of the screen whatever it contained; and the marker you tapped was centred behind the sheet that opened to describe it. All three modes now share one phone layer built around what a sheet is actually for.
- **One sheet, two bodies**: the filters and the selection take turns in the phone's single slot. A control in the detail header swaps to the filters and layers without dropping the selection, and the row at the top of the filters — which is what a minimized sheet shows — swaps back. Desktop keeps both rails side by side.
- **Sheets rest at the height their content needs**: the middle stop was one fixed fraction for every panel in every mode. Each view now declares its own (`restRatio`, read by `useBottomSheet` through a CSS variable), so a vessel rests at 43% of the sheet's box and a departure board at 72%. On a 812px phone the vessel sheet hands roughly 90px back to the map, and the map keeps 58% of the screen at rest instead of 47%.
- **Each mode's sheet header is its own instrument**: the one row a minimized sheet shows is now the map marker enlarged rather than a title bar. Meri draws the ship's actual bearing as a rose beside its speed and course; Raide shows speed with the delay signed and coloured; Tie splits a measurement station's two directions the way the marker's halves are split, each in its congestion colour. Live values pulse once when they change.
- **What you watch is on top, what you look up folds**: vessel identity (MMSI, IMO, dimensions, position, fix age), a station's sensor list, a car park's opening hours and a charger's address all sit behind a tap. A train leads with its route and the stops ahead; a station's board gets a Departures/Arrivals segmented control instead of one list stacked on the other; a webcam leads with the picture.
- **Raide and Tie can be searched**: only Meri had a search box, so finding a named train meant panning the map until it appeared. Meri's vessel search is now a shared component, and Raide searches trains and stations while Tie searches measurement stations, cameras, car parks and chargers — each row wearing the colour its marker has on the map.
- **A phone held sideways gets rails, not a sheet**: below 500px of height a bottom sheet at any readable size is the whole screen. Those viewports switch to side panels — the same collapse behaviour the desktop uses — with the mode switcher standing up as a left rail, so the map keeps the middle.
- **Selections stop landing behind the sheet**: the sheet publishes its height to MapLibre as camera padding once it settles, so what you tapped rises into the visible band. Closing the sheet eases it back.
- **Every control in a sheet is a thumb target**: 44px minimum, list rows 48px, and the drag handle is the only deliberate exception (a full-width 30px strip whose gesture is a drag).

### Removed
- **The floating track-replay bar**: the transport for a vessel's own track now unfolds inside its sheet, next to the ship it is rewinding, instead of floating over the map.

### Notes
- Typefaces are bundled rather than fetched from Google Fonts: one less third-party request on a phone network, and the app keeps its typography offline.
- Phone sheets are opaque instead of blurred glass. A translucent surface over a moving map is a full-screen composite every frame, and in daylight the text competes with whatever the map is drawing underneath. Desktop keeps its glass rails.
- Mobile CSS moved out of `index.css` into `shared/styles/mobile.css`, loaded last, with the shared tokens in `shared/styles/tokens.css`. `index.css` is the desktop stylesheet now.

## [v0.15.0] - 2026-07-25

### Changed
- **Changelog entries move out of `CHANGELOG.md` and into a file per pull request**: at roughly a dozen releases a day, two PRs open at once collided twice over — both edited the same lines at the top of `CHANGELOG.md`, and both had to *predict* the version CI wouldn't mint until after the merge, so whichever merged second got a conflict *and* a stale heading. That is how the v0.6.1–v0.8.0 gap happened, and it happened again on the way in here: two PRs both claimed v0.13.0. A PR now writes `changelog.d/<branch>.md` — no version heading, and no lines shared with any other branch, so there is nothing to conflict over and nothing to guess. On merge, `scripts/changelog-fold.js` resolves each pending entry to the release it actually shipped in, folds it into `CHANGELOG.md` under that heading, and deletes it. Nothing about versioning moves: CI still derives the tag from conventional commits exactly as before.
- **The entry's version is derived, never guessed**: a fragment lands in the merge commit and CI tags that commit, so the earliest tag containing it is its release by construction — which means several entries folding at once each land under their own version rather than being lumped together. An entry no tag contains yet (a `scripts/`-only change, say, which `paths-ignore` keeps from cutting a release) is left pending for whichever release picks it up.
- **The PR check asks for an entry rather than policing a heading**: `Reject [Unreleased] placeholder` was the only thing standing between the changelog and a placeholder version, and it could only ever check the text after the fact. The `changelog` job now requires the PR to add a `changelog.d/*.md`, rejects any that carries a `## [vX.Y.Z]` heading, and runs the fold script's own tests — twelve of them, because the fold rewrites the project's public record on `main` unattended. The `[Unreleased]` grep stays as a guard on the fold's output.
- **Renovate writes an entry instead of predicting a version**: `scripts/changelog-entry.js` no longer reads the top heading off the base branch, adds one to the patch number and splices the result into `CHANGELOG.md`. It writes `changelog.d/<its own branch>.md`, which is both simpler and immune to the sibling-merge problem it was carefully engineered around — the rebase-and-regenerate dance in `renovate.json5` existed largely to keep that prediction fresh.

### Notes
- The fold commits to `main`, which is protected, so it authenticates as the Renovate GitHub App (already installed for the same reason — `GITHUB_TOKEN` is not an admin and its push would be rejected). `changelog.d/**` joins `CHANGELOG.md` in the release workflow's `paths-ignore` so that push can't re-trigger the workflow and mint a second tag, the fold job is serialised behind a `concurrency` group, and it rebases and retries if another merge lands underneath it.

## [v0.14.0] - 2026-07-25

### Changed
- **Track replay moved into the top bar, and unfolds with the track history**: on desktop the replay was a separate floating bar at the bottom of the map that only existed once playback had been started from a small rewind icon — the controls for one feature sat at opposite ends of the screen, and nothing on screen suggested a recorded track could be played at all until you found that icon. Switching on the track history now unfolds the transport directly under the vessel's name in the top bar: restart, play, 0.5–4× speed and a scrubber already scaled to the recorded window, so the replay reads as part of the track history rather than a separate mode to enter. The play button opens the session that the rewind icon used to, and that icon is gone from the desktop row. Phones are unchanged — they hide the top bar entirely, so the floating transport still stands in there.
- **The replay range is the track history's own 1h / 24h / 7d / 60d**: those buttons moved down into the replay section, where they now visibly set both things at once. They always did — the playback rewinds the very points the trail is drawn from, so its range was never separate — but sitting in the title row they read as a trail setting that playback happened to inherit. Fleet replay keeps its shorter 1h/3h/6h windows: every active vessel contributes points to it, so the longer spans are nothing like an affordable request there.

## [v0.13.0] - 2026-07-25

### Added
- **Sea conditions: what the water is actually doing, in numbers**: the marine map gains a layer of live observations from the Finnish Meteorological Institute — significant wave height, period and direction from the wave buoys, wind speed, gust and direction from ~42 coastal lighthouses and skerries, and sea level from the mareographs. Wave buoys are drawn as circles that grow with wave height, wind as arrows pointing where the air is going, and sea level as a ring coloured by which side of the theoretical mean the water sits on. Colours break on the Douglas sea scale and Beaufort rather than an arbitrary ramp, so a change of hue on the map lines up with a change in the words a forecast would use, and clicking any station names the sea state ("Smooth (2)") and force ("Fresh breeze (5)") alongside the raw figures. A new `/api/meri/sea-conditions` endpoint serves it, polled every 10 minutes.
- **The old sea-state buoys became the layer's second tier**: Digitraffic's smart buoys report a coarse sea-state *class* and no wave height at all, which is why the layer they had to themselves was off by default and largely decorative. They now share the "Sea conditions" toggle with the FMI stations, drawn small and desaturated — still worth having for the fairway positions FMI has no instrument at, but no longer the only thing on offer. Anyone who had the old layer switched on keeps it switched on.

### Notes
- FMI is a new upstream, separate from Digitraffic: open, keyless, CC BY 4.0, served as GML over WFS rather than JSON. Its parameter names and units are not guessable and were taken from FMI's own metadata service — the mareographs publish sea level in millimetres, and the wave buoys call significant wave height `WaveHs` where the forecast model calls the same quantity `SigWaveHeight`. The three queries are polled independently and reported separately in `/api/health`, because "no wave data" is a normal state for several months a year (the buoys are lifted out of the water for the winter) and needs to stay distinguishable from a broken query.

## [v0.12.0] - 2026-07-25

### Added
- **"Nearest" now shows on desktop too, in Meri and Raide**: the list of the five vessels or trains closest to the middle of the map was computed and rendered only when the mobile layout was active, because it was built as the glanceable content for the bottom sheet's peek. Nothing about it was mobile-specific — the map already published its centre after every settled pan and zoom regardless of viewport — so the desktop rail now leads with the same list, and clicking a row opens that vessel or train exactly as it does on mobile. The rows re-lay out for the 210 px rail: the name takes its own line with distance and speed on a second one, rather than being ellipsed down to a few characters by the single-line mobile layout.

## [v0.11.0] - 2026-07-25

### Added
- **Track replay: rewind a vessel along its own recorded path**: switching on track history now also offers to play it back. The selected ship is retraced by a ghost marker moving along the very points the dotted trail is drawn from, with the covered stretch drawn solid over the dimmed remainder, and the transport bar gives restart, play/pause, 0.5–4× speed and a scrubber over the track's own time span. Playback is scaled to that span rather than to a wall-clock multiplier — the fleet replay can use a fixed multiplier because every one of its windows is the same shape, but a track window runs from one hour to sixty days, so a fixed rate would flash the short ones past and make the long ones unwatchable. Every window instead takes the same thirty seconds to watch at 1×. The detail panel follows the playhead too, reporting the speed, course and fix time being replayed rather than the live feed, and follow mode chases the ghost rather than the ship's present position.
- **The traffic around it rewinds with it**: a vessel retracing its path through a live fleet reads as the one ship being wrong, so entering track replay winds the whole scene back — every other vessel is drawn from the same recorded history at the same instant, and the live layers stand down until playback ends. The surrounding traffic is loaded over at most the final six hours of the window (every active vessel contributes points, and six hours is the widest window the fleet replay itself offers); a longer track therefore replays alone before that point, and the bar says from when the other ships are there.

### Changed
- **The vessel trail endpoint returns course and speed**: `/api/meri/vessel/{mmsi}/trail` points go from `[lng, lat, ts]` to `[lng, lat, ts, cog, sog]` — the same tuple the fleet replay already used, so one interpolator now serves both playbacks and the replayed marker can point where the ship was actually heading. The store recorded both all along; only the response omitted them. The extra fields are what the replay reads, so a client on the old three-element shape keeps working for drawing the line.

## [v0.10.12] - 2026-07-25

### Fixed
- **Renovate's own commit statuses are switched off**: it reports progress (such as "waiting for minimumReleaseAge") as commit statuses, which the app has no permission to write. The 403 isn't a soft failure — Renovate reads it as the repository changing underneath it and aborts, which it did *after* pushing the update branch and *before* opening the pull request, so a run could push a branch that never became a PR. The statuses are informational and the PR body carries the same information, so dropping them is cheaper than widening the app's permissions.
- **Renovate now authenticates as a GitHub App**: the workflow read a `RENOVATE_TOKEN` secret that was never created — the credentials configured for it are an app (`RENOVATE_APP_ID` / `RENOVATE_APP_PRIVATE_KEY`), so the run failed its own token check. It now mints a short-lived installation token per run instead, which is better than the PAT it originally asked for: nothing long-lived is stored, and PRs opened by an app still trigger the `pull_request` checks that `main` requires. Renovate can't call `/user` with an installation token, so the workflow resolves the app's `[bot]` identity and hands it over as the commit author.

## [v0.10.11] - 2026-07-25

### Fixed
- **The Renovate workflow couldn't start**: it referenced `renovatebot/github-action@v46`, and that tag doesn't exist — the action publishes only exact semver tags (`v46.1.20`), never a floating major alias, so the run failed at action resolution before a single step executed. Pinned to the full version, which is also what Renovate's own github-actions manager can keep current. Until this landed the weekly dependency PR would never have opened; the first scheduled Monday run would simply have errored.

## [v0.10.10] - 2026-07-25

### Changed
- **Dependency updates move from Dependabot to Renovate**: the weekly PR still covers all five places the repo pins a version, but everything non-major now arrives as a single pull request across managers rather than one per ecosystem — so a routine week is one review instead of up to five, and one predicted version heading instead of five racing for the same number. Majors still come separately, since those are the ones that need a real look. New with the move: a release has to be three days old before it's proposed at all, so a version yanked shortly after publishing never reaches a PR.
- **The changelog entry is now part of the bot's own commit**: this is the reason for the switch. Under Dependabot the entry had to be pushed onto the branch by a second workflow, and pushing to a Dependabot branch stops it rebasing — so a predicted version goes stale the moment a sibling PR merges first, which happened to the pull request that introduced the setup before it had even merged. Renovate generates the entry as a post-upgrade task, after the updates are applied but before the commit, so the branch keeps getting rebased and the entry is regenerated against whatever `main` has become. The version prediction now corrects itself instead of needing a follow-up. The generator also reads the pending diff rather than bot-supplied metadata, which keeps it runnable and testable on its own and makes a new kind of pinned version a pattern in one script rather than a config migration. The text stays deliberately factual — v0.10.6 is what it writes unaided and v0.10.7 is what the same entry looks like once a human explains why the bump matters, which remains the job worth doing.
- **Setup note**: Renovate runs self-hosted from a scheduled workflow, because generating the entry means running a command and the hosted app doesn't permit that. It needs a `RENOVATE_TOKEN` secret that is *not* `GITHUB_TOKEN` — pull requests opened with the built-in token don't trigger `pull_request` workflows, so the checks `main`'s protection requires would never report and every dependency PR would sit blocked. A personal access token with `repo` scope or a GitHub App token both work, and the workflow fails with an explicit message rather than running to a silent no-op when the secret is missing. Until it's set, no dependency PRs will open at all. See "Dependency updates" in the README.

## [v0.10.9] - 2026-07-25

### Changed
- **Frontend build image moves to Node 26**: the `frontend-builder` stage only — Node never ships in the runtime image, which is Alpine plus a static Go binary, so this changes what compiles the bundle and nothing about what runs in production. It also closes the gap v0.10.8 opened, where the Node type definitions described a newer runtime than the image actually ran. One consequence to be aware of: v0.10.3 picked Node 24 specifically because it was Active LTS, and Node 26 doesn't enter LTS until 2026-10-28, so until then the release build runs on the Current line. CI's `setup-node` steps are still pinned to 24 and Dependabot doesn't manage those, so the build image and the checks that gate it are on different majors for now.

## [v0.10.8] - 2026-07-25

### Changed
- **`@types/node` 24 → 26**: two majors at once, because `@types/node` majors track Node's own — but the blast radius is one file. `tsconfig.node.json` is the only project that pulls in the Node types, it compiles exactly one file (`vite.config.ts`), and the only Node API that file touches is `process.env.API_PROXY` for the dev proxy override. Nothing in `src/` sees these types (`tsconfig.app.json` takes `vite/client` and `DOM` instead), and none of it reaches the browser bundle. Worth noting the types now describe a newer runtime than the build image runs — the frontend stage is still Node 24 — which is harmless while the typed surface is one environment variable, but the two are best kept moving together.

## [v0.10.7] - 2026-07-25

### Changed
- **Runtime base image moves to Alpine 3.24**: the first Dependabot base-image bump, and a small one — the runtime stage is the only place the Dockerfile pins an Alpine release, the backend is a static `CGO_ENABLED=0` binary that doesn't link against the base at all, and the only packages installed on top are `ca-certificates` and `tzdata`. So what a bump like this actually buys is a refreshed CA bundle and timezone database plus a security-support window that runs further out: v0.10.3 had to move off 3.21 by hand because it was approaching end of life, and taking each release as it ships is what keeps that from becoming a scramble again.

## [v0.10.6] - 2026-07-25

### Changed
- **GitHub Actions updated**: `dependabot/fetch-metadata` 2 → 3.

## [v0.10.5] - 2026-07-25

### Added
- **Dependabot watches every place the repo pins a version**: the Go module, the frontend npm tree, the GitHub Actions used by CI, the Dockerfile's build and runtime stages, and the Redis image in the deploy stack. It checks weekly on Monday mornings (Helsinki time) and opens PRs against `main`, which means the kind of drift that had to be cleared by hand in v0.10.3 — a 14-minor `go-redis` gap holding back connection-pool fixes, an end-of-lifed Node in CI, an Alpine base approaching EOL — now surfaces as it happens rather than accumulating. Minor and patch bumps are grouped into one PR per ecosystem so a routine week is a single review; majors arrive one per PR, because those are the ones that need a real look (MapLibre 5 → 6 being the recent example). Commits use the `chore(deps)` / `ci(deps)` conventional prefixes, so a merged dependency update takes a patch version like any other non-feature change. The repo's own image in the deploy compose file is left alone: it's pinned to `:latest` on purpose and `update.sh` is what pulls it.
- **The weekly dependency PR writes its own changelog entry**: Dependabot doesn't touch `CHANGELOG.md`, so a new workflow reads its update metadata and commits an entry onto the PR branch — the predicted patch heading, a `### Changed` section, and one bullet per ecosystem listing what moved and between which versions. The entry is factual by design: nothing automatic can know that a `go-redis` bump matters because of how the in-memory cache fallback behaves when Redis returns, so treat the generated text as the starting point and expand it by hand when an update earns it. Rewriting rather than appending means a Dependabot follow-up commit refreshes the entry instead of stacking a second copy. Two things worth knowing about the mechanics: the workflow runs on `pull_request` rather than `pull_request_target` — a Dependabot-triggered run gets a read-only token by default, but the `permissions` key raises it, so there's no need for the trigger that runs PR code in the base context — and pushing to a Dependabot branch makes Dependabot stop rebasing that PR, so if a sibling dependency PR merges first the predicted version can land one behind and needs correcting.

## [v0.10.4] - 2026-07-25

### Fixed
- **Release builds no longer compile the backend under emulation**: the frontend build stage was pinned to the native build platform but the Go stage was not, so the `linux/arm64` half of every multi-arch release ran `go mod download` and `go build` through QEMU — and that one step accounted for essentially the whole 8-minute release build. The Go stage now builds natively and cross-compiles via `GOARCH`, which costs nothing because `CGO_ENABLED=0` was already required by the pure-Go SQLite driver. `TARGETARCH` is declared immediately before the build rather than beside the `FROM`, since an argument joins the cache key of every instruction after it and declaring it early would have split the shared module download and source copy into a separate copy per architecture. No change to the images produced: both architectures still ship, verified down to the ELF machine type.

## [v0.10.3] - 2026-07-24

### Changed
- **Dependency sweep across backend, frontend and CI**: `go-redis` jumps 14 minor versions (9.7.1 → 9.21.0), picking up connection-pool race and leak fixes that matter precisely when Redis goes away and comes back — the failure mode the in-memory fallback is built around — plus lifetime jitter so pooled connections don't all expire at once. `prometheus/client_golang` (1.23.2 → 1.24.1) now recovers from a panicking collector instead of taking `/metrics` down with it and exposes Go 1.26 scheduler metrics; `paho.mqtt.golang` (1.5.0 → 1.5.1) fixes CVE-2025-10543 and a panic on manual ACK; `coder/websocket` (1.8.12 → 1.8.15) drops two allocations per frame read, which the Meri delta hub pays on every frame to every client. Frontend dependencies move up within their existing ranges (React 19.2.8, Vite 8.1.5, ESLint 10.8, lucide-react 1.26).
- **MapLibre GL JS 5 → 6**: the map engine's first major in over a year, bringing terrain and render-path optimisations, fewer allocations per frame, and properly typed map events. Two consequences worth knowing: WebGL 2 is now required — MapLibre 6 dropped the WebGL 1 fallback, so browsers older than roughly 2021 (notably iOS below 15) will no longer draw a map at all — and MapLibre now loads its worker as a separate module rather than inlining it, which the build has to be told about explicitly or every source on the map silently stays empty. The frontend hands MapLibre a worker URL the bundler emits, so the worker ships with the app in both `npm run dev` and the container image. Verified in a real browser across all three modes and a theme switch: WebGL 2 context, 14 layers and 7 sources rebuilt after `setStyle()`, and GeoJSON features rendering and hit-testing from the worker.
- **Build and CI images move to supported releases**: the runtime image is Alpine 3.23 instead of 3.21 (which reaches end of life this autumn), the frontend build stage uses Node 24 — Active LTS — instead of Node 22, and CI now runs Node 24 rather than the end-of-lifed Node 20. GitHub Actions are bumped to their current majors (`checkout` v7 everywhere — PR checks were still on v4 — `setup-go` v7, `setup-node` v7, the Pages actions, and the Docker build/login/buildx/qemu actions), taking every job off the deprecated Node 20 action runtime.

## [v0.10.2] - 2026-07-24

### Fixed
- **Mobile: a minimized sheet is sized to its summary row**: the peek stop was 108px — nearly twice the tab bar's height for one line of text, most of it empty. It's now declared per sheet and sized to what the row actually holds: a minimized filter sheet is exactly as tall as the tab bar it rests on, and a minimized detail sheet only as tall as its two-line title and close button need. Both numbers live in the stylesheet, which the sheet reads back, so the height and the layout that has to fit inside it can't drift apart.
- **Mobile: the summary row is no longer squeezed and clipped**: the row is a flex item in a column the peek shrinks to one row's height, so instead of filling that row it was compressed below its content — visibly cutting off the vessel badge and subtitle on a minimized detail sheet.
- **Mobile: a sheet no longer drifts out of position when the viewport height changes**: the resting offset is measured against the sheet's own height and was only recomputed on a window resize event, which the mobile URL bar collapsing doesn't reliably fire — leaving the sheet parked several pixels off and its summary row clipped by the difference. It now watches the element itself, so any height change re-seats it.

## [v0.10.1] - 2026-07-24

### Fixed
- **Mobile: sheet content no longer runs underneath the tab bar**: a bottom sheet is laid out taller than it shows and pushed down, so at the peek and half stops its body kept its full height and laid content out behind the nav — visible as a strip bleeding through the bar, and as list rows you could scroll to but never see. The sheet now trims its content area to exactly the visible slot as it moves (in lockstep with the slide, so nothing jumps), and the tab bar is opaque instead of 95% translucent, so nothing shows through it.
- **Mobile: a minimized sheet now shows its summary line**: the peek stop was 40px — the grab handle and nothing else — despite the layout reserving a row for the sheet's headline. It's now tall enough for that row, so a minimized filter sheet shows the live vessel/train count and a minimized detail sheet shows what's selected, with its close button, instead of an anonymous handle.
- **Mobile: one sheet at a time**: selecting something no longer parks a detail sheet directly on top of the filter sheet's handle (two stacked grab handles on the same bottom edge, the lower one unreachable). The filter sheet stands down while a detail sheet is up and returns when it closes.

### Changed
- **Mobile: sheets slide in, and the map controls travel with them**: sheets animate up from the bottom edge when they appear rather than popping into place, and the locate button, replay bar and map attribution ease along the sheet's own curve when it settles into a snap while still tracking it frame-for-frame during a drag. The grab handle is a taller target that thickens under the finger, the redundant collapse chevron is gone from sheet headers (the handle does that job), sheet scrolling no longer chains out to the map behind it, tab-bar presses answer with the icon rather than the browser's grey tap flash, and the middle snap sits slightly lower so it reads as half the screen with the bar included.

## [v0.10.0] - 2026-07-24

### Added
- **Mobile: search floats over the map**: with the tab bar clearing the top of the screen, Meri's vessel search (by name or MMSI) moves out of the filter sheet into a floating pill pinned to the top of the map, so it's reachable without first opening the sheet. Desktop keeps search inside the filter rail.
- **Mobile: a "Nearest" list in the sheet**: the Meri and Raide filter sheets now open with the vessels / trains closest to the centre of what you're looking at — each with a distance and live speed — so the sheet shows real content at a glance instead of just filters. The list re-ranks as you pan the map, and tapping a row selects that vessel/train. Desktop is unchanged.

### Changed
- **Mobile: mode switching moves to a bottom tab bar**: on phones the Meri / Raide / Tie switcher — previously a small pill in the top-left corner — becomes a full-width tab bar fixed to the bottom of the screen, in the thumb zone, with a per-mode glyph above each label and a 44px-tall target. The active tab takes the current mode's own accent (Meri teal, Raide green, Tie blue), so colour and position both signal the active mode. Bottom sheets now rest on top of the bar rather than under it, and the floating map controls (locate button, replay transport bar, map attribution) rebase above both the active sheet and the bar so nothing hides behind the nav. The desktop top-left pill is unchanged.
- **Mobile: category filters become chips**: Meri's ship-type and Raide's train-type filters render as horizontal wrapped chips in the sheet instead of a full-width vertical list — denser and quicker to scan and toggle with a thumb. Desktop keeps the vertical list.
- **Mobile: the filter sheet minimizes to just a grab handle**: since the tab bar already names the active mode, the filter sheet drops its redundant mode title ("Meriliikenne" …) and desktop collapse chevron on phones, and when minimized it now collapses to a thin handle instead of a shrunken panel — so the map is unobstructed. Dragging it up reveals the live count, the nearest list, and the filters. Detail sheets keep their header (the selected vessel/train name isn't redundant).
- **Mobile: the sheet remembers its last height**: tapping the handle to re-open a minimized sheet now returns it to the height you last left it at (half or full) instead of always snapping to half; dragging still settles to the nearest of the peek / half / full detents.
- **Filter sheet grouped into clear sections**: the filter contents are now organised under labelled sections — Meri's "Vessel categories" / "Map layers" / "Appearance", and matching "Map layers" / "Appearance" groups for Raide and Tie. The map theme moves out of the layer grid into its own Appearance control — an explicit Dark / Light pair (the active one highlighted) instead of a single toggle that only named the other option — and Meri's fleet Replay becomes its own full-width action. Applies on desktop and mobile.

## [v0.9.0] - 2026-07-24

### Added
- **Mobile: draggable bottom sheets**: on phones the filter and detail panels are now real drag-to-resize bottom sheets with peek / half / full snap points, a finger-tracking drag, a working grab handle, and flick-to-snap — replacing the previous collapse-only sheets. Bottom-anchored map controls (the locate button, Meri's replay transport bar, the map attribution) rebase off the active sheet's live height, so an expanded sheet no longer buries the locate button. A shared, reactive breakpoint hook (`useMediaQuery` / `useIsMobile`) drives the switch, so rotating or resizing the viewport is handled live.

### Changed
- **Mobile: a single selection surface**: the redundant floating summary pill is hidden on phones — Meri's follow / track-history controls move into the detail sheet header — the mode switcher gets larger touch targets, and Tie's floating theme toggle is dropped in favour of the one already inside its filter sheet.

### Removed
- **Horizontal panel swipe gestures**: the window-level left/right edge-swipe hook — which competed with map panning and in-panel list scrolling — is gone; the vertical sheet drag replaces it.

## [v0.8.3] - 2026-07-24

### Added
- **Meri: vessel search**: the filter panel gains a search box (by name or MMSI) over the full live fleet, independent of the active category filter, showing up to 8 matches; picking a result selects that vessel the same as clicking its marker.

### Fixed
- **Mobile: touch targets, keyboard focus, and mojibake**: panel-header icon buttons (close/collapse) grow to a 44px tap target on phones, with a smaller 34px bump for the compact vessel/train/selection card so it doesn't overflow; all interactive elements now show a visible focus ring on keyboard navigation; Meri's connection-status dot gets an accessible label instead of relying on color alone; and several remaining UTF-8 mojibake artifacts (Course/Heading `°` in Meri's vessel panel, `→`/`←`/`…` in Raide's train panel and map popups) are repaired.
- **Meri: replay "last fix" no longer misleading**: during fleet replay the detail panel's fix-age field now shows the recorded historical timestamp ("Recorded") instead of a live "Xs ago" counter, which was measuring elapsed real time against a historical position and read as a stale AIS connection rather than played-back history.
- **Consistency: mobile breakpoint detection and swipe gestures**: Meri's one-time `window.innerWidth` check is replaced with the `matchMedia` pattern already used by Raide/Tie; Tie now also has the shared edge-swipe gesture to open/close its panels, matching Meri and Raide.

## [v0.8.1] - 2026-07-24

### Fixed
- **Meri: Länsisatama is its own labelled port**: the FIHEL port pin (previously shown under Digitraffic's upstream "Helsinki (Helsingfors)" name) is now named and positioned as Länsisatama, pinned at the Länsiterminaali 2 passenger terminal (Tyynenmerenkatu 14) — the Tallink Megastar berth — instead of a generic Jätkäsaari coordinate that sat directly on top of the LT2 webcam marker. The LT1/LT2 webcam markers were moved in close beside the port pin to match.

### Docs
- **README: document the Länsisatama webcam feed**: the Port of Helsinki LT1/LT2 YouTube webcams (added to the map in v0.7.0 but never documented) are now listed in the Meri feature list and the Data Sources table.

---

## [v0.8.0] - 2026-07-24

### Added
- **Mobile bottom-sheet layout and unified map controls**: on phones (≤768px) the filter and detail panels become full-width bottom sheets with a grab handle, the locate button grows to a 44px tap target, and bottom-anchored elements clear the collapsed sheet peek. Tie's locate button is now a shared `LocateControl` (bottom-right) reused by all three modes, so Raide gains a locate button it never had. The zoom/compass control is removed from Meri, so no mode shows zoom buttons (pinch/scroll still zoom), and MapLibre attribution moves to a compact bottom-left info control, tucked above the version badge and clear of the locate control, while staying license-compliant.

---

## [v0.7.0] - 2026-07-24

### Added
- **Länsisatama LT1/LT2 webcams**: two purple camera markers at Jätkäsaari for the Port of Helsinki's Länsisatama LT1/LT2 YouTube live feeds, with a togglable "Webcams" layer and a detail panel that embeds the stream on click.

---

## [v0.6.5] - 2026-07-24

### Fixed
- **Meri: Helsinki port now shows on the map**: Digitraffic's SSN location registry returns `geometry: null` for FIHEL (Helsinki, covering Länsisatama/Jätkäsaari, Eteläsatama and Vuosaari), so it was being silently dropped from the port list. Locodes missing geometry now fall back to a static coordinate override.

---

## [v0.6.4] - 2026-07-24

### Added
- **CI: compile + changelog checks required on PRs to main**: a new pull-request workflow gates merges on three status checks — backend (`go build`/`go test`, `CGO_ENABLED=0`), frontend (lint/vitest/build), and changelog (rejects an unreleased-only heading, renders via `build-changelog.js`).

### Fixed
- **Meri: React 19 hooks lint errors in popups**, surfaced by the new lint gate (never run in CI before) — `PortPopup`/`VesselPopup` now reset state on prop change during render instead of inside the effect, and `VesselPopup` derives fix age from a ticking clock state instead of calling `Date.now()` during render.

---

## [v0.6.3] - 2026-07-24

### Fixed
- **Tie: filter-panel road icon, remaining mojibake**: the filter panel's Activity (EKG) glyph read as a lightning bolt at 16px; swapped to `CarFront` to match the `Ship`/`TrainFront` icons used by Meri/Raide. Also repaired double-encoded UTF-8 punctuation (middle dot, en/em dash, `>=`) left over across Tie, Raide, and Meri components and comments.

---

## [v0.6.2] - 2026-07-24

### Fixed
- **Deploy: auto-update is now installed by `install.sh`**: the installer writes `update.sh` into the app dir and registers its `*/5` cron idempotently — previously the update script shipped in the repo but nothing installed it, so a fresh install never auto-updated. `update.sh` no longer hardcodes `/home/opc/fintraffic`: it derives the compose dir from its own location and auto-detects the container engine, and the image is overridable via `IMAGE`.
- **Deploy/docs: the production domain is `liikenne.duckdns.org`** — the install script's default check domain, the README live badge and deploy notes, and the changelog site's back-link all pointed at `fintraffic.duckdns.org`, which was never registered (it made the installer's post-deploy verification fail even when the stack was healthy). The domain can also be passed as the first argument: `./install.sh traffic.example.org`.

### Changed
- **CI: fix Node.js 20 deprecation warning on GitHub Actions runners**: `actions/checkout` bumped to v7 (native Node 24) and the unmaintained tag-action (no release since Aug 2024, still Node 20) swapped for `paulhatch/semantic-version@v6.0.3` (Node 24), which computes the same conventional-commits bump (`feat!`/`BREAKING CHANGE` → major, `feat:` → minor, else patch).

---

## [v0.6.1] - 2026-07-24

### Fixed
- **Repaired mojibake in Tie source comments**: UTF-8 text (em/en dashes, Finnish umlauts) had been re-encoded through Windows-1252 at some point. Also aligned the Raide and Tie side-panel titles with Meri's naming convention.

### Changed
- **Docs**: README no longer carries the pre-consolidation origin story (dropped the source-app status table and standalone-stack comparisons); detailed endpoint documentation moved to `docs/API.md`, expanded with query parameters, response shapes (health, trail, replay, WS stream) and caching/poll cadences. Added a per-mode Data Sources table listing each mode's upstream feeds — hosts, endpoints, poll cadences and what each drives. Production deploy instructions now show the actual `deploy/install.sh` commands, with the custom DNS name as an argument and `APP_DIR`/`IMAGE` overrides documented.

---

## [v0.6.0] - 2026-07-24

### Added
- **Fleet replay: category colours + vessel selection** (synced from Marinetraffic): replay markers now use the live category icon per MMSI — colours match the live map, with a teal fallback for vessels that have left AIS coverage; metadata comes from the *unfiltered* live fleet so category filters don't strip replay colours. Replay vessels are clickable, opening the same vessel card and detail popup as live selection, with a selection ring that follows the marker through playback and name labels at the live zoom threshold. The vessel card hides its Follow and Track controls during replay, since both act on live-only layers hidden while playback runs.

### Fixed
- **Deploy: install/update script + SELinux trail volume** (synced from Marinetraffic): new idempotent `deploy/install.sh` writes the compose, ensures the `web-proxy` network + trail volume, pulls the image, recreates the stack and verifies trail recording came up; the trail volume now mounts with `:Z` (SELinux relabel) — without it the SQLite DB can't be created and recording is silently disabled. `update.sh` remains the image-only 5-min cron.

---

## [v0.5.0] - 2026-07-24

### Added
- **Tie mode (consolidation phase 3 — all three apps now consolidated)**: The tieliikenne road-traffic app is the third and final Fintraffic mode. The backend gained `internal/tie` — seven polled Digitraffic/Fintraffic feeds (TMS station data every 1 min with seasonal free-flow-speed baselines and road bearings refreshed 6-hourly, road works & incidents flattened from Datex2 every 2 min, variable speed-limit signs every 1 min, parking availability every 2 min, AFIR EV-charging with live per-EVSE availability every 5 min, and weather cameras enriched with nearest road-weather observations every 3 min) — mounted under `/api/tie/*` with `modes.tie.*` health reporting. The frontend gained `src/modes/tie/` — the road map with its seven toggleable layers, locate-me control and camera thumbnails — styled by the shared design system plus a scoped road-blue accent (`tie.css`). The mode switcher now offers all of Meri / Raide / Tie.

---

## [v0.4.0] - 2026-07-24

### Added
- **Raide mode (consolidation phase 2)**: The railway app is now the second Fintraffic mode. The backend gained `internal/raide` — REST polling of `rata.digitraffic.fi` (train GPS every 10 s, timetables every 60 s, the station register every 6 h), the GPS↔timetable merge with per-train delay ("delay at the last station passed"), and on-demand station departure/arrival boards — mounted under `/api/raide/*` behind the same `server.Mode` interface as meri, with cold-start visibility in `/api/health` (`modes.raide.*`). The shared core cache grew generic key/value methods (Redis `SET`/`GET` with TTL + in-memory fallback) for poll-style modes. The frontend gained `src/modes/raide/` — the railway map with liveried train categories, delay rings, station boards and the rail-track overlay — styled by the shared glass design system plus a scoped railway-green accent (`raide.css`).

### Changed
- **Theme is now shell-owned**: one dark/light toggle and one stored preference (`fintraffic-theme`, migrating the old `mapTheme` value) apply across all modes; the Vite dev proxy target is overridable via `API_PROXY`.

---

## [v0.3.0] - 2026-07-24

### Changed
- **Fintraffic consolidation, phase 1**: The repo is now **Fintraffic** — one app with Meri / Raide / Tie traffic modes (Raide and Tie land in later phases). The backend is split into a mode-agnostic `internal/core` (Redis cache with per-mode namespaces, config, generic Digitraffic client with cached singleflight proxying, router + embedded SPA) and `internal/meri` (AIS ingest, trail store, WebSocket hub, REST handlers) behind a `server.Mode` interface. Meri endpoints moved from `/api/v1/*` to `/api/meri/*` (WebSocket: `/api/meri/stream`); `/api/health` and `/api/version` are now global, with health aggregating per-mode status under `modes.meri.*`. The frontend gained a Meri/Raide/Tie mode switcher shell (`src/App.tsx`) with the vessel map now living in `src/modes/meri/` and shared pieces in `src/shared/`.

---

## [v0.2.0] - 2026-07-23

### Changed
- **Vessel trail styling**: The single-vessel track is now a **dotted line drawn in the selected vessel's category colour** (matching its marker) instead of a thin, fixed-teal line that faded to transparent — the old gradient tail was nearly invisible on the dark basemap. (MapLibre disables `line-gradient` when `line-dasharray` is set, so the fade is dropped in favour of a solid, more legible dotted line.)

### Added
- **Fleet Replay (animated history playback)**: A new "Replay" mode plays back the recorded movement of *all* vessels over a recent time window, not just one selection. A bottom transport bar provides window presets (`1h / 3h / 6h`), play/pause, a `30× / 60× / 120× / 300×` speed selector, and a scrubbable timeline with a live clock. A virtual playback clock drives the existing per-frame interpolation loop, easing every vessel between its recorded fixes; markers fade in and out at track edges and vanish across AIS coverage gaps (> 20 min) rather than drawing fabricated straight lines. Playback markers render in a single teal (the trail store has no ship-type), rotated by interpolated course. New endpoint: `GET /api/v1/replay?from&to` returns all vessels' server-decimated `[lng, lat, ts, cog]` tracks for the window (clamped to 24h, per-vessel and total point caps, `truncated` flag when the window is capped), backed by a new `(ts, mmsi)` index so the time-range scan doesn't hit the whole table.

---

## [v0.1.0] - 2026-07-23

### Added
- **Vessel Track History ("trail")**: Every location fix is now recorded to a persistent, on-disk SQLite store (`modernc.org/sqlite`, pure-Go — no CGO), downsampled to one point per minute per vessel. Selecting a vessel and toggling the track button draws where it has been as a teal polyline that fades from transparent (oldest) to solid (most recent), with `1h / 24h / 7d / 60d` window presets. History is pruned daily to a 60-day retention window (~1 GB on disk for ~700 vessels) and survives container restarts via a named volume. New endpoint: `GET /api/v1/vessel/{mmsi}/trail?from&to&maxPoints` returns server-decimated `[lng, lat, ts]` tuples. Configurable via `TRAIL_DB_PATH`, `TRAIL_RETENTION_DAYS`, `TRAIL_INTERVAL_SEC` (set `TRAIL_DB_PATH=""` to disable). Writes are batched off the MQTT ingest path so recording never stalls live streaming.

---

## [v0.0.2] - 2026-07-23

### Fixed
- **Map Not Rendering**: MapLibre sets its container element's own CSS `position` to `relative` on initialization, which broke the `position: absolute; inset: 0` sizing rule used to fill `.dashboard-container` — the map collapsed to zero height and nothing was visible. Switched `.map-container` to percentage `width`/`height`, which sizes correctly regardless of what MapLibre does to `position`.

---

## [v0.0.1] - 2026-07-23

### Added
- **Initial Release**: Live Finnish marine traffic map built on Digitraffic's open AIS data. Real-time vessel positions stream over MQTT/WSS from `wss://meri.digitraffic.fi:443/mqtt`, merged with vessel metadata and hydrated from the REST API on boot so the map is fully populated within seconds of starting.
- **Dead-Reckoning Vessel Animation**: Vessels are projected forward from their last fix using speed-over-ground and course-over-ground between AIS reports (which arrive far less often than tram GPS updates), giving smooth motion instead of jump-then-freeze.
- **Snapshot + Delta WebSocket Streaming**: Clients receive a full snapshot on connect, then only changed vessels each second (with a full resync every 60 ticks), keeping bandwidth low across ~1,000+ concurrently tracked vessels.
- **Ship-Type Categorization**: Vessels are colour-coded by AIS ship type — passenger, cargo, tanker, high-speed, tug/special, sailing/pleasure, military, and other — with a filterable legend and live per-category counts.
- **Ports & Port Calls**: Finnish ports render on the map; clicking one shows real-time arrivals and departures sourced from the Portnet port-call registry.
- **Sea State & Navigation Aid Faults**: Smart-buoy sea-state readings (wave height, trend, temperature) and aids-to-navigation fault reports render as map layers with an alerts feed in the sidebar.
- **Glassmorphic UI**: Dark/light themed glass-panel interface with collapsible sidebars, swipe gestures, vessel and port detail panels, and a follow (chase-cam) mode — following the same design system as the ratikka tram tracker.
