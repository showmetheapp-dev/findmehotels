# AI Hotel Booking App — Requirements & Architecture Plan

> **Decisions locked in:**
> OTA = Mock adapter (swap-ready for Expedia) | Page Gen = True code generation via Claude API + E2B sandbox | Auth = Google OAuth via NextAuth.js | Scope = Recommendation pages only (no booking completion) | Page lifetime = Session-scoped, TTL 2 hours, Redis only

---

## System Architecture

```
User (Google Login → Chat UI)
        ↓
Next.js App Router (Render.com)
        ↓
POST /api/chat
  └─→ Claude (intent extraction) → clarifying questions OR structured SearchParams
        ↓
POST /api/search-hotels
  └─→ MockOTAAdapter → normalized Hotel[]  (Expedia-ready via OTAAdapter interface)
        ↓
POST /api/curate-hotels
  └─→ Claude (curation) → { premium, balanced, budget } selection + rationale
        ↓
POST /api/generate-pages
  └─→ PageGenerationAgent
        ├─→ Claude API (tool_use) generates full TSX string per tier
        └─→ E2B Sandbox (×3 in parallel)
              ├─ compile TSX → static HTML+CSS via Vite
              └─ return rendered HTML string
                    ↓
                Redis (key: page:{sessionId}:{tier}, TTL: 7200s)
                    ↓
GET /booking/[sessionId]/[tier]
  └─→ Fetch HTML from Redis → serve in full-page iframe
      (returns "expired" page if TTL elapsed)
```

---

## Tech Stack

| Layer | Choice | Notes |
|---|---|---|
| Frontend | Next.js 14 (App Router), React, Tailwind CSS | |
| Backend | Next.js API Routes (Node.js) | |
| Database | Postgres via Render managed DB | Persistent: users, sessions, messages |
| Cache / Page Store | Redis via Render managed Redis | Generated HTML, TTL 2hr |
| ORM | Prisma | |
| Auth | NextAuth.js + Google OAuth | Required before chat |
| LLM | Anthropic `claude-sonnet-4-6` | Intent + curation + code gen |
| Code Agent | Anthropic API with `tool_use` | Agent writes TSX |
| Sandbox | E2B Code Interpreter | Compiles TSX → static HTML safely |
| OTA | `MockOTAAdapter` (swap-ready) | Realistic fake data, same interface as Expedia |
| Deployment | Render.com | Web Service + Postgres + Redis |

---

## Complete DB Schema (Prisma)

```prisma
// prisma/schema.prisma

generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

// NextAuth required tables
model Account {
  id                String  @id @default(cuid())
  userId            String
  type              String
  provider          String
  providerAccountId String
  refresh_token     String?
  access_token      String?
  expires_at        Int?
  token_type        String?
  scope             String?
  id_token          String?
  session_state     String?
  user              User    @relation(fields: [userId], references: [id], onDelete: Cascade)
  @@unique([provider, providerAccountId])
}

model User {
  id            String        @id @default(cuid())
  name          String?
  email         String?       @unique
  emailVerified DateTime?
  image         String?
  accounts      Account[]
  authSessions  AuthSession[]
  chatSessions  ChatSession[]
}

model AuthSession {
  id           String   @id @default(cuid())
  sessionToken String   @unique
  userId       String
  expires      DateTime
  user         User     @relation(fields: [userId], references: [id], onDelete: Cascade)
}

model VerificationToken {
  identifier String
  token      String   @unique
  expires    DateTime
  @@unique([identifier, token])
}

// App tables
model ChatSession {
  id          String          @id @default(cuid())
  userId      String
  createdAt   DateTime        @default(now())
  updatedAt   DateTime        @updatedAt
  status      String          @default("active") // active | completed | expired
  user        User            @relation(fields: [userId], references: [id])
  messages    Message[]
  hotelSearch HotelSearch?
  curation    CurationResult?
}

model Message {
  id            String      @id @default(cuid())
  chatSessionId String
  role          String      // "user" | "assistant"
  content       String
  contentType   String      @default("text") // "text" | "search-params-card" | "recommendations-card"
  metadata      Json?       // structured data for special card types
  createdAt     DateTime    @default(now())
  chatSession   ChatSession @relation(fields: [chatSessionId], references: [id])
}

model HotelSearch {
  id            String          @id @default(cuid())
  chatSessionId String          @unique
  destination   String
  checkIn       DateTime
  checkOut      DateTime
  adults        Int
  children      Int
  rooms         Int
  preferences   Json?           // string[]
  rawResults    Json?           // Hotel[] from OTA
  createdAt     DateTime        @default(now())
  chatSession   ChatSession     @relation(fields: [chatSessionId], references: [id])
  curation      CurationResult?
}

model CurationResult {
  id            String      @id @default(cuid())
  chatSessionId String      @unique
  searchId      String      @unique
  premiumId     String
  balancedId    String
  budgetId      String
  premiumData   Json        // full Hotel object
  balancedData  Json
  budgetData    Json
  rationale     Json        // { premium: string, balanced: string, budget: string }
  createdAt     DateTime    @default(now())
  chatSession   ChatSession @relation(fields: [chatSessionId], references: [id])
  search        HotelSearch @relation(fields: [searchId], references: [id])
}
```

> Generated pages are **not** stored in Postgres. They live in Redis only.
> Key pattern: `page:{chatSessionId}:{tier}` → HTML string, TTL 7200s.

---

## Milestones

---

### Milestone 1: Foundation, Auth & Deployment ✅ COMPLETE

**Goal:** Deployed Next.js app on Render with Google login and a working chat shell.

**Requirements:**
- `create-next-app` with App Router + TypeScript + Tailwind
- NextAuth.js with Google OAuth provider
  - `/login` page — unauthenticated users redirected here from everywhere
  - NextAuth session tables in Postgres (see schema)
- Chat UI shell at `/`:
  - Left sidebar: user avatar, name, "New Chat" button
  - Main area: empty message thread + input box
  - No logic yet — just the skeleton
- Prisma setup with `lib/prisma.ts` singleton
- Redis client setup with `lib/redis.ts` singleton
- `render.yaml` (see below)
- Health check at `GET /api/health`
- First deploy: login works, session persists, app loads on Render

**render.yaml:**
```yaml
services:
  - type: web
    name: hotel-ai-app
    env: node
    buildCommand: npm ci && npx prisma generate && npx prisma migrate deploy && npm run build
    startCommand: npm start
    healthCheckPath: /api/health
    envVars:
      - key: DATABASE_URL
        fromDatabase:
          name: hotel-ai-db
          property: connectionString
      - key: REDIS_URL
        fromService:
          name: hotel-ai-redis
          type: redis
          property: connectionString
      - key: ANTHROPIC_API_KEY
        sync: false
      - key: E2B_API_KEY
        sync: false
      - key: GOOGLE_CLIENT_ID
        sync: false
      - key: GOOGLE_CLIENT_SECRET
        sync: false
      - key: NEXTAUTH_SECRET
        sync: false
      - key: NEXTAUTH_URL
        sync: false

databases:
  - name: hotel-ai-db
    databaseName: hotel_ai
```

**Deliverables:**
- Live URL on Render, Google login end-to-end
- Authenticated user sees chat shell
- Prisma migrations running on deploy

**Implementation Notes (completed):**
- Auth: Using NextAuth CredentialsProvider with hardcoded "John Doe" user for dev (swap to Google OAuth for production)
- Session strategy: JWT (no DB session table needed for dev)
- Prisma 6 (not 7 — v7 breaks `@auth/prisma-adapter` and `url` in schema)
- Dev infra: `docker-compose.yml` (Postgres on port 5433, Redis on 6379) + `Makefile` (`make dev` to start everything)
- Port: Dev server runs on 3080 (not 3000) to avoid conflicts

---

### Milestone 2: Chat Loop + LLM Intent Extraction ✅ COMPLETE

**Goal:** Natural language → extracted search params with clarifying questions.

**Requirements:**
- `POST /api/chat` (streaming response via `ReadableStream`)
  - Creates or loads `ChatSession` for current user
  - Persists messages to DB
  - Sends full conversation history + system prompt to Claude
  - Streams reply back to the frontend
- Claude system prompt:
```
You are a friendly hotel booking concierge. Your job is to collect all required 
booking details from the user through natural conversation.

Required fields: destination, checkIn (YYYY-MM-DD), checkOut (YYYY-MM-DD), 
adults (number), children (number), rooms (number), preferences (array of strings).

Rules:
- Ask one clarifying question at a time. Never ask multiple questions at once.
- When you have all fields AND the user has confirmed them, respond ONLY with:
  {"action": "params_ready", "params": { ...all fields }}
- Do not output that JSON until the user explicitly confirms.
- Be warm, concise, and conversational.
```
- Frontend detects `{"action": "params_ready", ...}` in stream and renders a **SearchParamsCard** in the thread
- SearchParamsCard shows extracted params with "Search Hotels →" CTA button
- On confirm: call `POST /api/search-hotels` (Milestone 3), save `HotelSearch` to DB

**Deliverables:**
- "I want to go to SF with my family for 3 days" → clarifying questions → param card
- Conversation reloads correctly on page refresh
- Streaming works in the UI

**Implementation Notes (completed):**
- SSE streaming via `ReadableStream` with `data: {type, content}` format
- Frontend parses SSE stream and detects `params_ready` JSON to render SearchParamsCard
- Chat session ID sent as first SSE event, stored in React state for subsequent messages
- Fake user auto-upserted in DB on first chat API call (no manual seeding needed)
- MessageBubble component: blue for user, gray for assistant
- Code already written for M3-M5 (search, curation, page gen) but not yet tested

---

### Milestone 3: Mock OTA + Hotel Search ✅ COMPLETE

**Goal:** Return 20 realistic fake hotels for any search params.

**OTA Adapter Interface** (`lib/ota/adapter.ts`):
```typescript
export interface Hotel {
  id: string
  name: string
  address: string
  city: string
  stars: number           // 1–5
  pricePerNight: number   // USD
  totalPrice: number      // pricePerNight × nights
  amenities: string[]
  images: string[]        // Unsplash URLs
  reviewScore: number     // 0–10
  reviewCount: number
  distanceFromCenter: string
  highlights: string[]    // ["Family-friendly", "Free breakfast", ...]
}

export interface OTAAdapter {
  searchHotels(params: SearchParams): Promise<Hotel[]>
}
```

**MockOTAAdapter** (`lib/ota/mock.ts`):
- Returns 20 hotels, price range $80–$800/night, 1–5 stars
- Seeded by destination string → deterministic (stable during dev)
- Injects family-friendly amenities when `children > 0`
- Uses real Unsplash photo URLs for hotel images
- Selected via `OTA_ADAPTER=mock` env var (default)

**`POST /api/search-hotels`:**
- Validates active `ChatSession` belongs to current user
- Calls adapter, stores results in `HotelSearch.rawResults`
- Returns `Hotel[]`

**Deliverables:**
- 20 consistent, realistic hotels for any city
- Interface ready for Expedia drop-in

**Implementation Notes (completed):**
- MockOTAAdapter: seeded random for deterministic results per destination
- 20 hotels per search, $80–$800/night range, 1–5 stars, sorted by stars desc then price asc
- Family amenities auto-injected when children > 0
- Unsplash images for hotel photos (public, no auth)
- Upsert updates all fields on re-search (not just rawResults)
- HotelSearch stored as JSON in Prisma

---

### Milestone 4: LLM Hotel Curation ✅ COMPLETE

**Goal:** Claude selects the best premium / balanced / budget hotel from the list.

**`POST /api/curate-hotels`:**
- Sends hotel list + user context (party size, preferences, nights) to Claude
- System prompt:
```
You are selecting the best 3 hotels from a list for a specific traveler.

Tier definitions:
- premium: highest overall quality regardless of price
- balanced: best value — strong quality at a reasonable price point  
- budget: lowest price that still meets: min 3 stars, review score ≥ 7.0

For each tier, also write a "whyForYou" — one sentence personalized to this 
specific traveler's party and preferences (e.g. mention the pool for kids, 
the walkability for a solo traveler, etc.)

Respond ONLY with valid JSON:
{
  "premium":  { "hotelId": "...", "rationale": "...", "whyForYou": "..." },
  "balanced": { "hotelId": "...", "rationale": "...", "whyForYou": "..." },
  "budget":   { "hotelId": "...", "rationale": "...", "whyForYou": "..." }
}
```
- Stores result in `CurationResult`
- Chat renders **RecommendationsCard** with three mini previews (hotel name, stars, price/night, score)
- Each card has "View your personalized page →" button (disabled/loading until Milestone 5 completes)

**Deliverables:**
- Correct 3-tier selection from 20 hotels
- `whyForYou` genuinely personalized
- Recommendation card in chat UI

**Implementation Notes (completed):**
- Claude claude-sonnet-4-6 for curation with structured JSON response
- Robust JSON parsing: try direct parse first, fall back to regex extraction
- Validates all 3 tiers have valid hotelIds before accepting
- CurationResult persisted in Prisma + saved as `recommendations-card` message for reload
- RecommendationsCard UI: 3-tier cards with emoji, stars, price, score, personalized whyForYou
- "Generate Personalized Pages" button wired to M5 endpoint (ready for next milestone)
- Frontend auto-chains: SearchParamsCard → search-hotels → curate-hotels → RecommendationsCard

---

### Milestone 5: Dynamic Page Generation — Claude Code Agent + E2B

**Goal:** Claude writes a full personalized React/Tailwind component per tier. E2B compiles it to static HTML. Served from Redis.

---

#### Page Generation Flow

```
POST /api/generate-pages
  │
  ├── Parallel: [premium, balanced, budget]
  │
  │   1. Build prompt (hotel data + user profile + tier style guide)
  │   2. Claude API call with tool_use
  │        Tool: write_component({ tsx: string })
  │   3. Extract TSX from tool call result
  │   4. E2B sandbox:
  │        - write TSX file
  │        - npm install react react-dom vite @vitejs/plugin-react tailwindcss
  │        - npx vite build
  │        - read dist/index.html
  │   5. On success: redis.set("page:{sessionId}:{tier}", html, EX: 7200)
  │   6. On compile error: feed stderr back to Claude, retry once
  │
  └── Return { premium: url, balanced: url, budget: url }
```

---

#### Claude Code Generation Prompt

**System prompt:**
```
You are an expert React + Tailwind CSS developer. Generate a complete, self-contained 
TSX file for a hotel recommendation page.

Rules:
- Single default export named `HotelPage`
- Props are pre-filled inline as constants at the top of the file (no prop interface needed —
  the data will be injected as literals in the user message)
- Use only Tailwind utility classes for styling — no CSS modules, no inline styles
- No external imports except React (already available)
- The page must be visually complete and beautiful — this is a real product page
- Follow the tier style guide provided
- When complete, call the write_component tool with your full TSX string
```

**User message format:**
```
Generate a hotel recommendation page for the following:

TIER: premium
STYLE GUIDE: Deep navy (#1a1a2e) + gold (#d4af37). Luxurious, aspirational tone.
Full-bleed hero image, large serif-style headings, generous whitespace.

HOTEL DATA:
- Name: The St. Regis San Francisco
- Address: 125 3rd St, San Francisco, CA 94103
- Stars: 5 | Price: $489/night | Total: $1,467 (3 nights)
- Check-in: March 15 | Check-out: March 18
- Review score: 9.2 (847 reviews)
- Amenities: [Spa, Pool, Concierge, Valet parking, Room service, Fine dining]
- Hero image: https://images.unsplash.com/photo-...
- Gallery: [url1, url2, url3]
- Highlights: ["5-star luxury", "Union Square location", "Award-winning spa"]
- Rationale: "Best-in-class property in the heart of SF"
- Why for you: "The kids club and connecting rooms make it perfect for your family of 4"

USER:
- First name: Xiaopeng
- Party: 2 adults and 2 children

REQUIRED SECTIONS (in order):
1. Sticky top bar: hotel name left, "Reserve Now" button right (gold CTA)
2. Full-bleed hero image with overlay headline: "Xiaopeng's premium pick for San Francisco"
3. Quick stats strip: stars | price/night | review score | check-in/out dates
4. "Why we chose this for you" card (use whyForYou text)
5. Photo gallery (3-column grid)
6. Amenities grid with emoji icons
7. Pricing breakdown: $489 × 3 nights + taxes (15%) + resort fee ($45/night) = total
8. Footer CTA section: "Ready to book?" + "Reserve your stay" button
```

---

#### Per-Tier Creative Design Guide

Each tier has a **completely distinct aesthetic identity** — not just a color swap. The goal is that each page feels like it was designed by a different boutique agency, deeply personalized for the traveler.

##### Premium — "The Grand Experience"
| Aspect | Specification |
|---|---|
| **Aesthetic** | Art Deco luxury meets modern editorial. Think: The Grand Budapest Hotel title cards |
| **Colors** | Deep navy `#0f0e17` + Warm gold `#d4af37` + Cream `#fffdf7` |
| **Typography** | Google Font: `Playfair Display` for headings (serif, dramatic), `DM Sans` for body |
| **Layout** | Full-bleed hero with parallax-scroll feel, asymmetric text/image overlaps, generous whitespace (80px+ sections) |
| **Texture** | Subtle CSS grain overlay (`background-image: url("data:image/svg+xml,...")`) on dark sections, gold gradient accents on CTAs |
| **Animations** | Fade-in-up on scroll sections (CSS `@keyframes`), gold shimmer on CTA hover, smooth letter-spacing transitions on headings |
| **Signature** | A decorative Art Deco divider between sections (SVG inline), star rating rendered as gold diamonds |
| **Hero** | Full viewport height, gradient overlay from transparent to navy, user's name in large italic serif: *"Curated for {Name}"* |

##### Balanced — "The Modern Explorer"
| Aspect | Specification |
|---|---|
| **Aesthetic** | Clean Scandinavian editorial. Think: Kinfolk magazine meets Airbnb Luxe |
| **Colors** | Warm white `#faf8f5` + Deep blue `#1e3a5f` + Terracotta accent `#c86b3c` |
| **Typography** | Google Font: `Space Grotesk` for headings (geometric sans), `Source Serif 4` for body |
| **Layout** | Asymmetric split hero (60/40 image/text), bento-grid for amenities, alternating left-right content blocks |
| **Texture** | Soft paper-like background (`background: #faf8f5`), subtle box shadows (`shadow-xl`), rounded-2xl cards |
| **Animations** | Staggered card entrance (each card delayed 100ms), smooth scale on image hover, underline-expand on links |
| **Signature** | A pull-quote style "Why for you" section with oversized quotation marks, terracotta accent border |
| **Hero** | Split layout: left side has a large rounded image with subtle rotation (1deg), right side has destination name in large geometric type |

##### Budget — "The Smart Traveler"
| Aspect | Specification |
|---|---|
| **Aesthetic** | Playful, bold, energetic. Think: Duolingo meets Google Material You |
| **Colors** | Bright emerald `#10b981` + Soft yellow `#fef3c7` + Charcoal `#1f2937` + White |
| **Typography** | Google Font: `Plus Jakarta Sans` for headings (rounded, friendly), `Inter` for body |
| **Layout** | Card-stack layout, prominent "You Save $X" badge with animated pulse, compact information density |
| **Texture** | Rounded-3xl cards, dotted borders, playful icons, soft gradient backgrounds (`from-emerald-50 to-yellow-50`) |
| **Animations** | "You Save" badge bounces in (`@keyframes bounce`), amenity chips slide in sequentially, confetti-like dots in the CTA background |
| **Signature** | A savings calculator card with strikethrough "compare" price, cheerful emoji icons per amenity, a progress-bar style value meter |
| **Hero** | Compact: colored banner with rounded hotel image overlapping the edge, destination in bold rounded type, value badge floating top-right |

##### Design Anti-Patterns (NEVER do these)
- System fonts or generic sans-serif stacks
- Same layout with different background colors
- Plain white cards with light gray borders
- Stock "corporate" feel — every page should have personality
- Missing animations — motion creates perceived quality
- Ignoring the user's name and context — personalization is the whole point

---

#### E2B Compiler

```typescript
// lib/e2b-compiler.ts
import { Sandbox } from '@e2b/code-interpreter'

export async function compileTSXtoHTML(tsx: string): Promise<string> {
  const sandbox = await Sandbox.create({ timeoutMs: 60_000 })

  try {
    await sandbox.files.write('/app/src/HotelPage.tsx', tsx)
    await sandbox.files.write('/app/src/main.tsx', `
      import React from 'react'
      import ReactDOM from 'react-dom/client'
      import HotelPage from './HotelPage'
      ReactDOM.createRoot(document.getElementById('root')!).render(<HotelPage />)
    `)
    await sandbox.files.write('/app/index.html', `
      <!DOCTYPE html><html><head><meta charset="UTF-8" />
      <script src="https://cdn.tailwindcss.com"></script></head>
      <body><div id="root"></div><script type="module" src="/src/main.tsx"></script></body></html>
    `)
    await sandbox.files.write('/app/vite.config.ts', `
      import { defineConfig } from 'vite'
      import react from '@vitejs/plugin-react'
      export default defineConfig({ plugins: [react()] })
    `)

    const install = await sandbox.process.startAndWait(
      'cd /app && npm install --silent react react-dom vite @vitejs/plugin-react @types/react @types/react-dom'
    )
    if (install.exitCode !== 0) throw new Error(install.stderr)

    const build = await sandbox.process.startAndWait('cd /app && npx vite build')
    if (build.exitCode !== 0) throw new Error(build.stderr)

    return await sandbox.files.read('/app/dist/index.html')
  } finally {
    await sandbox.close()
  }
}
```

**Notes:**
- Run all 3 sandboxes in parallel with `Promise.all`
- Target total generation time < 45 seconds
- On compile failure: feed stderr back to Claude as a second tool_use turn for self-correction, retry once
- Tailwind loaded via CDN in the HTML template to avoid PostCSS config complexity in sandbox

---

#### Redis Page Cache

```typescript
// lib/page-cache.ts
const PAGE_TTL = 60 * 60 * 2 // 2 hours

export async function storePage(sessionId: string, tier: string, html: string) {
  await redis.set(`page:${sessionId}:${tier}`, html, { EX: PAGE_TTL })
}

export async function getPage(sessionId: string, tier: string): Promise<string | null> {
  const html = await redis.get(`page:${sessionId}:${tier}`)
  if (html) await redis.expire(`page:${sessionId}:${tier}`, PAGE_TTL) // refresh TTL on access
  return html
}
```

---

#### Booking Page Route

```typescript
// app/booking/[sessionId]/[tier]/page.tsx
export default async function BookingPage({ params }) {
  const { sessionId, tier } = params
  if (!['premium', 'balanced', 'budget'].includes(tier)) notFound()

  const html = await getPage(sessionId, tier)
  if (!html) return <PageExpired />  // "This recommendation has expired. Start a new search →"

  return (
    <iframe
      srcDoc={html}
      style={{ width: '100vw', height: '100vh', border: 'none' }}
      title={`${tier} Hotel Recommendation`}
    />
  )
}
```

**Deliverables:**
- 3 visually distinct, beautiful, personalized pages per session
- Hero headline includes user's first name and destination
- "Why we chose this for you" section is genuinely personalized
- Pages live at `/booking/[sessionId]/[tier]`
- Generation completes in < 45 seconds
- Expired page shows after 2 hours

---

### Milestone 6: Polish & Production Hardening

**Goal:** Smooth UX, error resilience, production-stable deploy.

**Requirements:**
- **Loading states:**
  - Streaming typing indicator in chat
  - "Searching hotels..." skeleton while OTA call runs
  - Per-tier generation progress: "Generating premium page ✓ ... balanced page ⏳ ... budget page ⏳"
- **Error handling:**
  - E2B failure after retry → fallback: render a structured JSON-driven template (no code execution)
  - LLM timeout → friendly message in chat, "Try again" button
  - Redis miss → PageExpired component
- **Rate limiting:** Max 3 active page generation jobs per user (Redis counter)
- **Mobile:** Chat UI and recommendation cards fully responsive
- **"New Search" button:** Creates a fresh `ChatSession`, clears UI
- **Sentry:** Error tracking in API routes and page renderer
- **Google OAuth production setup:** `NEXTAUTH_URL` + callback URL in Google Cloud Console

**Deliverables:**
- All error states handled gracefully
- Mobile responsive end-to-end
- Stable production deploy on Render

---

## File Structure

```
/
├── app/
│   ├── page.tsx                              # Chat UI (auth required)
│   ├── login/page.tsx                        # Google sign-in
│   ├── booking/[sessionId]/[tier]/page.tsx   # Serves generated HTML from Redis
│   └── api/
│       ├── auth/[...nextauth]/route.ts
│       ├── health/route.ts
│       ├── chat/route.ts                     # Streaming chat + intent extraction
│       ├── search-hotels/route.ts
│       ├── curate-hotels/route.ts
│       └── generate-pages/route.ts           # Code agent + E2B orchestration
│
├── components/
│   ├── chat/
│   │   ├── ChatThread.tsx
│   │   ├── MessageBubble.tsx
│   │   ├── SearchParamsCard.tsx
│   │   └── RecommendationsCard.tsx
│   └── ui/
│       ├── PageExpired.tsx
│       └── LoadingDots.tsx
│
├── lib/
│   ├── anthropic.ts        # Anthropic client singleton
│   ├── prisma.ts           # Prisma client singleton
│   ├── redis.ts            # Redis client singleton
│   ├── page-cache.ts       # Redis get/set/refresh for generated pages
│   ├── e2b-compiler.ts     # E2B sandbox: TSX → static HTML
│   ├── page-generator.ts   # Claude code agent orchestration
│   └── ota/
│       ├── adapter.ts      # OTAAdapter interface + Hotel type
│       ├── mock.ts         # MockOTAAdapter
│       └── expedia.ts      # ExpediaAdapter stub (swap-ready)
│
├── prisma/schema.prisma
├── render.yaml
├── .env.example
└── .env.local
```

---

## Environment Variables

```bash
# .env.example
DATABASE_URL=postgresql://...
REDIS_URL=redis://...
NEXTAUTH_URL=https://your-app.onrender.com
NEXTAUTH_SECRET=                        # openssl rand -base64 32
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
ANTHROPIC_API_KEY=
E2B_API_KEY=
OTA_ADAPTER=mock                        # "mock" | "expedia"
```

---

## Milestone Summary

| # | Milestone | Key Output | Est. Effort (5 devs) |
|---|---|---|---|
| 1 | Foundation + Google Auth + Deploy | Live app, login works | 1 day |
| 2 | Chat + LLM Intent Extraction | Param card from natural language | 1–2 days |
| 3 | Mock OTA + Hotel Search | 20 realistic hotels | 1 day |
| 4 | LLM Curation | 3-tier recommendation card in chat | 1 day |
| 5 | Code Agent + E2B Page Generation | 3 personalized HTML pages | 2–3 days |
| 6 | Polish + Production Hardening | Smooth UX, error states, mobile | 1–2 days |

**Total: ~1 week for your team of 5**

---

## Risks & Mitigations

| Risk | Mitigation |
|---|---|
| E2B compile fails on bad TSX | Feed stderr back to Claude, retry once; fallback to JSON-template renderer |
| E2B cold start latency | Run 3 sandboxes in parallel; pre-warm on session creation if needed |
| Claude generates non-compilable code | Strict system prompt + provide a working 50-line example as few-shot in prompt |
| Redis TTL expires mid-session | Refresh TTL on each page load (`redis.expire`) |
| Google OAuth callback mismatch | Add production URL to Google Cloud Console authorized redirect URIs before deploy |
| Page generation > 45s | Stream progress events to UI so user knows it's working; set Render request timeout to 60s |
