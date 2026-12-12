package handlers

import (
	"context"
	"sort"
	"strings"
	"time"

	"github.com/sirupsen/logrus"

	"github.com/esportnews/backend/internal/cache"
	"github.com/esportnews/backend/internal/models"
	"github.com/esportnews/backend/internal/services"
)

const (
	tournamentWarmInterval = 8 * time.Minute // under TTLTournamentDetail (10 min), so a warmed page never goes cold
	tournamentWarmDelay    = 2 * time.Minute // let the poller's own warmup finish first
	tournamentWarmMax      = 12              // at most ~2 calls each per 8 min: well under 10 % of the outbound capacity
)

// pickTournamentsToWarm returns the running S and A tier tournaments, S first and
// then by soonest end, capped. Other tiers stay on demand.
func pickTournamentsToWarm(running []models.NormalizedTournament, max int) []models.NormalizedTournament {
	rank := func(tier string) int {
		switch strings.ToLower(strings.TrimSpace(tier)) {
		case "s":
			return 0
		case "a":
			return 1
		}
		return -1
	}
	var picked []models.NormalizedTournament
	for _, t := range running {
		if rank(t.Tier) >= 0 && t.PageName != "" {
			picked = append(picked, t)
		}
	}
	sort.SliceStable(picked, func(i, j int) bool {
		if ri, rj := rank(picked[i].Tier), rank(picked[j].Tier); ri != rj {
			return ri < rj
		}
		return endOf(picked[i]) < endOf(picked[j])
	})
	if len(picked) > max {
		picked = picked[:max]
	}
	return picked
}

func endOf(t models.NormalizedTournament) string {
	if t.EndAt == nil {
		return "~"
	}
	return *t.EndAt
}

// StartTournamentWarmer keeps the detail of the biggest running tournaments in
// cache so visitors and crawlers do not pay 3-4 queued Liquipedia calls. It runs
// on the background lane, which yields to calls that serve a page.
func (h *TournamentHandler) StartTournamentWarmer(ctx context.Context) {
	ctx = services.BackgroundLane(ctx)
	go func() {
		select {
		case <-ctx.Done():
			return
		case <-time.After(tournamentWarmDelay):
		}
		ticker := time.NewTicker(tournamentWarmInterval)
		defer ticker.Stop()
		for {
			h.warmTournaments(ctx)
			select {
			case <-ctx.Done():
				return
			case <-ticker.C:
			}
		}
	}()
}

func (h *TournamentHandler) warmTournaments(ctx context.Context) {
	running := h.readTournamentsFromCache(ctx, cache.LiqTournamentsRunningKey, getAllWikis())
	picked := pickTournamentsToWarm(running, tournamentWarmMax)
	warmed := 0
	for _, t := range picked {
		if ctx.Err() != nil {
			return
		}
		callCtx, cancel := context.WithTimeout(ctx, 60*time.Second)
		_, err := h.enrichTournamentWithMatches(callCtx, t, t.Wiki)
		cancel()
		if err != nil {
			h.log.WithError(err).WithFields(logrus.Fields{"wiki": t.Wiki, "tournament": t.PageName}).Warn("[WARM] tournament detail failed")
			continue
		}
		warmed++
	}
	h.log.WithFields(logrus.Fields{"warmed": warmed, "picked": len(picked)}).Info("[WARM] tournament details refreshed")
}
