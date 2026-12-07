package web

import (
	"encoding/json"
	"testing"
)

func TestAIPlayerStateAcceptsNumericExtra(t *testing.T) {
	payload := `{
		"client_id": "11111111-2222-3333-4444-555555555555",
		"ready": true,
		"playing": false,
		"current": {
			"id": "1",
			"source": "netease",
			"name": "demo",
			"artist": "someone",
			"duration": 172.108821,
			"extra": {"pl": 320000, "fee": "8", "ok": true, "none": null}
		},
		"position": 12.5,
		"duration": 200,
		"volume": 0.6,
		"playback_rate": 1,
		"queue_length": 3,
		"queue_index": 0,
		"page_visible": true,
		"last_error": ""
	}`
	var request aiPlayerStateRequest
	if err := json.Unmarshal([]byte(payload), &request); err != nil {
		t.Fatalf("state payload should decode, got %v", err)
	}
	if request.Current == nil {
		t.Fatal("current song missing")
	}
	extra := map[string]string(request.Current.Extra)
	if extra["pl"] != "320000" {
		t.Fatalf("numeric extra not coerced: %+v", extra)
	}
	if extra["fee"] != "8" {
		t.Fatalf("string extra changed: %+v", extra)
	}
	if extra["ok"] != "true" {
		t.Fatalf("bool extra not coerced: %+v", extra)
	}
	if _, ok := extra["none"]; ok {
		t.Fatalf("null extra should be dropped: %+v", extra)
	}
}