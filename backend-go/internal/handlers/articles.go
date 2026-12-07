package handlers

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"github.com/labstack/echo/v4"

	"github.com/esportnews/backend/internal/imageopt"
	"github.com/esportnews/backend/internal/models"
	"github.com/esportnews/backend/internal/services"
)

type ArticleHandler struct {
	BaseHandler
	service         *services.ArticleService
	authService     *services.AuthService
	storageService  *services.StorageService
	contentNotifier *services.ContentNotificationService
}

func NewArticleHandlerWithService(service *services.ArticleService, authService *services.AuthService, storageService *services.StorageService, contentNotifier *services.ContentNotificationService) *ArticleHandler {
	return &ArticleHandler{
		service:         service,
		authService:     authService,
		storageService:  storageService,
		contentNotifier: contentNotifier,
	}
}

func (h *ArticleHandler) RegisterRoutes(g RouterGroup) {
	// Public routes
	g.GET("/articles", h.ListArticles)
	g.GET("/articles/search", h.SearchArticles)
	g.GET("/count-articles", h.CountArticles) // Public count endpoint
	g.GET("/articles/:slug", h.GetArticle)
	g.GET("/articles/:slug/similar", h.GetSimilarArticles)
	g.POST("/articles/:slug/view", h.IncrementViews)
}

// RegisterAdminRoutes registers admin-protected routes
func (h *ArticleHandler) RegisterAdminRoutes(g RouterGroup) {
	// Admin routes (protected by RequireAdmin middleware in main.go)
	g.POST("/admin/articles", h.CreateArticle)
	g.GET("/admin/articles", h.ListAllArticles)
	g.GET("/admin/articles/:id", h.GetArticleByID)
	g.PUT("/admin/articles/:id", h.UpdateArticle)
	g.DELETE("/admin/articles/:id", h.DeleteArticle)
	g.POST("/admin/articles/upload-cover", h.UploadCoverMedia)
	g.POST("/admin/articles/upload-content", h.UploadContentImage)
}

func (h *ArticleHandler) ListArticles(c echo.Context) error {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	limit := 20
	offset := 0

	if l := c.QueryParam("limit"); l != "" {
		if lim, err := strconv.Atoi(l); err == nil && lim > 0 && lim <= 100 {
			limit = lim
		}
	}
	if o := c.QueryParam("offset"); o != "" {
		if off, err := strconv.Atoi(o); err == nil && off >= 0 {
			offset = off
		}
	}

	filter, err := articleFilterFromQuery(c)
	if err != nil {
		return err
	}

	// Get total count for pagination
	totalCount, err := h.service.CountArticles(ctx, filter)
	if err != nil {
		return echo.NewHTTPError(http.StatusInternalServerError, err.Error())
	}

	articles, err := h.service.GetArticles(ctx, limit, offset, filter)
	if err != nil {
		return echo.NewHTTPError(http.StatusInternalServerError, err.Error())
	}

	// Add total count header for pagination
	c.Response().Header().Set("X-Total-Count", fmt.Sprintf("%d", totalCount))

	setPublicCache(c, 60, 300)
	return c.JSON(http.StatusOK, articles)
}

func (h *ArticleHandler) CountArticles(c echo.Context) error {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	filter, err := articleFilterFromQuery(c)
	if err != nil {
		return err
	}

	count, err := h.service.CountArticles(ctx, filter)
	if err != nil {
		return echo.NewHTTPError(http.StatusInternalServerError, err.Error())
	}

	setPublicCache(c, 60, 300)
	return c.JSON(http.StatusOK, map[string]int64{
		"count": count,
	})
}

// SearchArticles runs a full-text search over articles using the
// 00013 migration's tsvector + pg_trgm indexes.
//
// Query params:
//
//	q            - the search string (required, trimmed; empty -> [])
//	category     - optional exact-match filter (e.g. "Actus")
//	excludeNews  - "true" to drop the "Actus" category (defaults to false)
//	limit        - max results (default 20, capped at 100)
func (h *ArticleHandler) SearchArticles(c echo.Context) error {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	query := c.QueryParam("q")
	category := c.QueryParam("category")
	excludeNews := c.QueryParam("excludeNews") == "true"

	limit := 20
	if l := c.QueryParam("limit"); l != "" {
		if lim, err := strconv.Atoi(l); err == nil && lim > 0 && lim <= 100 {
			limit = lim
		}
	}

	articles, err := h.service.SearchArticles(ctx, query, category, excludeNews, limit)
	if err != nil {
		return echo.NewHTTPError(http.StatusInternalServerError, err.Error())
	}

	setPublicCache(c, 60, 300)
	return c.JSON(http.StatusOK, articles)
}

func (h *ArticleHandler) GetArticle(c echo.Context) error {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	slug := c.Param("slug")

	article, err := h.service.GetArticleBySlug(ctx, slug)
	if err != nil {
		return echo.NewHTTPError(http.StatusNotFound, err.Error())
	}

	setPublicCache(c, 60, 300)
	return c.JSON(http.StatusOK, article)
}

func (h *ArticleHandler) GetSimilarArticles(c echo.Context) error {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	slug := c.Param("slug")
	limit := 5

	if l := c.QueryParam("limit"); l != "" {
		if lim, err := strconv.Atoi(l); err == nil && lim > 0 {
			limit = lim
		}
	}

	articles, err := h.service.GetSimilarArticles(ctx, slug, limit)
	if err != nil {
		return echo.NewHTTPError(http.StatusInternalServerError, err.Error())
	}

	setPublicCache(c, 60, 300)
	return c.JSON(http.StatusOK, articles)
}

// --- ADMIN HANDLERS ---

// CreateArticle handles article creation (admin only)
func (h *ArticleHandler) CreateArticle(c echo.Context) error {
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	var input models.CreateArticleInput
	if err := c.Bind(&input); err != nil {
		return echo.NewHTTPError(http.StatusBadRequest, "Invalid input")
	}

	// Set default author if not provided
	if input.Author == "" {
		input.Author = "Admin"
	}

	article, err := h.service.CreateArticle(ctx, &input)
	if errors.Is(err, services.ErrArticleGameNotFound) {
		return echo.NewHTTPError(http.StatusBadRequest, "Unknown game")
	}
	if err != nil {
		return echo.NewHTTPError(http.StatusInternalServerError, err.Error())
	}

	// Serialize the response BEFORE spawning the goroutine: the broadcast's
	// markNotified writes article.NotifiedAt, so writing the JSON first avoids a
	// data race on the shared struct.
	resp := c.JSON(http.StatusCreated, article)

	// Broadcast a "new article"/"new news" push to opted-in users.
	// Fire-and-forget on a fresh context: the Echo request ctx is canceled as
	// soon as the HTTP response is sent, which would abort the push send.
	if h.contentNotifier != nil {
		go func(a *models.Article) {
			bgCtx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
			defer cancel()
			h.contentNotifier.NotifyNewContent(bgCtx, a)
		}(article)
	}

	return resp
}

// UpdateArticle handles article updates (admin only)
func (h *ArticleHandler) UpdateArticle(c echo.Context) error {
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil {
		return echo.NewHTTPError(http.StatusBadRequest, "Invalid article ID")
	}

	var input models.UpdateArticleInput
	if err := c.Bind(&input); err != nil {
		return echo.NewHTTPError(http.StatusBadRequest, "Invalid input")
	}

	article, err := h.service.UpdateArticle(ctx, id, &input)
	if errors.Is(err, services.ErrArticleGameNotFound) {
		return echo.NewHTTPError(http.StatusBadRequest, "Unknown game")
	}
	if err != nil {
		return echo.NewHTTPError(http.StatusInternalServerError, err.Error())
	}

	return c.JSON(http.StatusOK, article)
}

// DeleteArticle handles article deletion (admin only)
func (h *ArticleHandler) DeleteArticle(c echo.Context) error {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil {
		return echo.NewHTTPError(http.StatusBadRequest, "Invalid article ID")
	}

	if err := h.service.DeleteArticle(ctx, id); err != nil {
		return echo.NewHTTPError(http.StatusInternalServerError, err.Error())
	}

	return c.JSON(http.StatusOK, map[string]interface{}{
		"success": true,
		"message": "Article deleted successfully",
	})
}

// GetArticleByID retrieves an article by ID (admin only)
func (h *ArticleHandler) GetArticleByID(c echo.Context) error {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil {
		return echo.NewHTTPError(http.StatusBadRequest, "Invalid article ID")
	}

	article, err := h.service.GetArticleByID(ctx, id)
	if err != nil {
		return echo.NewHTTPError(http.StatusNotFound, err.Error())
	}

	return c.JSON(http.StatusOK, article)
}

// ListAllArticles retrieves all articles (admin only)
func (h *ArticleHandler) ListAllArticles(c echo.Context) error {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	articles, err := h.service.GetAllArticles(ctx)
	if err != nil {
		return echo.NewHTTPError(http.StatusInternalServerError, err.Error())
	}

	return c.JSON(http.StatusOK, articles)
}

// UploadCoverMedia handles cover image/video upload (admin only)
func (h *ArticleHandler) UploadCoverMedia(c echo.Context) error {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Minute)
	defer cancel()

	// Get file from form
	file, err := c.FormFile("file")
	if err != nil {
		return echo.NewHTTPError(http.StatusBadRequest, "No file provided")
	}

	slug := c.FormValue("slug")
	mediaType := c.FormValue("type") // "image" or "video"

	// Open file
	src, err := file.Open()
	if err != nil {
		return echo.NewHTTPError(http.StatusInternalServerError, "Failed to open file")
	}
	defer src.Close()

	// Determine path based on media type
	var path string
	if mediaType == "video" {
		path = "articles/covers/videos"
	} else {
		path = "articles/covers/images"
	}

	upload := uploadBody{Body: src, Size: file.Size, Ext: filepath.Ext(file.Filename), ContentType: file.Header.Get("Content-Type")}
	if mediaType != "video" {
		// The cover is cropped to the Open Graph format and served as light WebP.
		if upload, err = prepareUpload(file, src, imageopt.Cover); err != nil {
			return echo.NewHTTPError(http.StatusInternalServerError, "Failed to read file")
		}
	}

	// Generate filename
	filename := services.GenerateSlugFilename(slug, upload.Ext)

	// Upload to R2
	publicURL, err := h.storageService.Upload(ctx, services.UploadOptions{
		Path:        path,
		Filename:    filename,
		ContentType: upload.ContentType,
		Body:        upload.Body,
		Size:        upload.Size,
	})
	if err != nil {
		return echo.NewHTTPError(http.StatusInternalServerError, fmt.Sprintf("Upload failed: %v", err))
	}

	return c.JSON(http.StatusOK, map[string]interface{}{
		"success": true,
		"url":     publicURL,
		"width":   upload.Width,
		"height":  upload.Height,
	})
}

// UploadContentImage handles content image upload (admin only)
func (h *ArticleHandler) UploadContentImage(c echo.Context) error {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Minute)
	defer cancel()

	// Get file from form
	file, err := c.FormFile("file")
	if err != nil {
		return echo.NewHTTPError(http.StatusBadRequest, "No file provided")
	}

	slug := c.FormValue("slug")

	// Open file
	src, err := file.Open()
	if err != nil {
		return echo.NewHTTPError(http.StatusInternalServerError, "Failed to open file")
	}
	defer src.Close()

	// Body images are capped in width and served as light WebP; videos go through untouched.
	upload, err := prepareUpload(file, src, imageopt.Content)
	if err != nil {
		return echo.NewHTTPError(http.StatusInternalServerError, "Failed to read file")
	}

	// Generate filename
	filename := services.GenerateSlugFilename(slug, upload.Ext)

	// Upload to R2
	publicURL, err := h.storageService.Upload(ctx, services.UploadOptions{
		Path:        "articles/content/images",
		Filename:    filename,
		ContentType: upload.ContentType,
		Body:        upload.Body,
		Size:        upload.Size,
	})
	if err != nil {
		return echo.NewHTTPError(http.StatusInternalServerError, fmt.Sprintf("Upload failed: %v", err))
	}

	return c.JSON(http.StatusOK, map[string]interface{}{
		"success": true,
		"url":     publicURL,
		"width":   upload.Width,
		"height":  upload.Height,
	})
}

// IncrementViews increments article views (public endpoint)
func (h *ArticleHandler) IncrementViews(c echo.Context) error {
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()

	slug := c.Param("slug")

	if err := h.service.IncrementViews(ctx, slug); err != nil {
		// Don't return error to client - just log it
		return c.JSON(http.StatusOK, map[string]bool{"success": true})
	}

	return c.JSON(http.StatusOK, map[string]bool{"success": true})
}

// articleFilterFromQuery reads the filters shared by the list and its count, so
// that X-Total-Count can never describe another selection than the rows.
func articleFilterFromQuery(c echo.Context) (services.ArticleFilter, error) {
	filter := services.ArticleFilter{
		Category: c.QueryParam("category"),
		// `author` carries every known spelling of one byline, comma-separated.
		Authors:     splitAuthors(c.QueryParam("author")),
		ExcludeNews: c.QueryParam("excludeNews") == "true",
	}
	if raw := c.QueryParam("game_id"); raw != "" {
		id, err := strconv.ParseInt(raw, 10, 64)
		if err != nil || id <= 0 {
			return filter, echo.NewHTTPError(http.StatusBadRequest, "Invalid game_id")
		}
		filter.GameID = id
	}
	return filter, nil
}

func splitAuthors(raw string) []string {
	if strings.TrimSpace(raw) == "" {
		return nil
	}
	return strings.Split(raw, ",")
}
