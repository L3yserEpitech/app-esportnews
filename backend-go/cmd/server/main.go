package main

import (
	"context"
	"fmt"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"

	"github.com/labstack/echo/v4"
	"github.com/labstack/echo/v4/middleware"
	"github.com/sirupsen/logrus"

	"github.com/esportnews/backend/internal/backoffice"
	"github.com/esportnews/backend/internal/cache"
	"github.com/esportnews/backend/internal/config"
	"github.com/esportnews/backend/internal/handlers"
	mw "github.com/esportnews/backend/internal/middleware"
	"github.com/esportnews/backend/internal/services"
	"github.com/esportnews/backend/internal/utils"
)

// parseCSV splits a comma-separated string into a slice
func parseCSV(s string) []string {
	parts := strings.Split(s, ",")
	result := make([]string, 0, len(parts))
	for _, p := range parts {
		trimmed := strings.TrimSpace(p)
		if trimmed != "" {
			result = append(result, trimmed)
		}
	}
	return result
}

func main() {
	// Load environment variables
	cfg := config.LoadConfig()

	// Initialize logger
	logger := logrus.New()
	logger.SetFormatter(&logrus.JSONFormatter{})
	logger.SetLevel(logrus.InfoLevel)

	// Initialize database with both pgxpool and GORM
	// pgxpool is used for backward compatibility with existing handlers/services
	// GORM is available for new code and incremental migration
	pool, gormDB, err := config.InitDBWithGORM(cfg, logger)
	if err != nil {
		logger.Fatalf("Failed to initialize database: %v", err)
	}
	defer pool.Close()
	defer gormDB.Close()

	// Initialize Redis
	redisClient := cache.NewRedisClient(cfg.RedisURL)
	defer redisClient.Close()

	// Create Echo instance
	e := echo.New()
	e.HideBanner = true
	e.HidePort = true
	e.Validator = utils.NewEchoValidator()

	// Middleware
	e.Use(middleware.RequestID())
	e.Use(middleware.GzipWithConfig(middleware.GzipConfig{
		Level: 6,
	}))
	e.Use(mw.LoggingMiddleware(logger))
	e.Use(mw.ErrorHandlerMiddleware())
	e.Use(mw.BlockedCrawlersMiddleware())
	// Parse CORS origins from env var (comma-separated)
	corsOrigins := []string{
		"http://localhost:3000",
		"http://localhost:3002",
		"http://127.0.0.1:3002",
		"https://esportnews.fr",
		"https://www.esportnews.fr",
		"http://esportnews.fr",     // HTTP redirect support
		"http://www.esportnews.fr", // HTTP redirect support
	}
	if cfg.FrontendURL != "" {
		corsOrigins = append(corsOrigins, cfg.FrontendURL)
	}
	if cfg.BackofficeURL != "" {
		corsOrigins = append(corsOrigins, strings.TrimRight(cfg.BackofficeURL, "/"))
	}
	// Add CORS_ORIGINS from env if specified
	if cfg.CORSOrigins != "" {
		// Parse comma-separated list
		for _, origin := range parseCSV(cfg.CORSOrigins) {
			corsOrigins = append(corsOrigins, origin)
		}
	}

	// Build a set for fast lookup
	corsOriginsSet := make(map[string]bool)
	for _, o := range corsOrigins {
		corsOriginsSet[o] = true
	}

	e.Use(middleware.CORSWithConfig(middleware.CORSConfig{
		AllowOriginFunc: func(origin string) (bool, error) {
			// ⚠️ SÉCURITÉ: Si Origin est présent, il DOIT être dans la whitelist
			// Si Origin est vide (apps mobiles, curl, Postman), autoriser mais désactiver credentials
			if origin == "" {
				// Apps mobiles et outils - pas de credentials autorisées
				return true, nil
			}
			// Navigateurs web - vérifier whitelist stricte
			allowed := corsOriginsSet[origin]
			// Autoriser tous les previews Vercel du projet esport-news
			if !allowed && strings.HasSuffix(origin, "-esport-news.vercel.app") && strings.HasPrefix(origin, "https://") {
				allowed = true
			}
			if !allowed {
				logger.Warnf("CORS rejected origin: %s", origin)
			}
			return allowed, nil
		},
		AllowHeaders:     []string{echo.HeaderOrigin, echo.HeaderContentType, echo.HeaderAccept, echo.HeaderAuthorization, "X-BO-City"},
		AllowMethods:     []string{echo.GET, echo.POST, echo.PUT, echo.DELETE, echo.PATCH, echo.OPTIONS},
		AllowCredentials: true,                                                     // Requis pour credentials: 'include' côté frontend
		ExposeHeaders:    []string{"X-Total-Count", echo.HeaderContentDisposition}, // Expose custom headers for pagination
	}))

	// Rate limiting middleware
	e.Use(mw.RateLimitMiddleware())
	e.Use(mw.BodyLimit())

	// Health check
	e.GET("/health", func(c echo.Context) error {
		return c.JSON(200, map[string]string{"status": "ok"})
	})

	// API Routes
	apiGroup := e.Group("/api")

	// 🔧 CORS Preflight: répondre explicitement aux requêtes OPTIONS
	// Echo CORS middleware ajoute les headers, mais ne répond pas automatiquement
	apiGroup.OPTIONS("/*", func(c echo.Context) error {
		return c.NoContent(204) // No Content avec headers CORS du middleware
	})

	// Initialize services
	gameService := services.NewGameServiceWithGORM(gormDB, redisClient)
	authService := services.NewAuthServiceWithGORM(gormDB, redisClient, cfg.JWTSecret)
	authService.Social = services.NewSocialVerifier(services.SocialAuthConfig{
		GoogleClientIDs: cfg.GoogleSignInClientIDs,
		AppleAudiences:  cfg.AppleSignInAudiences,
		AppleTeamID:     cfg.AppleTeamID,
		AppleKeyID:      cfg.AppleSignInKeyID,
		ApplePrivateKey: cfg.AppleSignInPrivateKey,
		Secret:          cfg.JWTSecret,
	})

	// Liquipedia service + poller + webhook dirty tracker
	liquipediaService := services.NewLiquipediaService(cfg.LiquipediaAPIKey, cfg.LiquipediaBudgetPerWiki, redisClient, logger)
	dirtyTracker := services.NewDirtyTracker()
	imageWarmer := services.NewImageWarmer(redisClient, logger)
	liquipediaPoller := services.NewLiquipediaPoller(liquipediaService, dirtyTracker, imageWarmer, logger)
	if cfg.LiquipediaWebhooksEnabled {
		liquipediaPoller.SetWebhooksEnabled(true)
		logger.WithField("secret_configured", cfg.LiquipediaWebhookSecret != "").
			Info("Liquipedia webhooks mode enabled")
	}

	stripeService := services.NewStripeServiceWithGORM(gormDB, cfg.StripeSecretKey, cfg.StripePriceID, cfg.FrontendURL)
	emailService := services.NewEmailService(cfg.ResendAPIKey, cfg.EmailFrom)
	iapService := services.NewIAPService(gormDB.DB, logger, &services.IAPConfig{
		AppleKeyPath:     cfg.AppleIAPKeyPath,
		AppleKeyContent:  cfg.AppleIAPKeyContent,
		AppleKeyID:       cfg.AppleIAPKeyID,
		AppleIssuerID:    cfg.AppleIAPIssuerID,
		AppleBundleID:    cfg.AppleIAPBundleID,
		GoogleKeyPath:    cfg.GoogleIAPKeyPath,
		GoogleKeyContent: cfg.GoogleIAPKeyContent,
		GooglePackage:    cfg.GoogleIAPPackage,
	})

	// Initialize StorageService for Cloudflare R2
	storageService, err := services.NewStorageService(
		cfg.R2Endpoint,
		cfg.R2AccessKeyID,
		cfg.R2SecretAccessKey,
		cfg.R2BucketName,
		cfg.R2PublicURL,
		logger,
	)
	if err != nil {
		logger.Fatalf("Failed to initialize storage service: %v", err)
	}

	// Initialize AnalyticsService
	analyticsService := services.NewAnalyticsService(gormDB, redisClient)

	// Initialize handlers
	gameHandler := handlers.NewGameHandler(gameService)
	tournamentHandler := handlers.NewTournamentHandler(liquipediaService, redisClient, logger)
	matchHandler := handlers.NewMatchHandler(liquipediaService, redisClient, logger)
	articleService := services.NewArticleServiceWithGORM(gormDB, redisClient)
	expoPushService := services.NewExpoPushService(logger)
	contentNotifier := services.NewContentNotificationService(gormDB, expoPushService, logger)
	articleHandler := handlers.NewArticleHandlerWithService(articleService, authService, storageService, contentNotifier)
	adService := services.NewAdServiceWithGORM(gormDB, redisClient)
	adHandler := handlers.NewAdHandlerWithStorage(adService, storageService)
	authHandler := handlers.NewAuthHandler(authService, storageService, emailService, cfg.FrontendURL, logger)
	teamHandler := handlers.NewTeamHandler(liquipediaService, authService, gormDB, redisClient, logger)
	playerHandler := handlers.NewPlayerHandler(liquipediaService, logger)
	notificationHandler := handlers.NewNotificationHandler(gormDB, authService)
	stripeWebhookHandler := handlers.NewStripeWebhookHandler(stripeService, emailService, logger, cfg.StripeWebhookSecret)
	subscriptionHandler := handlers.NewSubscriptionHandler(stripeService, authService, logger, gormDB, cfg.FrontendURL)
	matchSubHandler := handlers.NewMatchSubHandler(authService, gormDB)
	analyticsHandler := handlers.NewAnalyticsHandler(analyticsService)
	iapHandler := handlers.NewIAPHandler(iapService, authService, logger)
	appleWebhookHandler := handlers.NewAppleWebhookHandler(iapService, logger)
	googleWebhookHandler := handlers.NewGoogleWebhookHandler(iapService, logger, cfg.GoogleWebhookToken)
	webhookHandler := handlers.NewWebhookHandler(dirtyTracker, cfg.LiquipediaWebhookSecret, logger)
	imageProxyHandler := handlers.NewImageProxyHandler(redisClient, storageService)

	// Register routes
	gameHandler.RegisterRoutes(apiGroup)
	tournamentHandler.RegisterRoutes(apiGroup)
	matchHandler.RegisterRoutes(apiGroup)
	articleHandler.RegisterRoutes(apiGroup)
	adHandler.RegisterRoutes(apiGroup)
	authHandler.RegisterRoutes(apiGroup)
	teamHandler.RegisterRoutes(apiGroup)
	playerHandler.RegisterRoutes(apiGroup)
	notificationHandler.RegisterRoutes(apiGroup)
	stripeWebhookHandler.RegisterRoutes(apiGroup)
	subscriptionHandler.RegisterRoutes(apiGroup)
	matchSubHandler.RegisterRoutes(apiGroup)
	analyticsHandler.RegisterRoutes(apiGroup)     // Public tracking endpoint
	iapHandler.RegisterRoutes(apiGroup)           // IAP validation (JWT required)
	appleWebhookHandler.RegisterRoutes(apiGroup)  // Apple Server Notifications V2 (public, JWS-signed)
	googleWebhookHandler.RegisterRoutes(apiGroup) // Google Play RTDN via Pub/Sub (token-secured)
	webhookHandler.RegisterRoutes(apiGroup)       // Liquipedia webhook endpoint
	imageProxyHandler.RegisterRoutes(apiGroup)    // Image proxy for Liquipedia assets

	// Register admin routes with RequireAdmin middleware
	adminGroup := apiGroup.Group("")
	adminGroup.Use(mw.RequireAdmin(authService))
	articleHandler.RegisterAdminRoutes(adminGroup)
	adHandler.RegisterAdminRoutes(adminGroup)
	analyticsHandler.RegisterAdminRoutes(adminGroup) // Protected analytics endpoints
	gameHandler.RegisterAdminRoutes(adminGroup)

	// Back-office (admin.esportnews.fr): its own sessions, under /api/bo.
	if err := backoffice.EnsureSchema(gormDB.DB); err != nil {
		logger.Fatalf("Failed to prepare back-office schema: %v", err)
	}
	backofficeModule, err := backoffice.New(backoffice.Deps{
		DB:         gormDB.DB,
		Cache:      redisClient,
		Auth:       authService,
		Articles:   articleService,
		Storage:    storageService,
		Email:      emailService,
		Push:       expoPushService,
		Notifier:   contentNotifier,
		Liquipedia: liquipediaService,
		Logger:     logger,
		Config: backoffice.Config{
			Env:                  cfg.Env,
			Secret:               cfg.BackofficeSecret,
			BackofficeURL:        cfg.BackofficeURL,
			SiteURL:              cfg.SiteURL,
			GoogleClientID:       cfg.GoogleOAuthClientID,
			VercelToken:          cfg.VercelToken,
			VercelProjectID:      cfg.VercelProjectID,
			VercelTeamID:         cfg.VercelTeamID,
			GSCSiteURL:           cfg.GSCSiteURL,
			GSCCredentialsJSON:   cfg.GSCCredentialsJSON,
			RailwayToken:         cfg.RailwayToken,
			RailwayProjectID:     cfg.RailwayProjectID,
			RailwayServiceID:     cfg.RailwayServiceID,
			RailwayEnvironmentID: cfg.RailwayEnvironmentID,
			UpstashEmail:         cfg.UpstashEmail,
			UpstashAPIKey:        cfg.UpstashAPIKey,
			UpstashDatabaseID:    cfg.UpstashDatabaseID,
			ResendAPIKey:         cfg.ResendAPIKey,
			AppStoreKeyID:        cfg.AppStoreKeyID,
			AppStoreIssuerID:     cfg.AppStoreIssuerID,
			AppStoreKeyContent:   cfg.AppStoreKeyContent,
			AppStoreVendorID:     cfg.AppStoreVendorID,
			AppStoreAppSKU:       cfg.AppStoreAppSKU,
			PlayReportsBucket:    cfg.PlayReportsBucket,
			PlayCredentialsJSON:  cfg.PlayCredentialsJSON,
			PlayPackage:          cfg.GoogleIAPPackage,
			LiquipediaProxyURL:   cfg.LiquipediaHTTPProxy,
		},
	})
	if err != nil {
		logger.Fatalf("Failed to initialize back-office: %v", err)
	}
	// Push history and store-notification status of the back-office.
	expoPushService.SetRecorder(backofficeModule)
	appleWebhookHandler.SetOnAccepted(backofficeModule.StoreNotificationAccepted("apple"))
	googleWebhookHandler.SetOnAccepted(backofficeModule.StoreNotificationAccepted("google"))
	// What the health screen observes outside the back-office.
	backofficeModule.SetHealthSources(backoffice.HealthSources{
		Poller:        liquipediaPoller,
		PollerEnabled: cfg.LiquipediaPollerEnabled,
		Webhooks:      webhookHandler,
		ServerErrors:  mw.ServerErrorCount,
	})
	backofficeModule.Register(apiGroup)
	backofficeCtx, backofficeCancel := context.WithCancel(context.Background())
	backofficeModule.Start(backofficeCtx)

	// Notification scheduler — disabled on preview/staging environments that
	// share the prod database, to avoid two backends racing on match_subscriptions
	// and dispatching duplicate push notifications.
	// (expoPushService is created earlier, before articleHandler, and shared with contentNotifier.)
	schedulerCtx, schedulerCancel := context.WithCancel(context.Background())
	if cfg.NotificationSchedulerEnabled {
		notifScheduler := services.NewNotificationScheduler(gormDB, liquipediaService, expoPushService, logger)
		notifScheduler.SetMatchAlertSwitch(backofficeModule.MatchLiveAlertEnabled)
		go notifScheduler.Start(schedulerCtx)
		logger.Info("Notification scheduler started")
	} else {
		logger.Info("Notification scheduler disabled (NOTIFICATION_SCHEDULER_ENABLED=false)")
	}

	// Start IAP validation scheduler (daily re-validation of Apple/Google receipts)
	iapScheduler := services.NewIAPValidationScheduler(gormDB, iapService, logger)
	iapSchedulerCtx, iapSchedulerCancel := context.WithCancel(context.Background())
	go iapScheduler.Start(iapSchedulerCtx)

	// Liquipedia API budget monitoring (admin only)
	adminGroup.GET("/admin/api-budget", func(c echo.Context) error {
		return c.JSON(200, liquipediaService.GetBudgetStatus())
	})

	// Start Liquipedia poller in background
	pollerCtx, pollerCancel := context.WithCancel(context.Background())
	if cfg.LiquipediaPollerEnabled {
		liquipediaPoller.Start(pollerCtx)
		tournamentHandler.StartTournamentWarmer(pollerCtx)
	} else {
		logger.Warn("Liquipedia poller disabled (LIQUIPEDIA_POLLER_ENABLED=false) — no warmup/tickers, on-demand fetches only")
	}

	// Start server
	go func() {
		addr := fmt.Sprintf(":%s", cfg.Port)
		logger.Infof("Server starting on %s", addr)
		if err := e.Start(addr); err != nil {
			logger.Errorf("Server error: %v", err)
		}
	}()

	// Graceful shutdown
	quit := make(chan os.Signal, 1)
	signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)
	<-quit

	logger.Info("Shutting down server...")

	// Stop schedulers
	schedulerCancel()
	iapSchedulerCancel()
	backofficeCancel()

	// Stop Liquipedia poller gracefully
	pollerCancel()
	liquipediaPoller.Stop()

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Minute)
	defer cancel()

	if err := e.Shutdown(ctx); err != nil {
		logger.Errorf("Shutdown error: %v", err)
	}

	logger.Info("Server stopped")
}
