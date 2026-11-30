package meri

import (
	"encoding/json"
	"strings"
	"testing"
	"time"
)

func decodeVisits(t *testing.T, body []byte) PortVisitsResponse {
	t.Helper()
	var resp PortVisitsResponse
	if err := json.Unmarshal(body, &resp); err != nil {
		t.Fatalf("decode: %v", err)
	}
	return resp
}

func TestPortVisitsFromV1FlattensPortAreas(t *testing.T) {
	// Trimmed from a real FIHEL response; the second call shifts berth
	// mid-stay, so it carries two port areas with their own times.
	body := []byte(`{"dataUpdatedTime":"2026-11-30T20:00:00Z","portCalls":[
		{"portCallId":3388519,"vesselName":"Finneco II","mmsi":230697000,"imoLloyds":9856842,
		 "portAreaDetails":[{"portAreaName":null,"berthName":null,"eta":"2026-12-03T16:00:00.000Z","etd":"2026-12-04T04:00:00.000Z","ata":null,"atd":null}]},
		{"portCallId":42,"vesselName":"Shifter","mmsi":0,
		 "portAreaDetails":[
			{"portAreaName":"Vuosaari","berthName":"","eta":"2026-12-01T06:00:00Z","ata":"2026-12-01T06:10:00Z","etd":"2026-12-01T12:00:00Z"},
			{"portAreaName":"Länsisatama","berthName":"LS4","eta":"2026-12-01T14:00:00Z"}]}]}`)

	out, err := portVisitsFromV1(body)
	if err != nil {
		t.Fatal(err)
	}
	resp := decodeVisits(t, out)
	if resp.Source != "v1" || len(resp.Visits) != 3 {
		t.Fatalf("want 3 v1 visits, got %s/%d: %+v", resp.Source, len(resp.Visits), resp.Visits)
	}
	first := resp.Visits[0]
	if first.VesselName != "Finneco II" || first.MMSI != 230697000 || first.IMO != 9856842 || first.Berth != "" || first.ETA != "2026-12-03T16:00:00.000Z" {
		t.Errorf("first visit wrong: %+v", first)
	}
	if got := resp.Visits[1]; got.Berth != "Vuosaari" || got.ATA != "2026-12-01T06:10:00Z" || got.ID != "42-0" {
		t.Errorf("area name should stand in for a blank berth: %+v", got)
	}
	if got := resp.Visits[2]; got.Berth != "LS4" || got.ID != "42-1" {
		t.Errorf("berth should win over area name: %+v", got)
	}
}

func TestPortVisitsFromV2SkipsCancelledAndParsesIDs(t *testing.T) {
	// v2 sends MMSI and IMO (as vesselId) as strings.
	body := []byte(`[
		{"visitId":"FI20261119-005-7","vesselId":"9375654","vesselName":"VIKING XPRS","mmsi":"230705000","portOfCall":"FIHEL","berthName":"LS2","eta":"2027-01-01T08:30:00.000Z","status":"Expected to Arrive","updateTime":"2026-11-19T07:14:03Z"},
		{"visitId":"FI-gone","vesselName":"NEVER CAME","portOfCall":"FIHEL","eta":"2027-01-01T09:00:00Z","status":"Cancelled","updateTime":"2026-11-19T07:14:03Z"},
		{"visitId":"FI-x","vesselName":"NO IDS","mmsi":"","portOfCall":"FIHEL","portAreaName":"Vuosaari","eta":"2027-01-02T09:00:00Z","status":"Arrived","ata":"2027-01-02T09:05:00Z","updateTime":"2027-01-02T09:05:00Z"}]`)

	out, err := portVisitsFromV2(body)
	if err != nil {
		t.Fatal(err)
	}
	resp := decodeVisits(t, out)
	if resp.Source != "v2" || len(resp.Visits) != 2 {
		t.Fatalf("want 2 v2 visits (cancelled dropped), got %s/%d: %+v", resp.Source, len(resp.Visits), resp.Visits)
	}
	if got := resp.Visits[0]; got.MMSI != 230705000 || got.IMO != 9375654 || got.Berth != "LS2" || got.ID != "FI20261119-005-7" {
		t.Errorf("first visit wrong: %+v", got)
	}
	if got := resp.Visits[1]; got.MMSI != 0 || got.Berth != "Vuosaari" || got.ATA == "" {
		t.Errorf("missing ids should stay zero, area name fill the berth: %+v", got)
	}
	// A zero MMSI must not reach the client: the board treats any MMSI as a
	// selectable vessel.
	if strings.Contains(string(out), `"mmsi":0`) {
		t.Errorf("zero mmsi serialised: %s", out)
	}
}

func TestPortCallSourceSwitchesAtHelsinkiMidnight(t *testing.T) {
	helsinki, err := time.LoadLocation("Europe/Helsinki")
	if err != nil {
		t.Skip("no tzdata:", err)
	}
	cases := []struct {
		at   time.Time
		want string
	}{
		{time.Date(2026, 12, 31, 23, 59, 59, 0, helsinki), "v1"},
		{time.Date(2027, 1, 1, 0, 0, 0, 0, helsinki), "v2"},
		{time.Date(2027, 3, 1, 12, 0, 0, 0, helsinki), "v2"},
	}
	for _, c := range cases {
		version, path, _ := portCallSource(c.at)
		if version != c.want {
			t.Errorf("%s: got %s, want %s", c.at, version, c.want)
		}
		if !strings.Contains(path, "/port-call/"+c.want+"/") {
			t.Errorf("%s: path %q doesn't match version %s", c.at, path, c.want)
		}
	}
}
