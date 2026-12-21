package tie

import (
	"math"
	"testing"
)

// east builds a west-to-east line at latitude lat between two distances (m).
func east(lat, from, to float64) [][2]float64 {
	k := metersPerDeg * math.Cos(60*math.Pi/180)
	var out [][2]float64
	for d := from; d < to; d += 500 {
		out = append(out, [2]float64{25 + d/k, lat})
	}
	return append(out, [2]float64{25 + to/k, lat})
}

func lineLength(lines [][][2]float64) float64 {
	total := 0.0
	for _, l := range lines {
		for i := 1; i < len(l); i++ {
			total += distM(l[i-1], l[i])
		}
	}
	return total
}

func reach(features []FlowFeature, id, direction int) float64 {
	total := 0.0
	for _, f := range features {
		if f.Properties.StationID == id && f.Properties.Direction == direction {
			total += lineLength(f.Geometry.Coordinates)
		}
	}
	return total
}

func near(t *testing.T, what string, got, want, tolerance float64) {
	t.Helper()
	if math.Abs(got-want) > tolerance {
		t.Errorf("%s = %.1f, want %.1f", what, got, want)
	}
}

func TestBuildRoadFlowFollowsMixedCarriageways(t *testing.T) {
	// Single, then dual, then single again, delivered out of order.
	pieces := []roadPiece{
		{0, east(60, 12000, 20000)},
		{2, east(60.0002, 6000, 12000)},
		{0, east(60, 0, 6000)},
		{1, east(60, 6000, 12000)},
	}
	both := [3]bool{false, true, true}
	st := func(id int, at float64, m [3]bool) flowStation {
		return flowStation{id: id, at: east(60, at, at+1)[0], measures: m}
	}
	features, bearings := buildRoadFlow(pieces, []flowStation{
		st(1, 7000, both),
		st(2, 11000, [3]bool{false, true, false}),
	})

	near(t, "bearing", bearings[1], 90, 1)
	// Direction 1: 5 km back, but only halfway to station 2 ahead.
	near(t, "station 1 direction 1", reach(features, 1, 1), 5000+2000, 20)
	// Direction 2: station 2 does not measure it, so it cuts nothing short.
	near(t, "station 1 direction 2", reach(features, 1, 2), 10000, 60)
	near(t, "station 2 direction 2", reach(features, 2, 2), 0, 0)

	for _, f := range features {
		for _, l := range f.Geometry.Coordinates {
			forward := l[len(l)-1][0] > l[0][0]
			if forward != (f.Properties.Direction == 1) {
				t.Errorf("direction %d band %d is not drawn in its direction of travel", f.Properties.Direction, f.Properties.Band)
			}
		}
	}
}

func TestBuildRoadFlowSkipsStationsOffTheRoad(t *testing.T) {
	far := flowStation{id: 1, at: [2]float64{25.05, 60.01}, measures: [3]bool{false, true, true}}
	features, bearings := buildRoadFlow([]roadPiece{{0, east(60, 0, 10000)}}, []flowStation{far})
	if len(features) != 0 || len(bearings) != 0 {
		t.Errorf("a station 1 km off its road was placed on it")
	}
}

func TestBuildChainsStopsAtGapsAndLoops(t *testing.T) {
	if n := len(buildChains([]roadPiece{{0, east(60, 0, 1000)}, {0, east(60, 1500, 3000)}}, 1)); n != 2 {
		t.Errorf("a 500 m gap was bridged: %d chains, want 2", n)
	}
	out := east(60, 0, 1000)
	back := [][2]float64{out[len(out)-1], {25.005, 60.01}, out[0]}
	if n := len(buildChains([]roadPiece{{0, out}, {0, back}}, 1)); n != 1 {
		t.Errorf("a closed loop gave %d chains, want 1", n)
	}
}

func TestRoadNumber(t *testing.T) {
	for name, want := range map[string]int{"vt4_Jakomäki": 4, "kt51_Soukka": 51, "st101_Konala": 101, "Vt12_Tre_Onkiniemi": 12, "vt4 Simo Saukkoranta": 4, "DSL6L": 0} {
		if got, _ := roadNumber(name); got != want {
			t.Errorf("roadNumber(%q) = %d, want %d", name, got, want)
		}
	}
}

func TestLatestMeasurementPrefersRollingSensors(t *testing.T) {
	values := []SensorValue{
		{ID: 5054, MeasuredTime: "2026-01-01T12:00:00Z"},
		{ID: sensorSpeedDir1, MeasuredTime: "2026-01-01T09:00:00Z"},
		{ID: sensorVolumeDir2, MeasuredTime: "2026-01-01T09:05:00Z"},
	}
	if got := latestMeasurement(values); got != "2026-01-01T09:05:00Z" {
		t.Errorf("latestMeasurement = %s", got)
	}
	if got := latestMeasurement(values[:1]); got != "2026-01-01T12:00:00Z" {
		t.Errorf("fallback = %s", got)
	}
}
