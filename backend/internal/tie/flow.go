package tie

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"math"
	"net/url"
	"regexp"
	"sort"
	"strconv"
	"time"
)

// Traffic flow is drawn along the road itself, but a TMS station only measures
// one point on it. This file works out which stretch of road each station may
// speak for: the station is snapped to the official road-address network and
// the road is followed both ways, up to flowReachM or halfway to the next
// station that measures the same direction, whichever comes first.

const (
	// roadNetworkURL is the Finnish Transport Infrastructure Agency's
	// (Väylävirasto) open road-address network, CC BY 4.0.
	roadNetworkURL = "https://avoinapi.vaylapilvi.fi/vaylatiedot/ows?service=WFS&version=2.0.0" +
		"&request=GetFeature&typeNames=tiestotiedot:tieosoiteverkko" +
		"&outputFormat=application/json&srsName=EPSG:4326&cql_filter="

	flowReachM     = 5000.0
	flowSnapM      = 200.0 // farther than this from its road, a station is not placed
	flowJoinM      = 40.0  // largest gap bridged between two pieces of one road
	flowMinM       = 50.0  // shorter stretches are not worth drawing
	flowSimplifyM  = 4.0
	metersPerDeg   = 111195.0
	flowMaxAge     = 7 * 24 * time.Hour
	detailMaxAge   = 7 * 24 * time.Hour
	detailInterval = 250 * time.Millisecond
)

// flowBandEdges split a stretch by distance from its station; the map fades
// the outer bands, since the reading says less the farther out it is drawn.
var flowBandEdges = []float64{0, 2000, 3500, flowReachM}

// FlowProperties identify one drawn stretch. Coordinates run in the direction
// of travel, so a positive line-offset is always the driver's right.
type FlowProperties struct {
	StationID int `json:"stationId"`
	Direction int `json:"direction"` // 1 = increasing road address, 2 = against it
	Band      int `json:"band"`      // 0 nearest the station, rising outwards
}

type FlowGeometry struct {
	Type        string         `json:"type"`
	Coordinates [][][2]float64 `json:"coordinates"`
}

type FlowFeature struct {
	Type       string         `json:"type"`
	Geometry   FlowGeometry   `json:"geometry"`
	Properties FlowProperties `json:"properties"`
}

// FlowSnapshot is the static geometry; the frontend joins live readings to it
// by station id and direction.
type FlowSnapshot struct {
	Type     string        `json:"type"`
	Features []FlowFeature `json:"features"`
	// Complete is false while roads are still being fetched, or if some failed.
	Complete bool  `json:"complete"`
	BuiltAt  int64 `json:"builtAt"`
	// Bearings is the road's bearing at each placed station, which is direction
	// 1's direction of travel.
	Bearings map[int]float64 `json:"bearings"`
}

// StationDetail is what only the per-station endpoint tells: a readable name
// and where each direction leads.
type StationDetail struct {
	Name       string `json:"name"`
	Direction1 string `json:"direction1"`
	Direction2 string `json:"direction2"`
	FetchedAt  int64  `json:"fetchedAt"`
}

func fetchStationDetail(ctx context.Context, id int) (StationDetail, error) {
	var res struct {
		Properties struct {
			Names map[string]string `json:"names"`
			Dir1  string            `json:"direction1Municipality"`
			Dir2  string            `json:"direction2Municipality"`
		} `json:"properties"`
	}
	if err := fetchJSON(ctx, fmt.Sprintf("%s/%d", metadataURL, id), &res); err != nil {
		return StationDetail{}, err
	}
	p := res.Properties
	return StationDetail{Name: p.Names["en"], Direction1: p.Dir1, Direction2: p.Dir2, FetchedAt: time.Now().Unix()}, nil
}

var roadNameRe = regexp.MustCompile(`(?i)^[a-z]{2} ?(\d+)[_ ]`)

// roadNumber reads the road out of a station name ("vt4_Jakomäki" -> 4).
func roadNumber(name string) (int, bool) {
	m := roadNameRe.FindStringSubmatch(name)
	if m == nil {
		return 0, false
	}
	n, err := strconv.Atoi(m[1])
	return n, err == nil
}

// roadPiece is one unbroken line of a road, digitised along increasing address.
type roadPiece struct {
	carriageway int // 0 single, 1 with increasing address, 2 against it
	coords      [][2]float64
}

func fetchRoadPieces(ctx context.Context, road int) ([]roadPiece, error) {
	var res struct {
		Features []struct {
			Geometry struct {
				Type        string          `json:"type"`
				Coordinates json.RawMessage `json:"coordinates"`
			} `json:"geometry"`
			Properties struct {
				Carriageway int `json:"ajorata"`
			} `json:"properties"`
		} `json:"features"`
	}
	if err := fetchJSON(ctx, roadNetworkURL+url.QueryEscape(fmt.Sprintf("tie=%d", road)), &res); err != nil {
		return nil, err
	}
	var pieces []roadPiece
	for _, f := range res.Features {
		var lines [][][]float64
		if f.Geometry.Type == "LineString" {
			var line [][]float64
			if err := json.Unmarshal(f.Geometry.Coordinates, &line); err != nil {
				return nil, err
			}
			lines = append(lines, line)
		} else if err := json.Unmarshal(f.Geometry.Coordinates, &lines); err != nil {
			return nil, err
		}
		for _, line := range lines {
			piece := roadPiece{carriageway: f.Properties.Carriageway}
			for _, c := range line {
				if len(c) >= 2 {
					piece.coords = append(piece.coords, [2]float64{c[0], c[1]})
				}
			}
			if len(piece.coords) >= 2 {
				pieces = append(pieces, piece)
			}
		}
	}
	return pieces, nil
}

// planar returns b relative to a in metres (flat-earth, fine at road scale).
func planar(a, b [2]float64) (x, y float64) {
	return (b[0] - a[0]) * metersPerDeg * math.Cos(a[1]*math.Pi/180), (b[1] - a[1]) * metersPerDeg
}

func distM(a, b [2]float64) float64 { return math.Hypot(planar(a, b)) }

// roadChain is a continuous run of road with distance measured along it.
type roadChain struct {
	coords [][2]float64
	at     []float64
}

// buildChains joins the pieces one direction of traffic drives on, end to
// start. A road can be split between single and dual carriageway any number of
// times, and the network does not say in which order, so pieces are matched by
// their endpoints, nearest pairs first.
func buildChains(pieces []roadPiece, direction int) []roadChain {
	var own [][][2]float64
	for _, p := range pieces {
		if p.carriageway == 0 || p.carriageway == direction {
			own = append(own, p.coords)
		}
	}
	type link struct {
		from, to int
		gap      float64
	}
	var links []link
	for i, a := range own {
		for j, b := range own {
			if i == j {
				continue
			}
			if gap := distM(a[len(a)-1], b[0]); gap <= flowJoinM {
				links = append(links, link{i, j, gap})
			}
		}
	}
	sort.SliceStable(links, func(i, j int) bool { return links[i].gap < links[j].gap })
	next := make(map[int]int)
	hasPrev := make(map[int]bool)
	for _, l := range links {
		if _, taken := next[l.from]; taken || hasPrev[l.to] {
			continue
		}
		next[l.from] = l.to
		hasPrev[l.to] = true
	}

	used := make([]bool, len(own))
	var chains []roadChain
	follow := func(start int) {
		var c roadChain
		for i, ok := start, true; ok && !used[i]; i, ok = next[i] {
			used[i] = true
			for _, p := range own[i] {
				if n := len(c.coords); n > 0 {
					d := distM(c.coords[n-1], p)
					if d < 0.01 {
						continue
					}
					c.at = append(c.at, c.at[n-1]+d)
				} else {
					c.at = append(c.at, 0)
				}
				c.coords = append(c.coords, p)
			}
		}
		if len(c.coords) >= 2 {
			chains = append(chains, c)
		}
	}
	for i := range own {
		if !hasPrev[i] {
			follow(i)
		}
	}
	for i := range own { // what is left closes on itself
		if !used[i] {
			follow(i)
		}
	}
	return chains
}

// snap finds the point of the chain nearest p: its distance along the chain,
// how far off p is, and the road's bearing there.
func (c roadChain) snap(p [2]float64) (at, off, bearing float64) {
	off = math.Inf(1)
	for i := 0; i+1 < len(c.coords); i++ {
		dx, dy := planar(c.coords[i], c.coords[i+1])
		px, py := planar(c.coords[i], p)
		length2 := dx*dx + dy*dy
		if length2 == 0 {
			continue
		}
		t := math.Max(0, math.Min(1, (px*dx+py*dy)/length2))
		if d := math.Hypot(px-t*dx, py-t*dy); d < off {
			off = d
			at = c.at[i] + t*(c.at[i+1]-c.at[i])
			bearing = math.Mod(math.Atan2(dx, dy)*180/math.Pi+360, 360)
		}
	}
	return at, off, bearing
}

func (c roadChain) length() float64 { return c.at[len(c.at)-1] }

func (c roadChain) pointAt(at float64) [2]float64 {
	i := sort.SearchFloat64s(c.at, at)
	if i == 0 {
		return c.coords[0]
	}
	if i >= len(c.at) {
		return c.coords[len(c.coords)-1]
	}
	t := (at - c.at[i-1]) / (c.at[i] - c.at[i-1])
	a, b := c.coords[i-1], c.coords[i]
	return [2]float64{a[0] + t*(b[0]-a[0]), a[1] + t*(b[1]-a[1])}
}

// slice cuts out [from, to], thinned and rounded for the wire.
func (c roadChain) slice(from, to float64) [][2]float64 {
	line := [][2]float64{c.pointAt(from)}
	for i, at := range c.at {
		if at > from && at < to {
			line = append(line, c.coords[i])
		}
	}
	line = simplifyLine(append(line, c.pointAt(to)), flowSimplifyM)
	for i, p := range line {
		line[i] = [2]float64{math.Round(p[0]*1e5) / 1e5, math.Round(p[1]*1e5) / 1e5}
	}
	return line
}

// simplifyLine is Douglas-Peucker with the tolerance in metres.
func simplifyLine(line [][2]float64, tolerance float64) [][2]float64 {
	if len(line) < 3 {
		return line
	}
	last := len(line) - 1
	dx, dy := planar(line[0], line[last])
	length := math.Hypot(dx, dy)
	worst, index := 0.0, 0
	for i := 1; i < last; i++ {
		px, py := planar(line[0], line[i])
		d := math.Hypot(px, py)
		if length > 0 {
			d = math.Abs(px*dy-py*dx) / length
		}
		if d > worst {
			worst, index = d, i
		}
	}
	if worst <= tolerance {
		return [][2]float64{line[0], line[last]}
	}
	head := simplifyLine(line[:index+1], tolerance)
	tail := simplifyLine(line[index:], tolerance)
	return append(append([][2]float64{}, head[:len(head)-1]...), tail...)
}

// flowStation is a station as the geometry needs it.
type flowStation struct {
	id       int
	at       [2]float64
	measures [3]bool // indexed by direction, 1 and 2
}

// buildRoadFlow lays out every stretch of one road, and the road's bearing at
// each station that could be placed.
func buildRoadFlow(pieces []roadPiece, stations []flowStation) ([]FlowFeature, map[int]float64) {
	var features []FlowFeature
	bearings := make(map[int]float64)
	for direction := 1; direction <= 2; direction++ {
		chains := buildChains(pieces, direction)
		type placed struct {
			id int
			at float64
		}
		onChain := make([][]placed, len(chains))
		for _, st := range stations {
			best, bestOff, bestAt, bestBearing := -1, flowSnapM, 0.0, 0.0
			for i, c := range chains {
				if at, off, bearing := c.snap(st.at); off < bestOff {
					best, bestOff, bestAt, bestBearing = i, off, at, bearing
				}
			}
			if best < 0 {
				continue
			}
			if direction == 1 {
				bearings[st.id] = math.Round(bestBearing)
			}
			if st.measures[direction] {
				onChain[best] = append(onChain[best], placed{st.id, bestAt})
			}
		}
		for i, c := range chains {
			on := onChain[i]
			sort.SliceStable(on, func(a, b int) bool { return on[a].at < on[b].at })
			for j, st := range on {
				from, to := math.Max(0, st.at-flowReachM), math.Min(c.length(), st.at+flowReachM)
				if j > 0 {
					from = math.Max(from, (on[j-1].at+st.at)/2)
				}
				if j+1 < len(on) {
					to = math.Min(to, (st.at+on[j+1].at)/2)
				}
				if to-from < flowMinM {
					continue
				}
				features = append(features, flowBands(c, st.id, direction, st.at, from, to)...)
			}
		}
	}
	return features, bearings
}

// flowBands emits one feature per distance band, in the direction of travel.
func flowBands(c roadChain, stationID, direction int, at, from, to float64) []FlowFeature {
	var out []FlowFeature
	for band := 0; band+1 < len(flowBandEdges); band++ {
		inner, outer := flowBandEdges[band], flowBandEdges[band+1]
		spans := [][2]float64{{at - outer, at - inner}, {at + inner, at + outer}}
		if band == 0 {
			spans = [][2]float64{{at - outer, at + outer}}
		}
		var lines [][][2]float64
		for _, s := range spans {
			a, b := math.Max(s[0], from), math.Min(s[1], to)
			if b-a < 1 {
				continue
			}
			line := c.slice(a, b)
			if direction == 2 {
				for i, j := 0, len(line)-1; i < j; i, j = i+1, j-1 {
					line[i], line[j] = line[j], line[i]
				}
			}
			lines = append(lines, line)
		}
		if len(lines) > 0 {
			out = append(out, FlowFeature{
				Type:       "Feature",
				Geometry:   FlowGeometry{Type: "MultiLineString", Coordinates: lines},
				Properties: FlowProperties{StationID: stationID, Direction: direction, Band: band},
			})
		}
	}
	return out
}

// flowStationsByRoad groups the live stations by road. A direction counts as
// measured only if the station reports a speed for it now: a silent neighbour
// must not cut short the stretch of one that works.
func flowStationsByRoad(metadata map[int]Feature, data []TmsStationData) map[int][]flowStation {
	byRoad := make(map[int][]flowStation)
	for _, d := range data {
		meta, ok := metadata[d.ID]
		if !ok || len(meta.Geometry.Coordinates) < 2 {
			continue
		}
		road, ok := roadNumber(meta.Properties.Name)
		if !ok {
			continue
		}
		st := flowStation{id: d.ID, at: [2]float64{meta.Geometry.Coordinates[0], meta.Geometry.Coordinates[1]}}
		for _, v := range d.SensorValues {
			switch v.ID {
			case sensorSpeedDir1:
				st.measures[1] = true
			case sensorSpeedDir2:
				st.measures[2] = true
			}
		}
		byRoad[road] = append(byRoad[road], st)
	}
	return byRoad
}

// refreshFlow rebuilds the geometry road by road. The first build is published
// as it grows, so a cold start fills in rather than staying blank; a rebuild
// replaces the old geometry only at the end.
func (s *Service) refreshFlow(ctx context.Context) error {
	metadata, err := FetchTMSMetadata(ctx)
	if err != nil {
		return err
	}
	data, err := FetchTMSData(ctx)
	if err != nil {
		return err
	}
	previous, hadPrevious := s.store.GetFlow(ctx)
	progressive := !hadPrevious || !previous.Complete

	byRoad := flowStationsByRoad(metadata, data)
	roads := make([]int, 0, len(byRoad))
	for road := range byRoad {
		roads = append(roads, road)
	}
	// The busiest-instrumented roads first: they are what a visitor looks for.
	sort.Slice(roads, func(i, j int) bool {
		if a, b := len(byRoad[roads[i]]), len(byRoad[roads[j]]); a != b {
			return a > b
		}
		return roads[i] < roads[j]
	})

	snapshot := FlowSnapshot{Type: "FeatureCollection", Features: []FlowFeature{}, Bearings: map[int]float64{}}
	failed := 0
	for i, road := range roads {
		pieces, err := fetchRoadPieces(ctx, road)
		if err != nil {
			log.Printf("Tie: error fetching geometry of road %d: %v", road, err)
			failed++
		} else {
			features, bearings := buildRoadFlow(pieces, byRoad[road])
			snapshot.Features = append(snapshot.Features, features...)
			for id, b := range bearings {
				snapshot.Bearings[id] = b
			}
		}
		if progressive && i%10 == 9 {
			partial := snapshot
			partial.Bearings = make(map[int]float64, len(snapshot.Bearings))
			for id, b := range snapshot.Bearings {
				partial.Bearings[id] = b
			}
			s.store.SetFlow(ctx, partial)
		}
		if !sleepCtx(ctx, 300*time.Millisecond) {
			return ctx.Err()
		}
	}
	if failed > 0 && !progressive {
		return fmt.Errorf("%d of %d roads failed, keeping the previous geometry", failed, len(roads))
	}
	snapshot.Complete = failed == 0
	snapshot.BuiltAt = time.Now().Unix()
	s.store.SetFlow(ctx, snapshot)
	log.Printf("Tie: built traffic-flow geometry for %d roads (%d stretches, %d roads failed)", len(roads), len(snapshot.Features), failed)
	if failed > 0 {
		return fmt.Errorf("%d of %d roads failed", failed, len(roads))
	}
	return nil
}

// pollFlow keeps the geometry for a week at a time; roads do not move, but
// stations come and go.
func (s *Service) pollFlow(ctx context.Context) {
	for {
		wait := time.Hour
		if cur, ok := s.store.GetFlow(ctx); !ok || !cur.Complete || time.Since(time.Unix(cur.BuiltAt, 0)) > flowMaxAge {
			if err := s.refreshFlow(ctx); err != nil {
				log.Printf("Tie: error building traffic-flow geometry: %v", err)
				wait = 15 * time.Minute
			}
		}
		if !sleepCtx(ctx, wait) {
			return
		}
	}
}

// pollStationDetails fills in names and directions one station at a time: the
// bulk endpoint leaves them out. Results are kept a week, so a restart with a
// warm cache asks for nothing.
func (s *Service) pollStationDetails(ctx context.Context) {
	for {
		wait := time.Hour
		metadata, err := FetchTMSMetadata(ctx)
		if err != nil {
			log.Printf("Tie: error listing stations for details: %v", err)
			wait = 5 * time.Minute
		}
		current, _ := s.store.GetStationDetails(ctx)
		// Copied, because the stored map is being read by the TMS poll.
		details := make(map[int]StationDetail, len(metadata))
		for id, d := range current {
			details[id] = d
		}
		fetched, failures := 0, 0
		for id := range metadata {
			if d, ok := details[id]; ok && time.Since(time.Unix(d.FetchedAt, 0)) < detailMaxAge {
				continue
			}
			d, err := fetchStationDetail(ctx, id)
			if err != nil {
				failures++
				if failures >= 5 { // refused or down: come back later
					log.Printf("Tie: giving up on station details for now: %v", err)
					wait = 15 * time.Minute
					break
				}
			} else {
				details[id] = d
				fetched++
			}
			if !sleepCtx(ctx, detailInterval) {
				return
			}
		}
		if fetched > 0 {
			s.store.SetStationDetails(ctx, details)
			log.Printf("Tie: refreshed names and directions for %d stations", fetched)
		}
		if !sleepCtx(ctx, wait) {
			return
		}
	}
}
