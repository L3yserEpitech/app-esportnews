package imageopt

import (
	"bytes"
	"encoding/binary"
	"image"
	"image/color"
	"image/gif"
	"image/jpeg"
	"image/png"
	"testing"

	"github.com/gen2brain/webp"
)

func gradient(w, h int) *image.RGBA {
	img := image.NewRGBA(image.Rect(0, 0, w, h))
	for y := 0; y < h; y++ {
		for x := 0; x < w; x++ {
			img.Set(x, y, color.RGBA{uint8(x * 255 / w), uint8(y * 255 / h), 120, 255})
		}
	}
	return img
}

func jpegBytes(t *testing.T, img image.Image) []byte {
	t.Helper()
	var b bytes.Buffer
	if err := jpeg.Encode(&b, img, &jpeg.Options{Quality: 95}); err != nil {
		t.Fatal(err)
	}
	return b.Bytes()
}

func decodeWebP(t *testing.T, data []byte) image.Image {
	t.Helper()
	img, err := webp.Decode(bytes.NewReader(data))
	if err != nil {
		t.Fatalf("result is not a valid WebP: %v", err)
	}
	return img
}

func TestCoverIsCroppedToOpenGraphSize(t *testing.T) {
	for name, size := range map[string][2]int{
		"landscape 3:2": {3000, 2000},
		"portrait":      {1500, 2200},
		"square":        {2000, 2000},
		"wide banner":   {4000, 1000},
	} {
		src := jpegBytes(t, gradient(size[0], size[1]))
		res := Process(src, ".jpg", Cover)
		if !res.Optimized || res.Ext != ".webp" || res.ContentType != "image/webp" {
			t.Fatalf("%s: not optimized: %+v", name, res)
		}
		if res.Width != CoverWidth || res.Height != CoverHeight {
			t.Errorf("%s: got %dx%d, want %dx%d", name, res.Width, res.Height, CoverWidth, CoverHeight)
		}
		got := decodeWebP(t, res.Data).Bounds()
		if got.Dx() != CoverWidth || got.Dy() != CoverHeight {
			t.Errorf("%s: file is %dx%d", name, got.Dx(), got.Dy())
		}
		if len(res.Data) >= len(src) {
			t.Errorf("%s: %d bytes is not lighter than the %d of the original", name, len(res.Data), len(src))
		}
	}
}

func TestSmallCoverIsCroppedNotEnlarged(t *testing.T) {
	res := Process(jpegBytes(t, gradient(800, 800)), ".jpg", Cover)
	if !res.Optimized || res.Width != 800 || res.Height != 800*CoverHeight/CoverWidth {
		t.Fatalf("got %dx%d (%v)", res.Width, res.Height, res.Optimized)
	}
}

func TestCoverCropKeepsTheUpperPartOfAPortrait(t *testing.T) {
	// Red down to y=1000, blue below: a centred crop would start in the blue (y=1185), ours starts at 829.
	img := image.NewRGBA(image.Rect(0, 0, 1200, 3000))
	for y := 0; y < 3000; y++ {
		for x := 0; x < 1200; x++ {
			if y < 1000 {
				img.Set(x, y, color.RGBA{255, 0, 0, 255})
			} else {
				img.Set(x, y, color.RGBA{0, 0, 255, 255})
			}
		}
	}
	res := Process(jpegBytes(t, img), ".jpg", Cover)
	out := decodeWebP(t, res.Data)
	r, _, b, _ := out.At(600, 5).RGBA()
	if r>>8 < 200 || b>>8 > 60 {
		t.Errorf("top of the cover should be red, got r=%d b=%d", r>>8, b>>8)
	}
}

func TestContentImageIsOnlyCappedInWidth(t *testing.T) {
	res := Process(jpegBytes(t, gradient(4000, 1000)), ".jpeg", Content)
	if res.Width != ContentMaxWidth || res.Height != 400 {
		t.Errorf("got %dx%d, want %dx400", res.Width, res.Height, ContentMaxWidth)
	}
	small := Process(jpegBytes(t, gradient(900, 300)), ".jpg", Content)
	if small.Width != 900 || small.Height != 300 {
		t.Errorf("a small image must keep its size, got %dx%d", small.Width, small.Height)
	}
}

func TestAlreadyLightImageIsKept(t *testing.T) {
	// A flat image compresses to almost nothing as JPEG: WebP cannot beat it.
	flat := image.NewRGBA(image.Rect(0, 0, 300, 200))
	for i := range flat.Pix {
		flat.Pix[i] = 255
	}
	src := jpegBytes(t, flat)
	res := Process(src, ".jpg", Content)
	if res.Optimized {
		if len(res.Data) >= len(src) {
			t.Errorf("optimized file (%d) is heavier than the original (%d)", len(res.Data), len(src))
		}
		return
	}
	if !bytes.Equal(res.Data, src) || res.Ext != ".jpg" || res.ContentType != "image/jpeg" {
		t.Errorf("original not returned untouched: %+v", res)
	}
}

func TestPNGTransparencyIsKept(t *testing.T) {
	img := image.NewNRGBA(image.Rect(0, 0, 2000, 1000))
	for y := 0; y < 1000; y++ {
		for x := 0; x < 2000; x++ {
			if x < 1000 {
				img.SetNRGBA(x, y, color.NRGBA{200, 30, 60, 255})
			} // right half stays fully transparent
		}
	}
	var b bytes.Buffer
	if err := png.Encode(&b, img); err != nil {
		t.Fatal(err)
	}
	res := Process(b.Bytes(), ".png", Content)
	if !res.Optimized || res.Width != 1600 {
		t.Fatalf("got %+v", res)
	}
	out := decodeWebP(t, res.Data)
	_, _, _, aLeft := out.At(200, 100).RGBA()
	_, _, _, aRight := out.At(1400, 100).RGBA()
	if aLeft>>8 < 250 || aRight>>8 > 5 {
		t.Errorf("alpha lost: left=%d right=%d", aLeft>>8, aRight>>8)
	}
}

func TestUnsupportedOrBrokenInputIsReturnedUntouched(t *testing.T) {
	var g bytes.Buffer
	if err := gif.Encode(&g, gradient(40, 40), nil); err != nil {
		t.Fatal(err)
	}
	for name, c := range map[string]struct {
		data []byte
		ext  string
	}{
		"gif":     {g.Bytes(), ".gif"},
		"avif":    {[]byte("not really an avif"), ".avif"},
		"garbage": {[]byte("this is not an image at all"), ".jpg"},
		"empty":   {nil, ".png"},
	} {
		res := Process(c.data, c.ext, Cover)
		if res.Optimized || !bytes.Equal(res.Data, c.data) || res.Ext != c.ext {
			t.Errorf("%s: expected the original back, got %+v", name, res)
		}
	}
}

func TestScaleDownKeepsAFlatColour(t *testing.T) {
	src := image.NewRGBA(image.Rect(0, 0, 1000, 700))
	for i := 0; i < len(src.Pix); i += 4 {
		src.Pix[i], src.Pix[i+1], src.Pix[i+2], src.Pix[i+3] = 10, 200, 90, 255
	}
	out := scaleDown(src, 333, 111)
	for _, p := range [][2]int{{0, 0}, {332, 110}, {100, 50}} {
		c := out.RGBAAt(p[0], p[1])
		if c.R != 10 || c.G != 200 || c.B != 90 || c.A != 255 {
			t.Fatalf("pixel %v = %v", p, c)
		}
	}
}

// exifJPEG inserts an APP1 segment carrying the orientation right after SOI.
func exifJPEG(t *testing.T, src []byte, orientation uint16) []byte {
	t.Helper()
	var tiff bytes.Buffer
	tiff.WriteString("MM")
	binary.Write(&tiff, binary.BigEndian, uint16(42))
	binary.Write(&tiff, binary.BigEndian, uint32(8))
	binary.Write(&tiff, binary.BigEndian, uint16(1))
	binary.Write(&tiff, binary.BigEndian, uint16(0x0112))
	binary.Write(&tiff, binary.BigEndian, uint16(3))
	binary.Write(&tiff, binary.BigEndian, uint32(1))
	binary.Write(&tiff, binary.BigEndian, orientation)
	binary.Write(&tiff, binary.BigEndian, uint16(0))
	binary.Write(&tiff, binary.BigEndian, uint32(0))
	payload := append([]byte("Exif\x00\x00"), tiff.Bytes()...)
	seg := []byte{0xFF, 0xE1}
	seg = binary.BigEndian.AppendUint16(seg, uint16(len(payload)+2))
	seg = append(seg, payload...)
	return append(append(append([]byte{}, src[:2]...), seg...), src[2:]...)
}

func TestPhonePortraitIsStraightened(t *testing.T) {
	// A landscape file tagged "rotate 90° clockwise" (6) is a portrait photo.
	src := exifJPEG(t, jpegBytes(t, gradient(2400, 1200)), 6)
	if got := exifOrientation(src); got != 6 {
		t.Fatalf("orientation read as %d", got)
	}
	res := Process(src, ".jpg", Content)
	if res.Width != 1200 || res.Height != 2400 {
		t.Errorf("got %dx%d, want the portrait 1200x2400", res.Width, res.Height)
	}
}

func TestOrientationOfAPlainJPEGIsNormal(t *testing.T) {
	if got := exifOrientation(jpegBytes(t, gradient(20, 20))); got != 1 {
		t.Errorf("got %d", got)
	}
	if got := exifOrientation([]byte("junk")); got != 1 {
		t.Errorf("got %d", got)
	}
}

func TestOrientMovesPixelsWhereTheTagSays(t *testing.T) {
	// 2x1 image: left red, right blue. Orientation 6 (rotate 90° CW) gives 1x2: red on top.
	src := image.NewRGBA(image.Rect(0, 0, 2, 1))
	src.SetRGBA(0, 0, color.RGBA{255, 0, 0, 255})
	src.SetRGBA(1, 0, color.RGBA{0, 0, 255, 255})
	out := orient(src, 6).(*image.RGBA)
	if out.Bounds().Dx() != 1 || out.Bounds().Dy() != 2 {
		t.Fatalf("bounds %v", out.Bounds())
	}
	if out.RGBAAt(0, 0).R != 255 || out.RGBAAt(0, 1).B != 255 {
		t.Errorf("pixels misplaced: %v %v", out.RGBAAt(0, 0), out.RGBAAt(0, 1))
	}
	// Orientation 3 flips both ways: blue ends on the left.
	if orient(src, 3).(*image.RGBA).RGBAAt(0, 0).B != 255 {
		t.Error("orientation 3 wrong")
	}
}
