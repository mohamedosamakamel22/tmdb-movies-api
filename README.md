# TMDB Movies API

A production-grade, fully-featured REST API built with **NestJS** that syncs movie data from [The Movie Database (TMDB)](https://www.themoviedb.org/), stores it in PostgreSQL, and exposes endpoints for browsing, searching, rating, and managing watchlists — all secured with JWT authentication and cached via Redis.

## Table of Contents

- [Features](#features)
- [Architecture](#architecture)
- [Tech Stack](#tech-stack)
- [Quick Start (Docker)](#quick-start-docker)
- [Local Development](#local-development)
- [Environment Variables](#environment-variables)
- [API Documentation](#api-documentation)
- [API Endpoints](#api-endpoints)
- [Running Tests](#running-tests)
- [Project Structure](#project-structure)
- [Design Decisions](#design-decisions)

---

## Features

| Feature | Description |
|---|---|
| **TMDB Sync** | Auto-syncs popular, top-rated, now-playing, and upcoming movies daily via cron + on startup |
| **Browse Movies** | Paginated listing with full-text search |
| **Filter by Genre** | Filter movies by genre ID (Action, Thriller, Horror, etc.) |
| **Additional Filters** | Filter by year, original language, sort by popularity / release date / rating |
| **Movie Rating** | Authenticated users rate movies 1–10; community average shown on all list/detail endpoints |
| **Watchlist** | Add/remove movies from personal watchlist; toggle as favorite |
| **JWT Auth** | Register + login; Bearer token secures write endpoints |
| **Redis Cache** | Movie listings (5 min TTL), genres (1 hr TTL), individual movies (10 min TTL) |
| **Rate Limiting** | 20 req/sec short burst, 200 req/min sustained via `@nestjs/throttler` |
| **Swagger Docs** | Interactive API docs at `http://localhost:8080/docs` |
| **Docker** | Single `docker-compose up` spins up API + PostgreSQL + Redis |
| **Unit Tests** | ≥85% coverage across all services and controllers |

---

## Architecture

```
┌─────────────┐     HTTP      ┌─────────────────────────────────────────┐
│   Client    │ ──────────── │           NestJS API (port 8080)         │
└─────────────┘              │                                           │
                             │  ┌──────────┐  ┌──────────┐  ┌────────┐ │
                             │  │  Auth    │  │  Movies  │  │  Sync  │ │
                             │  └──────────┘  └──────────┘  └────────┘ │
                             │  ┌──────────┐  ┌──────────┐             │
                             │  │  Genres  │  │  Users   │             │
                             │  └──────────┘  └──────────┘             │
                             └────────┬────────────┬────────────────────┘
                                      │            │
                             ┌────────▼──┐  ┌──────▼──────┐  ┌──────────────┐
                             │ PostgreSQL │  │    Redis    │  │  TMDB API    │
                             │  (data)   │  │   (cache)   │  │  (source)    │
                             └───────────┘  └─────────────┘  └──────────────┘
```

### Module Breakdown

| Module | Responsibility |
|---|---|
| `AuthModule` | JWT registration, login, strategy, guards |
| `UsersModule` | User entity + service (used by Auth) |
| `MoviesModule` | Movie CRUD, rating, watchlist — the core domain |
| `GenresModule` | Genre listing and cache |
| `SyncModule` | TMDB API client + sync orchestration + daily cron |

### Caching Strategy

- **Read-through cache**: every `GET /movies` request checks Redis first
- **Cache key**: built from all query parameters + user ID for personalised results
- **Invalidation**: on any write (rate, watchlist add/remove), affected keys are purged
- **TTLs**: movie lists = 5 min, individual movies = 10 min, genres = 1 hr

---

## Tech Stack

| Layer | Technology |
|---|---|
| Framework | NestJS 10 (Node.js) |
| Language | TypeScript 5 |
| Database | PostgreSQL 15 (via TypeORM 0.3) |
| Cache | Redis 7 (via `cache-manager-redis-yet`) |
| Auth | JWT + Passport.js |
| API Docs | Swagger / OpenAPI 3 |
| HTTP Client | Axios (TMDB API calls) |
| Scheduling | `@nestjs/schedule` (node-cron) |
| Rate Limiting | `@nestjs/throttler` |
| Testing | Jest + `@nestjs/testing` |
| Containerisation | Docker + Docker Compose |

---

## Quick Start (Docker)

### Prerequisites

- Docker Desktop ≥ 4.x
- A free TMDB API key → [Get one here](https://www.themoviedb.org/settings/api)

### Steps

```bash
# 1. Clone the repository
git clone <repo-url>
cd tmdb-movies-api

# 2. Set your TMDB API key
echo "TMDB_API_KEY=your_api_key_here" > .env

# 3. Launch everything
docker-compose up --build

# The API is now running at http://localhost:8080
# Swagger docs:          http://localhost:8080/docs
# API base path:         http://localhost:8080/api/v1
```

On first start, the app automatically syncs genres and the first 10 pages (~200 movies per category) from TMDB. This takes ~30 seconds.

---

## Local Development

```bash
# Install dependencies
npm install

# Copy environment file
cp .env.example .env
# Edit .env and add your TMDB_API_KEY, and point DB/Redis to localhost

# Start PostgreSQL and Redis (using dev compose)
docker-compose -f docker-compose.dev.yml up postgres redis -d

# Start the app in watch mode
npm run start:dev
```

---

## Environment Variables

| Variable | Default | Description |
|---|---|---|
| `PORT` | `8080` | HTTP port |
| `API_PREFIX` | `api/v1` | URL prefix for all routes |
| `NODE_ENV` | `development` | Node environment |
| `DB_HOST` | `localhost` | PostgreSQL host |
| `DB_PORT` | `5432` | PostgreSQL port |
| `DB_USERNAME` | `postgres` | PostgreSQL user |
| `DB_PASSWORD` | `postgres` | PostgreSQL password |
| `DB_NAME` | `tmdb_movies` | Database name |
| `REDIS_HOST` | `localhost` | Redis host |
| `REDIS_PORT` | `6379` | Redis port |
| `REDIS_TTL` | `300` | Default cache TTL in seconds |
| `JWT_SECRET` | *(required)* | JWT signing secret |
| `JWT_EXPIRES_IN` | `7d` | JWT expiry |
| `TMDB_API_KEY` | *(required)* | Your TMDB v3 API key |
| `TMDB_READ_ACCESS_TOKEN` | *(required)* | Your TMDB v4 Bearer token (used for all API calls) |
| `TMDB_BASE_URL` | `https://api.themoviedb.org/3` | TMDB base URL |
| `SYNC_ON_STARTUP` | `true` | Auto-sync on boot |
| `SYNC_PAGES` | `10` | Pages to fetch per TMDB endpoint |

---

## API Documentation

Interactive Swagger UI is available at:
```
http://localhost:8080/docs
```

### Authentication Flow

```
POST /api/v1/auth/register  →  returns { accessToken, user }
POST /api/v1/auth/login     →  returns { accessToken, user }

# Use token as: Authorization: Bearer <accessToken>
```

---

## API Endpoints

### Auth

| Method | Path | Auth | Description |
|---|---|---|---|
| POST | `/api/v1/auth/register` | Public | Register new user |
| POST | `/api/v1/auth/login` | Public | Login, get JWT |
| GET | `/api/v1/auth/me` | Required | Get current user |

### Movies

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/api/v1/movies` | Optional | List movies (paginated, filtered) |
| GET | `/api/v1/movies/:id` | Optional | Get movie by UUID or TMDB ID |
| GET | `/api/v1/movies/me/watchlist` | Required | Get your watchlist |
| POST | `/api/v1/movies/:id/rate` | Required | Rate a movie (1-10) |
| DELETE | `/api/v1/movies/:id/rate` | Required | Remove your rating |
| POST | `/api/v1/movies/:id/watchlist` | Required | Add to watchlist |
| PUT | `/api/v1/movies/:id/watchlist` | Required | Update watchlist entry |
| DELETE | `/api/v1/movies/:id/watchlist` | Required | Remove from watchlist |

#### Movie List Query Parameters

| Parameter | Type | Description |
|---|---|---|
| `page` | number | Page number (default: 1) |
| `limit` | number | Items per page (default: 20, max: 100) |
| `search` | string | Full-text search on title/overview |
| `genreId` | number | Filter by genre ID |
| `language` | string | Filter by language code (e.g. `en`) |
| `year` | number | Filter by release year |
| `sortBy` | enum | `popularity` \| `releaseDate` \| `title` \| `tmdbVoteAverage` \| `averageRating` \| `ratingsCount` |
| `sortOrder` | enum | `ASC` \| `DESC` |

### Genres

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/api/v1/genres` | Public | List all genres |

### Sync

| Method | Path | Auth | Description |
|---|---|---|---|
| POST | `/api/v1/sync` | Required | Trigger full sync |
| POST | `/api/v1/sync/genres` | Required | Sync genres only |
| POST | `/api/v1/sync/movies` | Required | Sync movies only |

---

## Running Tests

```bash
# Run all tests
npm test

# Run with coverage report
npm run test:cov

# Run in watch mode
npm run test:watch
```

Target coverage: **≥85%** for statements, functions, lines, and branches.

---

## Project Structure

```
src/
├── auth/                    # JWT authentication
│   ├── decorators/          # @Public() decorator
│   ├── dto/                 # LoginDto, RegisterDto
│   ├── guards/              # JwtAuthGuard, OptionalJwtAuthGuard
│   ├── strategies/          # Passport JWT strategy
│   ├── auth.controller.ts
│   ├── auth.service.ts
│   └── auth.module.ts
├── common/                  # Shared utilities
│   ├── decorators/          # @CurrentUser(), @ApiPaginatedResponse()
│   ├── filters/             # GlobalExceptionFilter
│   ├── interceptors/        # TransformInterceptor (response envelope)
│   └── pagination/          # PaginationDto, PaginatedResponseDto
├── config/                  # configuration.ts (typed config factory)
├── genres/                  # Genre listing + cache
│   ├── entities/genre.entity.ts
│   ├── genres.controller.ts
│   ├── genres.service.ts
│   └── genres.module.ts
├── movies/                  # Core domain: movies, ratings, watchlist
│   ├── dto/                 # FilterMoviesDto, RateMovieDto, WatchlistDto
│   ├── entities/            # Movie, Rating, Watchlist entities
│   ├── movies.controller.ts
│   ├── movies.service.ts
│   └── movies.module.ts
├── sync/                    # TMDB data ingestion
│   ├── tmdb.service.ts      # TMDB API client (Axios)
│   ├── sync.service.ts      # Orchestrates sync + cron job
│   ├── sync.controller.ts   # Manual trigger endpoints
│   └── sync.module.ts
├── users/                   # User entity + service
│   ├── entities/user.entity.ts
│   ├── users.service.ts
│   └── users.module.ts
├── app.module.ts            # Root module (wires everything)
└── main.ts                  # Bootstrap + Swagger setup
```

---

## Design Decisions

### Why PostgreSQL + TypeORM?

Relational data (movies ↔ genres many-to-many, users ↔ ratings, users ↔ watchlist) maps cleanly to relational tables. TypeORM's `QueryBuilder` gives fine-grained control for the rating aggregation subqueries without N+1 problems.

### Why Redis for caching?

Movie listings are read-heavy and expensive (joins + aggregations). Redis allows sub-millisecond cache reads. Cache keys embed query parameters and user ID so personalised results (user ratings, watchlist status) are cached per-user.

### Why `onUpdate` with `orUpdate`?

TMDB data changes (vote counts, popularity). Using `INSERT ... ON CONFLICT DO UPDATE` (PostgreSQL upsert) lets us re-run the sync idempotently without duplicates or separate SELECT queries.

### Scalability

- **Paginated TMDB fetching**: `SYNC_PAGES` env var controls how many pages to ingest; increase to widen coverage.
- **Batched DB writes**: movies are written in chunks of 100 inside a transaction to balance throughput and memory.
- **Horizontal scaling**: stateless app layer; Redis and PostgreSQL are external — scale app instances behind a load balancer freely.
- **Future**: Add a BullMQ job queue for background sync without blocking the HTTP server.

### Security

- Passwords hashed with **bcrypt** (salt rounds = 12)
- JWT tokens signed with configurable secret and expiry
- All write endpoints require valid Bearer token
- Rate limiting prevents abuse
- Input validation via `class-validator` + `ValidationPipe` with `whitelist: true`
- Non-whitelisted fields are stripped, never passed to services
