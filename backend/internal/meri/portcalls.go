package meri

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"strconv"
	"time"
)

// PortVisit is one vessel's stay at one place in a port: the shape the port
// board reads, whichever Portnet API it came from. Mirrors PortVisit in
// frontend/src/modes/meri/types — change one, change both.
type PortVisit struct {
	ID         string `json:"id"`
	VesselName string `json:"vesselName"`
	MMSI       int    `json:"mmsi,omitempty"`
	IMO        int    `json:"imo,omitempty"`
	Berth      string `json:"berth,omitempty"`
	ETA        string `json:"eta,omitempty"`
	ETD        string `json:"etd,omitempty"`
	ATA        string `json:"ata,omitempty"`
	ATD        string `json:"atd,omitempty"`
}

// PortVisitsResponse is what /api/meri/port-calls/{locode} serves. Source
// names the upstream API ("v1" or "v2") so a thin board can be traced to the
// feed it came from during the cut-over.
type PortVisitsResponse struct {
	Source string      `json:"source"`
	Visits []PortVisit `json:"visits"`
}

// portCallV2Cutover is when the board switches from the v1 port-calls API to
// v2 visits. Digitraffic stops feeding v1 on 1.1.2027 and removes it on
// 1.7.2027; until then v2 only carries the pilot organisations' visits (a
// handful per port), so switching early would empty the board. The instant is
// midnight Helsinki time, written in UTC because Finland is on UTC+2 in
// January with no DST to account for. Once the date has passed, v1 and this
// switch can be deleted.
var portCallV2Cutover = time.Date(2026, 12, 31, 22, 0, 0, 0, time.UTC)

// portCallSource picks the upstream for a request made at now.
func portCallSource(now time.Time) (version, path string, transform func([]byte) ([]byte, error)) {
	if now.Before(portCallV2Cutover) {
		return "v1", "/api/port-call/v1/port-calls?locode=", portVisitsFromV1
	}
	return "v2", "/api/port-call/v2/visits?portOfCall=", portVisitsFromV2
}

// PortCalls serves the arrivals/departures board for one locode.
func (h *Handlers) PortCalls(w http.ResponseWriter, r *http.Request) {
	locode := r.PathValue("locode")
	if len(locode) != 5 {
		http.Error(w, `{"error":"invalid locode"}`, http.StatusBadRequest)
		return
	}
	version, path, transform := portCallSource(time.Now())
	// The version is in the cache key so a v1 board cached just before the
	// cut-over isn't served for another three minutes after it.
	h.proxy.Serve(w, r, "port-calls:"+version+":"+locode, path+url.QueryEscape(locode), 3*time.Minute, transform)
}

// portVisitsFromV1 flattens v1 port calls into visits. A v1 call carries one
// entry per port area it uses (a ship can shift berth mid-call), each with
// its own times, so each area becomes a visit of its own.
func portVisitsFromV1(body []byte) ([]byte, error) {
	var raw struct {
		PortCalls []struct {
			PortCallID      int64  `json:"portCallId"`
			VesselName      string `json:"vesselName"`
			MMSI            int    `json:"mmsi"`
			IMO             int    `json:"imoLloyds"`
			PortAreaDetails []struct {
				PortAreaName string `json:"portAreaName"`
				BerthName    string `json:"berthName"`
				ETA          string `json:"eta"`
				ETD          string `json:"etd"`
				ATA          string `json:"ata"`
				ATD          string `json:"atd"`
			} `json:"portAreaDetails"`
		} `json:"portCalls"`
	}
	if err := json.Unmarshal(body, &raw); err != nil {
		return nil, fmt.Errorf("unmarshal port calls v1: %w", err)
	}
	visits := make([]PortVisit, 0, len(raw.PortCalls))
	for _, c := range raw.PortCalls {
		for i, a := range c.PortAreaDetails {
			visits = append(visits, PortVisit{
				ID:         fmt.Sprintf("%d-%d", c.PortCallID, i),
				VesselName: c.VesselName,
				MMSI:       c.MMSI,
				IMO:        c.IMO,
				Berth:      firstNonEmpty(a.BerthName, a.PortAreaName),
				ETA:        a.ETA,
				ETD:        a.ETD,
				ATA:        a.ATA,
				ATD:        a.ATD,
			})
		}
	}
	return json.Marshal(PortVisitsResponse{Source: "v1", Visits: visits})
}

// portVisitsFromV2 maps v2 visits, which are already one row per stay. v2
// sends MMSI and IMO as strings, and keeps cancelled visits that v1 simply
// dropped — those would show as phantom arrivals, so they are skipped here.
func portVisitsFromV2(body []byte) ([]byte, error) {
	var raw []struct {
		VisitID      string `json:"visitId"`
		VesselID     string `json:"vesselId"` // the IMO number
		VesselName   string `json:"vesselName"`
		MMSI         string `json:"mmsi"`
		BerthName    string `json:"berthName"`
		PortAreaName string `json:"portAreaName"`
		ETA          string `json:"eta"`
		ETD          string `json:"etd"`
		ATA          string `json:"ata"`
		ATD          string `json:"atd"`
		Status       string `json:"status"`
	}
	if err := json.Unmarshal(body, &raw); err != nil {
		return nil, fmt.Errorf("unmarshal port visits v2: %w", err)
	}
	visits := make([]PortVisit, 0, len(raw))
	for _, v := range raw {
		if v.Status == "Cancelled" {
			continue
		}
		mmsi, _ := strconv.Atoi(v.MMSI)
		imo, _ := strconv.Atoi(v.VesselID)
		visits = append(visits, PortVisit{
			ID:         v.VisitID,
			VesselName: v.VesselName,
			MMSI:       mmsi,
			IMO:        imo,
			Berth:      firstNonEmpty(v.BerthName, v.PortAreaName),
			ETA:        v.ETA,
			ETD:        v.ETD,
			ATA:        v.ATA,
			ATD:        v.ATD,
		})
	}
	return json.Marshal(PortVisitsResponse{Source: "v2", Visits: visits})
}

func firstNonEmpty(values ...string) string {
	for _, v := range values {
		if v != "" {
			return v
		}
	}
	return ""
}
