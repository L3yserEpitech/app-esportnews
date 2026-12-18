package cache

import (
	"crypto/sha1"
	"fmt"
	"net/url"
	"strings"
)

// Cache key patterns
const (
	CacheGames           = "cache:games"
	CacheTournaments     = "cache:tournaments:%s"
	CacheMatches         = "cache:matches:%s:%s"
	CacheArticles        = "cache:articles:%s"
	CacheArticlesSimilar = "cache:articles:similar:%s"
	CacheAds             = "cache:ads"
	CacheAdSpots         = "cache:ad-spots" // payload of GET /api/ad-spots, never kept past a spot's date boundary
	CacheAuthors         = "cache:authors"  // payload of GET /api/authors, dropped at every change of the registry
	CacheTeams           = "cache:teams:%d"
	CacheUserFavorites   = "cache:user:favorites:%d"

	// Liquipedia API cache keys — populated by poller & webhooks, read by handlers
	LiqMatchesRunning      = "liq:matches:running:%s" // %s = wiki (e.g. "valorant")
	LiqMatchesUpcoming     = "liq:matches:upcoming:%s"
	LiqMatchesPast         = "liq:matches:past:%s"
	LiqMatchesRecent       = "liq:matches:recent:%s"
	LiqMatchesByDate       = "liq:matches:date:%s:%s" // %s = wiki, %s = YYYY-MM-DD
	LiqMatch               = "liq:match:%s:%s"        // %s = wiki, %s = match id/page
	LiqTournamentsRunning  = "liq:tournaments:running:%s"
	LiqTournamentsUpcoming = "liq:tournaments:upcoming:%s"
	LiqTournamentsFinished = "liq:tournaments:finished:%s"
	LiqTournamentsByDate   = "liq:tournaments:date:%s:%s"      // %s = wiki, %s = YYYY-MM-DD
	LiqTournament          = "liq:tournament:%s:%s"            // %s = wiki, %s = tournament id/page
	LiqTournamentMatches   = "liq:tournament:matches:%s:%s"    // %s = wiki, %s = tournament pagename
	LiqTournamentSquads    = "liq:tournament:squads:%s:%s"     // %s = wiki, %s = tournament pagename
	LiqTeamSearch          = "liq:teams:search:%s:%s"          // %s = wiki, %s = query
	LiqTeam                = "liq:team:%s:%s"                  // %s = wiki, %s = LiqTeamPageIDKey | LiqTeamLookupKey
	LiqTeamSquad           = "liq:team:squad:%s:%s"            // %s = wiki, %s = team pagename
	LiqTeamMatchesRecent   = "liq:team:matches:recent:%s:%s"   // %s = wiki, %s = team template
	LiqTeamMatchesUpcoming = "liq:team:matches:upcoming:%s:%s" // %s = wiki, %s = team template
	LiqTeamPlacements      = "liq:team:placements:%s:%s"       // %s = wiki, %s = team name
	LiqPlacementPages      = "liq:placement:pages:%s:%s"       // %s = wiki, %s = sha1 of the pageids
	LiqPlayer              = "liq:player:%s:%s"                // %s = wiki, %s = player pagename
	LiqPlayerTransfers     = "liq:player:transfers:%s:%s"      // %s = wiki, %s = player id

	// Wiki hint — maps tournament/match ID to its wiki to avoid scanning all 10 wikis
	LiqWikiHint = "liq:wikihint:%s" // %s = tournament/match ID

	// Stale cache suffix — appended to any key above for stale-while-revalidate
	LiqStaleSuffix = ":stale"

	// Auth
	// Only access tokens have this key: no key, no Bearer access.
	AuthJWT = "auth:jwt:%s" // value = id of the refresh token issued with it
	// One key per device: a login elsewhere must not end this session.
	AuthRefresh       = "auth:refresh:%d:%s"     // %d = user id, %s = refresh token id
	AuthRefreshReplay = "auth:refresh:replay:%s" // %s = consumed token id, holds the pair it rotated into
	// Pre-2026-10-28 layout: the token itself under a per-user key. Drop once
	// every such token has expired, i.e. after 2027-01-26.
	AuthRefreshLegacy = "auth:refresh:%d"
	// Unix milliseconds: every token of this user issued earlier is dead.
	AuthRevokedBefore = "auth:revoked_before:%d"
	// Password reset — keyed by the SHA-256 of the token, never the token
	// itself: a Redis dump must not hand out working reset links.
	AuthPasswordReset         = "auth:reset:%s"          // %s = sha256(token)
	AuthPasswordResetUser     = "auth:reset:user:%d"     // %d = user id, holds the current hash
	AuthPasswordResetThrottle = "auth:reset:throttle:%s" // %s = sha256(email)

)

// Key builders
func GameKey(gameID int64) string {
	return fmt.Sprintf("cache:games:%d", gameID)
}

func TournamentsKey(gameAcronym string) string {
	return fmt.Sprintf(CacheTournaments, gameAcronym)
}

func MatchesKey(date, gameAcronym string) string {
	return fmt.Sprintf(CacheMatches, date, gameAcronym)
}

func ArticleKey(slug string) string {
	return fmt.Sprintf(CacheArticles, slug)
}

func ArticleSimilarKey(slug string) string {
	return fmt.Sprintf(CacheArticlesSimilar, slug)
}

// ArticleSearchKey builds a cache key for full-text search results.
//
// The query string is lowercased (FTS is case-insensitive, so we want
// "Valorant" and "valorant" to share a cache slot) and SHA1-hashed before
// going into the key, so user input — which can contain colons, spaces or
// other characters that conflict with Redis key parsers — never lands in
// the key verbatim. The other parameters are well-bounded and inlined.
func ArticleSearchKey(query, category string, excludeNews bool, limit int) string {
	h := sha1.Sum([]byte(strings.ToLower(strings.TrimSpace(query))))
	return fmt.Sprintf("cache:articles:search:%x:%s:%t:%d",
		h, category, excludeNews, limit)
}

// ArticleSearchPattern is the wildcard used to invalidate every cached
// search result on article create / update / delete.
const ArticleSearchPattern = "cache:articles:search:*"

func TeamKey(teamID int64) string {
	return fmt.Sprintf(CacheTeams, teamID)
}

func UserFavoritesKey(userID int64) string {
	return fmt.Sprintf(CacheUserFavorites, userID)
}

func JWTKey(tokenID string) string {
	return fmt.Sprintf(AuthJWT, tokenID)
}

func RefreshTokenKey(userID int64, tokenID string) string {
	return fmt.Sprintf(AuthRefresh, userID, tokenID)
}

// RefreshTokenPattern matches every device session of a user.
func RefreshTokenPattern(userID int64) string {
	return fmt.Sprintf(AuthRefresh, userID, "*")
}

func RefreshReplayKey(tokenID string) string {
	return fmt.Sprintf(AuthRefreshReplay, tokenID)
}

func SessionsRevokedBeforeKey(userID int64) string {
	return fmt.Sprintf(AuthRevokedBefore, userID)
}

func LegacyRefreshTokenKey(userID int64) string {
	return fmt.Sprintf(AuthRefreshLegacy, userID)
}

func PasswordResetKey(tokenHash string) string {
	return fmt.Sprintf(AuthPasswordReset, tokenHash)
}

func PasswordResetUserKey(userID int64) string {
	return fmt.Sprintf(AuthPasswordResetUser, userID)
}

func PasswordResetThrottleKey(emailHash string) string {
	return fmt.Sprintf(AuthPasswordResetThrottle, emailHash)
}

// --- Liquipedia key builders ---

func LiqMatchesRunningKey(wiki string) string {
	return fmt.Sprintf(LiqMatchesRunning, wiki)
}

func LiqMatchesUpcomingKey(wiki string) string {
	return fmt.Sprintf(LiqMatchesUpcoming, wiki)
}

func LiqMatchesPastKey(wiki string) string {
	return fmt.Sprintf(LiqMatchesPast, wiki)
}

// LiqMatchesRecentKey holds the matches finished in the last 30 h, refreshed with
// the running list: the past list can lag hours behind, and a match that had just
// ended vanished from every list in between.
func LiqMatchesRecentKey(wiki string) string {
	return fmt.Sprintf(LiqMatchesRecent, wiki)
}

func LiqMatchesByDateKey(wiki, date string) string {
	return fmt.Sprintf(LiqMatchesByDate, wiki, date)
}

func LiqMatchKey(wiki, matchID string) string {
	return fmt.Sprintf(LiqMatch, wiki, matchID)
}

func LiqTournamentsRunningKey(wiki string) string {
	return fmt.Sprintf(LiqTournamentsRunning, wiki)
}

func LiqTournamentsUpcomingKey(wiki string) string {
	return fmt.Sprintf(LiqTournamentsUpcoming, wiki)
}

func LiqTournamentsFinishedKey(wiki string) string {
	return fmt.Sprintf(LiqTournamentsFinished, wiki)
}

func LiqTournamentsByDateKey(wiki, date string) string {
	return fmt.Sprintf(LiqTournamentsByDate, wiki, date)
}

func LiqTournamentKey(wiki, tournamentID string) string {
	return fmt.Sprintf(LiqTournament, wiki, tournamentID)
}

func LiqTournamentMatchesKey(wiki, tournamentPageName string) string {
	return fmt.Sprintf(LiqTournamentMatches, wiki, tournamentPageName)
}

func LiqTournamentSquadsKey(wiki, tournamentPageName string) string {
	return fmt.Sprintf(LiqTournamentSquads, wiki, tournamentPageName)
}

func LiqTeamSearchKey(wiki, query string) string {
	return fmt.Sprintf(LiqTeamSearch, wiki, query)
}

// LiqTeamPageIDKey and LiqTeamLookupKey live in separate spaces and escape their
// values: these come from the query string, and a crafted one must not be able to
// plant an answer under the key of a real link or of a pageid.
func LiqTeamPageIDKey(wiki, pageID string) string {
	return fmt.Sprintf(LiqTeam, wiki, "id:"+url.QueryEscape(pageID))
}

func LiqTeamLookupKey(wiki, template, name string) string {
	return fmt.Sprintf(LiqTeam, wiki, "tpl:"+url.QueryEscape(template)+":name:"+url.QueryEscape(name))
}

func LiqTeamSquadKey(wiki, teamPageName string) string {
	return fmt.Sprintf(LiqTeamSquad, wiki, teamPageName)
}

func LiqTeamMatchesRecentKey(wiki, teamTemplate string) string {
	return fmt.Sprintf(LiqTeamMatchesRecent, wiki, teamTemplate)
}

func LiqTeamMatchesUpcomingKey(wiki, teamTemplate string) string {
	return fmt.Sprintf(LiqTeamMatchesUpcoming, wiki, teamTemplate)
}

func LiqTeamPlacementsKey(wiki, teamName string) string {
	return fmt.Sprintf(LiqTeamPlacements, wiki, teamName)
}

func LiqPlacementPagesKey(wiki, idsHash string) string {
	return fmt.Sprintf(LiqPlacementPages, wiki, idsHash)
}

func LiqPlayerKey(wiki, pagename string) string {
	return fmt.Sprintf(LiqPlayer, wiki, pagename)
}

func LiqPlayerTransfersKey(wiki, playerID string) string {
	return fmt.Sprintf(LiqPlayerTransfers, wiki, playerID)
}

// LiqWikiHintKey returns the Redis key for a tournament/match → wiki mapping.
func LiqWikiHintKey(id string) string {
	return fmt.Sprintf(LiqWikiHint, id)
}

// StaleKey returns the stale-while-revalidate variant of any cache key.
func StaleKey(key string) string {
	return key + LiqStaleSuffix
}
