package handlers

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"
	"time"

	"github.com/labstack/echo/v4"
	"github.com/stretchr/testify/require"

	"github.com/esportnews/backend/internal/cache"
	"github.com/esportnews/backend/internal/models"
)

// A match that has just ended has left the running list, while the 8-day past
// list, refreshed far less often, does not hold it yet. Gentle Mates vs BBL was
// missing from the calendar for hours after its end (2026-12-18).
func TestJustFinishedMatchStaysInTheCalendar(t *testing.T) {
	_, mh, rc := newDetailHandlers(t, upstreamEmpty())
	ctx := context.Background()
	start := time.Now().UTC().Add(-2 * time.Hour)
	date := start.Format("2006-01-02")
	match := `{"result":[{"match2id":"mBA1uQgNgY_R01-M002","pagename":"Project_Blender","finished":1,"dateexact":1,"date":"` +
		start.Format("2006-01-02 15:04:05") +
		`","match2opponents":[{"name":"BBL Esports","type":"team","score":"0"},{"name":"Gentle Mates","type":"team","score":"2"}]}]}`

	empty := `{"result":[]}`
	for _, key := range []string{cache.LiqMatchesRunningKey("valorant"), cache.LiqMatchesUpcomingKey("valorant"), cache.LiqMatchesPastKey("valorant")} {
		require.NoError(t, rc.Set(ctx, key, empty, time.Hour))
	}
	require.NoError(t, rc.Set(ctx, cache.LiqMatchesRecentKey("valorant"), match, time.Hour))

	form := url.Values{"date": {date}, "game": {"valorant"}}
	req := httptest.NewRequest(http.MethodPost, "/api/matches/by-date", strings.NewReader(form.Encode()))
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	rec := httptest.NewRecorder()
	require.NoError(t, mh.GetMatchesByDate(echo.New().NewContext(req, rec)))
	var day []models.NormalizedMatch
	require.NoError(t, json.Unmarshal(rec.Body.Bytes(), &day))
	require.Len(t, day, 1)
	require.Equal(t, "mBA1uQgNgY_R01-M002", day[0].Match2ID)

	req = httptest.NewRequest(http.MethodGet, "/api/matches/past?game=valorant", nil)
	rec = httptest.NewRecorder()
	require.NoError(t, mh.GetPastMatches(echo.New().NewContext(req, rec)))
	var past []models.NormalizedMatch
	require.NoError(t, json.Unmarshal(rec.Body.Bytes(), &past))
	require.Len(t, past, 1)
}
