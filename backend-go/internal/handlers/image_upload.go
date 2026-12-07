package handlers

import (
	"bytes"
	"io"
	"mime/multipart"
	"path/filepath"
	"strings"

	"github.com/esportnews/backend/internal/imageopt"
)

const maxOptimizedImage = 25 << 20

type uploadBody struct {
	Body          io.Reader
	Size          int64
	Ext           string
	ContentType   string
	Width, Height int
}

// prepareUpload returns what to store for an uploaded file. A still image up
// to 25 MB is optimized (see imageopt); anything else is streamed as it came.
func prepareUpload(file *multipart.FileHeader, src multipart.File, mode imageopt.Mode) (uploadBody, error) {
	ext := strings.ToLower(filepath.Ext(file.Filename))
	asIs := uploadBody{Body: src, Size: file.Size, Ext: ext, ContentType: file.Header.Get("Content-Type")}
	switch ext {
	case ".jpg", ".jpeg", ".png", ".webp":
	default:
		return asIs, nil
	}
	if file.Size > maxOptimizedImage {
		return asIs, nil
	}
	raw, err := io.ReadAll(src)
	if err != nil {
		return uploadBody{}, err
	}
	res := imageopt.Process(raw, ext, mode)
	out := uploadBody{Body: bytes.NewReader(res.Data), Size: int64(len(res.Data)), Ext: res.Ext, ContentType: res.ContentType, Width: res.Width, Height: res.Height}
	if out.ContentType == "" {
		out.ContentType = asIs.ContentType
	}
	return out, nil
}
