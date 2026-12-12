package handlers

import (
	"testing"

	"github.com/esportnews/backend/internal/models"
)

func TestPickTournamentsToWarm(t *testing.T) {
	end := func(s string) *string { return &s }
	in := []models.NormalizedTournament{
		{PageName: "b1", Tier: "b"},
		{PageName: "a_late", Tier: "a", EndAt: end("2026-12-30")},
		{PageName: "s_late", Tier: "S", EndAt: end("2026-12-25")},
		{PageName: "a_soon", Tier: "a", EndAt: end("2026-12-14")},
		{PageName: "s_soon", Tier: "s", EndAt: end("2026-12-13")},
		{PageName: "", Tier: "s"},
		{PageName: "c1", Tier: "c"},
	}
	got := pickTournamentsToWarm(in, 3)
	want := []string{"s_soon", "s_late", "a_soon"}
	if len(got) != len(want) {
		t.Fatalf("got %d tournaments, want %d", len(got), len(want))
	}
	for i, w := range want {
		if got[i].PageName != w {
			t.Errorf("position %d = %s, want %s", i, got[i].PageName, w)
		}
	}
}
