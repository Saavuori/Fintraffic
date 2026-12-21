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
