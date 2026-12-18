package services

import (
	"context"
	"crypto/rand"
	"crypto/rsa"
	"encoding/base64"
	"encoding/json"
	"errors"
	"math/big"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/alicebob/miniredis/v2"
	"github.com/golang-jwt/jwt/v5"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"google.golang.org/api/idtoken"

	"github.com/esportnews/backend/internal/cache"
	"github.com/esportnews/backend/internal/database"
	"github.com/esportnews/backend/internal/models"
)

const testBundleID = "com.esportnews-app.mobile"

// fakeApple sert un jeu de clés comme https://appleid.apple.com/auth/keys et
// signe des jetons d'identité avec la clé privée correspondante.
type fakeApple struct {
	key *rsa.PrivateKey
	srv *httptest.Server
}

func newFakeApple(t *testing.T) *fakeApple {
	key, err := rsa.GenerateKey(rand.Reader, 2048)
	require.NoError(t, err)
	f := &fakeApple{key: key}
	f.srv = httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_ = json.NewEncoder(w).Encode(map[string]any{"keys": []map[string]string{{
			"kid": "k1",
			"n":   base64.RawURLEncoding.EncodeToString(key.N.Bytes()),
			"e":   base64.RawURLEncoding.EncodeToString(big.NewInt(int64(key.E)).Bytes()),
		}}})
	}))
	t.Cleanup(f.srv.Close)
	return f
}

func (f *fakeApple) token(t *testing.T, sub, aud, email string, exp time.Time) string {
	tok := jwt.NewWithClaims(jwt.SigningMethodRS256, jwt.MapClaims{
		"iss": appleIssuer, "aud": aud, "sub": sub, "email": email, "email_verified": "true",
		"exp": exp.Unix(), "iat": time.Now().Unix(),
	})
	tok.Header["kid"] = "k1"
	s, err := tok.SignedString(f.key)
	require.NoError(t, err)
	return s
}

func (f *fakeApple) verifier() *SocialVerifier {
	v := NewSocialVerifier(SocialAuthConfig{
		GoogleClientIDs: []string{"web-client", "ios-client"},
		AppleAudiences:  []string{testBundleID},
		Secret:          "test-secret",
	})
	v.appleKeyURL = f.srv.URL
	v.verifyGoogle = func(_ context.Context, token, audience string) (*idtoken.Payload, error) {
		if token != "google-ok" || audience != "ios-client" {
			return nil, errors.New("bad token")
		}
		return &idtoken.Payload{Issuer: "https://accounts.google.com", Subject: "g-123", Audience: audience,
			Claims: map[string]interface{}{"email": "Fan@Example.com", "email_verified": true, "name": "Fan"}}, nil
	}
	return v
}

func TestAppleTokenAcceptedOnlyForKnownAudienceAndSignature(t *testing.T) {
	f := newFakeApple(t)
	v := f.verifier()
	ctx := context.Background()

	id, err := v.verify(ctx, ProviderApple, f.token(t, "a-1", testBundleID, "x@privaterelay.appleid.com", time.Now().Add(time.Hour)))
	require.NoError(t, err)
	assert.Equal(t, "a-1", id.subject)
	assert.Equal(t, "x@privaterelay.appleid.com", id.email)
	assert.Equal(t, testBundleID, id.audience)

	_, err = v.verify(ctx, ProviderApple, f.token(t, "a-1", "com.other.app", "x@y.z", time.Now().Add(time.Hour)))
	assert.ErrorIs(t, err, ErrSocialTokenInvalid, "audience inconnue")

	_, err = v.verify(ctx, ProviderApple, f.token(t, "a-1", testBundleID, "x@y.z", time.Now().Add(-time.Hour)))
	assert.ErrorIs(t, err, ErrSocialTokenInvalid, "jeton expiré")

	other, _ := rsa.GenerateKey(rand.Reader, 2048)
	forged := jwt.NewWithClaims(jwt.SigningMethodRS256, jwt.MapClaims{"iss": appleIssuer, "aud": testBundleID, "sub": "a-1", "exp": time.Now().Add(time.Hour).Unix()})
	forged.Header["kid"] = "k1"
	raw, _ := forged.SignedString(other)
	_, err = v.verify(ctx, ProviderApple, raw)
	assert.ErrorIs(t, err, ErrSocialTokenInvalid, "signature d'une autre clé")
}

func TestGoogleTokenNeedsKnownClientAndVerifiedEmail(t *testing.T) {
	v := newFakeApple(t).verifier()
	id, err := v.verify(context.Background(), ProviderGoogle, "google-ok")
	require.NoError(t, err)
	assert.Equal(t, "g-123", id.subject)
	assert.Equal(t, "Fan@Example.com", id.email)

	_, err = v.verify(context.Background(), ProviderGoogle, "forged")
	assert.ErrorIs(t, err, ErrSocialTokenInvalid)
}

func TestProviderWithoutConfigurationIsRefused(t *testing.T) {
	v := NewSocialVerifier(SocialAuthConfig{})
	_, err := v.verify(context.Background(), ProviderApple, "x")
	assert.ErrorIs(t, err, ErrSocialNotConfigured)
	assert.False(t, (*SocialVerifier)(nil).Enabled(ProviderGoogle))
}

func TestAppleRefreshTokenIsSealed(t *testing.T) {
	v := NewSocialVerifier(SocialAuthConfig{Secret: "s"})
	sealed, err := v.seal("r.token")
	require.NoError(t, err)
	assert.NotContains(t, sealed, "r.token")
	plain, err := v.open(sealed)
	require.NoError(t, err)
	assert.Equal(t, "r.token", plain)

	_, err = NewSocialVerifier(SocialAuthConfig{Secret: "other"}).open(sealed)
	assert.Error(t, err, "une autre clé ne l'ouvre pas")
}

func socialTestService(t *testing.T, v *SocialVerifier) *AuthService {
	db := accountTestDB(t)
	for _, stmt := range []string{
		`DROP TABLE IF EXISTS user_identity`,
		`CREATE TABLE user_identity (
			id bigserial PRIMARY KEY, user_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,
			provider text NOT NULL, subject text NOT NULL, email text NOT NULL DEFAULT '',
			created_account boolean NOT NULL DEFAULT false, apple_refresh_token text, apple_client_id text,
			created_at timestamptz NOT NULL DEFAULT now(), UNIQUE (provider, subject))`,
	} {
		require.NoError(t, db.Exec(stmt).Error)
	}
	mr := miniredis.RunT(t)
	// Chaque test repart sans les comptes des tests précédents.
	emails := []string{"fan@example.com", "joueur@privaterelay.appleid.com"}
	require.NoError(t, db.Exec("DELETE FROM users WHERE lower(email) IN ?", emails).Error)
	t.Cleanup(func() { db.Exec("DELETE FROM users WHERE lower(email) IN ?", emails) })
	s := NewAuthServiceWithGORM(&database.Database{DB: db}, cache.NewRedisClient("redis://"+mr.Addr()), "jwt-secret")
	s.Social = v
	return s
}

func TestSocialLoginCreatesThenReusesTheSameAccount(t *testing.T) {
	f := newFakeApple(t)
	s := socialTestService(t, f.verifier())
	ctx := context.Background()
	tok := f.token(t, "apple-sub", testBundleID, "joueur@privaterelay.appleid.com", time.Now().Add(time.Hour))

	first, created, err := s.SocialLogin(ctx, &models.SocialLoginInput{Provider: ProviderApple, IDToken: tok, Name: "Joueur Un"})
	require.NoError(t, err)
	assert.True(t, created)
	assert.Equal(t, "Joueur Un", first.User.Name)
	assert.NotEmpty(t, first.AccessToken)
	assert.True(t, s.IsSocialOnly(ctx, first.User.ID))

	// Connexion suivante : Apple ne renvoie plus forcément l'adresse.
	again := f.token(t, "apple-sub", testBundleID, "", time.Now().Add(time.Hour))
	second, created, err := s.SocialLogin(ctx, &models.SocialLoginInput{Provider: ProviderApple, IDToken: again})
	require.NoError(t, err)
	assert.False(t, created)
	assert.Equal(t, first.User.ID, second.User.ID)
}

func TestSocialLoginLinksExistingAccountWithSameEmail(t *testing.T) {
	f := newFakeApple(t)
	s := socialTestService(t, f.verifier())
	ctx := context.Background()
	existing, err := s.Signup(ctx, &models.CreateUserInput{Name: "Fan", Email: "fan@example.com", Password: "motdepasse123"})
	require.NoError(t, err)

	resp, created, err := s.SocialLogin(ctx, &models.SocialLoginInput{Provider: ProviderGoogle, IDToken: "google-ok"})
	require.NoError(t, err)
	assert.False(t, created)
	assert.Equal(t, existing.ID, resp.User.ID)
	assert.False(t, s.IsSocialOnly(ctx, existing.ID), "le compte avait un mot de passe : il le garde pour la suppression")
	assert.Error(t, s.DeleteAccount(ctx, existing.ID, ""), "sans mot de passe, refusé")
}

func TestSocialOnlyAccountCanBeDeletedWithoutPassword(t *testing.T) {
	f := newFakeApple(t)
	s := socialTestService(t, f.verifier())
	ctx := context.Background()
	resp, _, err := s.SocialLogin(ctx, &models.SocialLoginInput{Provider: ProviderGoogle, IDToken: "google-ok"})
	require.NoError(t, err)

	require.NoError(t, s.DeleteAccount(ctx, resp.User.ID, ""))
	_, err = s.GetUser(ctx, resp.User.ID)
	assert.ErrorIs(t, err, ErrUserNotFound)
	var links int64
	s.gormDB.Model(&UserIdentity{}).Count(&links)
	assert.Zero(t, links)
}
