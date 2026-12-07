// Package imageopt turns an image an editor uploads into the file the site
// should serve: right size, right ratio for a cover, light WebP.
package imageopt

import (
	"bytes"
	"image"
	"image/draw"
	"image/gif"
	"image/jpeg"
	"image/png"
	"strings"

	"github.com/gen2brain/webp"
)

type Mode int

const (
	// Cover is the featured image: cropped to the Open Graph ratio.
	Cover Mode = iota
	// Content is an image placed in the body: only capped in width.
	Content
)

const (
	CoverWidth  = 1200
	CoverHeight = 630
	// A body image is shown in a column well under 1000 px: 1600 keeps it sharp on retina screens.
	ContentMaxWidth = 1600
	webpQuality     = 82
	// Faces and titles sit in the upper half of a photo: a cover crop trims the bottom more than the top.
	coverFocusY = 0.35
	// Decoding 80 million pixels already takes ~320 MB of RGBA.
	maxPixels = 80_000_000
)

type Result struct {
	Data        []byte
	ContentType string
	Ext         string
	Width       int
	Height      int
	// Optimized is false when the original is returned untouched.
	Optimized bool
}

// Process returns the optimized file, or the original bytes when it cannot or
// should not be changed (animated GIF, unsupported format, nothing gained).
// It never fails: an upload must not be refused because of the optimization.
func Process(data []byte, ext string, mode Mode) Result {
	ext = strings.ToLower(ext)
	orig := Result{Data: data, Ext: ext, ContentType: contentTypeOf(ext)}
	if cfg, _, err := image.DecodeConfig(bytes.NewReader(data)); err == nil {
		orig.Width, orig.Height = cfg.Width, cfg.Height
	}
	if ext == ".gif" || ext == ".avif" || ext == ".svg" {
		return orig
	}

	cfg, format, err := decodeConfig(data)
	if err != nil || cfg.Width < 1 || cfg.Height < 1 || cfg.Width*cfg.Height > maxPixels {
		return orig
	}
	src, err := decode(data, format)
	if err != nil {
		return orig
	}
	if format == "jpeg" {
		src = orient(src, exifOrientation(data))
	}

	rgba := toRGBA(src)
	resized := false
	switch mode {
	case Cover:
		rgba, resized = fitCover(rgba)
	default:
		rgba, resized = capWidth(rgba, ContentMaxWidth)
	}

	var out bytes.Buffer
	if err := webp.Encode(&out, rgba, webp.Options{Quality: webpQuality}); err != nil {
		return orig
	}
	b := rgba.Bounds()
	// An image that was neither resized nor cropped is kept when re-encoding made it heavier.
	if !resized && out.Len() >= len(data) && (format == "jpeg" || format == "webp") {
		return orig
	}
	return Result{Data: out.Bytes(), Ext: ".webp", ContentType: "image/webp", Width: b.Dx(), Height: b.Dy(), Optimized: true}
}

func contentTypeOf(ext string) string {
	switch ext {
	case ".jpg", ".jpeg":
		return "image/jpeg"
	case ".png":
		return "image/png"
	case ".webp":
		return "image/webp"
	case ".gif":
		return "image/gif"
	case ".avif":
		return "image/avif"
	}
	return ""
}

func decodeConfig(data []byte) (image.Config, string, error) {
	if len(data) >= 12 && string(data[:4]) == "RIFF" && string(data[8:12]) == "WEBP" {
		cfg, err := webp.DecodeConfig(bytes.NewReader(data))
		return cfg, "webp", err
	}
	return image.DecodeConfig(bytes.NewReader(data))
}

func decode(data []byte, format string) (image.Image, error) {
	r := bytes.NewReader(data)
	switch format {
	case "webp":
		return webp.Decode(r)
	case "jpeg":
		return jpeg.Decode(r)
	case "png":
		return png.Decode(r)
	case "gif":
		return gif.Decode(r)
	}
	img, _, err := image.Decode(r)
	return img, err
}

func toRGBA(src image.Image) *image.RGBA {
	b := src.Bounds()
	if r, ok := src.(*image.RGBA); ok && b.Min == (image.Point{}) {
		return r
	}
	dst := image.NewRGBA(image.Rect(0, 0, b.Dx(), b.Dy()))
	draw.Draw(dst, dst.Bounds(), src, b.Min, draw.Src)
	return dst
}

// fitCover crops to the cover ratio, then scales down to 1200x630. A smaller
// image is cropped but never enlarged.
func fitCover(src *image.RGBA) (*image.RGBA, bool) {
	w, h := src.Bounds().Dx(), src.Bounds().Dy()
	cw, ch := w, h
	// Compare w/h with CoverWidth/CoverHeight without floats.
	if w*CoverHeight > h*CoverWidth {
		cw = h * CoverWidth / CoverHeight
	} else {
		ch = w * CoverHeight / CoverWidth
	}
	cropped := false
	if cw != w || ch != h {
		x0 := (w - cw) / 2
		y0 := int(float64(h-ch) * coverFocusY)
		src = crop(src, x0, y0, cw, ch)
		cropped = true
	}
	if cw > CoverWidth {
		return scaleDown(src, CoverWidth, CoverHeight), true
	}
	return src, cropped
}

func capWidth(src *image.RGBA, maxW int) (*image.RGBA, bool) {
	w, h := src.Bounds().Dx(), src.Bounds().Dy()
	if w <= maxW {
		return src, false
	}
	return scaleDown(src, maxW, max(1, h*maxW/w)), true
}

func crop(src *image.RGBA, x0, y0, w, h int) *image.RGBA {
	dst := image.NewRGBA(image.Rect(0, 0, w, h))
	for y := 0; y < h; y++ {
		so := src.PixOffset(x0, y0+y)
		copy(dst.Pix[y*dst.Stride:y*dst.Stride+w*4], src.Pix[so:so+w*4])
	}
	return dst
}

// scaleDown averages the source pixels each destination pixel covers (box
// filter, fractional edges weighted): the right filter for shrinking a photo.
func scaleDown(src *image.RGBA, dw, dh int) *image.RGBA {
	sw, sh := src.Bounds().Dx(), src.Bounds().Dy()
	// Horizontal pass into float rows, then vertical.
	xs := spans(sw, dw)
	ys := spans(sh, dh)
	tmp := make([]float32, dw*sh*4)
	for y := 0; y < sh; y++ {
		row := src.Pix[y*src.Stride : y*src.Stride+sw*4]
		for x, sp := range xs {
			var r, g, b, a float32
			for i := sp.from; i <= sp.to; i++ {
				wt := sp.weight(i)
				pa := float32(row[i*4+3])
				// Premultiply so transparent pixels do not bleed their colour.
				r += float32(row[i*4]) * pa * wt
				g += float32(row[i*4+1]) * pa * wt
				b += float32(row[i*4+2]) * pa * wt
				a += pa * wt
			}
			o := (y*dw + x) * 4
			tmp[o], tmp[o+1], tmp[o+2], tmp[o+3] = r, g, b, a
		}
	}
	dst := image.NewRGBA(image.Rect(0, 0, dw, dh))
	for y, sp := range ys {
		for x := 0; x < dw; x++ {
			var r, g, b, a float32
			for j := sp.from; j <= sp.to; j++ {
				wt := sp.weight(j)
				o := (j*dw + x) * 4
				r += tmp[o] * wt
				g += tmp[o+1] * wt
				b += tmp[o+2] * wt
				a += tmp[o+3] * wt
			}
			d := dst.PixOffset(x, y)
			if a > 0 {
				dst.Pix[d] = clamp8(r / a)
				dst.Pix[d+1] = clamp8(g / a)
				dst.Pix[d+2] = clamp8(b / a)
				dst.Pix[d+3] = clamp8(a)
			}
		}
	}
	return dst
}

// span is the run of source pixels [from, to] that one destination pixel
// covers, with the fraction of the first and last that falls inside it.
type span struct {
	from, to   int
	start, end float32 // coverage offsets in source pixels
	norm       float32
}

func (s span) weight(i int) float32 {
	lo, hi := float32(i), float32(i+1)
	if lo < s.start {
		lo = s.start
	}
	if hi > s.end {
		hi = s.end
	}
	if hi <= lo {
		return 0
	}
	return (hi - lo) * s.norm
}

func spans(srcN, dstN int) []span {
	ratio := float32(srcN) / float32(dstN)
	out := make([]span, dstN)
	for i := range out {
		start := float32(i) * ratio
		end := start + ratio
		from := int(start)
		to := int(end)
		if float32(to) == end {
			to--
		}
		if to >= srcN {
			to = srcN - 1
		}
		out[i] = span{from: from, to: to, start: start, end: end, norm: 1 / ratio}
	}
	return out
}

func clamp8(v float32) uint8 {
	if v <= 0 {
		return 0
	}
	if v >= 255 {
		return 255
	}
	return uint8(v + 0.5)
}
