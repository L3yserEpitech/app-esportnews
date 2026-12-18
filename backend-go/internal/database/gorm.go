package database

import (
	"context"
	"fmt"
	"strings"

	"github.com/sirupsen/logrus"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
	"gorm.io/gorm/schema"

	"github.com/esportnews/backend/internal/models"
)

// Database wraps GORM DB instance and provides pgxpool compatibility
type Database struct {
	*gorm.DB
}

// Query executes a query and returns rows (pgxpool compatibility)
func (d *Database) Query(ctx context.Context, query string, args ...interface{}) (interface{}, error) {
	rows, err := d.DB.WithContext(ctx).Raw(query, args...).Rows()
	if err != nil {
		return nil, fmt.Errorf("failed to execute query: %w", err)
	}
	if rows == nil {
		return nil, fmt.Errorf("failed to execute query: no rows returned")
	}
	return rows, nil
}

// QueryRow executes a query and returns a single row (pgxpool compatibility)
func (d *Database) QueryRow(ctx context.Context, query string, args ...interface{}) interface{} {
	return d.DB.WithContext(ctx).Raw(query, args...).Row()
}

// Exec executes a query (pgxpool compatibility)
func (d *Database) Exec(ctx context.Context, query string, args ...interface{}) error {
	return d.DB.WithContext(ctx).Exec(query, args...).Error
}

// InitGORM initializes GORM connection to PostgreSQL
func InitGORM(databaseURL string, env string, log *logrus.Logger) (*Database, error) {
	// Determine log level based on environment
	logLevel := logger.Silent
	if env == "development" {
		logLevel = logger.Info
	}

	// Append default_query_exec_mode=simple_protocol to disable pgx statement cache
	// This prevents "prepared statement already exists" errors with Supabase pooler
	connURL := databaseURL
	if !strings.Contains(connURL, "default_query_exec_mode") {
		if strings.Contains(connURL, "?") {
			connURL += "&default_query_exec_mode=simple_protocol"
		} else {
			connURL += "?default_query_exec_mode=simple_protocol"
		}
	}

	// Open connection with PrepareStmt disabled to avoid cache conflicts
	db, err := gorm.Open(postgres.Open(connURL), &gorm.Config{
		Logger: logger.Default.LogMode(logLevel),
		NamingStrategy: schema.NamingStrategy{
			TablePrefix:   "",
			SingularTable: true,
		},
		PrepareStmt: false, // Disable prepared statement cache to avoid conflicts
	})
	if err != nil {
		return nil, fmt.Errorf("failed to connect to database: %w", err)
	}

	log.Info("Connected to database with GORM")

	// Get underlying SQL database to configure connection pool
	sqlDB, err := db.DB()
	if err != nil {
		return nil, fmt.Errorf("failed to get database instance: %w", err)
	}

	// Configure connection pool
	sqlDB.SetMaxOpenConns(25)
	sqlDB.SetMaxIdleConns(5)

	// Always migrate new tables (not present in legacy Supabase schema)
	if err := db.AutoMigrate(
		&models.PushToken{},
		&models.MatchSubscription{},
		&models.TournamentSubscription{},
	); err != nil {
		return nil, fmt.Errorf("failed to run new table migrations: %w", err)
	}
	log.Info("New table migrations completed (push_token, match_subscription, tournament_subscription)")

	if err := EnsureMatchSubscriptionIdentity(db); err != nil {
		return nil, fmt.Errorf("failed to ensure match_subscription identity: %w", err)
	}
	log.Info("match_subscription identity ensured")

	// Idempotently add the content-notification guard column to the legacy
	// articles table. In prod the table always exists. On a fresh dev DB the
	// table may not exist yet (the dev-only AutoMigrate below creates it, with
	// the NotifiedAt field already on the model), so `IF EXISTS` makes this a
	// no-op rather than a startup-breaking error.
	if err := db.Exec(`ALTER TABLE IF EXISTS articles ADD COLUMN IF NOT EXISTS notified_at timestamptz`).Error; err != nil {
		return nil, fmt.Errorf("failed to add articles.notified_at column: %w", err)
	}
	log.Info("articles.notified_at column ensured")

	// dateModified for SEO: the legacy table has no updated_at. Backfill from
	// created_at so existing rows carry a real value instead of "now", which
	// would falsely advertise every article as freshly edited.
	for _, stmt := range []string{
		`ALTER TABLE IF EXISTS articles ADD COLUMN IF NOT EXISTS updated_at timestamptz`,
		`UPDATE articles SET updated_at = created_at WHERE updated_at IS NULL`,
		`ALTER TABLE IF EXISTS articles ALTER COLUMN updated_at SET DEFAULT now()`,
	} {
		if err := db.Exec(stmt).Error; err != nil {
			return nil, fmt.Errorf("failed to ensure articles.updated_at column: %w", err)
		}
	}
	log.Info("articles.updated_at column ensured")

	// Dedicated <title> for the SERP, filled in from the admin. NULL = the
	// editorial title is used as is.
	if err := db.Exec(`ALTER TABLE IF EXISTS articles ADD COLUMN IF NOT EXISTS seo_title text`).Error; err != nil {
		return nil, fmt.Errorf("failed to ensure articles.seo_title column: %w", err)
	}
	log.Info("articles.seo_title column ensured")

	// Optional game an article belongs to (nullable FK, detached if the game
	// row disappears). Indexed for the per-game listings to come.
	for _, stmt := range []string{
		`ALTER TABLE IF EXISTS articles ADD COLUMN IF NOT EXISTS game_id bigint REFERENCES games(id) ON DELETE SET NULL`,
		`CREATE INDEX IF NOT EXISTS idx_articles_game_id ON articles(game_id)`,
	} {
		if err := db.Exec(stmt).Error; err != nil {
			return nil, fmt.Errorf("failed to ensure articles.game_id column: %w", err)
		}
	}
	log.Info("articles.game_id column ensured")

	// Auto migrate legacy models only in development (tables already exist in production/Supabase)
	if env == "development" {
		if err := db.AutoMigrate(
			&models.User{},
			&models.Game{},
			&models.Article{},
			&models.Ad{},
			&models.Notification{},
			&models.PageView{},
		); err != nil {
			return nil, fmt.Errorf("failed to run dev migrations: %w", err)
		}
		log.Info("Development migrations completed")
	}

	// Comptes Google / Apple reliés à un compte Esport News (après les
	// migrations de dev, qui créent users sur une base vide).
	for _, stmt := range []string{
		`CREATE TABLE IF NOT EXISTS user_identity (
			id bigserial PRIMARY KEY,
			user_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,
			provider text NOT NULL,
			subject text NOT NULL,
			email text NOT NULL DEFAULT '',
			created_account boolean NOT NULL DEFAULT false,
			apple_refresh_token text,
			apple_client_id text,
			created_at timestamptz NOT NULL DEFAULT now(),
			UNIQUE (provider, subject)
		)`,
		`CREATE INDEX IF NOT EXISTS idx_user_identity_user ON user_identity(user_id)`,
	} {
		if err := db.Exec(stmt).Error; err != nil {
			return nil, fmt.Errorf("failed to ensure user_identity table: %w", err)
		}
	}
	log.Info("user_identity table ensured")

	return &Database{DB: db}, nil
}

// Close closes the database connection
// EnsureMatchSubscriptionIdentity moves match_subscription uniqueness from
// (user_id, match_id) to (user_id, match2_id). match_id is the pageid of the
// tournament page, shared by all its matches, so the old index allowed a single
// row per page. A moved page changes its pageid, hence possible duplicates: the
// row already notified wins, otherwise the user would get a second alert.
func EnsureMatchSubscriptionIdentity(db *gorm.DB) error {
	for _, stmt := range []string{
		`DROP INDEX IF EXISTS idx_user_match`,
		`DELETE FROM match_subscription a USING match_subscription b
		 WHERE a.user_id = b.user_id AND a.match2_id = b.match2_id AND a.match2_id <> '' AND a.id <> b.id
		   AND (COALESCE(b.notified_start, false), -b.id) > (COALESCE(a.notified_start, false), -a.id)`,
		`CREATE UNIQUE INDEX IF NOT EXISTS idx_user_match2 ON match_subscription (user_id, match2_id)
		 WHERE match2_id IS NOT NULL AND match2_id <> ''`,
	} {
		if err := db.Exec(stmt).Error; err != nil {
			return err
		}
	}
	return nil
}

func (d *Database) Close() error {
	sqlDB, err := d.DB.DB()
	if err != nil {
		return err
	}
	return sqlDB.Close()
}
