package services

import (
	"context"
	"crypto/aes"
	"crypto/cipher"
	"crypto/ecdsa"
	"crypto/rand"
	"crypto/rsa"
	"crypto/sha256"
	"crypto/x509"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"encoding/pem"
	"errors"
	"fmt"
	"io"
	"math/big"
	"net/http"
	"net/url"
	"strings"
	"sync"
	"time"

	"github.com/esportnews/backend/internal/models"
	"github.com/esportnews/backend/internal/utils"
	"github.com/golang-jwt/jwt/v5"
	"github.com/sirupsen/logrus"
	"google.golang.org/api/idtoken"
	"gorm.io/gorm"
)

// Connexion « Continuer avec Google » et « Se connecter avec Apple » : le client
// envoie le jeton d'identité signé par Google ou Apple, on le vérifie ici, puis
// on ouvre une session comme après un login classique (issueSession).

const (
	ProviderGoogle = "google"
	ProviderApple  = "apple"

	userIdentityTable = "user_identity"
	appleIssuer       = "https://appleid.apple.com"
	appleKeysURL      = "https://appleid.apple.com/auth/keys"
	appleTokenURL     = "https://appleid.apple.com/auth/token"
	appleRevokeURL    = "https://appleid.apple.com/auth/revoke"
)

var (
	ErrSocialTokenInvalid  = errors.New("invalid identity token")
	ErrSocialNotConfigured = errors.New("social sign-in not configured")
	ErrSocialEmailMissing  = errors.New("the provider did not share a verified email")
)

// SocialAuthConfig: les identifiants autorisés pour chaque fournisseur.
type SocialAuthConfig struct {
	// Identifiants OAuth Google acceptés comme audience (web, iOS, Android).
	GoogleClientIDs []string
	// Audiences Apple acceptées : bundle ID de l'app iOS, Services ID du site.
	AppleAudiences []string
	// Clé « Sign in with Apple » (Apple Developer) : sert à échanger le code
	// contre un jeton qu'on pourra révoquer quand le compte est supprimé.
	AppleTeamID     string
	AppleKeyID      string
	ApplePrivateKey string
	// Secret de chiffrement du jeton Apple stocké (dérivé de JWT_SECRET).
	Secret string
}

// UserIdentity relie un compte à un compte Google ou Apple.
type UserIdentity struct {
	ID                int64     `gorm:"primaryKey"`
	UserID            int64     `gorm:"column:user_id"`
	Provider          string    `gorm:"column:provider"`
	Subject           string    `gorm:"column:subject"`
	Email             string    `gorm:"column:email"`
	CreatedAccount    bool      `gorm:"column:created_account"`
	AppleRefreshToken *string   `gorm:"column:apple_refresh_token"`
	AppleClientID     *string   `gorm:"column:apple_client_id"`
	CreatedAt         time.Time `gorm:"column:created_at;autoCreateTime"`
}

func (UserIdentity) TableName() string { return userIdentityTable }

type socialIdentity struct {
	provider string
	subject  string
	email    string
	name     string
	audience string
}

// SocialVerifier vérifie les jetons et garde les clés publiques d'Apple en cache.
type SocialVerifier struct {
	cfg    SocialAuthConfig
	client *http.Client

	mu        sync.Mutex
	appleKeys map[string]*rsa.PublicKey
	keysAt    time.Time

	// Remplaçables dans les tests.
	verifyGoogle func(ctx context.Context, token, audience string) (*idtoken.Payload, error)
	appleKeyURL  string
}

func NewSocialVerifier(cfg SocialAuthConfig) *SocialVerifier {
	return &SocialVerifier{
		cfg:          cfg,
		client:       &http.Client{Timeout: 8 * time.Second},
		verifyGoogle: idtoken.Validate,
		appleKeyURL:  appleKeysURL,
	}
}

func (v *SocialVerifier) Enabled(provider string) bool {
	if v == nil {
		return false
	}
	switch provider {
	case ProviderGoogle:
		return len(v.cfg.GoogleClientIDs) > 0
	case ProviderApple:
		return len(v.cfg.AppleAudiences) > 0
	}
	return false
}

func (v *SocialVerifier) verify(ctx context.Context, provider, token string) (*socialIdentity, error) {
	if !v.Enabled(provider) {
		return nil, ErrSocialNotConfigured
	}
	if provider == ProviderGoogle {
		return v.verifyGoogleToken(ctx, token)
	}
	return v.verifyAppleToken(ctx, token)
}

func (v *SocialVerifier) verifyGoogleToken(ctx context.Context, token string) (*socialIdentity, error) {
	var payload *idtoken.Payload
	var audience string
	for _, aud := range v.cfg.GoogleClientIDs {
		p, err := v.verifyGoogle(ctx, token, aud)
		if err == nil {
			payload, audience = p, aud
			break
		}
	}
	if payload == nil {
		return nil, ErrSocialTokenInvalid
	}
	if payload.Issuer != "accounts.google.com" && payload.Issuer != "https://accounts.google.com" {
		return nil, ErrSocialTokenInvalid
	}
	email, _ := payload.Claims["email"].(string)
	verified, _ := payload.Claims["email_verified"].(bool)
	if email == "" || !verified {
		return nil, ErrSocialEmailMissing
	}
	name, _ := payload.Claims["name"].(string)
	return &socialIdentity{provider: ProviderGoogle, subject: payload.Subject, email: email, name: name, audience: audience}, nil
}

type appleClaims struct {
	Email         string `json:"email"`
	EmailVerified any    `json:"email_verified"` // Apple envoie "true" ou true selon les cas
	jwt.RegisteredClaims
}

func (v *SocialVerifier) verifyAppleToken(ctx context.Context, token string) (*socialIdentity, error) {
	claims := &appleClaims{}
	parsed, err := jwt.ParseWithClaims(token, claims, func(t *jwt.Token) (interface{}, error) {
		kid, _ := t.Header["kid"].(string)
		return v.appleKey(ctx, kid)
	},
		jwt.WithValidMethods([]string{"RS256"}),
		jwt.WithIssuer(appleIssuer),
		jwt.WithExpirationRequired(),
		jwt.WithLeeway(30*time.Second),
	)
	if err != nil || !parsed.Valid {
		return nil, ErrSocialTokenInvalid
	}
	audience := ""
	for _, aud := range claims.Audience {
		for _, ok := range v.cfg.AppleAudiences {
			if aud == ok {
				audience = aud
			}
		}
	}
	if audience == "" || claims.Subject == "" {
		return nil, ErrSocialTokenInvalid
	}
	email := claims.Email
	if !truthy(claims.EmailVerified) {
		email = ""
	}
	return &socialIdentity{provider: ProviderApple, subject: claims.Subject, email: email, audience: audience}, nil
}

func truthy(v any) bool {
	switch x := v.(type) {
	case bool:
		return x
	case string:
		return x == "true"
	}
	return false
}

func (v *SocialVerifier) appleKey(ctx context.Context, kid string) (*rsa.PublicKey, error) {
	v.mu.Lock()
	defer v.mu.Unlock()
	if key, ok := v.appleKeys[kid]; ok && time.Since(v.keysAt) < 12*time.Hour {
		return key, nil
	}
	// Clé inconnue ou cache vieux : Apple fait tourner ses clés, on relit la liste.
	if time.Since(v.keysAt) < time.Minute && v.appleKeys != nil {
		return nil, ErrSocialTokenInvalid
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, v.appleKeyURL, nil)
	if err != nil {
		return nil, err
	}
	resp, err := v.client.Do(req)
	if err != nil {
		return nil, fmt.Errorf("apple keys: %w", err)
	}
	defer resp.Body.Close()
	var set struct {
		Keys []struct {
			Kid string `json:"kid"`
			N   string `json:"n"`
			E   string `json:"e"`
		} `json:"keys"`
	}
	if err := json.NewDecoder(io.LimitReader(resp.Body, 1<<20)).Decode(&set); err != nil {
		return nil, fmt.Errorf("apple keys: %w", err)
	}
	keys := make(map[string]*rsa.PublicKey, len(set.Keys))
	for _, k := range set.Keys {
		n, err1 := base64.RawURLEncoding.DecodeString(k.N)
		e, err2 := base64.RawURLEncoding.DecodeString(k.E)
		if err1 != nil || err2 != nil {
			continue
		}
		keys[k.Kid] = &rsa.PublicKey{N: new(big.Int).SetBytes(n), E: int(new(big.Int).SetBytes(e).Int64())}
	}
	v.appleKeys, v.keysAt = keys, time.Now()
	if key, ok := keys[kid]; ok {
		return key, nil
	}
	return nil, ErrSocialTokenInvalid
}

// appleClientSecret signe le « client secret » qu'Apple demande pour /auth/token
// et /auth/revoke (JWT ES256, 5 minutes).
func (v *SocialVerifier) appleClientSecret(clientID string) (string, error) {
	if v.cfg.AppleTeamID == "" || v.cfg.AppleKeyID == "" || v.cfg.ApplePrivateKey == "" {
		return "", ErrSocialNotConfigured
	}
	block, _ := pem.Decode([]byte(strings.ReplaceAll(v.cfg.ApplePrivateKey, `\n`, "\n")))
	if block == nil {
		return "", errors.New("apple private key: invalid PEM")
	}
	parsed, err := x509.ParsePKCS8PrivateKey(block.Bytes)
	if err != nil {
		return "", fmt.Errorf("apple private key: %w", err)
	}
	key, ok := parsed.(*ecdsa.PrivateKey)
	if !ok {
		return "", errors.New("apple private key: not an EC key")
	}
	now := time.Now()
	t := jwt.NewWithClaims(jwt.SigningMethodES256, jwt.RegisteredClaims{
		Issuer:    v.cfg.AppleTeamID,
		IssuedAt:  jwt.NewNumericDate(now),
		ExpiresAt: jwt.NewNumericDate(now.Add(5 * time.Minute)),
		Audience:  jwt.ClaimStrings{appleIssuer},
		Subject:   clientID,
	})
	t.Header["kid"] = v.cfg.AppleKeyID
	return t.SignedString(key)
}

// exchangeAppleCode échange le code d'autorisation contre un refresh token Apple,
// gardé uniquement pour pouvoir le révoquer à la suppression du compte (exigence
// Apple). Échec = connexion quand même, sans possibilité de révocation.
func (v *SocialVerifier) exchangeAppleCode(ctx context.Context, clientID, code string) (string, error) {
	secret, err := v.appleClientSecret(clientID)
	if err != nil {
		return "", err
	}
	form := url.Values{"client_id": {clientID}, "client_secret": {secret}, "code": {code}, "grant_type": {"authorization_code"}}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, appleTokenURL, strings.NewReader(form.Encode()))
	if err != nil {
		return "", err
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	resp, err := v.client.Do(req)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()
	var out struct {
		RefreshToken string `json:"refresh_token"`
		Error        string `json:"error"`
	}
	_ = json.NewDecoder(io.LimitReader(resp.Body, 1<<20)).Decode(&out)
	if resp.StatusCode != http.StatusOK || out.RefreshToken == "" {
		return "", fmt.Errorf("apple token exchange: HTTP %d %s", resp.StatusCode, out.Error)
	}
	return out.RefreshToken, nil
}

func (v *SocialVerifier) revokeApple(ctx context.Context, clientID, refreshToken string) error {
	secret, err := v.appleClientSecret(clientID)
	if err != nil {
		return err
	}
	form := url.Values{"client_id": {clientID}, "client_secret": {secret}, "token": {refreshToken}, "token_type_hint": {"refresh_token"}}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, appleRevokeURL, strings.NewReader(form.Encode()))
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	resp, err := v.client.Do(req)
	if err != nil {
		return err
	}
	resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return fmt.Errorf("apple revoke: HTTP %d", resp.StatusCode)
	}
	return nil
}

// Chiffrement du refresh token Apple stocké en base (AES-GCM).
func (v *SocialVerifier) seal(plain string) (string, error) {
	block, err := aes.NewCipher(v.key())
	if err != nil {
		return "", err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return "", err
	}
	nonce := make([]byte, gcm.NonceSize())
	if _, err := rand.Read(nonce); err != nil {
		return "", err
	}
	return base64.StdEncoding.EncodeToString(gcm.Seal(nonce, nonce, []byte(plain), nil)), nil
}

func (v *SocialVerifier) open(sealed string) (string, error) {
	raw, err := base64.StdEncoding.DecodeString(sealed)
	if err != nil {
		return "", err
	}
	block, err := aes.NewCipher(v.key())
	if err != nil {
		return "", err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return "", err
	}
	if len(raw) < gcm.NonceSize() {
		return "", errors.New("sealed token too short")
	}
	plain, err := gcm.Open(nil, raw[:gcm.NonceSize()], raw[gcm.NonceSize():], nil)
	return string(plain), err
}

func (v *SocialVerifier) key() []byte {
	sum := sha256.Sum256([]byte("esportnews/apple-refresh-token/" + v.cfg.Secret))
	return sum[:]
}

// SocialLogin connecte (ou inscrit) quelqu'un à partir d'un jeton Google ou Apple.
// Ordre : compte déjà relié → compte existant avec la même adresse vérifiée (on
// le relie) → nouveau compte. created vaut true pour un nouveau compte.
func (s *AuthService) SocialLogin(ctx context.Context, input *models.SocialLoginInput) (resp *models.AuthResponse, created bool, err error) {
	if s.Social == nil || s.gormDB == nil {
		return nil, false, ErrSocialNotConfigured
	}
	id, err := s.Social.verify(ctx, input.Provider, input.IDToken)
	if err != nil {
		return nil, false, err
	}
	db := s.gormDB.WithContext(ctx)

	var identity UserIdentity
	err = db.Where("provider = ? AND subject = ?", id.provider, id.subject).First(&identity).Error
	if err != nil && !errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, false, fmt.Errorf("%w: %v", ErrUserStoreUnavailable, err)
	}

	var user *models.User
	if err == nil {
		user, err = s.GetUser(ctx, identity.UserID)
		if errors.Is(err, ErrUserNotFound) {
			// Lien orphelin (compte supprimé hors PurgeAccount) : on repart de zéro.
			db.Delete(&identity)
			identity = UserIdentity{}
		} else if err != nil {
			return nil, false, fmt.Errorf("%w: %v", ErrUserStoreUnavailable, err)
		}
	}

	if user == nil {
		if id.email == "" {
			return nil, false, ErrSocialEmailMissing
		}
		email := strings.ToLower(strings.TrimSpace(id.email))
		existing, lookupErr := s.GetUserByEmail(ctx, email)
		switch {
		case lookupErr == nil:
			user = existing
		case errors.Is(lookupErr, ErrUserNotFound):
			user, err = s.createSocialUser(ctx, email, firstNonEmpty(strings.TrimSpace(input.Name), id.name, strings.Split(email, "@")[0]))
			if err != nil {
				return nil, false, err
			}
			created = true
		default:
			return nil, false, fmt.Errorf("%w: %v", ErrUserStoreUnavailable, lookupErr)
		}
		identity = UserIdentity{UserID: user.ID, Provider: id.provider, Subject: id.subject, Email: email, CreatedAccount: created}
		if err := db.Create(&identity).Error; err != nil {
			if !isUniqueViolation(err, "") {
				return nil, false, fmt.Errorf("%w: %v", ErrUserStoreUnavailable, err)
			}
			// Deux connexions simultanées : l'autre a créé le lien.
			db.Where("provider = ? AND subject = ?", id.provider, id.subject).First(&identity)
		}
	}

	if id.provider == ProviderApple && input.AuthorizationCode != "" && identity.ID != 0 {
		s.storeAppleRefreshToken(identity.ID, id.audience, input.AuthorizationCode)
	}

	resp, err = s.issueSession(user)
	if err != nil {
		return nil, false, err
	}
	return resp, created, nil
}

func (s *AuthService) createSocialUser(ctx context.Context, email, name string) (*models.User, error) {
	// Mot de passe aléatoire jamais communiqué : la personne se connecte avec
	// Google ou Apple, et peut en choisir un via « mot de passe oublié ».
	buf := make([]byte, 32)
	if _, err := rand.Read(buf); err != nil {
		return nil, err
	}
	hashed, err := utils.HashPassword(hex.EncodeToString(buf))
	if err != nil {
		return nil, err
	}
	if len(name) > 60 {
		name = name[:60]
	}
	user := &models.User{Name: name, Email: email, Password: hashed}
	if err := s.gormDB.WithContext(ctx).Create(user).Error; err != nil {
		if isUniqueViolation(err, usersEmailUniqueConstraint) {
			// Créé entre-temps par une autre requête : on le reprend.
			return s.GetUserByEmail(ctx, email)
		}
		return nil, fmt.Errorf("%w: %v", ErrUserStoreUnavailable, err)
	}
	return user, nil
}

func (s *AuthService) storeAppleRefreshToken(identityID int64, clientID, code string) {
	go func() {
		ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		token, err := s.Social.exchangeAppleCode(ctx, clientID, code)
		if err != nil {
			logrus.Warnf("[AUTH] apple code exchange skipped: %v", err)
			return
		}
		sealed, err := s.Social.seal(token)
		if err != nil {
			return
		}
		s.gormDB.WithContext(ctx).Model(&UserIdentity{}).Where("id = ?", identityID).
			Updates(map[string]interface{}{"apple_refresh_token": sealed, "apple_client_id": clientID})
	}()
}

// IsSocialOnly : compte créé par Google ou Apple, dont le mot de passe n'a jamais
// été choisi. Il peut être supprimé sans saisir de mot de passe.
func (s *AuthService) IsSocialOnly(ctx context.Context, userID int64) bool {
	if s.gormDB == nil {
		return false
	}
	var n int64
	s.gormDB.WithContext(ctx).Model(&UserIdentity{}).Where("user_id = ? AND created_account", userID).Count(&n)
	return n > 0
}

// appleTokensOf lit les liens Apple d'un compte avant sa suppression.
func (s *AuthService) appleTokensOf(ctx context.Context, userID int64) []UserIdentity {
	if s.gormDB == nil || s.Social == nil {
		return nil
	}
	var rows []UserIdentity
	s.gormDB.WithContext(ctx).Where("user_id = ? AND provider = ? AND apple_refresh_token IS NOT NULL", userID, ProviderApple).Find(&rows)
	return rows
}

// revokeAppleTokens révoque chez Apple les liens d'un compte supprimé (exigence
// de l'App Store). Au mieux : une panne ne bloque pas la suppression.
func (s *AuthService) revokeAppleTokens(rows []UserIdentity) {
	if len(rows) == 0 {
		return
	}
	go func() {
		ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
		defer cancel()
		for _, row := range rows {
			if row.AppleRefreshToken == nil || row.AppleClientID == nil {
				continue
			}
			token, err := s.Social.open(*row.AppleRefreshToken)
			if err != nil {
				continue
			}
			if err := s.Social.revokeApple(ctx, *row.AppleClientID, token); err != nil {
				logrus.Warnf("[AUTH] apple revoke failed (user %d): %v", row.UserID, err)
			}
		}
	}()
}

func firstNonEmpty(values ...string) string {
	for _, v := range values {
		if v != "" {
			return v
		}
	}
	return ""
}
