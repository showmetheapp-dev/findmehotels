# FindMeHotels

AI-powered hotel booking concierge that uses conversational AI to understand your travel needs and generate personalized hotel recommendation pages.

## How It Works

1. **Chat** — Describe your ideal trip in natural language
2. **Extract** — Claude interprets your intent and extracts search parameters (destination, dates, guests, preferences)
3. **Search** — OTA adapter queries hotel inventory (mock adapter for dev, pluggable for production)
4. **Curate** — Claude selects 3 best hotels across tiers: Premium, Balanced, Budget — with personalized rationale
5. **Generate** — Claude writes custom React pages for each tier, compiled via E2B sandbox into standalone HTML
6. **Present** — Beautifully designed, per-tier recommendation pages served from Redis cache

## Architecture

```
Browser
  |
  v
Next.js 14 (App Router)
  |
  ├── /api/chat          — SSE streaming chat with Claude (intent extraction)
  ├── /api/search-hotels — OTA adapter → hotel inventory
  ├── /api/curate-hotels — Claude selects 3-tier picks with rationale
  ├── /api/generate-pages — Parallel page gen (Claude + E2B sandbox)
  └── /booking/[id]/[tier] — Serves generated HTML pages
  |
  ├── PostgreSQL (Prisma) — Users, sessions, messages, search history, curations
  └── Redis — Generated page cache (2h TTL), rate limiting
```

### Key Design Decisions

- **Prisma 6** — v7 breaks `@auth/prisma-adapter` compatibility
- **JWT sessions** — Simpler than database sessions for dev; no round-trip to DB on every request
- **E2B Code Interpreter** — Sandboxed TSX compilation. Claude generates React code, E2B compiles to static HTML via Vite
- **Fallback renderer** — Pre-built HTML templates per tier (no external API needed) when E2B compilation fails
- **OTA adapter pattern** — `MockOTAAdapter` for dev with deterministic seeded data; swap to real OTA APIs in production

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Framework | Next.js 14 (App Router) |
| UI | React 18, Tailwind CSS |
| AI | Anthropic Claude (claude-sonnet-4-6) |
| Code Sandbox | E2B Code Interpreter |
| Database | PostgreSQL 16 + Prisma 6 |
| Cache | Redis 7 |
| Auth | NextAuth.js (JWT strategy) |

## Prerequisites

- Node.js 18+
- Docker & Docker Compose
- [Anthropic API key](https://console.anthropic.com/)
- [E2B API key](https://e2b.dev/) (for dynamic page generation)

## Getting Started

### 1. Clone and install

```bash
git clone https://github.com/showmetheapp-dev/findmehotels.git
cd findmehotels
npm install
```

### 2. Configure environment

```bash
cp .env.example .env
```

Edit `.env` with your values:

```env
DATABASE_URL=postgresql://postgres:postgres@localhost:5433/hotel_ai
REDIS_URL=redis://localhost:6379
NEXTAUTH_URL=http://localhost:3080
NEXTAUTH_SECRET=<run: openssl rand -base64 32>
ANTHROPIC_API_KEY=<your-key>
E2B_API_KEY=<your-key>
OTA_ADAPTER=mock
```

### 3. Start everything

```bash
make dev
```

This runs:
1. `docker compose up` — PostgreSQL (port 5433) + Redis (port 6379)
2. `prisma migrate dev` — Applies database migrations
3. `next dev -p 3080` — Starts the dev server

Open [http://localhost:3080](http://localhost:3080) and sign in as "John Doe" (dev credentials).

### Other commands

```bash
make infra-up       # Start only Docker services
make infra-down     # Stop Docker services
make db-studio      # Open Prisma Studio (DB browser)
make clean          # Nuke containers, volumes, and caches
make logs           # Tail Docker logs
```

## Project Structure

```
app/
  api/
    auth/[...nextauth]/  — NextAuth route handler
    chat/
      route.ts           — SSE streaming chat endpoint
      session/route.ts   — Load latest chat session
    search-hotels/       — OTA search endpoint
    curate-hotels/       — Claude curation endpoint
    generate-pages/      — Parallel page generation (SSE)
    health/              — Health check
  booking/[sessionId]/[tier]/  — Generated page viewer
  login/                 — Dev login page
  page.tsx               — Main chat UI

components/
  chat/
    MessageBubble.tsx    — Chat message bubble
    SearchParamsCard.tsx — Extracted search params display
    RecommendationsCard.tsx — 3-tier hotel recommendations
  Providers.tsx          — NextAuth session provider

lib/
  auth.ts               — NextAuth configuration
  prisma.ts             — Prisma client singleton
  redis.ts              — Redis client singleton
  anthropic.ts          — Anthropic SDK singleton
  ota/
    adapter.ts           — OTA interface definition
    mock.ts              — Mock hotel data adapter
  page-generator.ts     — Claude code generation orchestrator
  e2b-compiler.ts       — E2B sandbox TSX compiler
  page-cache.ts         — Redis page cache (store/get)
  fallback-renderer.ts  — Pre-built HTML template renderer

prisma/
  schema.prisma          — Database schema
  migrations/            — Migration history
```

## Database Schema

- **User** — NextAuth user (id, name, email)
- **ChatSession** — Conversation thread per user
- **Message** — Individual messages with contentType (text, search-params-card, recommendations-card)
- **HotelSearch** — Search parameters + raw OTA results
- **CurationResult** — Claude's 3-tier selection with rationale

## Authentication

**Development:** Hardcoded "John Doe" user via `CredentialsProvider`. No password required — click "Sign in" and you're in.

**Production:** Swap to Google OAuth by setting `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in `.env`. The NextAuth config in `lib/auth.ts` already has the provider scaffolded.

## Deployment

A `render.yaml` is included for deploying to [Render](https://render.com):

```bash
# Render will auto-detect the render.yaml blueprint
# Services: web server, PostgreSQL, Redis
```

Required environment variables for production:
- `ANTHROPIC_API_KEY`
- `E2B_API_KEY`
- `NEXTAUTH_SECRET` (strong random value)
- `NEXTAUTH_URL` (your production URL)
- `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`
- `DATABASE_URL` (auto-set by Render PostgreSQL)
- `REDIS_URL` (auto-set by Render Redis)

## Security Notes

- `.env` is gitignored — never commit API keys
- Generated HTML pages are rendered in sandboxed iframes (`sandbox="allow-scripts"`)
- All user/LLM-controlled strings in the fallback renderer are HTML-escaped to prevent XSS
- Security headers configured: `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`
- API error responses do not leak internal details
- Rate limiting on page generation endpoint (3 requests per 5 minutes per user)
- The dev-only fake auth (`CredentialsProvider`) must be replaced with real OAuth before production deployment

## License

Private — All rights reserved.
