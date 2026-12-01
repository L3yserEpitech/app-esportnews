package services

import "testing"

func TestSquadTeamKey(t *testing.T) {
	cases := map[string]string{
		"optic_texas":   "optic texas",
		"OpTic Texas":   "optic texas",
		"Huntsmen":      "huntsmen",
		" G2_Minnesota": "g2 minnesota",
	}
	for in, want := range cases {
		if got := SquadTeamKey(in); got != want {
			t.Errorf("SquadTeamKey(%q) = %q, want %q", in, got, want)
		}
	}
}
