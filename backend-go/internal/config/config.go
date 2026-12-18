package config

import (
	"context"
	"fmt"
	"os"
	"strconv"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/joho/godotenv"
	"github.com/sirupsen/logrus"

	"github.com/esportnews/backend/internal/database"
)

type Config struct {
	// Server
	Port string
	Env  string

	// Database
	DatabaseURL string

	// Redis
	RedisURL string

	// JWT
	JWTSecret     string
	JWTExpiration time.Duration

	// Frontend
	FrontendURL string
	CORSOrigins string

	// Liquipedia API
	LiquipediaAPIKey          string
	LiquipediaBudgetPerWiki   int    // requests per wiki per hour (rate limit ceiling)
	LiquipediaWebhooksEnabled bool   // true → poller refreshes on dirty flags from webhooks
	LiquipediaWebhookSecret   string // shared secret expected in X-Webhook-Secret header (empty = no check)
	LiquipediaPollerEnabled   bool   // false → skip warmup+tickers (dev only: warmup burst trips per-IP throttle)

	// Stripe
	StripeSecretKey     string
	StripePriceID       string
	StripeWebhookSecret string

	// Resend Email
	ResendAPIKey string
	EmailFrom    string

	// App
	MaxConnections int

	// Background services
	NotificationSchedulerEnabled bool // disable on preview/staging to avoid duplicate pushes against shared prod DB

	// Apple IAP (In-App Purchase)
	AppleIAPKeyPath    string
	AppleIAPKeyContent string // PEM of the .p8 key, inline (preferred on hosts that can't mount files, e.g. Railway)
	AppleIAPKeyID      string
	AppleIAPIssuerID   string
	AppleIAPBundleID   string

	// Google IAP (In-App Purchase)
	GoogleIAPKeyPath    string
	GoogleIAPKeyContent string // inline service-account JSON (Railway cannot mount files)
	GoogleIAPPackage    string
	GoogleWebhookToken  string // shared secret for Pub/Sub push URL auth

	// Cloudflare R2
	R2AccountID       string
	R2AccessKeyID     string
	R2SecretAccessKey string
	R2BucketName      string
	R2Endpoint        string
	R2PublicURL       string
	MaxUploadSize     int64
	UploadTimeout     time.Duration

	// Back-office (admin.esportnews.fr). Every external source is optional: a
	// card whose credentials are missing says so instead of showing a number.
	BackofficeURL    string
	BackofficeSecret string

	// Connexion Google / Apple des comptes utilisateurs (site et app).
	GoogleSignInClientIDs []string
	AppleSignInAudiences  []string
	AppleTeamID           string
	AppleSignInKeyID      string
	AppleSignInPrivateKey string
	SiteURL               string
	GoogleOAuthClientID   string
	VercelToken           string
	VercelProjectID       string
	VercelTeamID          string
	GSCSiteURL            string
	GSCCredentialsJSON    string
	RailwayToken          string
	RailwayProjectID      string
	RailwayServiceID      string
	RailwayEnvironmentID  string
	UpstashEmail          string
	UpstashAPIKey         string
	UpstashDatabaseID     string
	AppStoreKeyID         string
	AppStoreIssuerID      string
	AppStoreKeyContent    string
	AppStoreVendorID      string
	AppStoreAppSKU        string
	PlayReportsBucket     string
	PlayCredentialsJSON   string
	LiquipediaHTTPProxy   string
}

func LoadConfig() *Config {
	// Load centralized .env from project root (for local dev without Docker)
	// In Docker, env vars are set by docker-compose, so this silently no-ops
	_ = godotenv.Load("../.env")
	_ = godotenv.Load() // fallback: local .env if it exists

	cfg := &Config{
		Port:                      getEnv("PORT", "4000"),
		Env:                       getEnv("ENV", "development"),
		DatabaseURL:               getEnv("DATABASE_URL", "postgres://esportnews:secret@localhost:5432/esportnews"),
		RedisURL:                  getEnv("REDIS_URL", "redis://localhost:6379"),
		JWTSecret:                 getEnv("JWT_SECRET", "your-secret-key"),
		FrontendURL:               getEnv("FRONTEND_URL", "http://localhost:3000"),
		CORSOrigins:               getEnv("CORS_ORIGINS", ""),
		LiquipediaAPIKey:          getEnv("LIQUIPEDIA_API_KEY", ""),
		LiquipediaBudgetPerWiki:   getEnvInt("LIQUIPEDIA_BUDGET_PER_WIKI", 1000),
		LiquipediaWebhooksEnabled: getEnvBool("LIQUIPEDIA_WEBHOOKS_ENABLED", false),
		LiquipediaWebhookSecret:   getEnv("LIQUIPEDIA_WEBHOOK_SECRET", ""),
		LiquipediaPollerEnabled:   getEnvBool("LIQUIPEDIA_POLLER_ENABLED", true),
		StripeSecretKey:           getEnv("STRIPE_SECRET_KEY", ""),
		StripePriceID:             getEnv("STRIPE_PRICE_ID", "price_1SZoti3MOTiy12q9vCQLg1wG"),
		StripeWebhookSecret:       getEnv("STRIPE_WEBHOOK_SECRET", ""),
		ResendAPIKey:              getEnv("RESEND_API_KEY", ""),
		EmailFrom:                 getEnv("EMAIL_FROM", "noreply@resend.dev"),
		MaxConnections:            25,

		// Background services
		NotificationSchedulerEnabled: getEnvBool("NOTIFICATION_SCHEDULER_ENABLED", true),

		// Apple IAP
		AppleIAPKeyPath:    getEnv("APPLE_IAP_KEY_PATH", ""),
		AppleIAPKeyContent: getEnv("APPLE_IAP_KEY_CONTENT", ""),
		AppleIAPKeyID:      getEnv("APPLE_IAP_KEY_ID", ""),
		AppleIAPIssuerID:   getEnv("APPLE_IAP_ISSUER_ID", ""),
		AppleIAPBundleID:   getEnv("APPLE_IAP_BUNDLE_ID", "com.esportnews-app.mobile"),

		// Google IAP
		GoogleIAPKeyPath:    getEnv("GOOGLE_IAP_KEY_PATH", ""),
		GoogleIAPKeyContent: getEnv("GOOGLE_IAP_KEY_CONTENT", ""),
		GoogleIAPPackage:    getEnv("GOOGLE_IAP_PACKAGE", "com.esportnewsapp.mobile"),
		GoogleWebhookToken:  getEnv("GOOGLE_WEBHOOK_TOKEN", ""),

		// Cloudflare R2
		R2AccountID:       getEnv("CLOUDFLARE_ACCOUNT_ID", ""),
		R2AccessKeyID:     getEnv("CLOUDFLARE_R2_ACCESS_KEY_ID", ""),
		R2SecretAccessKey: getEnv("CLOUDFLARE_R2_SECRET_ACCESS_KEY", ""),
		R2BucketName:      getEnv("CLOUDFLARE_R2_BUCKET_NAME", "esportnews-bucket"),
		R2Endpoint:        getEnv("CLOUDFLARE_R2_ENDPOINT", ""),
		R2PublicURL:       getEnv("CLOUDFLARE_R2_PUBLIC_URL", ""),
		MaxUploadSize:     getEnvInt64("MAX_UPLOAD_SIZE", 524288000), // 500MB default

		BackofficeURL:    getEnv("BACKOFFICE_URL", "http://localhost:3100"),
		BackofficeSecret: getEnv("BACKOFFICE_SECRET", ""),

		GoogleSignInClientIDs: splitList(getEnv("GOOGLE_SIGNIN_CLIENT_IDS", "")),
		AppleSignInAudiences:  splitList(getEnv("APPLE_SIGNIN_AUDIENCES", "")),
		AppleTeamID:           getEnv("APPLE_TEAM_ID", ""),
		AppleSignInKeyID:      getEnv("APPLE_SIGNIN_KEY_ID", ""),
		AppleSignInPrivateKey: getEnv("APPLE_SIGNIN_PRIVATE_KEY", ""),
		SiteURL:               getEnv("SITE_URL", "https://www.esportnews.fr"),
		GoogleOAuthClientID:   getEnv("GOOGLE_OAUTH_CLIENT_ID", ""),
		VercelToken:           getEnv("VERCEL_API_TOKEN", ""),
		VercelProjectID:       getEnv("VERCEL_PROJECT_ID", ""),
		VercelTeamID:          getEnv("VERCEL_TEAM_ID", ""),
		GSCSiteURL:            getEnv("GSC_SITE_URL", ""),
		GSCCredentialsJSON:    getEnv("GSC_CREDENTIALS_JSON", ""),
		RailwayToken:          getEnv("RAILWAY_API_TOKEN", ""),
		RailwayProjectID:      getEnv("RAILWAY_PROJECT_ID", ""),
		RailwayServiceID:      getEnv("RAILWAY_SERVICE_ID", ""),
		RailwayEnvironmentID:  getEnv("RAILWAY_ENVIRONMENT_ID", ""),
		UpstashEmail:          getEnv("UPSTASH_EMAIL", ""),
		UpstashAPIKey:         getEnv("UPSTASH_API_KEY", ""),
		UpstashDatabaseID:     getEnv("UPSTASH_DATABASE_ID", ""),
		AppStoreKeyID:         getEnv("APPSTORE_CONNECT_KEY_ID", ""),
		AppStoreIssuerID:      getEnv("APPSTORE_CONNECT_ISSUER_ID", ""),
		AppStoreKeyContent:    getEnv("APPSTORE_CONNECT_KEY_CONTENT", ""),
		AppStoreVendorID:      getEnv("APPSTORE_CONNECT_VENDOR_ID", ""),
		AppStoreAppSKU:        getEnv("APPSTORE_CONNECT_APP_SKU", ""),
		PlayReportsBucket:     getEnv("PLAY_REPORTS_BUCKET", ""),
		PlayCredentialsJSON:   getEnv("PLAY_REPORTS_CREDENTIALS_JSON", ""),
		LiquipediaHTTPProxy:   getEnv("LIQUIPEDIA_HTTP_PROXY", ""),
	}

	cfg.JWTExpiration = 7 * 24 * time.Hour
	cfg.UploadTimeout = time.Duration(getEnvInt("UPLOAD_TIMEOUT", 600)) * time.Second // 10 minutes default

	return cfg
}

// InitDBWithGORM initializes both pgxpool and GORM for dual-mode database access
func InitDBWithGORM(cfg *Config, log *logrus.Logger) (*pgxpool.Pool, *database.Database, error) {
	// Initialize pgxpool for backward compatibility
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	// Parse connection config and disable statement cache
	poolConfig, err := pgxpool.ParseConfig(cfg.DatabaseURL)
	if err != nil {
		return nil, nil, fmt.Errorf("unable to parse database URL: %w", err)
	}

	// Disable prepared statement cache to avoid conflicts
	poolConfig.ConnConfig.DefaultQueryExecMode = pgx.QueryExecModeSimpleProtocol

	pool, err := pgxpool.NewWithConfig(ctx, poolConfig)
	if err != nil {
		return nil, nil, fmt.Errorf("unable to create connection pool: %w", err)
	}

	// Test connection
	if err := pool.Ping(ctx); err != nil {
		return nil, nil, fmt.Errorf("unable to ping database: %w", err)
	}

	log.Info("Database (pgxpool) connected successfully")

	// Initialize GORM for new code
	gormDB, err := database.InitGORM(cfg.DatabaseURL, cfg.Env, log)
	if err != nil {
		pool.Close()
		return nil, nil, err
	}

	return pool, gormDB, nil
}

// InitGORM initializes GORM database connection only
func InitGORM(cfg *Config, log *logrus.Logger) (*database.Database, error) {
	return database.InitGORM(cfg.DatabaseURL, cfg.Env, log)
}

func getEnv(key, defaultVal string) string {
	if value, exists := os.LookupEnv(key); exists {
		return value
	}
	return defaultVal
}

func getEnvInt(key string, defaultVal int) int {
	if value, exists := os.LookupEnv(key); exists {
		if intVal, err := strconv.Atoi(value); err == nil {
			return intVal
		}
	}
	return defaultVal
}

func getEnvInt64(key string, defaultVal int64) int64 {
	if value, exists := os.LookupEnv(key); exists {
		if intVal, err := strconv.ParseInt(value, 10, 64); err == nil {
			return intVal
		}
	}
	return defaultVal
}

// getEnvBool accepts the common truthy spellings (true/1/yes/on, case-insensitive).
// Any other value — or an unset variable — yields defaultVal.
func getEnvBool(key string, defaultVal bool) bool {
	value, exists := os.LookupEnv(key)
	if !exists {
		return defaultVal
	}
	if b, err := strconv.ParseBool(value); err == nil {
		return b
	}
	return defaultVal
}

// splitList lit une liste séparée par des virgules, sans les entrées vides.
func splitList(raw string) []string {
	var out []string
	for _, part := range strings.Split(raw, ",") {
		if part = strings.TrimSpace(part); part != "" {
			out = append(out, part)
		}
	}
	return out
}
