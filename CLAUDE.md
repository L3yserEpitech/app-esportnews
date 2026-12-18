# CLAUDE.md — EsportNews

> Source unique de vérité pour cadrer le produit, la stack, l'architecture, les variables d'environnement, les services, les handlers, le cache, la base de données et les procédures opérationnelles. **Toute future session Claude doit pouvoir prendre la main sur le projet en lisant ce seul document.**

---

## 0) Index

1. [Vision & contexte produit](#1-vision--contexte-produit)
2. [Architecture globale](#2-architecture-globale)
3. [Stack technique](#3-stack-technique)
4. [Variables d'environnement](#4-variables-denvironnement-référence-exhaustive)
5. [Backend Go — Services](#5-backend-go--services)
6. [Backend Go — Handlers & routes](#6-backend-go--handlers--routes-http)
7. [Backend Go — Models](#7-backend-go--models)
8. [Cache Redis](#8-cache-redis)
9. [Base de données PostgreSQL](#9-base-de-données-postgresql)
10. [Intégration Liquipedia API v3](#10-intégration-liquipedia-api-v3)
11. [Webhooks Liquipedia](#11-webhooks-liquipedia)
12. [Notification Scheduler (push Expo)](#12-notification-scheduler-push-expo)
13. [Frontend Next.js](#13-frontend-nextjs)
14. [Mobile App (Expo)](#14-mobile-app-expo)
15. [Déploiement Railway (prod + preview)](#15-déploiement-railway-prod--preview)
16. [Procédures opérationnelles courantes](#16-procédures-opérationnelles-courantes)
17. [Historique de migration](#17-historique-de-migration)
18. [Pages spécifiques (Match / Admin Ads)](#18-pages-spécifiques)
19. [Conventions de travail](#19-conventions-de-travail)
23. [Back-office (`admin.esportnews.fr`)](#23-back-office-adminesportnewsfr)

---

## 1) Vision & contexte produit

* **Pitch** : Plateforme e-sport mettant en avant les matchs **en direct** (multi-jeux) + actualités, avec monétisation par bannières vendues en direct et régie **Google AdSense** (depuis le 2026-11-25), et SEO solide sur les contenus éditoriaux.
* **Problème utilisateur** : Difficile de trouver rapidement les matchs live pertinents et les actus fiables par jeu.
* **Différenciation** : Focus **live-only** agrégé, tournois/équipes/matchs structurés (Liquipedia API v3), UX rapide par jeu et calendrier simple.
* **KPI principaux** : CTR jeux en home, temps sur "Direct", clics pubs, impressions bannières, conversions abonnement (no-ad mobile), pages vues News/Articles, retour visiteurs.
* **Cibles** : Visuellement → **fans** ; panneau publicitaire → **joueurs**.
* **Contraintes business** : Pas de back-office à développer (déjà existant). Pas de conservation de données esport côté app (cache Redis uniquement). Pas de limite API contractuelle.

### Jeux supportés au lancement (10)
| Acronyme interne | Wiki Liquipedia | Nom complet |
|------------------|-----------------|-------------|
| `csgo`           | `counterstrike` | Counter-Strike 2 |
| `valorant`       | `valorant`      | Valorant |
| `lol`            | `leagueoflegends` | League of Legends |
| `dota2`          | `dota2`         | Dota 2 |
| `rl`             | `rocketleague`  | Rocket League |
| `codmw`          | `callofduty`    | Call of Duty |
| `r6siege`        | `rainbowsix`    | Rainbow Six Siege |
| `ow`             | `overwatch`     | Overwatch |
| `fifa`           | `easportsfc`    | EA Sports FC (anciennement FIFA) |
| `mlbb`           | `mobilelegends` | Mobile Legends: Bang Bang |

> Source de vérité : `backend-go/internal/models/liquipedia.go` (`GameWikiMapping`).
>
> Le 10e slot a fait Wild Rift → Smash Ultimate (juin 2026) → **Mobile Legends** (août 2026). **Ne pas revenir à Smash** : Liquipedia référence ses tournois mais ne remplit jamais `match2` pour eux — aucun match ne porte `game::ultimate`, et même sans aucun filtre le wiki `smash` renvoie 0 match sur 30 jours et 0 à venir (mesuré contre l'API le 2026-08-08). `mobilelegends` : 627 matchs / 30 j, wiki mono-titre (donc aucun filtre de condition à ajouter), opponents `type::team` en 5v5.

### Palette de couleurs
`#060B13` (background principal) · `#091626` (fond secondaire) · `#182859` (accent navy) · `#F22E62` (rose primary — calendrier, CTA actifs)

### Monétisation
* **Deux sources** sur le site : des bannières vendues en direct (images/vidéos dans Cloudflare R2, métadonnées en DB) et, depuis le 2026-11-25, **Google AdSense**. Chaque emplacement montre l'une ou l'autre, au choix du back-office (§13, « Publicités du site »).
* **Desktop** : 3 emplacements dans une colonne droite (visibles pour tous, abonnés compris). **Article** : un emplacement sous le contenu. **Mobile web** : un emplacement dans la page (accueil, détail match, détail tournoi).
* **Apps mobiles** : interstitiels AdMob (§21), aucun popup pour les abonnés **Premium**.
* **Cookies publicitaires** : ceux de Google uniquement, après consentement (message RGPD de Google). Les bannières en direct n'en posent aucun.

### SEO
* H1/H2/H3, meta Title/Description, OpenGraph.
* Articles : mots-clés (champ `tags` en DB) + slug unique.
* URL : kebab-case, slugs par jeu/compétition/article.
* Pas de canonical sur les filtres dynamiques (listings de matchs).

---

## 2) Architecture globale

```
                          ┌──────────────────────────┐
                          │   Liquipedia API v3      │
                          │  (api.liquipedia.net)    │
                          └─────────┬────────────────┘
                                    │ HTTP (1000 req/wiki/h)
                                    │ Apikey + User-Agent
                                    │
                  ┌─────────────────┴────────────────┐
                  │       LiquipediaService          │
                  │   (singleflight + budget         │
                  │    tracker + stale-while-        │
                  │    revalidate)                   │
                  └───────┬────────────────┬─────────┘
              writes      │                │  on-demand
                          ▼                ▼
                     ┌────────────────────────┐
                     │   Redis Cache          │
                     │ (liq:* + cache:* keys) │
                     └────────┬───────────────┘
                              │
                  reads only  │  (handlers ne touchent JAMAIS Liquipedia direct)
                              │
              ┌───────────────┴────────────────┐
              │     Echo HTTP handlers          │
              │  matches / tournaments / teams  │
              │  articles / ads / auth / ...    │
              └─────┬────────────────────┬──────┘
                    │                    │
                    ▼                    ▼
          ┌─────────────────┐    ┌──────────────────┐
          │ Frontend Next.js│    │  Mobile App      │
          │  (Vercel/local) │    │  (Expo)          │
          └─────────────────┘    └──────────────────┘

                  ┌──────────────────────────┐
                  │   PostgreSQL (Supabase)  │
                  │  users · articles · ads  │
                  │  notifications · games   │
                  │  match_subscription      │
                  │  tournament_subscription │
                  │  push_token              │
                  └──────────────────────────┘
                              ▲
                              │  GORM + pgxpool
                              │
                  ┌──────────┴───────────────┐
                  │ Backend Go (Echo, port   │
                  │ 4000 local / 8080 prod)  │
                  └──────────────────────────┘
```

### Flux des données « live » (matchs, tournois, équipes)
1. **Poller** (goroutine background, 1 par wiki) appelle Liquipedia à intervalles fixes → écrit dans Redis.
2. **Webhook** LiquipediaDB POST `/api/webhooks/liquipedia` → marque dirty flags → poller fait un refresh ciblé (au prochain tick `DirtyCheckInterval` = 2 min).
3. **Handlers HTTP** lisent uniquement Redis (jamais d'appel direct à Liquipedia depuis un handler synchrone — sauf détails on-demand qui passent par `MakeRequest` cache-aside).
4. **NotificationScheduler** (goroutine) lit Redis via `LiquipediaReader` pour détecter les matchs qui passent en live et déclencher des push notifications Expo.

### Flux des données persistantes
* **users / articles / ads / push_token / match_subscription / tournament_subscription** : PostgreSQL via GORM (source de vérité).
* **games** : PostgreSQL (10 lignes statiques, alimentées via back-office).
* **Aucune table `matches` ou `tournaments`** : ces données vivent uniquement dans Redis (cache des appels Liquipedia).

---

## 3) Stack technique

### Backend
* **Langage** : Go 1.22
* **Framework HTTP** : Echo v4 (`github.com/labstack/echo/v4`)
* **ORM principal** : GORM v2 (`gorm.io/gorm`) → table `users`, `articles`, `ads`, `match_subscription`, `tournament_subscription`, `push_token`, `notifications`, `games`
* **Driver PostgreSQL bas niveau** : `github.com/jackc/pgx/v5` (pgxpool, conservé pour la rétro-compat de certains handlers historiques)
* **Cache** : `github.com/redis/go-redis/v9`
* **Logger** : `github.com/sirupsen/logrus` (format JSON)
* **Singleflight** : `golang.org/x/sync/singleflight` (déduplication des appels API concurrents)
* **Env loader** : `github.com/joho/godotenv` (lecture `.env` en dev local)

### Frontend (web)
* **Framework** : Next.js 15 (App Router + Turbopack)
* **Langage** : TypeScript
* **State** : RTK Query (services API + cache normalisé)
* **Styling** : Tailwind CSS
* **Internationalisation** : 5 langues (fr, en, es, de, it)

### Mobile
* **Runtime** : Expo + React Native
* **Push notifications** : Expo Push Notifications API

### Infrastructure
* **Base de données** : PostgreSQL (Supabase managed)
* **Cache** : Redis (managed Railway)
* **Object storage** : Cloudflare R2 (`pub-aadef8fdc55f44388929f1cafa8d7293.r2.dev`) pour les images d'articles, ads, avatars
* **Déploiement** : Railway, projet `creative-reverence`. Seul le service `app-esportnews` tourne, cf. §15
* **CDN frontend** : Vercel (esportnews.fr)
* **Domaines** :
  - Prod : `https://www.esportnews.fr` (frontend) + `https://app-esportnews-production.up.railway.app` (backend Railway prod, branche `main`) — c'est aussi l'URL que tape l'app mobile. `https://www.blitchapp.online` pointe aussi sur ce service
  - Preview et staging : éteints depuis le 2026-11-03, cf. §15

### Paiements
* **Web** : Stripe (Checkout + Customer Portal + webhooks)
* **iOS** : Apple In-App Purchase (App Store Server Notifications V2 + JWS verification)
* **Android** : Google Play Billing (Real-time Developer Notifications via Pub/Sub)

### Email
* **Resend** (`https://resend.com`)

---

## 4) Variables d'environnement (référence exhaustive)

Toutes lues dans `backend-go/internal/config/config.go` via `LoadConfig()`. Source de vérité par défaut dans `.env.example`. Surchargées dans les `docker-compose*.yml` (dev/prod) ou les variables Railway (prod/preview).

### Server
| Variable | Type | Défaut | Rôle | Pourquoi |
|----------|------|--------|------|----------|
| `PORT` | string | `4000` | Port d'écoute HTTP du backend Go | Railway l'override à `8080` automatiquement |
| `ENV` | string | `development` | Étiquette d'environnement (purement informatif) | Utilisé par GORM pour activer/désactiver les logs SQL |
| `FRONTEND_URL` | url | `http://localhost:3000` | URL canonique du frontend | Ajoutée automatiquement à la whitelist CORS |
| `CORS_ORIGINS` | csv | `""` | Origines additionnelles séparées par virgules | Permet d'ajouter des previews ad-hoc sans recompiler |

### Database & Cache
| Variable | Type | Défaut | Rôle |
|----------|------|--------|------|
| `DATABASE_URL` | dsn | `postgres://esportnews:secret@localhost:5432/esportnews` | DSN PostgreSQL (utilisé par pgxpool ET GORM) |
| `REDIS_URL` | url | `redis://localhost:6379` | URL Redis (cache live + sessions + budgets) |
| `DB_MAX_CONNECTIONS` | int | `25` | Pool size pgxpool (hardcoded dans `MaxConnections`) |

### Auth
| Variable | Type | Défaut | Rôle | Pourquoi |
|----------|------|--------|------|----------|
| `JWT_SECRET` | string | `your-secret-key` | Clé de signature HS256 des access tokens | **Doit être unique et secret en prod**, sinon JWT forgeables |

Durées hardcodées (`auth_service.go`) : **access token 7 jours**, **refresh token 90 jours**.

**Renouvellement de session** : `POST /api/auth/refresh` prend `{refresh_token}` **sans header Authorization** — exiger un access token valide pour en renouveler un expiré rendrait la route inutile (c'était le bug historique). Le refresh token est enregistré **par appareil** (`auth:refresh:<user_id>:<jti>`, 90 j) : un login sur le site ou sur un second téléphone n'écrase plus la session des autres appareils — c'était, avec l'ancien refresh de 14 j, la cause des déconnexions « toutes les deux semaines » remontées en octobre 2026. `RefreshSession` vérifie la signature, exige que la clé de l'appareil existe, puis **fait tourner la paire** : le token consommé est désinscrit et la fenêtre de 90 jours repart de zéro. Un token consommé il y a moins d'une heure (`auth:refresh:replay:<jti>`) rend **la même paire** qu'il a produite, tant qu'elle est toujours inscrite : un téléphone qui n'a pas reçu la réponse (timeout, app tuée) réessaie sans être déconnecté. Le logout ne désinscrit que l'appareil courant (`auth:jwt:<jti>` porte l'id du refresh associé) ; reset et changement de mot de passe et suppression de compte passent par `RevokeAllSessions` (tous les appareils, replay compris). Les tokens de l'ancien schéma (`auth:refresh:<user_id>`, avant le 2026-10-28) sont acceptés une fois puis migrés — `matchesLegacyRefresh` est à retirer après le 2027-01-26. Un refus est journalisé avec sa raison et l'utilisateur (`internal=refresh token revoked (user 42)`) tout en répondant `401 Invalid refresh token`. Côté mobile, `apiClient` échange automatiquement au premier 401 (un seul échange en vol, requête rejouée ensuite) et **ne déconnecte que sur un refus explicite du backend** (400/401 de `/auth/refresh`) : sans réseau, backend en redéploiement ou 5xx, les tokens sont conservés, l'app s'ouvre sur le dernier profil connu (`authUser` en AsyncStorage) et refait l'appel au retour au premier plan. Le site web stocke aussi le refresh token (`localStorage.refreshToken`) et renouvelle sa session au chargement sur un 401 (`authService.getSessionUser`).

**Panne Postgres ou Redis** : login, `/auth/refresh`, `/auth/me` et reset répondent **503**, jamais 401 ni 404 (`ErrUserNotFound` seul vaut un refus) : un 401 sur `/auth/refresh` déconnecte l'app pour de bon. `RefreshSession` lit l'utilisateur **avant** de consommer quoi que ce soit et ne retire le token legacy qu'une fois la nouvelle paire inscrite, le même token resservira.

**Lien de reset** : usage unique garanti par `GETDEL`, posé après la lecture de l'utilisateur et le bcrypt, pour qu'une panne ou un mot de passe refusé ne le consomme pas ; il est rendu si l'écriture du mot de passe échoue. Le throttle d'une demande par minute est pris en premier par `SET NX`, sinon des demandes simultanées créent chacune leur lien. Un changement de mot de passe ou un enregistrement du profil avec `email` annule le lien en attente.

**Contrôle d'un Bearer** (`VerifyToken`, 2026-11-02) : signature + `MGET auth:jwt:<jti> auth:revoked_before:<user_id>`. Seuls les access tokens ont une clé `auth:jwt:*` : pas de clé = 401, ce qui couvre le logout, un refresh token présenté en Bearer (mêmes claims, aucun type) et tout token signé hors session. `RevokeAllSessions` pose d'abord `auth:revoked_before:<user_id>` (ms, 90 j), car on ne sait pas lister les access tokens d'un utilisateur, et refuse tout token émis avant, y compris les refresh que son balayage aurait laissés (il parcourt tout le keyspace en 2 s max). Le claim `iat_ms` existe pour ça : `iat`, en secondes, ne sépare pas un token volé de la session qu'un reset ouvre juste après la révocation ; repli sur `iat` pour les tokens d'avant. **Redis injoignable : signature seule** (`session check skipped` dans les logs, 3 s par requête si Redis est figé, go-redis ignorant la deadline du contexte sur une lecture), un refus déconnecterait tous les clients. **Sauf les routes admin** (`VerifyTokenStrict`, 503) et le login, qui rend 503 : une paire que Redis n'a pas enregistrée mourrait à son retour (`issueSession`). `DELETE /push-tokens` ne lit que la signature (`VerifySignature`) : l'app l'envoie en parallèle du logout, et il doit aboutir même s'il arrive second. **Tout code qui émet un token doit passer par `issueSession`**, sinon il est refusé. `RefreshSession` lit la signature directement, un refresh n'ayant pas de clé `auth:jwt`. Le changement de mot de passe (`ChangePassword`) ne révoque toujours pas les autres appareils.

### Liquipedia
| Variable | Type | Défaut | Rôle | Pourquoi |
|----------|------|--------|------|----------|
| `LIQUIPEDIA_API_KEY` | string | `""` | Clé API v3 → header `Authorization: Apikey <key>` | Si vide, le poller log un warning et **ne démarre pas** |
| `LIQUIPEDIA_BUDGET_PER_WIKI` | int | `1000` | Quota requêtes/heure/wiki appliqué par le `RequestBudget` | Passé de 60 → 1000 en juin 2026 après extension officielle du quota |
| `LIQUIPEDIA_WEBHOOKS_ENABLED` | bool | `false` (dev) / `true` (prod) | Active le mode dirty-flags du poller | Une fois OFF, le poller fait du polling aveugle aux intervalles fixes (Scenario B) |
| `LIQUIPEDIA_WEBHOOK_SECRET` | string | `""` | Secret validé via header `X-Webhook-Secret` ou query param `?secret=` (`crypto/subtle.ConstantTimeCompare`) | LiquipediaDB ne sait envoyer ni header ni signature → le secret passe dans l'URL. Empty = pas de vérification (dev local uniquement) |
| `LIQUIPEDIA_SKIP_TLS` | bool | `false` | Désactive la vérification TLS du client HTTP Liquipedia | **Dev uniquement** — utile en local quand le cert IPv4 forcé pose souci |
| `LIQUIPEDIA_MIN_REQUEST_INTERVAL_MS` | int | `0` (désactivé) / `1500` (docker-compose.dev) | Espacement minimum entre appels HTTP sortants vers Liquipedia | L'API a une limite par IP en plus du quota horaire ; indispensable en local (cold cache = fetch massif). **Prod/staging : `1500` obligatoire** — `300` (~3,3 req/s) fait bannir l'IP par le throttle Cloudflare de Liquipedia (vérifié 2026-07-05 : navigation calendrier = by-date × 10 wikis → ban IP en ~1h) |
| `LIQUIPEDIA_DISABLE_IPV4` | bool | `false` | Désactive le forçage IPv4 vers api.liquipedia.net | Pour un host local avec IPv6 fonctionnel dont l'IPv4 est rate-limitée. **Ne jamais activer sur Railway** (pas d'IPv6) |
| `LIQUIPEDIA_API_BASE_URL` | url | `https://api.liquipedia.net/api/v3` | Base URL du client Liquipedia | Point d'injection pour les tests de handlers (`httptest` + `t.Setenv`) ou un mock local. **Ne jamais définir en prod** |

### Background services
| Variable | Type | Défaut | Rôle | Pourquoi |
|----------|------|--------|------|----------|
| `NOTIFICATION_SCHEDULER_ENABLED` | bool | `true` | Lance le NotificationScheduler au boot | **Doit être `false`** sur tout service autre que la prod branché sur la même base, sinon push en double |

### Stripe
| Variable | Type | Défaut | Rôle |
|----------|------|--------|------|
| `STRIPE_SECRET_KEY` | string | `""` | Clé secrète Stripe (`sk_test_...` ou `sk_live_...`) |
| `STRIPE_PRICE_ID` | string | `price_1SZoti3MOTiy12q9vCQLg1wG` | Price ID de l'abonnement Premium |
| `STRIPE_WEBHOOK_SECRET` | string | `""` | Secret pour vérifier la signature du webhook `/api/webhooks/stripe` |

### Resend
| Variable | Type | Défaut | Rôle |
|----------|------|--------|------|
| `RESEND_API_KEY` | string | `""` | Clé API Resend pour envoyer les emails de bienvenue/reset password |
| `EMAIL_FROM` | string | `noreply@resend.dev` | Adresse `From` des emails |

### Apple IAP
| Variable | Type | Défaut | Rôle |
|----------|------|--------|------|
| `APPLE_IAP_KEY_PATH` | path | `""` | Chemin local vers `AuthKey_XXXX.p8` (clé privée App Store Server API) |
| `APPLE_IAP_KEY_ID` | string | `""` | Identifiant 10 chars de la clé Apple |
| `APPLE_IAP_ISSUER_ID` | uuid | `""` | Issuer ID de l'App Store Connect |
| `APPLE_IAP_BUNDLE_ID` | string | `com.esportnews-app.mobile` | Bundle ID de l'app iOS |

### Google IAP
| Variable | Type | Défaut | Rôle |
|----------|------|--------|------|
| `GOOGLE_IAP_KEY_PATH` | path | `""` | Chemin vers le JSON du service account Google |
| `GOOGLE_IAP_KEY_CONTENT` | json | `""` | JSON du compte de service **sur une ligne** (prioritaire sur le chemin). **Obligatoire sur Railway** : l'image n'embarque aucun fichier, `GOOGLE_IAP_KEY_PATH` n'y marche pas. Le compte de service doit être invité dans la Play Console avec les droits commandes/abonnements |
| `GOOGLE_IAP_PACKAGE` | string | `com.esportnewsapp.mobile` | Package name Android |
| `GOOGLE_WEBHOOK_TOKEN` | string | `""` | Secret partagé pour authentifier les notifications RTDN via Pub/Sub push |

### Cloudflare R2
| Variable | Type | Défaut | Rôle |
|----------|------|--------|------|
| `CLOUDFLARE_ACCOUNT_ID` | string | `""` | ID du compte Cloudflare |
| `CLOUDFLARE_R2_ACCESS_KEY_ID` | string | `""` | Access key R2 |
| `CLOUDFLARE_R2_SECRET_ACCESS_KEY` | string | `""` | Secret access key R2 |
| `CLOUDFLARE_R2_BUCKET_NAME` | string | `esportnews-bucket` | Nom du bucket |
| `CLOUDFLARE_R2_ENDPOINT` | url | `""` | Endpoint S3 du bucket (`https://<accountid>.r2.cloudflarestorage.com`) |
| `CLOUDFLARE_R2_PUBLIC_URL` | url | `""` | URL publique CDN du bucket (`https://pub-...r2.dev`) |
| `MAX_UPLOAD_SIZE` | int64 | `524288000` (500 MB) | Limite taille fichier upload |
| `UPLOAD_TIMEOUT` | int (s) | `600` (10 min) | Timeout requêtes upload |

### Frontend (Next.js — `.env.local`)
| Variable | Type | Rôle |
|----------|------|------|
| `NEXT_PUBLIC_API_URL` | url | Base URL backend (ex: `https://api.esportnews.fr` ou `http://localhost:4000`) |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | string | Clé publique Stripe pour Checkout |
| `NEXT_PUBLIC_IMAGE_HOST` | host | Domaine propre devant le bucket R2 (ex. `images.esportnews.fr`). Quand il est défini, `publicImageUrl()`/`rewriteImageHosts()` (`lib/imageUtils.ts`) réécrivent à la volée l'hôte `pub-…r2.dev` des URLs stockées en base (couvertures + images inline) ; `next.config.ts` l'ajoute aux `remotePatterns`. Vide = aucune réécriture. Côté backend, `CLOUDFLARE_R2_PUBLIC_URL` doit pointer sur le même domaine pour que les nouveaux uploads le portent nativement |

---

## 5) Backend Go — Services

Tous les services vivent dans `backend-go/internal/services/`. Convention : un service par responsabilité métier, injection de dépendances par constructeur, état partagé protégé par mutex/sync.

### 5.1 `LiquipediaService` — Client HTTP central
**Fichier** : `liquipedia_service.go`

Responsabilité unique : **toutes** les communications HTTP avec Liquipedia passent par ce service. Personne d'autre n'instancie un `http.Client` vers `api.liquipedia.net`.

Fonctionnalités principales :
* **Client HTTP** : timeout 30 s, User-Agent obligatoire, header `Authorization: Apikey <key>`, IPv4 forcé sur `api.liquipedia.net` (Railway/Docker n'ont pas d'IPv6 → sinon Happy Eyeballs ajoute 3 s par requête ; désactivable via `LIQUIPEDIA_DISABLE_IPV4`).
* **Concurrence sortante** : 1 seul appel HTTP en vol à la fois (sémaphore global) + espacement optionnel `LIQUIPEDIA_MIN_REQUEST_INTERVAL_MS` — l'API a un burst limit et une limite par IP en plus du quota horaire.
  * **Capacité réelle = 40 appels/min pour TOUT le backend** (1 en vol × 1,5 s), poller + scheduler + pages à la demande des 10 wikis confondus. C'est le goulot structurel : quand la demande dépasse ce plafond, les pages détail attendent dans la file (diagnostic 2026-10-26 : 52-66 s par tournoi, 503 par vagues). Ne jamais chercher la marge en augmentant ce débit (ban IP à 300 ms), uniquement en réduisant la demande.
  * **Deux voies** : les appels de fond (poller, hydratation du scheduler) passent par `BackgroundLane(ctx)` et **cèdent le slot** aux appels qui servent une page : ils sondent le slot (50 ms) au lieu de s'y mettre en file, pendant `backgroundYield` (5 s), puis se mettent en file comme les autres pour ne pas être affamés par un crawl soutenu. Via singleflight, un appel de page qui rejoint un fetch déjà lancé par le fond (même clé, ex. `liq:tournament:matches:*` partagée avec l'hydratation) hérite de cette attente, bornée aux 5 s.
  * **Alerte budget** : `RecordRequest` renvoie `true` la première fois que l'heure atteint 80 % du quota d'un wiki → log `[BUDGET] ⚠️ 80% of the hourly budget used` (une fois par wiki et par heure). Rainbow Six a atteint 727/1000 le 2026-10-27 sous crawl.
* **Cap de taille réponse** : 20 MB ; un dépassement n'est JAMAIS caché (fallback stale) pour éviter de servir du JSON tronqué.
* **Sélection de champs** : les requêtes match/tournament passent `query=<json tags des structs>` (`LiqMatchQueryFields`/`LiqTournamentQueryFields`) — divise la taille des payloads par 3-10×.
* **`RequestBudget` par wiki** : compteur in-memory + persistance Redis (`liq:budget:<wiki>:<YYYYMMDDHH>`). Reset à chaque heure pleine. **Survit aux redémarrages** dans l'heure courante.
* **Backoff sur 429** : 5 min → 10 → 20, capé à 30 min. Reset automatique à l'heure suivante. N'épuise PAS le budget horaire (seul le timer de backoff bloque, puis expire).
* **Stale-while-revalidate** : à chaque écriture fraîche, une copie est stockée avec le suffixe `:stale` (TTL 6 h). En cas d'erreur ou budget épuisé, on retourne le stale plutôt qu'une erreur.
* **Singleflight** : N requêtes concurrentes pour la même clé cache → 1 seul appel API (`golang.org/x/sync/singleflight`, `DoChan`). Le fetch partagé tourne sur un contexte détaché (`sharedFetchTimeout` 35 s) — l'annulation du premier caller ne fait pas échouer les autres et le résultat atterrit en cache pour la tentative suivante. **Chaque caller n'attend que ce que son propre contexte autorise** (`select` sur `ctx.Done()`) : le timeout d'un handler est réel. Avant (`Do` bloquant), un handler à 10 s pouvait bloquer 35 s par appel. Corollaire : le détail tournoi (3-4 appels séquentiels) a un timeout de 20 s, les autres handlers 10-15 s. **Contrat d'échec** : `GET /api/matches/:id` et `GET /api/tournaments/:id` rendent **503** (jamais 404) dès que l'entité ou, pour un tournoi, sa liste de matchs n'a pas pu être récupérée (429, budget, réseau, deadline, stale absent), avec ou sans `?wiki=` ; jamais de 200 partiel mis en cache public. Les rosters d'un tournoi restent best-effort (vides si leur fetch échoue). Les pages SSR game-first (match, tournoi, équipe, joueur) rendent alors le composant client au visiteur, qui refait l'appel (souvent sur cache chaud), et **répondent en 5xx aux moteurs de recherche** (`lib/crawlerFailure.ts`, liste explicite `isSearchEngineCrawler` de `lib/crawlers.ts` : Googlebot, Google-InspectionTool, GoogleOther, Bingbot…) : Google garde ce qu'il a indexé et ralentit, là où un 200 remplacerait la page par une coquille vide et un `noindex` la désindexerait. Les aperçus de liens (facebookexternalhit, Twitterbot, WhatsApp…) gardent un 200 : pas `isBot` de `next/server`, qui les inclut. Next rejoue le rendu après une erreur ou une redirection, `generateMetadata` compris : 2 appels backend par échec, non réductible côté page. Leurs métadonnées posent quand même le canonical de l'URL demandée et un titre lu dans le segment (`matchTitleFromSegment`, `tournamentTitleFromSegment`), jamais de nom deviné sur un ID nu. La route legacy `/match/[id]` lève une erreur (5xx, pas 404) ; le mobile affiche une erreur sans retenter. `GET /api/teams/by-template` et `/api/teams/:id/detail` suivent le même contrat depuis le 2026-11-02 : 404 si Liquipedia a répondu vide (`ErrTeamNotFound`), wiki inconnu ou pageid hors plage, 503 sinon, y compris si le roster n'a pas pu être lu (pas de 200 partiel, le SSR le garderait 30 min). Un scan de plusieurs wikis (`/teams/:id/detail`, match et tournoi sans `?wiki=`) s'arrête au premier échec. `/api/teams/:id` (sans `/detail`) rend encore 404 sur toute erreur : aucune page SSR ne s'en sert.
  * **Listes du poller périmées** : le poller rafraîchit moins souvent que le TTL de ses clés (écarts mesurés le 2026-11-01 : running 13-41 min pour 13 de TTL, upcoming 29-80 pour 28, past 25-163 pour 55). `findMatchInCache` lit donc aussi, **seulement si la clé fraîche manque**, la copie `:stale` de `past` et celle d'`upcoming` pour un match à plus de 6 h (une marge : plus près, un match avancé serait servi `not_started`, et un match avancé de plus de 6 h le serait quand même ; 95 % des matchs à venir restent couverts) ; le détail tournoi celle de `finished`. Jamais celle de `running` : un score vieux de plusieurs heures vaut moins qu'un appel.
  * **Détail tournoi servi d'abord depuis sa copie** (2026-12-18) : les clés en `TTLTournamentDetail` (fiche, matchs, rosters d'un tournoi) rendent leur copie `:stale` tout de suite quand la clé fraîche a expiré et se rafraîchissent en arrière-plan (`refreshBehind`, voie de fond, singleflight partagé). Copie gardée 24 h (`TTLTournamentStale`). Avant : 5 à 20 s d'attente puis 503, et l'app affichait « Tournoi introuvable ». Reste lent : un tournoi que personne n'a ouvert depuis 24 h.
  * **Réponses inutilisables** : `MakeRequest` ne stocke pas un 200 qui n'est pas une réponse (HTML Cloudflare, `result` absent, `result` vide avec `error`, équipe aux lignes toutes illisibles) : il retombe sur le stale, sans écraser la copie saine.
  * **Copies des équipes et joueurs** : les clés en `TTLTeam` (fiche d'équipe, roster, joueur) gardent leur copie `:stale` 48 h (`TTLEntityStale`), car leur clé fraîche dure déjà 6 h, et **jamais une réponse vide** : gardée 48 h, elle ferait un 404 pendant une panne. La recherche d'équipes et les rosters de tournoi, plus courts, gardent 6 h et le comportement habituel. Une fiche supprimée finit en 404 dès que Liquipedia répond ; pendant une panne de moins de 48 h, elle reste servie.
* **Méthode publique principale** : `MakeRequest(ctx, wiki, endpoint, params, cacheKey, ttl)` — fait tout le cycle (cache hit / singleflight / budget / HTTP / cache write).
* **Helpers métier** : `SearchTeams`, `GetTeamByPageID`, `GetTeamByTemplate`, `GetTeamsByPageIDs`, `GetTeamDetailByPageID`, `FetchBatchSquadPlayers`, `FetchTeamMatches`, `FetchTeamPlacements`, `MapAcronymToWiki`, `GetBudgetStatus`, `ParseResponse`.

Constructeur : `NewLiquipediaService(apiKey, budgetPerWiki, redisCache, logger)`. `budgetPerWiki <= 0` retombe sur `defaultBudgetLimitPerWiki = 1000`.

### 5.2 `LiquipediaPoller` — Background sync
**Fichier** : `liquipedia_poller.go`

Lance, au boot, une goroutine par wiki (10 wikis = 10 goroutines) + 1 goroutine `consumeDirtyFlags`.

Chaque goroutine de wiki :
1. **Phase 1 — Warmup** : attend son slot (`wikiIdx × WarmupStaggerInterval = 20s`, donc 0/20/40/60... secondes), puis fait 6 appels (1 par type) espacés de `WarmupIntraDelay = 2s`. Total : ~12 s pour warmup d'un wiki.
2. **Phase 2 — Polling régulier** : 6 tickers, un par type :

| Type | Intervalle | TTL associée | req/h |
|------|------------|--------------|-------|
| `matches_running` | 8 min | 13 min | 7.5 |
| `matches_upcoming` | 20 min | 28 min | 3 |
| `matches_past` (8 derniers jours) | 45 min | 55 min | 1.3 |
| `tournaments_running` | 20 min | 45 min | 3 |
| `tournaments_upcoming` | 30 min | 45 min | 2 |
| `tournaments_finished` (30 derniers jours) | 90 min | 100 min | 0.7 |
| **Total background** | | | **~17.5 req/wiki/h** |

> **Note** : Ces intervalles ont été calibrés pour un quota de 60 req/wiki/h. Avec le quota actuel de **1000 req/wiki/h**, il reste **~982 req/h libres** par wiki pour les requêtes on-demand (détails de match, recherche d'équipes, etc.). Les intervalles n'ont volontairement pas été serrés pour rester conservateur pendant la phase de stabilisation.

**Mode dirty-flags** : si `LIQUIPEDIA_WEBHOOKS_ENABLED=true`, les tickers se déclenchent toujours mais ne refresh que si `safetyMultiplier × intervalle` s'est écoulé (filet de sécurité). Les vrais refresh sont déclenchés par `consumeDirtyFlags` (toutes les 2 min) en lisant les `DirtyFlag` du `DirtyTracker`.

### 5.3 `LiquipediaReader` — Lecture cache pour callers internes
**Fichier** : `liquipedia_reader.go` (créé dans cette session)

Méthodes haut niveau attachées à `*LiquipediaService` pour les callers internes (scheduler notamment) :

* `MatchesByStatus(ctx, gameAcronym, status)` — Lit le cache du poller (running/upcoming/past). **Cache-only**, ne fait JAMAIS d'appel Liquipedia. Retourne `[]NormalizedMatch` ou `ErrUnknownGame`.
* `TournamentMatches(ctx, gameAcronym, tournamentID)` — Lookup en 2 étapes (pageid → pagename → matchs) via `MakeRequest` (cache-aside + budget + singleflight + stale).

Pourquoi un module séparé : découple le `NotificationScheduler` du layout cache Redis. Si demain les clés `liq:*` changent, seuls `liquipedia_reader.go` et le poller sont touchés.

### 5.4 `DirtyTracker` — Webhook → poller bus
**Fichier** : `liquipedia_poller.go` (struct `DirtyTracker`)

Map thread-safe `wiki → *DirtyFlag` avec champs booléens (`MatchesRunning`, `MatchesUpcoming`, `MatchesPast`, `Tournaments`, `Teams`).

* `MarkDirty(event)` : appelé depuis `WebhookHandler` quand un webhook arrive. Convertit l'event Liquipedia en flags (namespace -10 = teams, namespace 0 = tout sauf teams).
* `GetAndResetDirty()` : appelé par `consumeDirtyFlags` du poller toutes les 2 min. Atomique (lock + swap).
* **Debounce** : N webhooks pour le même wiki dans l'intervalle = 1 seul refresh batch.

### 5.5 `NotificationScheduler` — Push notifications Expo
**Fichier** : `notification_scheduler.go`

Goroutine background avec 3 tickers :
| Ticker | Fréquence | Job |
|--------|-----------|-----|
| `mainTicker` | 60 s | `processMatchNotifications` — pour chaque `match_subscription` non encore notifié, vérifie si le match est passé en running dans Redis → envoie push "Match en direct" via Expo → marque `notified_start=true`. Détecte aussi les reschedules (changement de `begin_at`). |
| `cleanupTicker` | 30 min | Passe en `finished` les abonnements terminés (`finishEndedSubscriptions`), puis supprime ceux finis depuis +7 jours. |
| `hydrationTicker` | 10 min | Pour chaque `tournament_subscription` actif, lit les matchs du tournoi via `LiquipediaReader.TournamentMatches`, crée les `match_subscription` manquantes. Déduplique les fetches par tournoi. |

Activable via `NOTIFICATION_SCHEDULER_ENABLED` (cf. section 4).

### 5.6 `ExpoPushService` — Dispatch Expo
**Fichier** : `expo_push.go`

Wrapper autour de l'API Expo Push (`https://exp.host/--/api/v2/push/send`). Méthode `SendBatch(ctx, messages)` retourne la liste des tokens invalides (à désactiver dans `push_token`).

### 5.7 Autres services (référence rapide)

| Service | Rôle | DB | Cache |
|---------|------|----|----|
| `AuthService` | Signup, login, JWT, refresh tokens, change password, delete account | GORM `users` | `auth:jwt:*`, `auth:refresh:*` |
| `GameService` | Liste statique des 10 jeux | GORM `games` | `cache:games` (écrit par le handler, pas le service) |
| `ArticleService` | CRUD articles, recherche full-text, similaires | GORM `articles` | `cache:articles:*` |
| `AdService` | CRUD bannières publicitaires | GORM `ads` | `cache:ads` |
| `StorageService` | Upload R2 (S3-compatible) | – | – |
| `StripeService` | Checkout, webhooks, portail customer, abonnements | GORM `users` (`stripe_*`) | – |
| `EmailService` | Envoi Resend | – | – |
| `IAPService` | Validation receipts Apple/Google, sync subscription_status | GORM `users` (`iap_*`) | – |
| `IAPValidationScheduler` | Re-validation quotidienne des receipts IAP | GORM `users` | – |
| `AnalyticsService` | Page views, stats visiteurs, exports | GORM `page_views` | – |
| `TeamService` | Wrapper autour de `LiquipediaService.SearchTeams` + favoris GORM | GORM `users` (`favorite_teams`) | `liq:team:*`, `liq:teams:search:*` |
| `MatchService` | (Legacy — wrapper minimal autour de `LiquipediaService`) | – | `liq:matches:*` |
| `TournamentService` | (Legacy — wrapper minimal autour de `LiquipediaService`) | – | `liq:tournaments:*` |

---

## 6) Backend Go — Handlers & routes HTTP

Tous les handlers sont enregistrés dans `cmd/server/main.go` sous le préfixe `/api`. Corps de requête limités à 1 Mo (`middleware/bodylimit.go`, 413), sauf `/api/auth/avatar/upload` (11 Mo, ouvert à tout compte gratuit) et `/api/admin/*` (sans limite, `RequireAdmin` refuse avant toute lecture du corps). Back-office (§23) : `/api/bo/upload/*` sans limite (la session d'équipe est vérifiée avant la lecture du formulaire), `/api/bo/articles*` 8 Mo. Les routes admin sont sous le sous-groupe `apiGroup.Group("")` avec middleware `RequireAdmin(authService)`, qui **lit le rôle en base à chaque requête** (`VerifyAdminToken`) : le claim `admin` du token n'est jamais consulté, une rétrogradation s'applique tout de suite (403) et une promotion sans reconnexion. Base injoignable = 503.

### Public — Health & utilitaires
| Méthode | Route | Handler | Description |
|---------|-------|---------|-------------|
| `GET` | `/health` | inline | Health check `{ "status": "ok" }` |
| `OPTIONS` | `/api/*` | inline | Preflight CORS |
| `GET` | `/api/proxy/image` | `image_proxy.go` | Proxy image (Liquipedia → assets, contournement CORS frontend). Seul `/commons/images/` passe, sans segment `.`/`..` même encodé, sans query sauf `?w=<wiki connu>`, sans échappement inutile ni hôte en majuscules : sinon un même fichier aurait de nombreuses clés de cache, donc de nombreux appels sortants sur l'IP du proxy, cause des bans. Redirections limitées à ces mêmes URL. Un 404 ou 410 est retenu 1 h, pas un 5xx ni un 403 : ils ne disent rien du fichier. Au-delà de 60 échecs par minute, plus aucun appel pendant 60 s, log `[IMAGE]`. Cache mémoire borné à 64 Mo. `POST /api/proxy/prewarm` : 400 URL max, 16 en cours pour tout le serveur |

### Auth (`auth.go`)
| Méthode | Route | Auth | Description |
|---------|-------|------|-------------|
| `POST` | `/api/auth/signup` | – | Création de compte (email + password) |
| `POST` | `/api/auth/login` | – | Login → JWT |
| `GET` | `/api/auth/me` | JWT | Profil de l'utilisateur courant |
| `POST` | `/api/auth/me` | JWT | Mise à jour du profil |
| `POST` | `/api/auth/avatar` | JWT | Upload avatar (URL) — web |
| `POST` | `/api/auth/avatar/upload` | JWT | Upload avatar (fichier multipart) — mobile |
| `DELETE` | `/api/auth/avatar` | JWT | Supprimer l'avatar |
| `POST` | `/api/auth/change-password` | JWT | Changer le mot de passe : met fin à **toutes** les sessions, celle de l'appelant comprise, et renvoie `{message, access_token, refresh_token, user}`. Le client doit garder cette paire (l'app la garde depuis `1238122c` ; les builds d'avant l'ignorent et repassent par la connexion). Le formulaire du site n'appelle pas cette route. Redis injoignable = 503, mot de passe inchangé |
| `POST` | `/api/auth/logout` | JWT | Logout (révoque le refresh token) |
| `POST` | `/api/auth/refresh` | – | Renouvelle le JWT |
| `DELETE` | `/api/auth/account` | JWT | Suppression définitive du compte |

### Games (`games.go`)
| Méthode | Route | Description |
|---------|-------|-------------|
| `GET` | `/api/games` | Liste des 10 jeux supportés |
| `GET` | `/api/games/:id` | Jeu par ID |
| `GET` | `/api/games/acronym/:acronym` | Jeu par acronyme |

### Articles (`articles.go`)
| Méthode | Route | Auth | Description |
|---------|-------|------|-------------|
| `GET` | `/api/articles` | – | Liste paginée (`category`, `excludeNews`, `limit`, `offset`, `author=<nom>,<alias>,…` — comparaison casse/espaces insensible, accents conservés, `game_id=<games.id>` — mal formé (`abc`, `0`, négatif) = 400, id inconnu = 200 avec liste vide, valeur vide = pas de filtre, header `X-Total-Count`) |
| `GET` | `/api/articles/search` | – | Full-text search |
| `GET` | `/api/count-articles` | – | Compte total (pour pagination), mêmes filtres que `/api/articles`, `game_id` compris |
| `GET` | `/api/articles/:slug` | – | Article par slug |
| `GET` | `/api/articles/:slug/similar` | – | Articles similaires (tags) |
| `POST` | `/api/articles/:slug/view` | – | Incrémente le compteur de vues |
| `POST` | `/api/admin/articles` | Admin | Créer un article |
| `GET` | `/api/admin/articles` | Admin | Liste admin (incluant brouillons) |
| `GET` | `/api/admin/articles/:id` | Admin | Détail admin |
| `PUT` | `/api/admin/articles/:id` | Admin | Modifier |
| `DELETE` | `/api/admin/articles/:id` | Admin | Supprimer |
| `POST` | `/api/admin/articles/upload-cover` | Admin | Upload featured image vers R2 |
| `POST` | `/api/admin/articles/upload-content` | Admin | Upload image dans le contenu vers R2 |

### Ads (`ads.go`)
| Méthode | Route | Auth | Description |
|---------|-------|------|-------------|
| `GET` | `/api/ads` | – | Liste des bannières actives (cache Redis 1h) |
| `POST` | `/api/admin/ads` | Admin | Créer (max 3 positions) |
| `GET` | `/api/admin/ads` | Admin | Liste admin |
| `GET` | `/api/admin/ads/:id` | Admin | Détail |
| `PUT` | `/api/admin/ads/:id` | Admin | Modifier |
| `DELETE` | `/api/admin/ads/:id` | Admin | Supprimer |
| `POST` | `/api/admin/ads/upload` | Admin | Upload image vers R2 |

### Matches (`matches.go`)
| Méthode | Route | Description | Source |
|---------|-------|-------------|--------|
| `GET` | `/api/live` | Alias de `/matches/running` (compat historique) | Cache Redis |
| `GET` | `/api/matches/running` | Matchs en direct | Cache Redis |
| `GET` | `/api/matches/upcoming` | Matchs à venir | Cache Redis |
| `GET` | `/api/matches/past` | Matchs récents (7 derniers jours) | Cache Redis |
| `POST` | `/api/matches/by-date` | Matchs d'une date précise (body form-encoded : `date=YYYY-MM-DD&game=acronyme`) | Cache-aside (Liquipedia on-demand) |
| `GET` | `/api/matches/:id` | Détail d'un match | Cache-aside |

Query params communs : `game=valorant` (acronyme), `limit`, `offset`, `sort=date|-date`.

### Tournaments (`tournaments.go`)
| Méthode | Route | Description |
|---------|-------|-------------|
| `GET` | `/api/tournaments` | Tournois en cours (par défaut) |
| `GET` | `/api/tournaments/all` | Tous les tournois en cours, sans filtre tier |
| `GET` | `/api/tournaments/upcoming` | Tournois à venir |
| `GET` | `/api/tournaments/finished` | Tournois terminés (30 derniers jours) |
| `GET` | `/api/tournaments/filtered` | Avec filtres `game`, `status`, `filter[tier]` |
| `GET` | `/api/tournaments/:id` | Détail tournoi |
| `POST` | `/api/tournaments/by-date` | Tournois d'une date (form-encoded) |

### Teams (`teams.go`)
| Méthode | Route | Auth | Description |
|---------|-------|------|-------------|
| `GET` | `/api/teams/search?q=` | – | Recherche d'équipes (parallèle sur 10 wikis) |
| `GET` | `/api/teams/by-template?wiki=&template=[&name=][&detail=1]` | – | Équipe par shortname, 404 seulement si Liquipedia répond vide, 503 sinon. Avec `name` : un seul appel `[[template::…]] OR [[name::…]]`, aucun si le template est déjà connu |
| `GET` | `/api/teams/:id` | – | Équipe par pageid |
| `GET` | `/api/teams/:id/detail` | – | Détails enrichis (roster, achievements) |
| `GET` | `/api/teams/:id/matches?type=recent\|upcoming` | – | Matchs récents/à venir de l'équipe |
| `GET` | `/api/teams/:id/placements` | – | Placements en tournoi |
| `GET` | `/api/players/:pagename?wiki=` | – | Profil joueur + transferts (`players.go` — wiki requis, 404 réel / 503 transitoire, fallback casse 1ʳᵉ lettre) |
| `GET` | `/api/users/favorite-teams` | JWT | Équipes favorites (enrichies depuis Liquipedia) |
| `GET` | `/api/users/favorite-teams/ids` | JWT | Juste les IDs (rapide) |
| `POST` | `/api/users/favorite-teams/:teamId` | JWT | Ajouter aux favoris |
| `DELETE` | `/api/users/favorite-teams/:teamId` | JWT | Retirer des favoris |

### Notifications (`notifications.go`)
| Méthode | Route | Auth | Description |
|---------|-------|------|-------------|
| `GET` | `/api/notifications/preferences` | JWT | Préférences (push, articles, news, matchs) |
| `PATCH` | `/api/notifications/preferences` | JWT | Mise à jour groupée |
| `POST` | `/api/notifications/:type/toggle` | JWT | Toggle individuel par type |

### Subscriptions matchs/tournois (`subscription_match_handler.go`)
| Méthode | Route | Auth | Description |
|---------|-------|------|-------------|
| `POST` | `/api/push-tokens` | JWT | Enregistre un token Expo (`ExponentPushToken[xxx]`) |
| `DELETE` | `/api/push-tokens` | JWT | Désinscrit un token |
| `GET` | `/api/subscriptions/matches` | JWT | Liste des abonnements matchs |
| `GET` | `/api/subscriptions/matches/ids` | JWT | Juste les match_id (app publiée : ce sont des pageids, le cœur couvre toute la page) |
| `GET` | `/api/subscriptions/matches/match2ids` | JWT | Juste les match2id (builds récents) |
| `POST` | `/api/subscriptions/matches/:matchId` | JWT | S'abonner à un match : `:matchId` = pageid, le match est désigné par `match2id` dans le body |
| `DELETE` | `/api/subscriptions/matches/:matchId` | JWT | Se désabonner : un `match2id` retire ce match, un nombre (app publiée) retire toute la page |
| `GET` | `/api/subscriptions/tournaments` | JWT | Liste des abonnements tournois |
| `GET` | `/api/subscriptions/tournaments/ids` | JWT | Juste les tournament_id |
| `POST` | `/api/subscriptions/tournaments/:tournamentId` | JWT | S'abonner à un tournoi |
| `DELETE` | `/api/subscriptions/tournaments/:tournamentId` | JWT | Se désabonner |

### Stripe (`subscription_handler.go`, `stripe_webhook_handler.go`)
| Méthode | Route | Auth | Description |
|---------|-------|------|-------------|
| `POST` | `/api/subscriptions/checkout` | JWT | Crée une session Stripe Checkout |
| `GET` | `/api/subscriptions/status` | JWT | Statut de l'abonnement |
| `GET` | `/api/subscriptions/portal` | JWT | URL Stripe Customer Portal |
| `POST` | `/api/webhooks/stripe` | Signature | Webhook Stripe (events checkout/subscription) |

### IAP mobile (`iap_handler.go`, `apple_webhook_handler.go`, `google_webhook_handler.go`)
| Méthode | Route | Auth | Description |
|---------|-------|------|-------------|
| `POST` | `/api/subscriptions/iap/validate` | JWT | Validation receipt App Store / Play Store |
| `POST` | `/api/webhooks/apple` | JWS | App Store Server Notifications V2 |
| `POST` | `/api/webhooks/google` | Token | Google Play Real-Time Developer Notifications (via Pub/Sub) |

### Analytics (`analytics.go`)
| Méthode | Route | Auth | Description |
|---------|-------|------|-------------|
| `POST` | `/api/analytics/track` | – | Tracking page view : `visitor_id` en UUID, `user_id` du corps ignoré, query et fragment retirés de `path` et `referer` (ils peuvent contenir un mot de passe ou un jeton de reset), longueurs bornées. Le tracker web n'envoie plus que le `pathname` |
| `GET` | `/api/analytics/visitors` | Admin | Stats visiteurs |
| `GET` | `/api/analytics/registrations` | Admin | Inscriptions par jour |
| `GET` | `/api/analytics/summary` | Admin | Résumé global |
| `GET` | `/api/analytics/export` | Admin | Export CSV |
| `GET` | `/api/analytics/age-distribution` | Admin | Distribution par âge |

### Webhooks Liquipedia (`webhooks.go`)
| Méthode | Route | Auth | Description |
|---------|-------|------|-------------|
| `POST` | `/api/webhooks/liquipedia` | `X-Webhook-Secret` ou `?secret=` | LiquipediaDB → DirtyTracker → poller refresh |

### Admin monitoring (inline dans `main.go`)
| Méthode | Route | Auth | Description |
|---------|-------|------|-------------|
| `GET` | `/api/admin/api-budget` | Admin | Budget Liquipedia par wiki + total — `{ budgets: {...}, total_used, total_limit }` |

---

## 7) Backend Go — Models

### Modèles GORM (persistance PostgreSQL)

#### `User` — `users`
Source de vérité utilisateur. Tous les handlers passent par GORM ici.

Champs clés : `id`, `email` (unique), `password` (jamais exposé), `avatar`, `admin`, `age`, `favorite_teams` (`int[]`), `notifi_push`, `notif_articles`, `notif_news`, `notif_matchs`, `premium`, `stripe_customer_id`, `stripe_subscription_id`, `subscription_status`, `iap_platform`, `iap_product_id`, `iap_transaction_id`, `iap_original_transaction_id`, `iap_expires_at`.

> **Note** : Il existait historiquement une seconde table `public.users` accédée via pgxpool. **Cette voie est dépréciée** — tous les handlers actuels (`NotificationHandler`, `TeamHandler`, `AuthHandler`) utilisent GORM sur `public.users`.

#### `Article` — `articles`
Champs : `id`, `slug` (unique), `tags` (`text[]`), `title`, `views`, `author`, `content` (markdown ?), `article_content` (HTML brut moderne), `category`, `subtitle`, `description`, `content_black`/`content_white` (variants thème), `featuredImage`, `videoUrl`, `videoType`, `credit`, `seo_title` (NULL = titre éditorial), `game_id` (FK nullable vers `games.id`, `ON DELETE SET NULL`, NULL = aucun jeu).

> `game_id` : choisi dans l'admin (dropdown « Jeu », option « Aucun jeu ») à la création et à la modification. En `PUT`, la valeur `0` détache le jeu (stockée NULL) : un pointeur Go ne distingue pas un JSON `null` d'un champ absent. Un id inconnu de la table `games` rend **400**. Exposé tel quel (`game_id`) dans toutes les réponses articles, sans objet `game` imbriqué : la liste des jeux est statique et déjà en cache côté front (`GameContext`). La page `/news` filtre dessus via `GameSelector` sur desktop et `MobileGameSelector` sur mobile (sélection partagée et persistée de `GameContext`) : un article à `game_id` NULL n'apparaît que sans jeu sélectionné, et une sélection absente de `games` est ignorée par la page. Sans sélection enregistrée, `/news` n'attend pas `/api/games` ; une sélection enregistrée attend sa validation par cette liste. La recherche ⌘K reste sur toutes les actus.

#### `Ad` — `ads`
Champs : `id`, `title`, `position` (1-3), `type` (`image`|`video`), `url` (R2), `redirect_link`.

#### `MatchSubscription` — `match_subscription`
Champs : `id`, `user_id`, `match_id` (ID Liquipedia volatile), `game_acronym`, `match_name`, `tournament_name`, `begin_at`, `status` (`upcoming`|`running`|`finished`|`canceled`), `notified_start`, `notified_schedule`, `from_tournament` (nullable : non-null si auto-créé via `tournament_subscription`).
Contrainte unique : `(user_id, match2_id)`, index partiel `idx_user_match2` (`match2_id` non vide), posé au boot par `database.EnsureMatchSubscriptionIdentity`.

> **Ne jamais identifier un match par `match_id`** : c'est le pageid de la page du tournoi, partagé par tous ses matchs (47 matchs pour 11 ids sur Valorant, mesuré le 2026-11-01). Avec l'ancien index `(user_id, match_id)`, un abonné n'avait qu'une ligne par page : une seule alerte pour tout un tournoi, un seul match pris en compte quand il en likait deux. La colonne reste pour le payload push et l'app publiée. **Retour arrière** : un binaire d'avant ce correctif recrée l'ancien index au boot et plante dès que deux lignes partagent un pageid.

#### `TournamentSubscription` — `tournament_subscription`
Champs : `id`, `user_id`, `tournament_id` (ID Liquipedia volatile), `game_acronym`, `tournament_name`, `begin_at`, `end_at`, `status`.
Contrainte unique : `(user_id, tournament_id)`.

#### `PushToken` — `push_token`
Champs : `id`, `user_id`, `token` (unique, format `ExponentPushToken[xxx]`), `platform` (`ios`|`android`), `active`.

### Modèles Liquipedia (parsing API v3)

#### `LiqMatch` (`liquipedia_match.go`)
~37 champs reflétant la réponse brute de Liquipedia (`pageid`, `pagename`, `bestof`, `dateexact`, `finished`, `winner`, `match2opponents`, `match2games`, `stream`, etc.).

`NormalizedMatch` (`liquipedia_match.go` également) : version aplatie compatible avec le frontend (format historiquement compatible avec l'ancien `PandaMatch`).
Helpers : `m.HasTwoNamedOpponents()`, `m.UniqueKey()`, `NormalizeLiqMatch(liqMatch, wiki, statusHint) NormalizedMatch`.

#### `LiqTournament` (`liquipedia_tournament.go`)
~27 champs. `NormalizedTournament` + `NormalizedMatchCompact` (entrées de la liste matchs d'un tournoi).
Helper : `NormalizeLiqTournament(liqTournament, wiki) NormalizedTournament`.

#### `LiqTeam`, `LiqSquadPlayer`, `LiqPlacement` (`team.go`)
Modèles équipes/joueurs/placements. Normalizers :
* `NormalizeLiqTeam(team, wiki, players) NormalizedTeam`
* `NormalizeLiqTeamDetail(team, wiki, players) EnrichedTeamDetail`
* `NormalizeLiqSquadPlayers(players) []NormalizedPlayer`
* `NormalizeLiqPlacement(p) NormalizedPlacement`

#### `LiquipediaResponse`, `LiquipediaWebhookEvent`, `GameWikiMapping`, `WikiToAcronym` (`liquipedia.go`)
Wrappers techniques + mapping acronymes ↔ wikis.

### Convention de nommage frontend
Le frontend conserve les noms `PandaMatch`, `PandaTournament` dans `frontend/app/types/index.ts` — héritage historique, **kept untouched** pour éviter un refactor blast-radius. Ces types sont **compatibles** avec les `Normalized*` du backend.

---

## 8) Cache Redis

Patterns centralisés dans `backend-go/internal/cache/patterns.go`. Toutes les clés sont accédées via les helpers (jamais en raw `fmt.Sprintf`).

### Clés non-Liquipedia (préfixe `cache:` ou autres)

| Clé | TTL | Source | Invalidation |
|-----|-----|--------|--------------|
| `cache:games` | **24h** | `GameHandler.ListGames` | `DELETE /api/admin/games/cache` |
| `cache:games:<id>` | – | (jamais écrit — `GetGameByID` lit `cache:games:0` pour tous les ids et retombe toujours en base) | – |
| `cache:articles:<slug>` | – | `ArticleService.GetBySlug` | CREATE/UPDATE/DELETE article |
| `cache:articles:similar:<slug>` | – | `ArticleService.GetSimilar` | idem |
| `cache:articles:search:<sha1(query)>:<category>:<bool>:<limit>` | – | `ArticleService.Search` | wildcard `cache:articles:search:*` purgé sur CUD |
| `cache:ads` | 1h | `AdService.List` | CUD via `/api/admin/ads/*` |
| `cache:teams:<id>` | – | (cache rapide id-only) | – |
| `cache:user:favorites:<id>` | – | – | – |
| `auth:jwt:<token_id>` | 7j (JWT exp) | `AuthService` : **lue à chaque requête authentifiée**, absente = 401 | Logout (valeur = jti du refresh token associé) |
| `auth:revoked_before:<user_id>` | 90j | `RevokeAllSessions` (ms) : tout token émis avant est refusé | – |
| `auth:refresh:<user_id>:<jti>` | 90j | `AuthService` (une clé par appareil) | Logout de l'appareil / rotation au refresh / `RevokeAllSessions` |
| `auth:refresh:replay:<jti>` | 1h | `AuthService.RefreshSession` | Paire rendue à un token consommé dont la réponse s'est perdue |
| `auth:refresh:<user_id>` | 90j | ancien schéma (avant 2026-10-28) | consommé puis supprimé au premier refresh ; code à retirer après 2027-01-26 |

### Clés Liquipedia (préfixe `liq:`)

| Pattern | Helper | TTL | Source d'écriture |
|---------|--------|-----|-------------------|
| `liq:matches:running:<wiki>` | `LiqMatchesRunningKey` | 13 min | Poller (8 min) ou webhook dirty |
| `liq:matches:upcoming:<wiki>` | `LiqMatchesUpcomingKey` | 28 min | Poller (20 min) ou webhook dirty |
| `liq:matches:past:<wiki>` | `LiqMatchesPastKey` | 55 min | Poller (45 min) ou webhook dirty |
| `liq:matches:date:<wiki>:<YYYY-MM-DD>` | `LiqMatchesByDateKey` | 6h (passé) / 10 min (auj.+futur) | On-demand (cache-aside) |
| `liq:match:<wiki>:<id>` | `LiqMatchKey` | 5 min ou 24h (finished) | On-demand. Le rendu serveur de la page match est en `cache: 'no-store'` : le cache de données de Next servait au premier visiteur une copie sans limite d'âge. Un match en direct répond `Cache-Control: no-store`, sinon le polling à 45 s restait jusqu'à 3 min en retard |
| `liq:tournaments:running:<wiki>` | `LiqTournamentsRunningKey` | 45 min | Poller (20 min) |
| `liq:tournaments:upcoming:<wiki>` | `LiqTournamentsUpcomingKey` | 45 min | Poller (30 min) |
| `liq:tournaments:finished:<wiki>` | `LiqTournamentsFinishedKey` | 100 min | Poller (90 min) |
| `liq:tournaments:date:<wiki>:<date>` | `LiqTournamentsByDateKey` | 10 min | On-demand |
| `liq:tournament:<wiki>:<id>` | `LiqTournamentKey` | 10 min | On-demand (`GET /tournaments/:id`) |
| `liq:tournament:matches:<wiki>:<pagename>` | `LiqTournamentMatchesKey` | 10 min | On-demand (hydration scheduler) |
| `liq:tournament:squads:<wiki>:<pagename>` | `LiqTournamentSquadsKey` | 10 min | On-demand |
| `liq:teams:search:<wiki>:<query>` | `LiqTeamSearchKey` | 30 min | On-demand (`/teams/search`) |
| `liq:team:<wiki>:id:<pageid>` | `LiqTeamPageIDKey` | 6h | On-demand |
| `liq:team:<wiki>:tpl:<template>:name:<nom>` | `LiqTeamLookupKey` | 6h | On-demand. Valeurs échappées : un paramètre forgé ne peut pas poser une réponse sous la clé d'un vrai lien ou d'un pageid. La plupart des opposants n'ont pas de fiche : ce vide est mis en cache aussi. Une équipe trouvée sur son template écrit aussi la clé sans nom, pour qu'aucun `name` ne coûte plus d'appel |
| `liq:team:squad:<wiki>:<pagename>` | `LiqTeamSquadKey` | 6h | On-demand |
| `liq:team:matches:recent:<wiki>:<template>` | `LiqTeamMatchesRecentKey` | 15 min | On-demand |
| `liq:team:matches:upcoming:<wiki>:<template>` | `LiqTeamMatchesUpcomingKey` | 15 min | On-demand |
| `liq:team:placements:<wiki>:<name>` | `LiqTeamPlacementsKey` | 1h | On-demand : toujours 200 lignes, coupées à la limite de l'appelant **après** avoir retiré les lignes sans résultat (tournois à venir, en tête par date) |
| `liq:placement:pages:<wiki>:<sha1 des pageids>` | `LiqPlacementPagesKey` | 24h | On-demand : quelles pages de placement ont un tournoi (par lots de 50, 3 s max, sinon aucun signalement) ; une page sans tournoi rend `tournament_missing` et sa ligne n'est plus un lien |
| `liq:wikihint:<id>` | `LiqWikiHintKey` | 24h | Écrit quand un user consulte un tournoi/match (sert à retrouver le wiki depuis l'ID) |
| `liq:budget:<wiki>:<YYYYMMDDHH>` | `RequestBudget.budgetRedisKey` | 1h + 2min | `RequestBudget.RecordRequest` (best-effort) |
| `<any_above>:stale` | `StaleKey` | 6h, 48h pour les clés en `TTLTeam` (jamais vide) | Copie auto à chaque écriture via `MakeRequest` |

### Coût Redis (facture Upstash, correctifs du 2026-11-12)
Upstash facturait à la commande et au Go lu : ~48 $/mois, moitié commandes, moitié bande passante (350 Go en 12 jours). Trois règles en découlent, à garder même sur un Redis au forfait (elles évitent aussi de relire et transférer des Mo pour rien) :
* **Les listes du poller vivent aussi en mémoire** (`cache/local.go`) : `liq:matches:{running,upcoming,past}:*`, `liq:tournaments:{running,upcoming,finished}:*` et leurs `:stale`. `RedisCache.Set` garde ce qu'il vient d'écrire avec la même échéance, `Get` le rend sans appeler Redis ; une liste relue depuis Redis (après un redémarrage) est gardée pour son TTL restant exact, jamais plus, car le poller ne rafraîchit une liste qu'une fois sa clé expirée. **Valable tant qu'une seule instance du backend fait tourner le poller** : un second écrivain laisserait cette copie en retard jusqu'à son échéance. Toute écriture de ces clés doit passer par `RedisCache` (jamais `GetClient()`).
* **Pas de commande Redis par élément dans une boucle de fond** : le préchauffage d'images retient 24 h les images vues en cache (`ImageWarmer.known`) au lieu d'un `EXISTS` par URL à chaque rafraîchissement.
* **Rien dans Redis qui ne serve qu'à ce processus** : le limiteur de débit (500 req/min/IP, `middleware/ratelimit.go`) compte en mémoire, par minute, plafonné à 100 000 IP par minute parce que l'IP vient de `X-Forwarded-For`. Avec plusieurs instances la limite vaudrait par instance. Le compteur de budget Liquipedia n'est recopié dans Redis que toutes les 30 s par wiki (il ne sert qu'à un redémarrage dans l'heure).
* **Une liste absente n'est redemandée à Redis que toutes les 30 s** (`localMissTTL`) : en mode webhooks le poller laisse une liste expirée plusieurs minutes, et chaque requête reposait la question. L'écriture de la liste lève l'attente aussitôt.

Mesurer : flux `/monitor` de l'API REST Upstash (Bearer = mot de passe de `REDIS_URL`) via `railway run`, agrégé par commande et préfixe de clé. Un échantillon pris juste après un déploiement est dominé par le réchauffage (`EXISTS liq:img:*`).

### Règle d'or
**Aucun handler HTTP ne fait d'appel direct à Liquipedia.** Soit il lit le cache, soit il passe par `LiquipediaService.MakeRequest` (qui gère cache-aside + budget + singleflight + stale).

---

## 9) Base de données PostgreSQL

### Tables persistantes (8)
1. **`users`** — Comptes + préférences notifications + Stripe + IAP
2. **`games`** — Référence des 10 jeux (alimentée via back-office)
3. **`articles`** — Contenu éditorial
4. **`ads`** — Bannières publicitaires (max 3 positions)
5. **`notifications`** — Préférences notifications (legacy ? — coexiste avec colonnes `notif_*` sur `users`)
6. **`match_subscription`** — Abonnements push aux matchs (GORM)
7. **`tournament_subscription`** — Abonnements push aux tournois (GORM)
8. **`push_token`** — Tokens Expo par device (GORM)
9. **`page_views`** — Analytics (IP, UA, referer, timestamp, url)

### Tables supprimées (historique)
* ~~`tournaments`~~ — données en cache Redis (source Liquipedia)
* ~~`matches`~~ — idem
* ~~`games_pandascore`~~ — idem

### Migrations
Fichiers SQL dans `backend-go/migrations/` :
```
00000_init_user.sql              — création du user PostgreSQL
00000_init.sh                    — script d'init (extensions)
00001_initial_schema.sql         — schéma initial
00001a_add_age_to_users.sql
00001b_add_stripe_fields_to_users.sql
00002_users.sql                  — seed users (admin initial)
00003_games.sql                  — seed 10 jeux
00004_ads.sql                    — schéma ads
00005_add_article_content.sql
00006_add_credit_to_articles.sql
00007_import_articles.sql        — seed initial articles (47 articles)
00009_create_page_views.sql
00010_notifications.sql
00011_page_views.sql
00012_add_iap_fields_to_users.sql
00013_articles_search.sql        — index GIN pour full-text search
00014_articles_updated_at.sql    — colonne `updated_at` (dateModified SEO), aussi appliquée au boot par `gorm.go`
00015_articles_seo_title.sql     — colonne `seo_title`, aussi appliquée au boot par `gorm.go`
00016_articles_game_id.sql       — colonne `game_id` (FK `games`) + index, aussi appliquée au boot par `gorm.go`
```

> `articles.updated_at` : backfillée depuis `created_at`, défaut `now()`, mise à jour automatiquement par GORM (`autoUpdateTime`) sur `PUT /api/admin/articles/:id`. Les incréments de vues et le marquage `notified_at` passent par `UpdateColumn` pour **ne pas** la toucher, sinon chaque lecture ou chaque push rajeunirait `dateModified`. Tout futur `Update(...)` sur `models.Article` qui n'est pas une édition éditoriale doit faire pareil.

> Les tables GORM (`match_subscription`, `tournament_subscription`, `push_token`) sont créées par **AutoMigrate** au démarrage du backend, pas par les migrations SQL.

### Seeding des articles
Script Go dédié : `backend-go/cmd/seed/main.go` + `internal/seed/articles.go`.

```bash
docker compose exec -T backend ./seed --data=initial_data/articles_rows.json
```

* Source JSON : `backend-go/initial_data/articles_rows.json` (export Supabase, 47 articles)
* Idempotent : `ON CONFLICT (slug) DO NOTHING`
* Flags : `--dry-run`, `-v` (verbose)

### Politique de rétention
* **Persistantes** (users, articles, ads, …) : pas de suppression auto. Soft-delete si besoin.
* **Volatiles** (matchs, tournois, équipes) : aucune rétention DB, uniquement cache Redis.
* **Cleanup auto** : `NotificationScheduler.cleanupStaleSubscriptions` supprime les subscriptions finished/canceled dont le match (ou la fin du tournoi) date de +7 jours.

---

## 10) Intégration Liquipedia API v3

### Connexion
* **Base URL** : `https://api.liquipedia.net/api/v3`
* **Auth** : header `Authorization: Apikey <LIQUIPEDIA_API_KEY>`
* **User-Agent** : obligatoire — `EsportNews/1.0 (contact@esportnews.fr)`
* **Rate limit** : **1000 requêtes par wiki (jeu) par heure** (depuis juin 2026 ; 60 avant)
* **Format réponse** : `{ "result": [ ...objets... ] }`

### Mapping jeux → wikis
Voir section 1 (tableau des 10 jeux). Source : `models.GameWikiMapping` (acronyme → wiki) et `models.WikiToAcronym` (inverse).

### Endpoints utilisés
* `GET /match?wiki=X&conditions=...` — Liste de matchs (poller + on-demand)
* `GET /tournament?wiki=X&conditions=...` — Liste de tournois
* `GET /team?wiki=X&conditions=...` — Liste/recherche d'équipes
* `GET /squadplayer?wiki=X&conditions=[[pagename::...]]` — Roster d'une équipe (par pagename OR batch)
* `GET /placement?wiki=X&conditions=[[opponentname::...]]` — Placements en tournoi

### Conditions API (langage de query Liquipedia)
Format `[[field::value]]`, combiné avec `AND` et `OR`.

Exemples utilisés :
* Matchs running : `[[finished::0]] AND [[dateexact::1]] AND [[date::<cutoff]] AND [[date::>past_cutoff]]`
* Matchs upcoming : `[[finished::0]] AND [[dateexact::1]] AND [[date::>now]]`
* Matchs past (7j) : `[[finished::1]] AND [[date::>cutoff_7days_ago]]`
* Tournois running : `[[startdate::<tomorrow]] AND [[enddate::>yesterday]] AND [[status::!cancelled]] AND [[status::!postponed]]`
* Tournois à venir : `[[startdate::>today]] AND [[status::!cancelled]] AND [[status::!postponed]]`. Ces deux filtres (`TournamentNotCalledOff`) valent aussi pour `by-date` : les listes contenaient des tournois annulés ou reportés jusqu'au 2026-11-01 (4 annulés et 1 reporté sur 139 à venir en CS), le `[[status::!finished]]` d'avant n'excluant rien. `unconfirmed` reste affiché.
* Tournois finis (31 j) : `[[enddate::<today]] AND [[enddate::>cutoff]] AND [[status::!cancelled]] AND [[status::!postponed]]`. **`[[status::finished]]` ne renvoie jamais rien** : Liquipedia laisse `status` vide sur un tournoi fini et n'y écrit que `cancelled` ou `postponed` (mesuré le 2026-11-01 : 137 tournois CS finis en octobre, 129 vides, 7 `cancelled`, 1 `postponed`). `/api/tournaments/finished` et l'onglet « Terminés » sont restés vides jusqu'à ce correctif. Le `status: finished` de nos réponses est calculé depuis les dates (`ComputeStatus`).
* Détail match : `[[pageid::<id>]]`
* Recherche équipe par template : `[[template::<shortname>]]`
* Matchs d'une équipe : `[[opponent::<teamTemplate>]] AND [[finished::1]]` (recent) ou `AND [[date::>now]]` (upcoming)

### Valeurs venues d'une URL
LPDB n'a pas d'échappement : `]]` ferme la condition, `!`, `<`, `>` en font une comparaison (`[[name::!x]]` a rendu des équipes sans rapport le 2026-11-02, 50 lignes, soit la limite de la requête et non un total), et une condition mal formée répond **HTTP 404** avec un champ `error`, pas un vide. `services.SafeConditionValue` les refuse, même précédés d'espaces (tabulation et espaces Unicode compris), avec `||` et plus de 255 caractères (un vrai pagename en fait 102) : template, match2id, pagename de tournoi ou de joueur refusés valent absence sans appel, `name` est ignoré. Le `OR` entre deux conditions marche sur le vrai `team` (2026-11-02 : équipe normale 1 ligne, renommée 1 ligne, sans fiche 0 ligne, deux fiches 2 lignes dans un ordre qui n'est pas celui de la condition, d'où `pickTeamRow`, qui préfère la ligne du template).

### Quotas et fallback
* Budget par wiki tracké par `RequestBudget` (in-memory + Redis).
* Si budget épuisé : `getStaleOrError` → retourne le cache `:stale` (TTL 6h) ou erreur 503.
* Sur 429 : backoff exponentiel (5/10/20 min, cap 30 min) + reset à l'heure pleine.

### Monitoring
```
GET /api/admin/api-budget   (JWT admin requis)

{
  "budgets": {
    "valorant": { "wiki": "valorant", "used": 17, "limit": 1000, "remaining": 983, "resets_at": "..." },
    "leagueoflegends": { ... },
    ...
  },
  "total_used": 170,
  "total_limit": 10000
}
```

---

## 11) Webhooks Liquipedia

### Vue d'ensemble
LiquipediaDB peut envoyer un POST à notre backend chaque fois qu'une page est éditée/supprimée/déplacée/purgée. Le backend marque la wiki concernée comme "dirty" et le poller fait un refresh ciblé au prochain tick (2 min).

### Configuration côté LiquipediaDB
Dashboard LiquipediaDB → Webhooks → Webhook #49. **Le dashboard ne permet de régler qu'une URL + un commentaire** : aucun header custom, aucune signature dans le payload. Le secret voyage donc **dans l'URL en query param** (`?secret=`) — c'est le seul moyen d'authentifier les livraisons réelles.
* **URL** : `https://app-esportnews-production.up.railway.app/api/webhooks/liquipedia?secret=<LIQUIPEDIA_WEBHOOK_SECRET>` — **la prod reçoit et accepte les livraisons** (vérifié dans les logs le 2026-08-15, source LiquipediaDB `135.125.87.180`). Le secret est le même que celui de la preview. La preview a `LIQUIPEDIA_WEBHOOKS_ENABLED=false` depuis le go-live : c'est la prod, et elle seule, qui consomme les dirty flags.
* **Events** : `edit`, `delete`, `move`, `purge`

### Payload reçu
```json
{
  "page": "Match:Vitality_vs_Heroic",
  "from_page": "...",            // si event=move
  "namespace": 0,                 // 0 = main, -10 = teamtemplates
  "from_namespace": 0,            // si event=move
  "wiki": "counterstrike",
  "event": "edit"
}
```

### Côté backend
1. **Validation** : `crypto/subtle.ConstantTimeCompare` sur le header `X-Webhook-Secret` (tests manuels curl) puis, si absent, sur le query param `secret` (livraisons réelles LiquipediaDB). Si `LIQUIPEDIA_WEBHOOK_SECRET=""`, validation désactivée (dev uniquement).
2. **Parsing** : `models.LiquipediaWebhookEvent`
3. **Mark dirty** : `DirtyTracker.MarkDirty(event)` (thread-safe). Namespace -10 = teams only, sinon = matches + tournaments.
4. **Réponse** : `HTTP 200` (vide, immédiat — le refresh est async).

### Consumer
`LiquipediaPoller.consumeDirtyFlags` toutes les 2 min :
* Lit `dirtyTracker.GetAndResetDirty()` (atomique)
* **Cooldown par wiki+type** (`dirtyRefreshGate`) : un type ne se refetch pas plus souvent que la moitié de son intervalle de polling (running 4 min, upcoming 10 min, past 22.5 min, tournaments 10 min) — borne le coût webhook à ~2× le polling aveugle au lieu de 10×.
* Les events `Main_Page` (purges automatiques des wikis) sont ignorés dès le handler.
* Flag `Teams` (namespace -10) : invalide `liq:teams:search:<wiki>:*` au lieu de refetcher.

### Mode activation
* `LIQUIPEDIA_WEBHOOKS_ENABLED=true` → consumer actif + tickers en mode "safety net" (refresh seulement si `3× intervalle` écoulé).
* `LIQUIPEDIA_WEBHOOKS_ENABLED=false` → polling aveugle aux intervalles fixes (Scenario B).

### Test manuel
```bash
curl -i -X POST https://www.blitchapp.online/api/webhooks/liquipedia \
  -H "Content-Type: application/json" \
  -H "X-Webhook-Secret: <secret>" \
  -d '{"page":"Test","namespace":0,"wiki":"valorant","event":"edit"}'
# Attendu : HTTP 200 (body vide)
```

Logs attendus côté backend :
```
[WEBHOOK] ✅ Received and accepted — marking dirty   wiki=valorant
[DIRTY] Consuming dirty flags — triggering targeted refresh
[REFRESH] Starting   type=matches_running   wiki=valorant
[REFRESH] ✅ Success — data cached
```

---

## 12) Notification Scheduler (push Expo)

### Vue d'ensemble
Background goroutine qui :
1. Détecte les matchs qui passent en live → push "Match en direct"
2. Détecte les reschedules (changement de `begin_at`) → met à jour la subscription
3. Crée automatiquement les `match_subscription` pour les abonnés tournois (hydration)
4. Purge les subscriptions vieilles de +7 jours

### Démarrage
Wired dans `cmd/server/main.go:231-242`. Conditionné par `cfg.NotificationSchedulerEnabled` (`NOTIFICATION_SCHEDULER_ENABLED=true` par défaut).

```go
if cfg.NotificationSchedulerEnabled {
    notifScheduler := services.NewNotificationScheduler(gormDB, liquipediaService, expoPushService, logger)
    go notifScheduler.Start(schedulerCtx)
    logger.Info("Notification scheduler started")
} else {
    logger.Info("Notification scheduler disabled (NOTIFICATION_SCHEDULER_ENABLED=false)")
}
```

**Important** : doit être `false` sur tout autre service branché sur la même base parce que la DB est partagée avec la prod. Sans ça, prod + preview enverraient chacun leur push → notifications dupliquées et race conditions sur `match_subscription.notified_start`.

### Architecture interne
Voir `notification_scheduler.go` :

* `Start(ctx)` lance 3 tickers (60s, 30 min, 10 min)
* `processMatchNotifications` (60s) :
  - Charge max 500 `match_subscription` non encore notifiées (`status IN ('upcoming', 'running') AND notified_start = false`)
  - Groupe par `game_acronym`
  - Pour chaque jeu : `liqService.MatchesByStatus(ctx, gameAcronym, MatchStatusRunning)` → map `match2id → NormalizedMatch`
  - Pour chaque sub : si le match est dans la map running **et a commencé** (le cache running couvre jusqu'à now+6h), envoie push + flag `notified_start=true` + status=`running`
  - Détecte les reschedules : si `match.BeginAt` (RFC3339) ≠ `sub.BeginAt` → update
  - Batch send via `ExpoPushService.SendBatch` → désactive les tokens invalides retournés par Expo
* `cleanupStaleSubscriptions` (30 min) — appelle d'abord `finishEndedSubscriptions`, puis supprime les subs `status IN ('finished', 'canceled') AND COALESCE(begin_at, created_at) < now - 7j`
* `finishEndedSubscriptions` — **seul endroit qui passe un match en `finished`**, sans appel Liquipedia : match présent dans le cache `past`, ou commencé depuis +24 h (horizon de la requête running). Un tournoi est clos par l'hydratation (`end_at` dépassé de 48 h **et** plus aucun match à venir, car `end_at` est une copie prise à l'abonnement), avec un filet ici : `end_at` dépassé de 30 j, ou 90 j sans date de fin. Les abonnements terminés restent listés dans le profil mais sortent de `/ids`, `/match2ids` et de la limite gratuite (5 likes de matchs non terminés, 3 tournois non terminés) ; l'app publiée applique cette limite localement sur ces listes.
* `hydrateTournamentMatches` (10 min) :
  - Charge tous les `tournament_subscription` actifs
  - Pour chaque tournoi unique : `liqService.TournamentMatches(ctx, gameAcronym, tournamentID)` (avec dédup via `matchesByTournament` map)
  - Pour chaque match du tournoi **à venir, à date exacte, avec deux équipes nommées** (`hydratableTournamentMatch`) : crée la `match_subscription` correspondante si elle n'existe pas (avec `from_tournament=tournamentID`). C'est le seul chemin qui crée ces lignes, le `match_ids` envoyé par l'app publiée est ignoré. Elles ne comptent pas dans la limite gratuite de 5 likes.

### Push token lifecycle
* User signup → frontend mobile demande un push token Expo → `POST /api/push-tokens`
* Backend stocke dans `push_token` (unique sur `token`)
* Expo renvoie des tokens invalides dans la réponse `SendBatch` → `deactivateTokens` flips `active=false`

### Préférences notifs
`User.NotifiPush` (push global) + `User.NotifMatches` (matchs spécifiquement). `userWantsMatchNotifs(userID)` retourne true si les deux sont true.

---

## 13) Frontend Next.js

### Structure
```
frontend/
├── app/
│   ├── HomePageClient.tsx        — Page d'accueil (live matches + actus + ads)
│   ├── components/               — Composants partagés (Navbar, AdColumn, LiveMatchCard, ...)
│   ├── lib/                      — Utilitaires (imageUtils, API client, helpers i18n)
│   ├── types/index.ts            — Types TypeScript (PandaMatch, PandaTournament — héritage)
│   ├── store/                    — RTK store + slices
│   ├── article/[slug]/           — Page article
│   ├── match/                    — Page matchs avec calendrier 11 cases
│   ├── tournaments/              — Liste tournois
│   ├── teams/                    — Liste équipes + détail
│   ├── admin/                    — Back-office (articles, ads, stats, analytics)
│   ├── account/                  — Profil utilisateur, préférences
│   └── auth/                     — Pages login/signup
├── next.config.ts                — Config Next + images.remotePatterns
└── package.json
```

### API client
Centralisé dans `frontend/app/lib/api.ts` (axios + intercepteurs JWT). RTK Query services par domaine (`matchesApi`, `tournamentsApi`, `articlesApi`, ...).

### Images autorisées
`frontend/app/lib/imageUtils.ts` maintient la liste `ALLOWED_IMAGE_HOSTS` qui doit rester en sync avec `next.config.ts` → `images.remotePatterns` :
* `olybccviffjiqjmnsysn.supabase.co` (héritage images Supabase, en cours de migration vers R2)
* `pub-aadef8fdc55f44388929f1cafa8d7293.r2.dev` (Cloudflare R2)
* `i.postimg.cc` (images externes admin)

Les images Liquipedia passent par le **proxy backend** (`/api/proxy/image`) pour contourner CORS.

### i18n
5 langues : `fr`, `en`, `es`, `de`, `it`. Fichiers de traduction par page/composant.

### SEO éditorial (articles, auteurs, flux)
* **Nom de marque** : `Esport News` (deux mots, décision de Kenan le 2026-10-08) partout : titres, OG `siteName`, JSON-LD, RSS, `<news:name>` du sitemap Google News (doit matcher le Publisher Center), locales. Jamais `EsportNews` dans un texte visible.
* **Robots** : `max-image-preview:large`, `max-snippet:-1`, `max-video-preview:-1` déclarés dans `layout.tsx` (hérités partout) et répétés explicitement sur les pages article.
* **Crawlers bloqués** : une seule liste, `lib/crawlers.ts` (`BLOCKED_CRAWLERS` = `Baiduspider`, `meta-externalagent`, `Bytespider`, `PetalBot`, `Amazonbot`, `GPTBot`, `CCBot`), consommée par **`robots.ts`** (Disallow, la demande polie) et par **`middleware.ts`** à la racine du frontend (403 immédiat sur toute page sauf `robots.txt`). Le backend fait pareil sur `/api/*` via `internal/middleware/botblock.go` (même liste, à garder synchronisée). Pourquoi les deux : ces crawlers **rendent le JavaScript** et rejouent donc tous les appels API d'une page (Baidu + Meta = 60-70 % des GET backend les 27-28/10), et un robots.txt n'est relu qu'au bout d'heures ou de jours (Baidu continuait 17 h après). `facebookexternalhit` reste autorisé (aperçus de liens). Googlebot et Bingbot ne sont pas concernés : ils ne coûtent qu'un SSR par page.
* **Viewport / theme-color** : via `export const viewport` dans `layout.tsx` — ne jamais rajouter de `<meta name="viewport">` manuel (doublon).
* **RSS** : `/feed.xml` (20 derniers articles, `atom:link rel=self`, `dc:creator` = nom complet), déclaré en `<link rel="alternate" type="application/rss+xml">` directement dans le `<head>` du layout — pas via `metadata.alternates`, qu'une page écrase entièrement dès qu'elle pose son `canonical`.
* **Auteurs** : `lib/authors.ts` = registre unique (slug, nom complet, alias des graphies réelles de la base : « Samuel C » → Samuel Cohen, espaces/casse). `authorDisplayName()` sur les cartes et la page article ; `rel="author"` vers `/auteurs/<slug>` ; index `/auteurs`. Page auteur = server component qui appelle `GET /api/articles?author=<aliases>` et pose `ProfilePage`/`Person` en JSON-LD. Un auteur absent du registre reste affiché (trim) mais sans page. Aucune bio inventée.
* **Dates** : `lib/seoDates.ts` — `toIsoSeconds()` supprime les microsecondes du backend (`+00:00`), `modifiedDate()` retombe sur `created_at` si `updated_at` manque/est à zéro (cache antérieur à la colonne). Émises dans `article:published_time`, `article:modified_time`, `datePublished`, `dateModified`.
* **Éditeur** : nœud `PUBLISHER` partagé (`components/seo/StructuredData.tsx`) de type `NewsMediaOrganization`, `@id` `${SITE_URL}/#organization`, logo 527×190 (dimensions réelles de `logo_blanc.png`). Réutilisé par `NewsArticle.publisher`, `WebSite.publisher`, `OrganizationSchema` (home) et `Person.worksFor`.
* **Fil d'Ariane article** : la section dépend de la catégorie — `Actus` → « Actualités » (`/news`), tout le reste → « Articles » (`/articles`). Même logique dans le `BreadcrumbList` JSON-LD.

### Publicités du site : emplacements, AdSense, consentement (2026-11-25)
* **Compte** : AdSense ESPORT NEWS, `ca-pub-4019532498018851` (compte Google `contact@esportnews.fr`, le même éditeur qu'AdMob). Site `esportnews.fr` ajouté le 2026-11-25, soumis à l'examen de Google : **tant qu'il n'est pas approuvé, aucun bloc n'est servi**.
* **Emplacements** : registre unique `lib/adSpots.ts` (`AD_SPOTS`), un bloc AdSense par clé, nommé `esportnews-<clé>` dans le compte.

| Clé | Où | Bloc AdSense | Taille AdSense | Boîte d'une créa perso |
|---|---|---|---|---|
| `sidebar-1` | colonne droite, desktop | `4410076654` | 300x250 | 300x400 |
| `sidebar-2` | colonne droite, desktop | `2003405164` | 300x250 | 300x400 |
| `sidebar-3` | colonne droite, desktop | `1783913314` | 300x250 | 300x400 |
| `article-bottom` | sous l'article, avant « À voir aussi » | `9690323498` | responsive | 728x90 |
| `mobile-1` | mobile : accueil, détail match | `9470831648` | responsive | 320x100 |
| `tournament-banner` | détail tournoi, entre le bracket et « Tous les Matchs » (desktop) | `7819606532` | responsive | 728x90 |
| `tournament-mobile` | détail tournoi, même place (mobile) | `4347265387` | responsive | 300x250 |
| `article-in-1` | dans l'article, après le 2e paragraphe (250 mots minimum) | `6731443070` | responsive | 300x250 |
| `article-in-2` | dans l'article, avant un H2 de la seconde moitié (600 mots minimum) | `5348857450` | responsive | 300x250 |
| `tournament-rosters` | détail tournoi, avant « Équipes & Rosters » | `2792198066` | responsive | 300x250 |
| `tournament-news` | détail tournoi, avant « Actualités sur ce tournoi » | `6770971526` | responsive | 300x250 |
| `news-mobile-1` | /news mobile, après la une | `1646637350` | responsive | 300x250 |
| `news-mobile-2` | /news mobile, après le 3e bloc d'actus | `1409612445` | responsive | 300x250 |

* **Blocs ajoutés le 2026-12-12** (les six dernières lignes) : validés par Kenan sur aperçu. Ils n'ont pas de ligne `ad_spot` dans le back-office, ils sont donc toujours en AdSense avec leur bloc par défaut ; les ajouter à `backoffice/ads.go` pour pouvoir les couper ou y mettre une bannière.
* **Dans l'article** : `lib/articleAdSlots.ts` (testé) coupe le HTML assaini entre deux blocs de premier niveau, jamais dans une liste, une citation, un tableau ou un embed. Les articles de moins de 250 mots n'en ont pas.
* **Colonne de droite** : `AdColumn` affiche `sidebar-2` (AdSense) en premier, au-dessus des bannières maison.

* **Exception tournois (2026-12-09)** : `isAdSensePath` refuse toujours AdSense sur les pages match, équipe et joueur (pages générées). Sur le détail d'un tournoi **de tier S ou A seulement** (`isAdSenseTournamentTier`), `tournament-banner`, `tournament-mobile`, `tournament-rosters` et `tournament-news` reçoivent `allowAdSense` et peuvent servir AdSense (trois blocs au plus par page et par appareil). Les autres tournois n'affichent que des bannières en direct. La colonne de droite (`AdColumn`) n'a pas `allowAdSense`. Décision de Kenan, à revoir si AdSense ou la Search Console signale un problème.
* **`<AdSpot id>`** (`components/ads/AdSpot.tsx`) lit `GET /api/ad-spots` (`services/adSpotService.ts`, cache 5 min) et `resolveAdSpot()` décide : `custom` → `AdBanner` (image/vidéo + lien `rel="sponsored"`), `adsense` → `AdSenseUnit`, `off` → rien. Contrat : `{ spots: { <clé>: { mode, format: "LxH", adsense_slot, creative: { media_url, media_type, redirect_link, title } } } }`. Clé absente = AdSense avec le bloc par défaut ; `adsense_slot` vide = bloc par défaut ; `custom` sans créa complète = AdSense. **Le site ne dépend jamais d'une ligne du back-office.**
* **Tant que `/api/ad-spots` ne répond pas 200** (backend pas encore livré : la prod rend 401), les bannières de la table `ads` gardent leur position dans la colonne (`position N` → `sidebar-N`) et le reste est AdSense. Dès que l'endpoint répond, `/api/ads` n'est plus lu : retirer alors ce repli (`legacyAds`, `advertisementService`, la prop `ads` d'`AdColumn`).
* **Script AdSense chargé après l'hydratation** (`lib/adsenseLoader.ts`, `AdSenseScript` dans le layout), jamais rendu dans le `<head>` : dès qu'il s'exécute, il insère un `<script>` avant le premier script du document, et React, pendant l'hydratation, l'appariait avec le premier script inline du layout (erreur de mismatch, mesurée 1 fois sur 2). Pas sur `/admin*` ni `/auth*`. Le site est rattaché au compte par la balise `<meta name="google-adsense-account">` (metadata du layout) et `public/ads.txt`, qui ne demandent pas le script dans le HTML. **Annonces automatiques : uniquement l'annonce ancrée** (voir la ligne suivante), aucun format dans la page ni vignette, qui s'inséreraient aussi sur les pages sans contenu.
* **Annonce ancrée (2026-12-12)**, réglée dans AdSense et non dans le code (Annonces › Par site › esportnews.fr) : bandeau en bas d'écran, mobile et tablette seulement (pas d'ancrage desktop, pas d'ancrage dynamique). Pages exclues, par section : `/cs/`, `/valorant/`, `/lol/`, `/dota2/`, `/rl/`, `/cod/`, `/r6/`, `/ow/`, `/eafc/`, `/mlbb/` (pages générées match, tournoi, équipe, joueur, donc **les tournois S/A aussi**), `/match`, `/tournois`, `/equipe`, `/joueur`, `/profile`, `/auth`. **Un nouveau jeu = une nouvelle exclusion à ajouter dans AdSense.** L'exclusion est évaluée par Google au chargement : une navigation interne (SPA) depuis une page autorisée peut laisser l'ancre affichée, à vérifier.
* **Un bloc ne prend de place qu'une fois rempli** (`AdSenseUnit`, `globals.css`) : fermé (`height: 0`, largeur conservée, AdSense en a besoin pour demander une annonce) tant que `data-ad-status` ne vaut pas `filled`, retiré du flux sur `unfilled` ou script bloqué. Sinon un compte en examen ou une requête sans annonce laisse un trou, et AdSense ne pose pas toujours `unfilled` (mesuré en local). Un bloc rempli à son dernier affichage (`localStorage` `esportnews_ad_filled:<slot>`) réserve sa hauteur d'emblée, pour ne pas décaler la page chez un visiteur qui revient.
* **Un `<ins>` ne doit jamais être poussé caché ni deux fois** : `AdSpot` ne rend rien avant l'hydratation ni hors de son viewport (colonne sous `lg`, `mobile-1` au-dessus), et un bloc responsive reçoit `width: 100%` (dans le conteneur centré il tombait à 0 px et n'était jamais rempli).
* **Consentement** : message RGPD de Google (AdSense › Confidentialité et messages, « RGPD - esportnews.fr », publié) : Refuser / Autoriser / Gérer les options, 5 langues, servi par le script AdSense aux visiteurs EEE/UK/Suisse. L'ancien `CookieBanner` (« aucun cookie publicitaire ») est supprimé. `lib/cookieConsent.ts` : `whenConsentSettled()` (API TCF `__tcfapi`) fait attendre la popup app tant que le message est à l'écran, `openConsentSettings()` le rouvre (lien « Gérer mes cookies » du pied de page, boutons de `/legal/cookies`). Couleur des boutons `#C8174A` et non `#F22E62` : le TCF exige un contraste de 5:1, et les deux boutons doivent rester identiques (CNIL).
* **Pages légales** : politique de confidentialité (§4 et §9), CGU (art. 8) et `/legal/cookies` décrivent AdSense et le consentement. À tenir à jour si une autre régie arrive.
* **Tester** : Dia et Arc bloquent `adsbygoogle.js` (`ERR_BLOCKED_BY_CONTENT_BLOCKER`), et la prod n'accepte que l'origine `localhost:3000`. Passer par Chrome sans extension (Playwright Python, `channel='chrome'`) et un petit proxy local qui relaie l'API de prod avec les en-têtes CORS. En local et avant approbation, un bloc revient toujours `unfilled`.

### Pages Actualités et Articles (2026-12-09)
* **/news** : 24 actus par page (`NEWS_PER_PAGE`, `lib/newsLayout.ts`), une seule requête par page. La une (« À la une » + 4 articles à côté) n'existe qu'en page 1, le reste est une mise en page variée (`components/news/NewsBlocks.tsx`, styles `nb-*` dans `newsBlocks.css`). Colonne de droite : bannières fixes (`AdColumn sticky={false}`, elles ne suivent plus le défilement) puis « Tournois en cours » (tier S puis A, un par jeu, 4 max, fin sous 60 jours) et « Matchs en direct » (commencés pour de vrai, triés par tier, 3 max, bloc masqué s'il n'y en a aucun), lus côté serveur (`lib/serverSidebar.ts`, `lib/newsSidebar.ts`, testés). La recherche ⌘K et le filtre par jeu sont conservés.
* **/articles** : une + grille de 3, 24 par page, pastilles de catégories avec compteurs (`articles/categories.ts`) ; une catégorie à 0 article (Guide) n'est pas affichée. Filtre de catégorie côté client, sans filtre de jeu.
* **SEO** : `?page=N` a son titre (« Actualités esport, page N »), son canonical, des liens numérotés dans le HTML, et un vrai 404 au-delà de la dernière page.
* **Temps relatif** : les actus du jour affichent « il y a 5 min / 2 h » (`RelativeDate`, `lib/relativeTime.ts`, fuseau Europe/Paris, minuteur côté client après hydratation), sinon la date courte. Les pages /articles gardent la date.
* **Aperçus Vercel** : les builds de preview échouent sur `/profile` (variables Supabase absentes de l'environnement Preview), sans rapport avec le code ; seul un déploiement `main` passe.

### Sécurité des pages
* **JSON-LD** : `StructuredData` échappe `<` en `\u003c`. Les noms de tournois, d'équipes et de joueurs viennent d'un wiki éditable par tous, et les tokens sont dans `localStorage` : un `</script>` non échappé vaudrait vol de session. Passer par ce composant pour tout JSON-LD.
* **Formulaires d'authentification** (`auth/login`, `register`, `forgot-password`) : `method="post"` et bouton désactivé tant que `useHydrated()` est faux. Sans ça, un envoi avant l'hydratation est un GET natif : mot de passe dans l'URL, l'historique, les logs de l'hébergeur et `page_views`.

### SEO des pages (titres, descriptions, Open Graph, redirections)
Issu de l'audit du 2026-10-28 (doc « Audit SEO esportnews.fr »), appliqué le 2026-10-29.
* **Gabarits** : `lib/seoTitles.ts` (testé). `brandTitle()` n'ajoute « | Esport News » que si le total tient en **60 caractères** — Google affiche déjà le nom du site, la marque ne vaut pas une troncature. `matchTitle()` essaie « équipes – tournoi, jeu, date » puis lâche le tournoi, la date, le jeu (jamais de coupe au milieu d'un mot) ; `matchDescription()` = tournoi, phase (`section`), BO, date et heure **Europe/Paris**, jeu, plateforme de stream, puis une phrase générique retirée en premier si > 160 c. `tournamentTitle()` = « nom – Tournoi <jeu> » ou le nom seul ; `tournamentDescription()` = jeu, plage de dates fusionnée (« du 3 au 12 novembre 2026 »), nb d'équipes, prize pool, dans cet ordre de sacrifice. `gameTitle()` = « <jeu> : matchs en direct, tournois et actus ». Les équipes/joueurs portent le jeu dans le titre (« Fnatic – Équipe Counter-Strike 2 »).
* **Titre SEO d'article** : colonne `articles.seo_title` (NULL = titre éditorial, assurée au boot par `gorm.go`, migration `00015`), champ « Titre SEO » dans l'admin (60 c., vidé = NULL), lu par `brandTitle(seo_title || title)` sur la page article. Les titres éditoriaux font souvent 100-130 c. : c'est le seul moyen d'avoir un titre SERP propre sans tronquer.
* **Image Open Graph par défaut** : `DEFAULT_OG_IMAGE` (`lib/seoHelpers.ts`) → `public/og-default.png` 1200×630, générée avec ImageMagick depuis `logo_blanc.png` sur `#060B13`. **À répéter dans chaque `openGraph`/`twitter`** : Next remplace l'objet `openGraph` d'une page en entier, rien n'est hérité du layout. Tournoi = bannière Liquipedia via `proxyImageUrl` (sinon défaut) ; match = défaut, jamais le logo d'équipe (hotlink Liquipedia inaccessible aux crawlers sociaux, et 200 px).
* **H1** : accueil, `/news`, `/articles` via `pages.home.h1`, `pages_detail.news.h1`, `pages_detail.articles.h1`. Sur les pages de liste le H1 est rendu **aussi dans la branche de chargement** : le SSR de ces composants client sort l'état `isLoading`, c'est ce HTML que lit le crawler.
* **Redirections** : `/tournois/<id>` résout le tournoi puis **308** vers `/<jeu>/tournois/<id>` (ne rend le client que sur erreur transitoire, 404 sur 404 backend) ; `/live` → `/match` en 308 (`next.config.ts`) ; `/match/<id>` legacy faisait déjà 308. L'apex `esportnews.fr` → `www` est une redirection de domaine Vercel (dashboard, pas le code) : 307 au 2026-10-29, à passer en 308. HSTS (`max-age=63072000`) est servi par Vercel, rien à ajouter.
* **JSON-LD** : `SportsTeam` (équipes) et `Person` (joueurs) dans `components/seo/entityJsonLd.tsx`, émis par les pages serveur. Le fil d'Ariane des matchs, tournois, équipes et joueurs passe par la page jeu (`Accueil › <jeu> › …`, `/jeux/<acronyme>`), et le pied de page liste les 10 pages jeux : ce sont les seules pages de catégorie du site, sinon atteignables uniquement via le sélecteur.
* **JSON-LD `Event` / `SportsEvent`** (matchs, tournois, `entityJsonLd.tsx`, `eventPlace`) : le résultat enrichi « Événements » de Google exige un lieu physique avec adresse et exclut les événements uniquement en ligne. Sans `location`, la Search Console comptait 1 466 éléments non valides (2026-11-11). Un tournoi `Offline` dont Liquipedia connaît la salle (`locations` : `venue1`, `city1`, `country1`… une par phase, exposées en `venues` par le backend) reçoit un `Place` avec `PostalAddress` (ville, pays ISO en majuscules), mode hors ligne. Tout le reste (matchs, tournois en ligne, salle inconnue ou `TBA`) a un `VirtualLocation` (la page elle-même), mode en ligne : Google n'y lit alors aucun événement, ni valide ni invalide. **Jamais de mode mixte ou hors ligne sans salle** : Google signale de nouveau le lieu manquant (Worlds 2026, 2026-11-13). **Pas d'événement imbriqué** (`superEvent`), compté comme un second élément sans date ni lieu. Pas de prize pool dans `offers` (prix de billet), pas d'`organizer`. Le champ `region` des tournois reste vide : `extractRegionFromLocations` attend une liste alors que `locations` est un objet (corriger ferait apparaître la région dans l'en-tête des tournois, web et mobile).
* **alt** : les logos d'équipe des cartes par game et l'icône/bannière du header tournoi portent le nom (`alt={team?.name || ''}`), plus de `alt=""` muet sur ces images.

### Sitemaps (`lib/sitemapEntries.ts`)
* **Matchs** : dédoublonnés sur `match2id`. `match.id` est le pageid du tournoi, partagé par tous ses matchs (jusqu'à 73) : dédoublonner dessus ne gardait qu'un match par page, soit 221 URL pour 2 859 matchs jusqu'au 2026-11-01.
* **Tournois** : en cours, à venir et finis (31 j), dédoublonnés sur `wiki:id` (un pageid n'est unique que dans son wiki).
* **`lastmod`** : jamais dans le futur (`pastLastmod`, 82 URL sur 221 l'étaient), absent plutôt que deviné. `sitemap.ts` n'en pose aucun : la date de génération sur des pages statiques ne dit rien.
* **Charge** : un match du sitemap est servi depuis le cache du poller, mais un détail tournoi coûte 3-4 appels Liquipedia hors cache, sur une capacité de 40 appels/min (§5.1). Si Googlebot crawle plus fort, regarder `[BUDGET]` et les 503.

### URLs lisibles des matchs et tournois (`lib/gameLinks.ts`, 2026-11-01)
Format : `/cs/match/donstu-esports-vs-misa-esports-71Kxd1YC9K_0004` et `/cs/tournois/blast-frequent-flyers-program-2026-377513`. **Le titre est décoratif, seul l'ID résout la page** : `matchIdFromSegment`/`tournamentIdFromSegment` l'extraient, le backend ne voit jamais le titre et ne change pas. Toute autre forme (ID nu, ancien titre, pagename) repart en **308** vers `matchSegment`/`tournamentSegment`, depuis la page serveur et sans appel Liquipedia en plus (même clé de fetch). Sur un 503, pas de redirection : le client refait l'appel.
* **Ne pas retirer l'ID** : il faudrait une table titre → ID permanente (aucune donnée esport en base), le lookup par `slug` du backend ne marche que tant que le tournoi est dans un cache poller (404 ensuite), et 4,5 % des matchs partagent la même affiche dans un même jeu (mesuré sur 2 877 matchs).
* **Relecture de l'ID** : 46 % des `match2id` contiennent un tiret (`dfuZ0CbS5V_R01-M010`), on ne coupe donc jamais au dernier tiret. Le repère est le `_`, précédé de 10 caractères alphanumériques (format observé sur 100 % de l'échantillon, non documenté par Liquipedia). Un ID hors de ce format n'a pas de titre, sinon il ne serait plus relisible. Un `pagename` de tournoi garde sa forme encodée, sans titre, et ne passe pas pour le nouveau format (majuscules, `/`, `_`).
* **Titres** : `slugifyTitle` translittère ce que NFKD ne décompose pas (`Đ`, `ø`, `ß`…), coupe sur une fin de mot (28 c. par équipe pour garder les deux, 60 c. par tournoi). Une équipe sans caractère latin, absente ou `TBD` donne l'ID seul ; le 308 pose le titre dès qu'il existe.
* **Fiche équipe** (`/<jeu>/equipe/<template|pageid>`, `resultats`) : vrai 404 sur une absence confirmée. Exception : un lien qui porte `?name=` garde la page en 200 et `noindex`, car la majorité des opposants de petits tournois n'ont pas de fiche Liquipedia (722 réponses vides sur 883 recherches d'équipe, heure du 2026-11-01 16Z) et leurs liens existent partout sur le site. `resultats` suit la même règle, et résout l'équipe même si le lien porte `?name=` : le nom de la fiche passe avant celui de l'URL. Une équipe trouvée sous un autre identifiant (template daté, renommée, URL forgée, pageid) part en **308** vers `/<jeu>/equipe/<template>`, **dans le même jeu** (`teamHomePath`) ; canonical, og:url et JSON-LD suivent ce template. Un pageid n'étant unique que dans son wiki, une fiche d'un autre jeu vaut absence côté page, l'API gardant son balayage pour les clients sans `?wiki=`. Une fiche sans URL à elle (pas de template, template numérique) reste en 200 et `noindex, follow`, sans canonical. Le repli sur le template sans suffixe de date n'a lieu en SSR (`fetchTeamDetail`) qu'après un 404, jamais après un 503 ; le client (`TeamDetailPageClient`), lui, le retente sur toute erreur. Un 400 du backend (`Infinity`, 20 chiffres) vaut absence.
* **Piège** : un `loading.tsx` ou une `Suspense` autour de ces pages ferait partir le flux avant la redirection, et Next enverrait alors un `meta refresh` au lieu du 308.
* Le mobile n'est pas concerné (pas de liens universels, il passe l'ID brut à l'API).

### Hydratation : dates et fuseaux (`hooks/useHydrated.ts`)
`/match` et `/tournois` sont statiques (○ au build) : leur HTML contenait le jour du déploiement, d'où l'erreur React #418 à chaque chargement tout autre jour. `useHydrated()` y masque le calendrier jusqu'à l'hydratation (cases gardées, pas de décalage). Les pages SSR tournent en UTC sur Vercel et hydratent dans le fuseau du visiteur : toute heure affichée passe par `useDisplayTimeZone()`, qui rend `Europe/Paris` côté serveur et au premier rendu client, puis le fuseau du navigateur. **Une date sans fuseau de Liquipedia (`2018-10-08 00:00:00`, `2026-01-01`, le `begin_at` d'un tournoi) est un jour de calendrier : `formatCalendarDate` (`lib/calendarDate.ts`), sans conversion**, sinon le jour change avec le fuseau. Ce qui dépend de l'horloge attend l'hydratation : « Aujourd'hui » et le statut d'un tournoi (celui du backend jusque-là ; le dernier jour compte en entier, car `end_at` vaut minuit UTC ce jour-là). Les tournois de l'accueil se comptent en jours UTC (`todayCalendarDay`) ; le calendrier de `/tournois` reste en jour local. **Ne jamais formater une date sans ce fuseau dans un composant qui reçoit des données SSR**, ni utiliser `suppressHydrationWarning`, qui garderait l'heure UTC à l'écran. Testé par `lib/hydration.test.ts` (même HTML dans plusieurs fuseaux, plusieurs dates).

### Rendu Googlebot : relance des chunks (`lib/chunkRetry.ts`)
Diagnostic du 2026-10-30 : la home était indexée **vide** (lien-titre réduit à « Esport News », aucun extrait, « Termes manquants : scores » dans la SERP). Cause : le renderer de Google échoue par intermittence à charger **un** des ~17 `<script async>` Turbopack de la page (timeout à 30 s, « Autre erreur » dans l'outil d'inspection ; vu sur l'exploration indexée du 29/10 22:44 et sur un test en direct sur deux). Quand un chunk échoue **après** le début de l'hydratation, le runtime lève `Failed to load chunk … from module 64644` (le client Flight), React démonte la racine et **le `<body>` est vidé**, markup SSR compris (reproduit avec Playwright : échec immédiat → contenu conservé, échec à 5 s ou 30 s → `body` vide). Parade : `CHUNK_RETRY_SCRIPT`, script inline du `<head>` (`layout.tsx`) qui capte l'événement `error` des `<script src="/_next/static/chunks/…">` en phase de capture (avant l'écouteur du runtime), le stoppe et réinjecte le chunk avec `&chunkretry=N` (2 tentatives). Le runtime identifie un chunk par son chemin **sans query** (`getAttribute("src")` relatif, jamais `.src` absolu) et résout l'attente dès que le script relancé s'enregistre : relance réussie → hydratation normale ; échecs répétés → la page reste en SSR non hydratée (lisible, jamais vide). Testé dans `lib/chunkRetry.test.ts` (DOM factice, vitest sans jsdom). Vérification après déploiement : Search Console › Inspection d'URL › « Tester l'URL active » › Page testée › Capture d'écran + « Plus d'infos » (ressources non chargées, console JS) ; le Rich Results Test fait pareil sans login.

### Popup « app mobile » (`components/common/AppPromoModal.tsx`)
Ajoutée le 2026-10-29 ; depuis le 2026-10-30 elle reproduit **à l'identique** la maquette Claude Design « 01 Broadcast » (exports HTML clair/sombre fournis par Kenan) : artboard **1120×620**, panneau gauche 460 px (barres diagonales accent à 14°, « LIVE » en contour, téléphone détouré `public/app-phone.webp` 250×520), colonne droite (badge « EN DIRECT » pulsant, titre Barlow Condensed 800 italique 72 px sur 3 lignes avec la 2ᵉ en accent, texte, 3 arguments, QR 90 px dans une tuile blanche à coin coupé, boutons stores chanfreinés 180×58), bandeau défilant « À LA UNE » de 48 px en bas. Toutes les valeurs (couleurs, tailles, clip-paths) sont celles des exports, dans l'objet `THEMES` (sombre / clair — accent `#FF2E4D` / `#E0213F`, volontairement différent du rose du site). Polices **Barlow + Barlow Condensed** via `next/font/google` (`appPromoFonts.ts`), chargées seulement par la popup et la bannière du haut.
* **Responsive** : l'artboard est affiché à **80 %** (`BOARD_SCALE`, Kenan trouvait le 1:1 trop grand) et mis à l'échelle en bloc (`transform: scale`) pour tenir dans la fenêtre, jamais refondu. Sous 768 px, feuille compacte en bas de page (même palette, mêmes boutons) qui laisse le contenu lisible. **Ne pas passer le mobile en plein écran** : Google compte les interstitiels d'installation d'app sur mobile comme signal négatif de ranking.
* **Fréquence** : une fois par visite (`sessionStorage` `esportnews_app_promo_seen`, posé à l'ouverture). Pas de « Ne plus afficher » (retiré à la demande de Kenan : la croix suffit). Pas sur `/admin/*` ni `/auth/*`. Logique pure et testée dans `lib/appPromo.ts`.
* **Un seul prompt à la fois** : elle attend que le message de consentement de Google soit réglé (`whenConsentSettled`, `lib/cookieConsent.ts`) : réponse donnée, déjà donnée, ou aucun message au bout de 4 s (hors EEE, script bloqué).
* **Textes** : clés `layout.app_promo.*` dans les 5 locales. Le sous-titre « WORLDS 2026 · MVK vs FURIA » de la maquette a été retiré (donnée fictive). Le **bandeau « À LA UNE » défile les 10 derniers articles** (`GET /api/articles?limit=10` au moment de l'ouverture, titres cliquables vers `articleHref()`, le clic ferme la modale ; durée = 9 s par titre) et retombe sur deux lignes génériques (`ticker_alerts`, `ticker_news`) tant que l'API n'a pas répondu.
* **QR code** : `AppQrCode.tsx` = SVG inline (25×25, niveau L, sans `crispEdges` qui rendait les modules inégaux) généré une fois pour `https://www.esportnews.fr/app` (route `app/app/route.ts` : 302 vers Google Play si l'UA est Android, App Store sinon — un seul lien pour les deux stores). Le poste de dev n'a ni `qrencode` ni `pnpm dlx` autorisé : régénérer avec la lib vendorée `mobile-app/node_modules/qrcode-terminal/vendor/QRCode` (`new QRCode(-1, ECL.L)`, `isDark(r, c)`) et vérifier le décodage avec un script Swift `VNDetectBarcodesRequest`.
* **Animations** : entrée et sortie symétriques (`promo-in`/`promo-out` + fondu du voile, `slide-up`/`slide-down` pour la feuille mobile), pastille `promo-pulse`, bandeau `promo-ticker` (28 s, contenu dupliqué pour boucler), barres diagonales et « LIVE » en **boucle de 6,7 s** (`promo-bar-loop-1/2/3`, `promo-live-loop`) : révélation en cascade (barres de haut en bas par `clip-path: inset`, qui suit la diagonale puisqu'il s'applique dans le repère tourné ; « LIVE » de gauche à droite, fini à 1,9 s), maintien ~3 s, puis disparition en lecture inverse dans l'ordre inverse (LIVE à 4,4 s, barres à 4,62 / 4,84 / 5,06 s), 0,5 s de vide, et ça repart ; les pourcentages des keyframes sont ces instants divisés par 6,7, à recalculer si on change une durée. Dans `globals.css`. La fermeture passe par un état `closing` qui joue l'animation inverse pendant `CLOSE_DURATION_MS` (250 ms, à garder égal aux durées CSS) avant de démonter ; tout est coupé sous `prefers-reduced-motion`.
* **Badges stores du footer** : `StoreBadges.tsx` (la popup a ses propres boutons, ceux de la maquette) ; URLs dans `lib/appPromo.ts`. Le fond pointillé Aceternity essayé le 30/10 a été retiré avec la nouvelle maquette (le registre `@aceternity` reste déclaré dans `components.json`).

### Bannière « app mobile » en haut de page (`components/common/AppTopBanner.tsx`)
Ajoutée le 2026-10-30 d'après les maquettes Claude Design « Top banner compacte » (PC, 56 px) et « Top banner mobile compacte » (52 px), clair et sombre. Montée dans `ClientLayout` **au-dessus de la navbar** et **fixe comme elle** (demande de Kenan : elle ne doit pas disparaître au scroll). L'élément `#app-banner` garde sa hauteur dans le flux de la page pour que le contenu commence en dessous ; la barre elle-même est `fixed top-0`.
* **Variante** : PC à partir de `lg` (1024 px) : étiquette « EN DIRECT », titre (le même que la popup, `title_1/2/3`), accroche à partir de `xl` seulement (à 1024 px il n'en restait qu'un mot), boutons App Store / Google Play. En dessous : pastille, titre court (`banner_short_1/2`, « Tout l'esport centralisé ») et un seul bouton « Installer » vers `/app` (le store est choisi par l'user-agent). Le titre court est volontairement plus bref que la traduction littérale en es/de/it pour tenir sur une ligne ; vérifié sans troncature à 360 px dans les 5 langues (police 16 px et bouton resserré sous 380 px). Sous 1024 px la version PC ne tient pas (titre coupé à 768 px).
* **Décalage de la navbar** : `--app-banner-offset` (`globals.css`) = hauteur de la bannière (52 / 56 px), posé par `:root:has(#app-banner)`, donc 0 automatiquement sur `/admin*`, `/auth*` ou bannière fermée. La navbar passe `top: var(--app-banner-offset)` (et `transition-colors` au lieu de `transition-all`). **Tout nouvel élément `fixed` placé sous la navbar doit ajouter ce décalage** ; un élément dans le flux (ou `relative`) n'en a pas besoin, la bannière garde déjà sa hauteur dans la page. Piège : le `GameSelector` de l'accueil reçoit `fixed top-20` mais sa propre classe `relative` l'emporte, il est donc dans le flux, décalé de 80 px ; lui ajouter l'offset doublait la hauteur de la bannière (bande vide floutée sous la navbar).
* **Fermeture** : par visite (`sessionStorage` `esportnews_app_banner_closed`). Rendue côté serveur pour ne pas décaler la page (CLS) ; si elle a déjà été fermée, le script pré-paint de `layout.tsx` pose `data-app-banner="off"` sur `<html>`, ce qui la masque avant le premier affichage.
* **Couleurs** : variables `--ab-*` sur `.app-banner` / `[data-theme="light"] .app-banner` (valeurs des exports), pas de hook de thème donc pas de flash. Polices et icônes stores partagées avec la popup (`appPromoFonts.ts`, `storeIcons.tsx`). Textes : `layout.app_promo.title_*`, `badge_live` et les clés `banner_*`. Titre actuel (2026-10-31) : « Tout l'esport centralisé dans une seule app », 2ᵉ partie en accent.

### Détection mobile vs desktop
Layout responsive Tailwind. Important : **éviter le basculement prématuré vers tablet** quand on réduit la fenêtre depuis desktop.

---

## 14) Mobile App (Expo)

### Stack
* Expo + React Native
* Push notifications via Expo
* In-App Purchases (StoreKit iOS / Play Billing Android)
* Sécurité : pas de stockage de password, JWT en `expo-secure-store`

### Endpoints spécifiques mobile
* `POST /api/auth/avatar/upload` (multipart)
* `POST /api/push-tokens` (enregistrement Expo token)
* `POST /api/subscriptions/iap/validate`

### 14.1) Migration Liquipedia mobile — port frontend (branche `liquipedia`)

> **Principe** : le backend Go est **partagé** et sert déjà du Liquipedia (`NormalizedMatch`/`NormalizedTournament`) aux mêmes endpoints que l'app appelait. La « migration » mobile est donc un **port frontend pur** (types + rendu per-game + nouveaux écrans), pas un changement de source de données. Réalisée en 18 commits sur `liquipedia`. **Depuis le 2026-08-15, `main` est sur Liquipedia** (merge `74131468`) : le backend de prod sert `wiki`/`match2id`, et `eas.json` repointe les profils `preview`/`production` sur `https://app-esportnews-production.up.railway.app`. Le profil `development` vise aussi la prod depuis l'extinction de la preview (2026-11-03) : un build de dev écrit donc dans les vraies données.

**Archi détail modulaire (miroir du web §18.3/18.4)** — composants colocalisés **hors `app/`** (Expo Router route tout ce qui est sous `app/`) :
```
app/match/[id].tsx  app/tournament/[id].tsx        # shells (routes)
app/team/[id].tsx  app/player/[pagename].tsx  app/teams/index.tsx   # écrans Phase 3 (nouveaux)
components/match-detail/{matchSections.ts registre, sections/…}
components/tournament-detail/{tournamentSections.ts, sections/…}
```
* **Registre de sections** porté verbatim (pur TS) : `resolveSections(wiki, isLive)` → presets par wiki, `stream` promu en tête si live. Shell = fetch (avec `wiki`) + **polling 45s si running** + rendu des sections dans une `ScrollView`. Chaque section rend `null` si sa data manque.
* **Game cards per-game (les 10 jeux)** dans `sections/<jeu>/<Jeu>GameCards.tsx`, branchées via `switch (match.wiki)` dans `GameResults.tsx`. Tier 1 riches (Valo map-hero+draft+scoreboard ACS ; LoL duel de champions+objectifs+scoreboard op.gg+items ; Dota duel de héros+vetophase+scoreboard Dotabuff) ; Tier 2 FPS (CS mi-temps CT/T, R6 bans+ATK/DEF, OW mode+bans) ; Tier 2/3 légers (CoD, RL OT, EAFC t.a.b.). MLBB n'a aucune stat joueur (`participants` existe en 10 slots mais reste vide) → preset `default`.
* **Asset mappers** (`sections/<jeu>/<jeu>Assets.ts`) portés quasi verbatim du web (fonctions pures nom→URL CDN ; certains `fetch` lazy ddragon/dota → OK en RN). `Scoreboard.tsx` = tableau réutilisable (colonnes via `statColumns.ts`, tri, icône perso), `draft.ts` = parse picks/bans.
* **Déviations RN** (vs web) : Tailwind→`StyleSheet`+`constants/{colors,theme}` ; iframe stream→bouton `Linking` ; grayscale→dim par opacité ; cartes par map en **pile verticale** ; tables scoreboard en `View` scroll horizontal.

**Images** : `utils/imageUrl.ts` = point de bascule unique, **mode `direct`** (chaque device charge en direct → trafic distribué, pas de risque de ban serveur). Switch `proxy` **dormant** (route `liquipedia.net/commons` via `/api/proxy/image`) prêt pour le jour où la méthode media API Liquipedia est confirmée. Tout URL distant passe par ce helper.

**Plomberie `wiki`** : obligatoire vers les endpoints détail (le backend skip le scan 10-wikis pour un ID numérique → 404 sans `wiki`). Les cartes s'auto-naviguent en portant `match.wiki`/`tournament.wiki` ; les shells le lisent via `useLocalSearchParams`.

**Écrans Phase 3** : détail équipe (`getTeamDetail`→puis matchs/palmarès ; roster→joueur ; toggle favori JWT), détail joueur (`getPlayer(pagename, wiki)` — wiki requis), recherche+favoris (`app/teams/index.tsx`, entrée dans le profil). Équipes cliquables dans les rosters (match + tournoi).

**⚠️ Quirks contrats API team/player** (la §6 était partiellement fausse) :
* `GET /api/teams/:id/matches` exige `wiki`+`template` (**pas** `?type=`) et renvoie `{recent,upcoming}` d'un coup.
* `GET /api/teams/:id/placements` exige `wiki`+`name` (nom d'équipe).
* `GET /api/teams/search` = params `query`+`page_size`. Favoris (`/api/users/favorite-teams`) **plafonnés à 3** (400 au 4ᵉ).
* `GET /api/players/:pagename` exige `?wiki=` (pas de fan-out).
* `by-template` rend **503** sur une panne (404 seulement si Liquipedia répond vide). Les clients web et mobile retentent le template sans date sur toute erreur et affichent ensuite leur état d'erreur : à garder si on distingue un jour les deux cas.
* Les résultats de recherche (`NormalizedTeam`) **ne portent pas** `wiki` — seul `TeamDetail` l'a. Mobile mappe `current_videogame.slug` (slug interne cs2/codmw…) → wiki via `utils/gameRegistry.ts` (miroir de `videogameSlugMap`) comme hint ; l'écran résout le wiki faisant autorité depuis `detail.wiki`.
* **⚠️ L'`id` d'une équipe dans un match ou un tournoi est un `hashStringToInt(nom)`, PAS un pageid** (`normalizeOpponents`, `liquipedia_match.go`). `GET /api/teams/:id` et `/detail` ne résolvent que des pageids : **depuis le 2026-10-26, un id au-dessus du plafond MediaWiki (`page_id` 32 bits non signé) rend 404 immédiatement, sans appel** — avant, il balayait les 10 wikis (13,8 s, 10 appels vides) et ces balayages, déclenchés par les crawlers JS, mangeaient 50 % du débit sortant. Un vrai pageid absent de tous les wikis coûte toujours 10 appels. Depuis un match/tournoi, il faut passer par `GET /api/teams/by-template?template=&wiki=&detail=1` (**3 s**, détail enrichi en un appel) — c'est ce que fait le web via `teamHref()`. Seuls la recherche et les favoris portent de vrais pageids.
* Les templates traînent souvent un **suffixe de date** (`wopa esport 2026`, `heroic sep 2024`) qui ne résout pas : repli obligatoire sur la base (`wopa esport`), côté web comme mobile.

### Doc spécifique
`mobile-app/docs/PROGRESS.md` (peut être obsolète sur la partie data sources).

---

## 15) Déploiement Railway (prod + preview)

### Services Railway (projet `creative-reverence`, environnement `production`)

> **État au 2026-11-03 : seul `app-esportnews` tourne.** `app-esportnews-preview` (branche `liquipedia`) et `app-esportnews-staging` (branche `dev`, code PandaScore de mars 2026) ont été éteints avec `railway down` : aucun trafic réel sur 7 jours, pas de contrôle de session sur les Bearer (§4), et tous deux sur la base et le Redis de prod. Staging y supprimait encore des abonnements via son scheduler. Les services et leurs variables existent toujours et **un push sur `liquipedia` ou `dev` peut les relancer**. Avant d'en rallumer un : y fusionner `main`, lui donner un `JWT_SECRET` différent de la prod et couper ses tâches de fond. La suite de cette section décrit la preview telle qu'elle tournait.

| Projet | Frontend | Backend | DB | Redis | Domain |
|--------|----------|---------|----|----|--------|
| **Prod** | Vercel (esportnews.fr) | Railway prod | Supabase (partagée) | **Upstash (partagé)** | `https://www.esportnews.fr` |
| **Preview R&D (éteinte)** | (pas de frontend dédié) | Railway preview | **Supabase (même qu'en prod)** | **Upstash (même qu'en prod)** | `https://app-esportnews-preview-production.up.railway.app` |
| **Staging (éteint)** | (pas de frontend dédié) | Railway staging | **Supabase (même qu'en prod)** | **Upstash (même qu'en prod)** | `https://app-esportnews-staging.up.railway.app` |

> **DB et Redis sont partagés entre prod et preview** (`hot-insect-57031.upstash.io`). Toute écriture en base ou toute purge de cache touche la prod immédiatement — vérifié le 2026-08-08.

> **Depuis le go-live du 2026-08-15, la preview est passive** : `LIQUIPEDIA_POLLER_ENABLED=false`, `LIQUIPEDIA_WEBHOOKS_ENABLED=false`, `NOTIFICATION_SCHEDULER_ENABLED=false`. Comme Redis est partagé, elle lit les caches `liq:*` remplis par la prod. Deux pollers actifs doubleraient le débit sortant via **la même IP OVH** du proxy Liquipedia — c'est exactement ce qui l'a fait bannir en juillet. **Ne réactiver le poller sur la preview que si la prod est coupée.**

> ⚠️ **`backend-go/Dockerfile` diverge volontairement entre `main` et `liquipedia`** : les deux services Railway n'ont pas le même *root directory*. **Prod (`app-esportnews`) build depuis la racine du dépôt** → `COPY backend-go/go.mod backend-go/go.sum ./` + `COPY backend-go/ .`. **Preview build depuis `backend-go/`** → `COPY go.mod go.sum ./` + `COPY . .`. À **chaque** merge `liquipedia → main`, restaurer la version racine (`git checkout HEAD -- backend-go/Dockerfile` avant de commiter le merge), sinon le build prod échoue sur `COPY go.sum`. Vérifiable en local : `docker build -f backend-go/Dockerfile .` depuis la racine.

### Variables d'environnement clés par env

**Prod** (Railway → projet prod → Settings → Variables) :
```
LIQUIPEDIA_API_KEY=<secret>
LIQUIPEDIA_HTTP_PROXY=http://esportnews:<pass>@164.132.194.8:8888   # IP dédiée OVH, sinon ban 429
LIQUIPEDIA_BUDGET_PER_WIKI=1000
LIQUIPEDIA_MIN_REQUEST_INTERVAL_MS=1500
LIQUIPEDIA_POLLER_ENABLED=true
LIQUIPEDIA_SKIP_TLS=false
LIQUIPEDIA_WEBHOOKS_ENABLED=true
LIQUIPEDIA_WEBHOOK_SECRET=<même secret que preview — il est dans l'URL du webhook LiquipediaDB>
NOTIFICATION_SCHEDULER_ENABLED=true     # la prod est le SEUL émetteur de push
DATABASE_URL=<Supabase pooler>
REDIS_URL=<Upstash, partagé avec la preview>
JWT_SECRET=<random>
STRIPE_SECRET_KEY=sk_live_...
STRIPE_WEBHOOK_SECRET=<Stripe webhook>
APPLE_IAP_*, GOOGLE_IAP_* (production keys)
CLOUDFLARE_R2_*
```

**Preview** (Railway → projet preview → Settings → Variables) — passive depuis le go-live :
```
LIQUIPEDIA_API_KEY=<same as prod>
LIQUIPEDIA_HTTP_PROXY=<same as prod>
LIQUIPEDIA_BUDGET_PER_WIKI=1000
LIQUIPEDIA_MIN_REQUEST_INTERVAL_MS=1500
LIQUIPEDIA_POLLER_ENABLED=false         # CRUCIAL — Redis partagé + même IP de proxy
LIQUIPEDIA_WEBHOOKS_ENABLED=false       # CRUCIAL — la prod consomme les dirty flags
LIQUIPEDIA_WEBHOOK_SECRET=<same as prod>
NOTIFICATION_SCHEDULER_ENABLED=false    # CRUCIAL — DB partagée, sinon push en double
DATABASE_URL=<same as prod — Supabase pooler>
REDIS_URL=<same as prod — Upstash>
JWT_SECRET=<same as prod si les sessions doivent être valides cross-env>
... (Stripe et IAP idéalement en test/sandbox)
```

### Ordre de déploiement
Le front interprète un 404 de `by-template` comme une absence : **backend d'abord**, Railway vert, puis front. Dans l'autre ordre, un front neuf sur un backend ancien transforme une saturation en 404 sur les équipes.

### Custom domain Railway
1. Railway → projet → Settings → Networking → Custom Domain
2. Ajouter le domaine (ex `www.blitchapp.online`)
3. Railway donne un CNAME cible
4. Chez le registrar DNS : créer le CNAME (sans proxy Cloudflare)
5. Attendre 1-5 min → Railway provisionne le cert Let's Encrypt automatiquement

### Port
Railway injecte `PORT=8080`. Le backend Go lit `cfg.Port = getEnv("PORT", "4000")` donc s'adapte automatiquement.

### IPv4 forcé
Important sur Railway : `LiquipediaService` force IPv4 sur `api.liquipedia.net` parce que Railway/Docker n'ont pas d'IPv6 et Happy Eyeballs ajoute 3 s par requête sinon.

---

## 16) Procédures opérationnelles courantes

### Changer le quota Liquipedia
1. Updater `LIQUIPEDIA_BUDGET_PER_WIKI` dans Railway (ou `.env` en dev)
2. Redéployer le backend
3. Vérifier dans les logs au boot : `[BUDGET] Initial budget status at startup limit=<nouvelle valeur>`
4. Optionnellement, ré-équilibrer les `PollInterval*` dans `liquipedia_poller.go` si on veut profiter du quota (actuellement intervalles calibrés pour 60 req/h, conservés malgré le bump à 1000).

### Désactiver le scheduler sur preview
```
NOTIFICATION_SCHEDULER_ENABLED=false
```
Redémarrer. Logs : `Notification scheduler disabled (NOTIFICATION_SCHEDULER_ENABLED=false)`.

### Activer les webhooks Liquipedia
1. Générer un secret : `openssl rand -hex 32`
2. Setter `LIQUIPEDIA_WEBHOOK_SECRET=<secret>` + `LIQUIPEDIA_WEBHOOKS_ENABLED=true` dans Railway
3. Redéployer
4. Configurer le webhook côté dashboard LiquipediaDB (URL + commentaire uniquement, pas de header possible) :
   - URL : `https://<domain>/api/webhooks/liquipedia?secret=<secret>`
   - Events : edit, delete, move, purge
5. Tester avec un edit de page → logs : `[WEBHOOK] ✅ Received and accepted`

### Ajouter un nouveau jeu
1. Ajouter l'entrée dans `models.GameWikiMapping` (`backend-go/internal/models/liquipedia.go`)
2. Migration SQL pour insérer la ligne dans `games` (acronyme, nom, images selected/unselected)
3. Le poller le détectera automatiquement au prochain restart (10 → 11 wikis = 11 goroutines)
4. Frontend : ajouter le jeu dans la liste statique d'icônes
5. Vérifier le quota : 11 wikis × 1000 = 11 000 req/h total

### Seed des articles initiaux
```bash
docker compose exec -T backend ./seed --data=initial_data/articles_rows.json
```
Idempotent (`ON CONFLICT (slug) DO NOTHING`).

### Debug un webhook qui ne marche pas
1. `curl -i -X POST ...` direct contre l'URL Railway interne (`*.up.railway.app`) → confirme que le backend reçoit
2. Si 200 OK → problème côté DNS/cert du custom domain
3. Si 403 → secret côté backend != secret côté LiquipediaDB
4. Si 404 → route pas enregistrée (`webhookHandler.RegisterRoutes(apiGroup)` dans `main.go`)
5. Si timeout → backend offline ou nginx route pas vers le backend

### Vider un cache Redis
```bash
# La liste des jeux (après toute modif de la table `games`)
curl -X DELETE -H "Authorization: Bearer <jwt_admin>" https://<domain>/api/admin/games/cache

# Le cache Liquipedia (purge complète) — redis-cli local + variables distantes
railway run --service app-esportnews sh -c \
  'redis-cli -u "$REDIS_URL" --no-auth-warning KEYS "liq:*" | xargs redis-cli -u "$REDIS_URL" --no-auth-warning DEL'
```
**Attention** : la purge `liq:*` redémarre le warmup au prochain boot (~3.3 min pour 10 wikis).

Utiliser `railway run` (exécute en local avec les variables distantes) et **pas** `railway ssh` : l'image du conteneur n'embarque ni `redis-cli` ni `curl`.

### Interroger l'API Liquipedia quand notre IP est bannie
Le poste de dev prend des **429 Cloudflare** sur `api.liquipedia.net` comme sur `liquipedia.net`. On passe donc par le proxy sortant, avec les variables de la prod et des appels espacés (même IP que le poller) :
```bash
railway run --service app-esportnews sh -c \
  'curl -s -x "$LIQUIPEDIA_HTTP_PROXY" -H "Authorization: Apikey $LIQUIPEDIA_API_KEY" \
   -H "User-Agent: EsportNews/1.0 (contact@esportnews.fr)" \
   "https://api.liquipedia.net/api/v3/match?wiki=<wiki>&limit=3"'
```
Indispensable pour trancher « bug chez nous » vs « donnée absente chez Liquipedia » — c'est ce qui a permis d'établir que Smash n'avait aucun match.

### Monitorer le budget API
```bash
curl -H "Authorization: Bearer <jwt_admin>" \
  https://www.esportnews.fr/api/admin/api-budget | jq
```

---

## 17) Historique de migration

### Migrations terminées
| Étape | Avant | Après | Statut |
|-------|-------|-------|--------|
| Backend | Node.js (`/backend/api`) | Go (`/backend-go`) | ✅ |
| DB | Supabase hosted | Supabase managed (toujours) | ✅ |
| Déploiement | Vercel (full-stack) | Vercel (frontend) + Railway (backend) | ✅ |
| Source data esport | PandaScore + SportDevs | Liquipedia API v3 | ✅ |
| Tables DB esport | `tournaments`, `matches`, `games_pandascore` | Cache Redis uniquement | ✅ |

### Migration PandaScore → Liquipedia — Phases (toutes complètes)
| Phase | Description |
|-------|-------------|
| 0 | Nettoyage code PandaScore/SportDevs |
| 1 | Fondation Liquipedia (service HTTP, budget, poller, webhooks) |
| 2 | Matchs (LiqMatch, 5 endpoints, poller conditions) |
| 3 | Tournois (LiqTournament, 7 endpoints) |
| 4 | Équipes/joueurs (LiqTeam, LiqSquadPlayer, search parallel, favoris) |
| 5 | Live/streams (validation carousel, normalisation streams) |
| 6 | Documentation |
| Post | Activation webhooks + variable d'env budget + scheduler toggle + cleanup frontend (juin 2026) |

> Les docs de planification par phase (`docs/phase*.md`) et `docs/strategie-rate-limiting.md` ont été supprimés une fois la migration terminée (prémisse obsolète « 60 req/h », statuts périmés). **La référence technique à jour est `docs/liquipedia.md`** (état des lieux + architecture complète) ; cette section §10-11 en donne la vue d'ensemble.

### Décisions clés
* **Garder les noms de types `PandaMatch`/`PandaTournament` sur le frontend** : refactor blast-radius énorme pour zéro bénéfice utilisateur. Les `Normalized*` du backend sont construits compatibles.
* **Aucune table DB pour les matchs/tournois** : Liquipedia est la source, Redis le cache. Pas de réplication, pas de divergence.
* **Quota augmenté 60 → 1000** (juin 2026) : permet 16× plus de marge pour les requêtes on-demand. Polling intervals conservés pour rester conservateur.
* **Webhooks + polling en parallèle** : webhooks pour la fraîcheur, polling comme filet de sécurité (refresh forcé si `3× intervalle` écoulé sans webhook).

---

## 18) Pages spécifiques

### 18.1 Page Match (`/match`)
> Remplace l'ancienne route `/live`.

**Calendrier 11 cases** :
* Jour actuel toujours centré (case 6/11)
* Navigation par flèches gauche/droite (offset de 11 jours)
* Date sélectionnée en `bg-[#F22E62]`
* Jour actuel : `bg-bg-tertiary` + bordure rose
* Format : `lun 2 jan` (3 lettres jour + numéro + 3 lettres mois)

**Filtres** :
* Par date (`POST /api/matches/by-date` avec `date=YYYY-MM-DD&game=<acronyme>`)
* Par jeu (`GameSelector` sticky en desktop, accordion en mobile)
* Combinables

**Recherche modale (⌘K)** :
* Style identique à la page Articles
* Modale plein écran `98vw × 90vh`
* 1 match par ligne (`grid-cols-1`)
* Filtre multi-critères : nom, équipe, tournoi, ligue, jeu

**Filtrage automatique** : n'affiche que les matchs avec **2 opponents définis** (`match.opponents.length >= 2 && opponent.name présent`).

**Traductions** :
* `pages_detail.match.title` : Matchs / Matches / Partidos / Spiele / Partite
* `pages_detail.match.prev_dates`, `next_dates`, `today`, `no_matches`

**Composant principal** : `frontend/app/match/MatchPageClient.tsx`. Service : `matchService.getMatchesByDate(date, gameAcronym)`. **Important** : utiliser `URLSearchParams` (pas `FormData`) pour le body, `Content-Type: application/x-www-form-urlencoded`.

#### Politique 404 sur match et tournoi absents (SEO — pas de redirect)
Les pages détail `match/[id]` et `tournois/[id]` **fetchent côté serveur** et appellent `notFound()` (vrai HTTP 404) quand le backend renvoie 404 — jamais de soft-404 (HTTP 200 + contenu "non trouvé"), qui garderait l'URL indexée. **Aucun redirect sur ces pages match et tournoi pour une entité absente** : il n'existe aucun mapping ancien ID PandaScore (numérique) → ID Liquipedia, donc on laisse les vieilles URLs indexées tomber proprement en 404 (Google dé-indexe). **404 uniquement sur un 404 explicite du backend** : une erreur transitoire (timeout/réseau) laisse rendre le client pour ne pas dé-indexer une entité valide. Sur une erreur transitoire, un robot reçoit un 5xx (§5.1). Côté backend, les chemins **avec et sans** `?wiki=` rendent 503 dès qu'un appel amont a échoué (testé dans `handlers/detail_transient_test.go`) ; seule une réponse vide de Liquipedia donne 404. Côté backend, `GET /api/matches/:id` **skip le scan on-demand 10-wikis pour un ID numérique** (un `match2id` Liquipedia est alphanumérique ; un ID numérique ne peut être qu'un `pageid` déjà couvert par le cache, ou un vieil ID PandaScore) → 404 immédiat, budget API préservé.

### 18.2 Panel Admin — Gestion des publicités (`/admin/ads`)

**Auth** : JWT + `admin=true` sur l'utilisateur.

**Fonctionnalités CRUD** :
* Liste avec preview, position, type, lien
* Création : titre, position (1-3), type (image/video), upload image vers R2, lien de redirection
* Modification (cache invalidé après update)
* Suppression (avec confirmation, hard delete)

**Stockage R2** :
* Path : `ads/images/`
* Nommage : `{timestamp}-{random}.{ext}`
* URL : `https://pub-aadef8fdc55f44388929f1cafa8d7293.r2.dev/ads/images/{filename}`

**Affichage frontend** :
* `AdBanner` : pub individuelle (Next/Image, hover overlay, clic ouvre `redirect_link` en `_blank` `noopener,noreferrer`)
* `AdColumn` : colonne droite desktop (max 3 pubs)
* `AdSkeleton` : loading state
* Cache Redis `cache:ads` 1h, invalidé à chaque CUD

**Validation** :
* Backend Go : position 1-3 strict, type ∈ `{image, video}`, url + redirect_link required
* Timeout upload 10 min (`UPLOAD_TIMEOUT`)
* `MAX_UPLOAD_SIZE` : 500 MB par défaut

**Important** :
* ✅ Utiliser `<Image>` Next.js (CORS géré via proxy interne, optimisation auto)
* ❌ Ne pas utiliser `<img>` standard avec URLs R2 (CORS si pas configuré côté R2)

### 18.3 Page détail de match — architecture modulaire par jeu

**Fichiers** : `frontend/app/match/_components/`
```
matchSections.ts                    — registre : SECTION_IDS + PRESETS + PRESET_BY_WIKI
MatchDetailPageClient.tsx           — shell : resolveSections(wiki) → renderSection(id)
sections/
├── shared.tsx                      — MatchSectionProps, TeamLogo, SectionHeader, helpers
├── MatchHeader.tsx, GameResults.tsx, DraftPanel.tsx, PlayerStatsTable.tsx,
│   StreamPlayer.tsx, RostersPanel.tsx, ExternalStatsLinks.tsx   — sections génériques
├── draft.ts, statColumns.ts        — parsing draft + config colonnes stats par wiki
└── valorant/                       — ⚠️ un dossier par jeu à rendu custom
    ├── ValorantGameCards.tsx       — bloc par map : hero + draft + scoreboard
    └── valorantAssets.ts           — mapping statique nom → UUID valorant-api.com
```

**Principe** : chaque wiki mappe vers un preset (liste ordonnée de sections). Une section rend `null` si ses données manquent. Un jeu qui mérite un rendu custom reçoit **son propre dossier** sous `sections/<jeu>/` + son preset ; les sections génériques ne bougent pas. Preset `valorant` : `gameResults` (branché sur `ValorantGameCards`) embarque draft + stats **par map** → pas de sections `draft`/`playerStats` séparées ni de sélecteur « Game N ». La section `matchInfo` (IDs internes) a été supprimée partout.

**Design system Valorant (référence esthétique à décliner pour les autres jeux)** :
* **Bloc par game** = carte « map hero » + panneau attaché dessous (draft + stats de CETTE map).
* **Map hero** : splash de la map en fond full-bleed (~132px desktop, `object-cover`, zoom `scale-105` au hover 700ms) + **dégradé latéral** (bords `#060B13` ~96% → centre ~25%) + léger voile vertical. Scores `text-5xl font-black tabular-nums` : gagnant en accent + `drop-shadow` glow rose, perdant `text-white/45` et côté à `opacity-50`. **Liseré vertical 3px accent côté gagnant** (live : liseré + badge pulsants couleur live). Nom de map au centre en capitales `tracking-[0.25em]` entre deux traits. Game à venir : carte réduite (~84px), splash `grayscale opacity-50`, « À venir ».
* **Draft** : tuiles d'agents (portrait carré ~44px arrondi, dégradé navy en fond, nom en dessous 8px uppercase, hover bordure accent + scale) — home à gauche, away à droite, « VS » discret au centre.
* **Scoreboard** (façon vlr.gg) : un tableau par équipe, header logo + acronyme, portrait d'agent à côté du joueur, tri **ACS décroissant**, colonnes K/D/A séparées, **+/- calculé (K−D)** vert/rose selon signe, KAST arrondi en %, texte 13px, zebra rows. Côte à côte en `xl:` seulement.
* **Header de match épuré** : pills réduites (statut + BO + rescheduled), scoreboard central, une seule ligne d'info (tournoi + date + badge Liquipedia en fin). Fond : splash de la map de la game 1 en **grayscale `opacity-[0.16]`** + dégradé vertical fondu vers `--color-bg-primary` (jeux sans assets : fond uni actuel).
* **Équipes cliquables partout** : bloc logo + nom = `<Link>` via `teamHref()` (`lib/gameLinks.ts`), hover nom → accent. Le score reste hors du lien.
* **Rosters de la page match** (`RostersPanel`) : résolus par `loadOpponentTeams()` (`match/_components/opponentTeams.ts`, testé) = **un seul appel `by-template?template=&wiki=&name=` par opposant**, le backend demandant `[[template::…]] OR [[name::…]]` d'un coup. Pas de second essai côté client, jamais de lookup par id hashé, opposants `solo` ignorés.

**Assets externes par jeu** (CDN publics, pas de CORS, hotlink prévu — mapping statique nom → id dans `<jeu>Assets.ts`, fallback null → dégradé navy, rien ne casse) :
| Jeu | Source | Contenu |
|-----|--------|---------|
| Valorant | `media.valorant-api.com` (via valorant-api.com) | maps (splash/listview/minimap), 29 agents (displayicon/portraits), abilités |
| LoL | Data Dragon (`ddragon.leagueoflegends.com`) | splashs champions (non versionnés), portraits/sorts/items (versionnés `DDRAGON_VER` dans `lolAssets.ts`), items par NOM → id via `item.json` fetché lazy 1× (module cache) |
| CS2 | GitHub raw (`ghostcap-gaming/cs2-map-images`) | screenshots officiels des maps 1920×1080 (mapping statique + fallback `de_<slug>` dans `csAssets.ts`) |
| Dota 2 | Steam CDN (`cdn.steamstatic.com`) + dotaconstants (odota, GitHub raw) | art héros paysage 256×144 + icônes items ; mapping nom affiché → chemin image via `heroes.json`+`items.json` fetchés lazy 1× (~600 KB, module cache, `dotaAssets.ts`) |
| R6 Siege | jsdelivr (`r6operators@2.12.0`) + GitHub raw (`danielwerg/r6data`) | icônes SVG des 81 opérateurs (slug ASCII-normalisé) + backgrounds webp des 25 maps (`r6Assets.ts`) |
| Overwatch | OverFast API (`overfast-api.tekrop.fr/static/maps`) + CDN Blizzard (`d15f34w2p8l1cc.cloudfront.net`) | screenshots des 57 maps + mode de jeu factuel par map + portraits des 52 héros (URLs hashées hardcodées, `owAssets.ts`) |
| CoD / RL / EA FC | aucune (403/404 partout : callofduty.com, fandom, octane.gg) | fallback typographique assumé — dégradé navy + nom de map/arène en grosses capitales. `codAssets.ts`/`rlAssets.ts` sont des points d'entrée vides prêts à être alimentés |

**Spécificités LoL** (`sections/leagueoflegends/`, preset `lol` = même forme que valorant) : pas de variété de maps → **hero = duel de champions** (splash du champion clé de chaque équipe — meilleur impact KDA/dégâts — fondus au centre, côté perdant `grayscale brightness-75`) ; gros chiffres = **kills d'équipe** (le score de game 1-0 n'a pas d'intérêt visuel) ; pastille side **bleu/rouge** (`extradata.teamNside`) à côté de l'acronyme ; bande d'**objectifs comparés** en chips (tours/dragons/barons/hérauts/larves/atakhan/inhibiteurs, valeur dominante en gras teintée par side) ; draft = picks (ordre de rôle top→sup) + **bans barrés** en tuiles réduites grayscale ; scoreboard façon op.gg (portrait champion + 2 sorts + rôle, K/D/A coloré, KP%, CS, or, dégâts, **build d'items en icônes** `lg:` only). `parseDraft` (partagé) lit aussi les clés numérotées `teamNbanK`/`teamNchampionK` (format LoL/Dota). Backdrop du header = splash du champion clé de la game 1 (`lolHeaderBackdrop`).

**Spécificités CS2** (`sections/counterstrike/`, preset `cs`) : **aucune stat joueur sur Liquipedia** (les modules Lua CS2 n'implémentent pas `getPlayersOfMapOpponent` — ADR/KAST/rating vivent sur HLTV, accessible via `match.links` → section `externalLinks`). Le max de data réel = blocs par map (hero screenshot + score en rounds + **mi-temps CT/T en chips** colorées par side : CT `sky-400`, T `orange-400`, depuis `extradata.tNhalfs`/`tNsides`, OT gérées). **⚠️ mapveto : ne pas re-chasser cette donnée** — l'API v3 ne la renvoie PAS pour CS (vérifié empiriquement 2026-07 jusque sur la finale du Major Cologne 2026, zéro occurrence de « veto » dans le payload brut), bien que les modules Lua la calculent pour le rendu wiki. Une strip de veto complète (backend `MapVeto` + `MapVetoStrip` + `flattenVeto`) a été implémentée puis **retirée** pour cette raison (voir historique git si Liquipedia expose la donnée un jour).

**Spécificités Dota 2** (`sections/dota2/`, preset `dota` = même forme que lol) : hero = **duel de héros** (art paysage du héros clé de chaque équipe, même scoring KDA+dégâts que LoL) ; gros chiffres = kills d'équipe ; pastille side **Radiant vert / Dire rouge** (`extradata.teamNside`) ; objectifs en chips (tours/barracks/Roshan, `teamNobjectives`) ; draft = picks + bans barrés en **tuiles paysage 16/9** (l'art héros Dota n'est pas carré), clés `teamNheroK`/`teamNbanK` (fallback `team1hero` ajouté à `parseDraft`) ; scoreboard façon Dotabuff **trié par net worth** (pas de rôles dans les participants) : portrait héros + badge de **niveau**, K/D/A, net worth en ambre, GPM, XPM, LH/DN, dégâts, **items 6 slots + item neutre rond** (`extra.items[].name` → icône Steam), **Aghanim scepter/shard** en icônes bordure bleue (`extra.scepter`/`shard`), **backpack** estompé, facet en tooltip, nom de héros en fallback si joueur non nommé. **`vetophase`** (contrairement à CS, Dota l'expose : 24 étapes ordonnées `{character, team, type, vetoNumber}`) trie picks/bans et numérote les tuiles de picks. `publisherid` → liens **Dotabuff/OpenDota** par game. Données riches (participants/objectives/vetophase) seulement sur les matchs importés BigMatch — les petits events n'ont que picks/bans/side.

**Spécificités R6 Siege** (`sections/rainbowsix/`, câblé sur `wiki === 'rainbowsix'`, preset `default`) : map hero (backgrounds r6data) + scores en rounds ; **bans d'opérateurs** en tuiles barrées (icône SVG + mini-badge atk/def) depuis `extradata.tNbans`/`tNbantypes` (objets Lua à clés numériques, vides sur les petits events, remplis en NAL/ligues majeures) ; **split ATK/DEF** par équipe en chips (`tNhalfs` = `{atk, def}` **agrégé**, PAS des mi-temps séquentielles — pas de H1/H2/OT dans l'API), ordonné par `tNfirstside.rt`. ATK `text-orange-400` / DEF `text-sky-400`. Aucune stat joueur.

**Spécificités Overwatch** (`sections/overwatch/`, câblé sur `wiki === 'overwatch'`, preset `default`) : map hero (screenshots OverFast) + **chip de mode factuel** (Control/Escort/Hybrid/Push/Flashpoint/Clash, sourcé du endpoint /maps d'OverFast, pas deviné) ; **bans de héros** (1 par équipe en OWCS : `team1ban1`/`team2ban1`) en tuiles portrait barrées, badge « 1 » sur le premier ban (`banstart`). Aucune stat joueur.

**Spécificités CoD / RL / EA FC** (rendus légers, presets `default`) : CoD (`callofduty/`) = map + scores uniquement (extradata vide sur 40 matchs sondés, **le mode Hardpoint/SnD n'est PAS dans l'API — ne pas l'inventer**), carte typographique. RL (`rocketleague/`) = arène + buts + **badge OT** (`extradata.ot` = "true"/"t", `otlength` = chaîne "+M:SS" affichée telle quelle) ; opponents souvent `type: "solo"` (1v1, pas de logo/lien). EA FC (`easportsfc/`) = carte de score football, `map` vaut « Game N » (pas un stade, ignoré), **pill tirs au but** depuis `extradata.penaltyscores` `{"1": home, "2": away}` avec clé i18n `penalties` ; un game peut avoir un winner sur score nul (t.a.b.).

Les images de **joueurs pros** n'existent dans aucune de ces APIs (Liquipedia les a mais pas via l'API v3 → coût quota, non implémenté).

**Pour ajouter un rendu custom à un jeu** : 1) créer `sections/<jeu>/` avec `<jeu>Assets.ts` (mapping statique) et le composant de blocs par game, 2) brancher dans `GameResults.tsx` (test sur `match.wiki`), 3) ajouter le preset dans `matchSections.ts`, 4) décliner les éléments du design system ci-dessus (hero d'arène/champ de bataille, tuiles de picks, scoreboard aux colonnes du jeu via `statColumns.ts`).

### 18.4 Page détail tournoi — architecture modulaire par jeu

Même pattern que les matchs, en plus simple (**la data tournoi Liquipedia est game-agnostic** — vérifié empiriquement 2026-07 sur 8 wikis : même schéma partout, extradata par jeu marginale : `maps` (map pool) sur CS, `dpcpoints`/`leagueid` sur Dota, `gamechangers` sur Valo, `mode` sur RL).

**Fichiers** : `frontend/app/tournois/_components/`
```
tournamentSections.ts        — registre : SECTION_IDS + PRESETS (default | solo) + PRESET_BY_WIKI
TournamentDetailPageClient.tsx — shell : resolveSections(wiki) → renderSection(id)
sections/
├── shared.tsx               — TournamentSectionProps + groupMatchesByDate
├── TournamentHeader.tsx, LiveMatches.tsx, BracketSection.tsx,
│   AllMatches.tsx, RostersSection.tsx, RelatedNews.tsx
```

* **Presets** : `default` = header/liveMatches/bracket/allMatches/rosters/relatedNews ; `solo` (easportsfc) = sans rosters (jeux 1v1, pas d'équipes).
* **URLs game-first** : `/<slug>/tournois/<titre>-<id>` (`app/[game]/tournois/[id]/page.tsx`, SSR + metadata + vrai 404, format détaillé en §13). La route legacy `/tournois/[id]` reste servie, son canonical + og:url pointent vers l'URL game-first quand `tournament.wiki` est connu. `tournamentHref()` (`lib/gameLinks.ts`) génère les liens partout (TournamentCard, page jeux, sitemap).
* **Backend** : `GET /api/tournaments/:id?wiki=<wiki|acronyme>` — chemin scoped cache-first puis 1 fetch on-demand (pas de scan 10 wikis) ; 404 seulement si Liquipedia répond vide, **503 si échec transitoire** (429/budget) pour ne pas dé-indexer un tournoi valide (même politique que les matchs).
* La section « Équipes & Rosters » réutilise le `PlayerCard` global et le `SectionHeader` du design system match.

#### Bracket — topologie pilotée par `match2bracketdata`

Le bracket **ne devine jamais** l'arbre : toute la structure vient de `match2bracketdata`, que Liquipedia renvoie sur chaque match (présent dans la réponse par défaut du endpoint `match`, donc `enrichTournamentWithMatches` n'a pas besoin de `query=`). Normalisé en `bracket_data` (`models.LiqBracketData` → `NormalizedBracketData`), consommé par `bracketModel.ts` (web : `app/components/tournaments/`, mobile : `components/tournament-detail/` — même algo, seuls les constantes de taille et les libellés diffèrent).

Champs qui portent l'info :
| Champ | Rôle |
|-------|------|
| `type` | `bracket` = vrai arbre à élimination (**le seul rendu**) · `matchlist` = round plat : suisse, poules, tiebreaker, liste par journée |
| `coordinates.round_index` | Colonne (0-based). Partagée entre upper et lower bracket. |
| `coordinates.match_index_in_round` | **Ordre vertical** dans la colonne, numéroté à travers les deux sections (upper d'abord, puis lower). |
| `coordinates.round_count` / `section_count` | `section_count > 1` = double élimination. |
| `lower_match_ids` | Les matchs qui **alimentent réellement** celui-ci (1 ou 2). Source primaire des traits — mais **souvent vide**, voir ci-dessous. |
| `bracketsection` | `upper` / `lower` → badge UB/LB sur la carte. |
| `bracketindex` | Ordre gauche→droite des *stages* sur la page Liquipedia. |

**⚠️ Deux façons d'écrire un bracket sur Liquipedia — il faut gérer les deux :**

1. **Un seul template** (ex. `CCT/2026/Europe/Series_5`, `Bracket/16`) : un `match2bracketid` unique, `round_index` 0→3, `round_count` correct, et `lowerMatchIds` **rempli**. Tout vient de l'API.
2. **Un mini-bracket par round** (ex. `BLAST/Bounty/2026/Summer`, aussi fréquent sur IEM) : un `match2bracketid` **différent par round**, chacun avec `round_index = 0`, `round_count = 1` et `lowerMatchIds` **vide**. L'API ne déclare alors **aucune** topologie.

Dans le cas 2, la seule source fiable est **l'identité du vainqueur** : un match est alimenté par les matchs du round précédent dont le vainqueur y rejoue (`opponent.id` = `hashStringToInt(nom d'équipe)` côté Go, donc **stable entre matchs**). `linkColumns()` fait exactement ça en fallback.

**Ne JAMAIS inférer les liens par position** (`2j / 2j+1`). Vérifié sur BLAST Bounty 2026 Summer : la vraie paire est **QF0 + QF2 → SF0** (Spirit + FaZe) et QF1 + QF3 → SF1. L'arithmétique d'indices reconstruirait un arbre faux — c'est précisément le bug d'origine. Quand les liens sont dérivés, `reorderForPlanarity()` réordonne la colonne pour que les traits ne se croisent pas (et s'abstient tant qu'un match du round n'a pas de vainqueur, sinon le bracket sauterait à chaque résultat).

Conséquences dans le modèle : les libellés de round viennent de la **position dans la chaîne connectée**, pas de `round_count` (qui vaut 1 partout dans le cas 2 → sinon trois colonnes « Finale »), et un stage qui se révèle alimenté par le précédent perd son séparateur.

**Stages nommés** (`layout.stages`, web + mobile) : un stage = une suite de colonnes reliées par des traits. Son seul nom est la `section` Liquipedia de son premier round (`Play-In`, `Knockout Stage` sur les Worlds 2026, deux `match2bracketid` que rien ne relie). Le titre est affiché au-dessus des colonnes du stage, en brut (pas de traduction, comme les en-têtes de groupes), et **seulement s'il distingue les stages** : un arbre seul (`Playoffs`, `Results`) ou plusieurs arbres sous une même section n'ont pas de titre, et quand des titres existent ils remplacent le sous-titre générique « Phase finale ». Les arbres distincts sont ordonnés comme les groupes : date du premier match puis `bracket_index` — qui repart à 0 à chaque stage de la page (Play-In et Knockout Stage valent tous deux 0), donc seul ne suffit pas. Ce tri classe des arbres entiers, jamais les matchs d'un round.

Règles à ne pas casser :
* **Ne jamais ordonner un round par date** — l'ordre chronologique n'a aucun rapport avec l'ordre du bracket (vérifié : le 1ᵉʳ tour des playoffs CCT sort en M002, M008, M003, M006… en `date ASC`). C'était le bug d'origine : les colonnes étaient triées par date et les connecteurs dessinés par arithmétique d'indices (`prev 2j, 2j+1 → next j`), donc le vainqueur n'était jamais reporté en face du trait.
* **Deux blocs empilés verticalement** : « Phase de groupes » au-dessus (`buildGroupColumns`, colonnes simples), « Phase finale » en dessous (`buildBracketLayout`, l'arbre). Chacun a son propre scroll horizontal ; les sous-titres n'apparaissent que si les deux blocs sont présents. Un match ne peut jamais tomber dans les deux (vérifié : couverture 100 % sur 4 tournois réels).
* **Seul `type: 'bracket'` reçoit des connecteurs.** `matchlist` couvre indistinctement rounds suisses, phases de poules, tiebreakers et listes par journée : **aucun champ ne les distingue**, et aucun signal structurel non plus (vérifié sur `DreamLeague/29` : la colonne « May 13-A » a des équipes jouant 2×, un round suisse CCT non). Aucun n'a d'arbre → colonnes empilées, zéro trait, en-tête = le `section` brut (seul libellé disponible : « Round 3 », « May 13-A », « Tiebreaker »…).
* Corollaire : **la section se masque** seulement si les deux blocs sont vides — donc sans `bracket_data` (cache Redis antérieur), auto-résorbé à l'expiration du cache (TTL détail tournoi 10 min). On ne devine jamais un type depuis `section`.
* Un `section` unique peut contenir tout le bracket (les 15 matchs playoffs CCT sont tous en `section: "Playoffs"`) — **le découpage en rounds vient de `round_index`, pas de `section`**, qui n'est jamais lu.
* Les liens peuvent **sauter une colonne** : en double élimination la finale UB est alignée sur la finale LB, deux rounds à droite de ses parents. Les connecteurs sont donc un **overlay SVG unique** en coordonnées absolues sur toute la grille, pas un SVG par intervalle.
* Position d'un enfant = moyenne des Y de ses parents ; `settle()` comble les slots sans parent connu puis écarte les cellules pour garantir zéro chevauchement.

Tests : `backend-go/internal/models/liquipedia_bracket_test.go` (payloads verbatim) et `frontend/app/components/tournaments/bracketModel.test.ts` (élim. simple, double élim., mini-brackets par round, séparation groupes/arbre, entrée dégradée).

Tournois de référence pour valider à la main (payloads réels déjà sondés) : `CCT/2026/Europe/Series_5` (cs, suisse + `Bracket/16` déclaré), `BLAST/Bounty/2026/Summer` (cs, 3 mini-brackets sans arêtes), `Esports_World_Cup/2026/Western_Europe` (dota2, double élim.), `DreamLeague/29` (dota2, round-robin par journée + playoffs DE).

---

## 19) Conventions de travail

### Code Go
* **Pas de commentaires WHAT** (le code se lit) ; commentaires WHY uniquement quand non-obvious (workaround, contrainte cachée, invariant subtil).
* **Pas de docstrings multi-paragraphes**, une ligne max.
* **Pas d'erreur handling défensif** pour des cas qui ne peuvent pas arriver. Trust the framework.
* **Pas de feature flags / shims rétrocompat** : changer le code directement.
* **Pas de helpers prématurés** : 3 lignes similaires > abstraction prématurée.

### Git
* **Branches** : `liquipedia` (branche de R&D actuelle). `main` = prod, à puller manuellement.
* **Commits atomiques** : 1 commit = 1 changement logique. Découper via `git add -p` au besoin.
* **Messages** : convention `type(scope): description courte` + corps explicatif (Conventional Commits-ish).
  - Types : `feat`, `fix`, `chore`, `docs`, `refactor`, `style`, `test`
  - Scope : `backend`, `frontend`, `mobile`, `infra`, `claude`
* **Pas de `--no-verify`** : si un hook bloque, comprendre pourquoi, ne pas contourner.
* **`gofmt -w`** systématique avant commit (sinon la CI peut râler).

### Données
* **Aucune donnée fictive** sauf demande explicite de l'utilisateur.
* **Aucune donnée esport en DB** : matchs/tournois/équipes vivent uniquement dans Redis.
* **Demander les endpoints API** si besoin d'en consommer un nouveau (cf. section 6 pour les existants).

### Tooling Claude
* **Tâches simples** : éditer directement, pas de plan ni todos
* **Tâches multi-steps** : TodoWrite obligatoire, mise à jour en temps réel
* **Pas de fichiers .md de planning/decisions** : la conversation suffit
* **Pas d'emojis** sauf demande explicite
* **Toujours valider `go build ./...` avant commit**

### Tests
* `internal/testdb.Open` est la seule porte d'entrée des tests Go qui vident une table : sauté sans `TEST_DATABASE_URL`, `t.Fatalf` si l'hôte n'est pas local ou si le nom de la base ne contient pas `test`.
* Les tests de composants tournent en jsdom + testing-library (`// @vitest-environment jsdom` en tête de fichier).
* Les tests d'abonnement ont besoin d'un vrai Postgres (index partiel) et sont sautés sans `TEST_DATABASE_URL` : `TEST_DATABASE_URL=postgres://... go test -p 1 ./internal/...` (`-p 1` car ils vident les mêmes tables). Jamais la base de prod : ils font des `TRUNCATE`.
* Les tests d'authentification (`setupTestDB`) visent en dur `postgres://postgres:postgres@localhost:5432/esportnews_test` et sont **sautés sans le dire** si cette base est absente : ils sont restés cassés des mois sans que personne le voie. Les lancer après toute modif de l'auth.

### Sécurité
* **JWT_SECRET, STRIPE_SECRET_KEY, LIQUIPEDIA_*_SECRET, GOOGLE_WEBHOOK_TOKEN** : jamais en clair dans les logs, jamais en clair dans le code
* **Comparaisons de secrets** : `crypto/subtle.ConstantTimeCompare` (cf. `webhooks.go`, `google_webhook_handler.go`, `stripe_webhook_handler.go`)
* **Webhook validation** : signature/secret obligatoire en prod, désactivable uniquement en dev local
* **Aucun cookie tiers**, aucun tracking comportemental
* **Mots de passe** : bcrypt cost 10, jamais retournés dans une réponse JSON (`json:"-"`)
* **CORS** : whitelist stricte (origines précises + `*-esport-news.vercel.app` pour les previews Vercel)

## 20) Notifications Push (Mobile App)

* **Stack** : Expo Push Service (`https://exp.host/--/api/v2/push/send`) → relais vers **APNs** (iOS) et **FCM V1** (Android). Aucune intégration FCM/APNs directe côté app.

### Chaîne complète

1. `mobile-app/utils/notifications.ts` → `registerForPushNotificationsAsync()` : demande la permission, récupère le token Expo (`getExpoPushTokenAsync({ projectId })`), crée les canaux Android `match-alerts` (importance HIGH) et `content-updates` (DEFAULT).
2. `mobile-app/contexts/AuthContext.tsx` : appelle l'enregistrement **après login** → `POST /api/push-tokens` (`pushTokenService`).
3. Backend `internal/handlers/subscription_match_handler.go` : upsert dans la table **`push_token`** (`token` unique, `user_id`, `platform`, `active`).
4. Backend `internal/services/notification_scheduler.go` (tick **60 s**) → matchs ; `internal/services/content_notification_service.go` (à la création d'un article) → contenus. Envoi via `internal/services/expo_push.go`.

### Les 2 types de notif (il n'en existe pas d'autres)

| Type (`data.type`) | Titre | Déclencheur | Ciblage | Canal Android | Deep link |
|---|---|---|---|---|---|
| `match_start` | « Match en direct » | `begin_at <= now` (primaire, indépendant de Redis) **ou** match présent dans le cache `running` (filet) — flag partagé `notified_start`, jamais de doublon | tokens actifs de l'utilisateur **abonné au match** | `match-alerts` (+ `Priority: high` → APNs 10 / FCM high, bannière heads-up) | `/match/[id]` avec `m2` + `wiki` |
| `new_article` / `new_news` (selon `article.category == "Actus"`) | **le titre de l'article** (en gras), corps = ses premiers mots | création d'un article (`POST /api/admin/articles`, goroutine fire-and-forget, idempotent via `articles.notified_at`) | **broadcast à tous les `push_token` actifs** | `content-updates` | `/article/[slug]` |

* **Aucun gating par préférences** : les colonnes `notifi_push` / `notif_articles` / `notif_news` / `notif_matchs` ne conditionnent plus rien (désactivé explicitement dans les deux services), et l'écran de réglages n'existe plus (`services/notificationService.ts` est exporté mais appelé par aucun écran).
* **Pas de rappel avant match, pas de notif de reschedule** (la colonne `match_subscription.notified_schedule` n'est ni lue ni écrite), **pas de notif tournoi** (les `tournament_subscription` ne servent qu'à auto-créer des `match_subscription`), **pas de notif locale** côté app.
* **Garde-fou anti-rafale** : au-delà de `maxStartNotifLateness` (3 h après `begin_at`), l'abonnement passe `notified_start=true` **sans envoi** — sinon un redémarrage du scheduler pousserait d'un coup des « ça commence ! » sur des matchs finis.
* **Le payload doit porter `m2` + `wiki`** : `GET /api/matches/:id` ne résout à la demande que le `match2id` alphanumérique ; un id numérique ne tombe juste que tant que le match est dans un cache poller. D'où la colonne `match_subscription.match2id` (remplie à l'abonnement, à l'hydratation tournoi, et rattrapée depuis le cache).
* **Redirection au tap** : `hooks/useNotificationDeepLink.ts` (monté dans `app/_layout.tsx`). Utiliser `useLastNotificationResponse` et **pas** seulement `addNotificationResponseReceivedListener`, qui ne capte rien au **démarrage à froid**. La cible est mise en attente tant que `useNavigationContainerRef().isReady()` est faux : au boot, les effets du conteneur de navigation tournent **après** ceux du layout racine, donc un `router.push` immédiat est perdu sans erreur. Un interstitiel AdMob ne peut pas avaler la redirection (écran natif superposé à une navigation déjà faite). **Ne pas utiliser `useRootNavigationState()`** ici : il passe par `useNavigation()` et exige un contexte de navigateur.
* **Extrait article/news** : `description` → `subtitle` → corps aplati (`stripMarkup`), coupé à 25 mots / 160 caractères (`content_notification_service.go`).
* **Pas de vignette dans les notifs** (décision produit) : `richContent.image` demanderait une **Notification Service Extension** iOS (cible native, aucun plugin officiel Expo) — implémentée puis retirée, cf. historique git.
* `game_acronym` stocké côté abonnement vient de `videogame.slug` (donc `cs2`, pas `csgo`) → toute résolution de wiki passe par `models.ResolveWiki` (acronyme | slug | wiki), jamais par `GameWikiMapping` seul.

### ⚠️ Config Expo — source unique = `app.config.js`

* `app.config.js` exporte un **objet statique** → Expo **ignore complètement `app.json`** (pas de merge). `app.json` a été **supprimé** : tout est dans `app.config.js`.
* Plugins requis : `expo-notifications` (ajoute l'entitlement iOS `aps-environment`), `react-native-iap`. **Ne PAS lister `react-native-nitro-modules`** (pas de config plugin → casse le build ; il s'autolink).
* `ios.infoPlist.UIBackgroundModes: ["remote-notification"]` requis.
* Vérifier la config réelle d'un build : `cd mobile-app && ./node_modules/.bin/expo config --type public --json`.

### Credentials

* **iOS** : Push Key APNs (`eas credentials` → iOS) **doit être sur le même Apple Team que le bundle** `com.esportnews-app.mobile` → team **53A66VVR3U (ESPORT NEWS, company)**. (Un ancien key sur le team perso `22W276W7ZG` faisait échouer APNs.)
* **Android** (package `com.esportnewsapp.mobile`) :
  - `mobile-app/google-services.json` (projet Firebase `esport-news-eb60c`) → **public, committé**, activé via `android.googleServicesFile` (guard `fs.existsSync` dans app.config.js).
  - **Clé compte de service FCM V1** uploadée via `eas credentials` → Android → Google Service Account → **Push Notifications (FCM V1)** → **SECRET, jamais committée**. (FCM **Legacy** est mort depuis juin 2024 — slot inutile.)
* Toute config native (entitlement, plist, google-services) impose un **`eas build`** (l'OTA `eas update` ne suffit pas). Le changement de message backend est serveur (Railway, branche `main`).
* **Expo Go utilise les credentials push d'Expo** → les notifs « marchent » en Expo Go mais nécessitent TES credentials APNs/FCM en build standalone. Tester sur **vrai device** (pas simulateur), connecté, abonné à un match.

## 21) Publicités AdMob (Mobile App)

> ⚠️ Distinct des **publicités du site web** (bannières en direct et AdSense, §13). Ici = pubs **interstitielles AdMob** dans l'app mobile via `react-native-google-mobile-ads`.

* **Init** : `app/_layout.tsx` (`mobileAds().initialize()` + ATT iOS via `expo-tracking-transparency`).
* **IDs (publics, embarqués dans le binaire, par plateforme)** — dans `app.config.js` :
  - App ID iOS : `ca-app-pub-4019532498018851~9375398922`
  - App ID Android : `ca-app-pub-4019532498018851~8443596219`
  - Interstitiel iOS : `ca-app-pub-4019532498018851/1689083231` ; Android : `ca-app-pub-4019532498018851/4650288493` (un bloc appartient à une seule app)
  - Même éditeur que l'AdSense du site (§13) ; `frontend/public/app-ads.txt` l'autorise pour les apps, `ads.txt` pour le site.
* **Dev vs prod** : `getInterstitialAdUnitId()` (dans `contexts/AdContext.tsx` et `hooks/useAdPopup.ts`) → `TestIds.INTERSTITIAL` si `__DEV__` (Expo Go/`expo run`, fill 100 %), sinon `Constants.expoConfig.extra.admobInterstitialId`.
* **⚠️ Piège prod (env non uploadé à EAS)** : les vrais IDs sont dans le **`.env` racine gitignoré**, chargé par `app.config.js` via `dotenv`. **EAS cloud respecte `.gitignore` → `.env` n'est PAS uploadé** → `process.env.ADMOB_*` undefined au build → ce sont les **fallbacks `|| "..."` de app.config.js qui partent en prod**. ⇒ **Ces fallbacks doivent TOUJOURS valoir les vrais IDs prod.** (Bug initial : fallback iOS = App ID Android → AdMob refusait de servir.)
* **Déclenchement** : `useAdPopup({ skipIfSubscribed, isSubscribed })` — cooldown 5 min (`adCooldownService`), `requestNonPersonalizedAdsOnly: true`, skip pour abonnés Premium. Écrans index/match/tournoi/article.
* **Gap connu** : consentement UMP/GDPR (`AdsConsent`) **non implémenté** (`requestConsent()` = placeholder) → risque de no-fill EEA (France). Les nouvelles apps/units AdMob peuvent aussi no-fill quelques heures à ~2 j (warm-up).

## 22) Build & Release Mobile (EAS)

* **Profils** (`mobile-app/eas.json`) : `production` (AAB iOS/Android, `autoIncrement` du **build number**, API prod), `preview` (APK installable, distribution interne, **API prod**), `development`.
* **Versioning** : `appVersionSource: "remote"` → EAS gère le **build number** (`autoIncrement`). La **version marketing** (`CFBundleShortVersionString`) vient de `version` dans `app.config.js`.
  - **⚠️ App Store** : on ne peut pas re-soumettre sous une version déjà publiée (erreurs `ITMS-90186` train fermé / `ITMS-90062` version pas supérieure). → **bumper `version`** dans `app.config.js` (ex. `1.0.0` → `1.0.1`) avant un nouveau build iOS.
* **Play Console** exige un **`.aab`** (pas d'APK) en production → profil `production`. L'APK `preview` sert au test device uniquement.
* Commandes : `eas build --platform <ios|android> --profile production` puis (iOS) `eas submit --platform ios --profile production` ou upload manuel du `.aab` (Android).
* `npx` est réécrit en `npm` par un hook local → utiliser les binaires directs (`./node_modules/.bin/expo`, etc.) pour les commandes scriptées.

## 23) Back-office (`admin.esportnews.fr`)

> Refonte de novembre 2026, sur la maquette Claude Design « Back-office Esport News ». **L'API est en prod depuis le 2026-11-25** (`BACKOFFICE_URL=https://admin.esportnews.fr` sur Railway), l'application tourne sur Vercel (équipe `esport-news`, projet `esportnews-backoffice`, dossier racine `backoffice`, Node 24). Relié au dépôt GitHub : chaque push sur `main` le redéploie, même sans changement dans `backoffice/`. Une écriture n'est acceptée que depuis `https://admin.esportnews.fr` (contrôle d'origine) : l'adresse `esportnews-backoffice.vercel.app` ne sert qu'à vérifier qu'un déploiement répond. L'ancien `/admin` du site (§18.2) et ses routes `/api/admin/*` ne changent pas tant que la rédaction n'a pas basculé. Seule exception : les positions pub 1 à 3, voir « Publicités » plus bas.

### Où est le code
* **Application** : `backoffice/` (Next.js 15, pnpm, port 3100 en local), tout en composants client derrière la connexion. Origine à part du site. **Le navigateur ne parle qu'à cette origine** : `next.config.ts` relaie `/api/bo/*` vers le backend (`NEXT_PUBLIC_API_URL`), ce qui rend le cookie de session de première partie où que soit hébergée l'API. `backoffice/README.md` donne la recette locale (Postgres et Redis jetables, jamais la prod) et les conventions.
* **API** : `backend-go/internal/backoffice`, montée sous `/api/bo`. Un fichier par domaine (`articles*.go`, `users*.go`, `push*.go`, `health*.go`, `analytics*.go`, `dashboard.go`, `media.go`, `ads.go`), `schema.go` appliqué à chaque démarrage (idempotent), `routes.go` pour l'enregistrement et les tâches de fond.
* Les classes CSS de `backoffice/app/globals.css` sont celles de la maquette : une page se lit comme sa planche.

### Comptes d'équipe et sessions
* `users.role` : `user`, `reader` (Lecteur), `editor` (Rédacteur), `admin`. `setRole` tient `users.admin` (que lit le site) égal à `role = 'admin'`. Au premier démarrage, tout `admin = true` devient `role = 'admin'`. **Un compte `user` n'ouvre pas le back-office**, quel que soit son mot de passe.
* Matrice des droits : `rolePerms` dans `core.go`, recopiée à l'écran dans `app/(app)/equipe/page.tsx`. Les deux doivent rester identiques. Le rôle est relu en base à chaque requête.
* **Session** : jeton opaque de 12 h dans Redis (`bo:session:<sha256>`), sans rapport avec les JWT du site, porté par un **cookie httpOnly** `bo_session` (`SameSite=Strict`, chemin `/api/bo`, `Secure` dès que `BACKOFFICE_URL` est en https) : aucun script de la page ne le lit, rien n'est dans `localStorage`. Une écriture portée par le cookie doit avoir pour `Origin` celle de `BACKOFFICE_URL` (`sameOrigin`, `cookies.go`) : `SameSite` n'arrête pas un script injecté sur `www.esportnews.fr`, même site que `admin.`. Un `Authorization: Bearer` reste accepté pour les tests et les scripts. **Envois de fichiers** : directement vers le backend avec un laissez-passer de 10 minutes (`POST /api/bo/upload-ticket`, en-tête `Authorization: Upload …`) qui n'ouvre que `/api/bo/upload/*`, car le relais plafonne la taille des corps ; c'est le seul appel qui a besoin du CORS. Fermée au changement de rôle, à la réinitialisation de la double authentification et à celle du mot de passe.
* **Double authentification** (TOTP, RFC 6238) obligatoire : un membre a 24 h après son entrée dans l'équipe (`users.team_since`), ensuite la connexion elle-même le fait passer par l'enrôlement. Secret chiffré en base (AES-GCM, clé dérivée de `BACKOFFICE_SECRET`, à défaut de `JWT_SECRET` : **changer cette clé invalide tous les secrets TOTP**). Dix codes de secours à usage unique, appareil de confiance 30 jours, un code ne sert qu'une fois par fenêtre.
* **Actions lourdes** (`requireSudo` : invitation, changement de rôle, suppression de compte, push manuel, export des comptes) : des identifiants donnés depuis moins de 10 minutes, sinon 403 `reauth_required` et l'interface redemande le code puis rejoue l'appel.
* **Journal d'audit** (`bo_audit_log`, conservé 1 an) : toute écriture passe par `m.audit(...)`. Une nouvelle action s'ajoute aussi dans `backoffice/lib/audit.ts`. La ville du « Depuis » vient de l'en-tête de géolocalisation de l'hébergeur lu par `app/api/geo` : affichage seulement.

### Articles
* `articles.status` : `draft`, `scheduled`, `published` (défaut, donc tout l'existant). **Toute lecture publique filtre `status = 'published'`** (`article_service.go`) ; une nouvelle requête publique sur `articles` doit le faire aussi.
* `created_at` reste la date de publication partout sur le site : elle est posée à `now()` quand un brouillon ou un article programmé sort, jamais modifiée ensuite. Le slug est figé dès la première publication.
* Une tâche publie chaque minute les articles programmés échus (prise atomique, sûre à plusieurs instances) et envoie le push si `notify_on_publish` est vrai.
* Un rédacteur ne modifie que ses articles (`author_id`, ou à défaut signature égale à son nom ou à une graphie de sa fiche auteur). `POST /api/bo/articles/:id/purge-cache` vide le cache Redis d'un article. Chaque enregistrement laisse une version (`bo_article_version`, 30 par article). Le corps n'est réécrit que s'il a changé, dans les colonnes que remplit l'éditeur historique (`article_content`, `content`, `content_white`, `content_black`).

### Auteurs
* Table `author` (adresse de la page `/auteurs/<slug>`, nom affiché, autres signatures, compte d'équipe), reprise une fois de l'ancienne liste codée en dur et gérée dans l'écran Équipe. `GET /api/authors` (public, sans le compte) est fait pour que le site abandonne `frontend/app/lib/authors.ts` : **tant que le site n'a pas basculé, une fiche créée ici n'a pas encore de page**, il faut aussi l'ajouter à ce fichier.

### Utilisateurs
* **Premium offert** (`users.premium_gifted`) : toute écriture de `users.premium` passe par `premiumUnlessGifted` (`services/account_lifecycle.go`), y compris les notifications Apple et Google et Stripe. Une nouvelle écriture de `premium` doit passer par là, sinon la vérification quotidienne retire un Premium offert.
* **Suppression** : `AuthService.PurgeAccount`, partagée entre le back-office et la suppression depuis le site ou l'app. Elle retire aussi jetons push, abonnements et double authentification, et laisse une ligne sans donnée personnelle dans `bo_deleted_account`.
* `users.last_seen_at` (au plus une écriture toutes les 10 min, sur `/auth/me`, le refresh et la connexion), `users.signup_source` (`ios`, `android`, `web`, NULL pour les comptes d'avant), `users.iap_checked_at` (dernière réponse d'un store).

### Notifications push
* Chaque envoi laisse une ligne dans `bo_push_log` (`article` avec `ref` = id de l'article, `match` avec `ref` = match2id, `manual`) et ses tickets Expo dans `bo_push_ticket`. Une tâche relit les accusés toutes les 2 minutes, à partir de 15 minutes après l'envoi (Expo les efface au bout de 24 h), et désactive les appareils signalés `DeviceNotRegistered`.
* Réglages dans `bo_setting` : `push.notify_new_article_default` (valeur par défaut de la case de l'éditeur) et `push.match_live_alert_enabled`. Coupée, l'alerte « Match en direct » marque quand même l'abonnement comme notifié : la rallumer n'envoie aucun rattrapage.
* `EXPO_PUSH_BASE_URL` détourne Expo vers une adresse locale : **obligatoire en local**, jamais en prod.

### Publicités
* `ad_spot` : un emplacement = une clé stable (`sidebar-1..3`, `article-bottom`, `mobile-1`, créés au démarrage). Mode `adsense` (défaut), `custom` (image ou vidéo, lien https, fenêtre de dates) ou `off`.
* **`GET /api/ad-spots`** (public, sans authentification) est le contrat lu par le site (`frontend/app/lib/adSpots.ts`) : `{spots: {<clé>: {mode, format, adsense_slot, creative}}}`, dates déjà résolues, cache Redis d'une heure borné à la prochaine date et purgé à chaque écriture. L'identifiant éditeur AdSense reste dans le code du site.
* Tant que le site garde son repli sur `/api/ads`, `sidebar-1..3` sont recopiés toutes les 30 s dans l'ancienne table `ads` : **l'ancien écran `/admin/ads` n'a plus la main sur ces positions**. À retirer (`startAdJobs`, `syncLegacyAdsNow`) quand le site ne lira plus `/api/ads`.

### Santé du système, analytics, tableau de bord
* `GET /api/bo/health` assemble au plus une fois par minute une carte par service. **Une source sans identifiants répond `unconfigured` avec les variables à définir, jamais un chiffre.** Le proxy n'est sondé que par une connexion TCP : rien n'est envoyé à Liquipedia.
* Analytics : Vercel Web Analytics, et rien d'autre pour le trafic du site (le suivi maison `page_views` doit être supprimé, CLIENTS-280 : ne rien bâtir dessus) ; Search Console (service account) ; téléchargements App Store (rapports de ventes) et Google Play (rapports mensuels du bucket), rapatriés en tâche de fond dans `bo_store_downloads`. Les quarante derniers articles sont vérifiés chaque jour dans l'index Google (`bo_gsc_inspection`).
* Piège GORM : un `?` dans une chaîne SQL (expression régulière) est pris pour un paramètre. Passer le motif en argument.

### Variables d'environnement (backend)
| Variable | Rôle |
|----------|------|
| `BACKOFFICE_URL` | Origine du back-office (CORS, liens d'invitation et de mot de passe). Défaut `http://localhost:3100` |
| `BACKOFFICE_SECRET` | Clé de chiffrement des secrets TOTP. Vide = dérivée de `JWT_SECRET` |
| `SITE_URL` | Site public, pour les liens et l'inspection d'index. Défaut `https://www.esportnews.fr` |
| `GOOGLE_OAUTH_CLIENT_ID` | Bouton « Continuer avec Google » (masqué si vide) |
| `VERCEL_API_TOKEN`, `VERCEL_PROJECT_ID`, `VERCEL_TEAM_ID` | Dernier déploiement et Web Analytics |
| `GSC_SITE_URL`, `GSC_CREDENTIALS_JSON` | Propriété Search Console (`sc-domain:esportnews.fr`) et clé JSON d'un compte de service ajouté comme utilisateur de la propriété |
| `RAILWAY_API_TOKEN`, `RAILWAY_SERVICE_ID`, `RAILWAY_ENVIRONMENT_ID`, `RAILWAY_PROJECT_ID` | Carte Railway |
| `UPSTASH_EMAIL`, `UPSTASH_API_KEY`, `UPSTASH_DATABASE_ID` | Lignes Upstash de la carte Redis |
| `APPSTORE_CONNECT_KEY_ID`, `APPSTORE_CONNECT_ISSUER_ID`, `APPSTORE_CONNECT_KEY_CONTENT`, `APPSTORE_CONNECT_VENDOR_ID`, `APPSTORE_CONNECT_APP_SKU` | Téléchargements iOS (clé d'équipe App Store Connect avec accès aux ventes, distincte de la clé d'achats intégrés) |
| `PLAY_REPORTS_BUCKET`, `PLAY_REPORTS_CREDENTIALS_JSON` | Installations Android (bucket `pubsite_prod_rev_…` de la Play Console) |

`RESEND_API_KEY` doit être une clé « Full access » pour la carte Resend (une clé d'envoi seul la laisse « non connectée »). Côté application : `NEXT_PUBLIC_API_URL` (cible du relais `/api/bo` et des envois de fichiers, lue au build) et `NEXT_PUBLIC_SITE_URL`.

### Tests
`TEST_DATABASE_URL=postgres://…/esportnews_test go test -p 1 ./...` (`-p 1` : plusieurs paquets vident les mêmes tables). Les clients externes ne sont testés que contre des faux serveurs locaux : aucun n'a encore été appelé avec de vrais identifiants.

- Demander dans le chat les endpoints des api quand il y'a besoin.
- Ne jamais mettre de données fictive SAUF si je te le dis.
