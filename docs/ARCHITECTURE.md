# Krikbuzz Live — System Architecture

## 1. Overview

Krikbuzz Live is a monorepo full-stack cricket match centre structured around a strict separation between the presentation layer (`apps/web`), the REST API and domain services (`apps/api`), and the relational persistence layer (`prisma/` + PostgreSQL).

```
┌────────────────────────┐       HTTP / JSON + JWT        ┌──────────────────────────┐
│   Next.js App Router   │ ─────────────────────────────▶ │   Express.js TypeScript  │
│      (apps/web)        │ ◀───────────────────────────── │        (apps/api)        │
│     Port 3000          │       CORS (Restricted)        │        Port 4000         │
└────────────────────────┘                                └────────────┬─────────────┘
                                                                       │ Prisma ORM
                                                                       ▼
                                                          ┌──────────────────────────┐
                                                          │     PostgreSQL 16        │
                                                          │   (Docker / Managed)     │
                                                          │        Port 5432         │
                                                          └──────────────────────────┘
```

## 2. Frontend & Backend Separation

- **`apps/web` (Next.js App Router, TypeScript strict, Tailwind CSS):**
  - Owns routing, editorial sports UI components, client-side form validation, session state (`AuthProvider`), and live match polling (`useLiveMatch`).
  - Communicates with `apps/api` exclusively through `apps/web/lib/api.ts` using `NEXT_PUBLIC_API_URL`.
  - Never imports Prisma or connects directly to PostgreSQL.
- **`apps/api` (Express.js, TypeScript, Zod, Prisma):**
  - Layered architecture: `routes -> middleware -> controllers -> services -> scoringEngine -> prisma`.
  - Centralised error handling (`errorHandler.ts`) and Zod schema validation (`validate.ts`).
  - Security middleware: `helmet`, restricted `cors({ origin: FRONTEND_ORIGIN })`, `bcryptjs` hashing, and JWT verification.

## 3. Authentication & Role-Based Authorization Flow

1. **Public Signup (`POST /api/auth/signup`):** Validates `name`, `email`, and `password`, always assigns `Role.FAN` server-side, hashes password with `bcryptjs`, and returns `{ token, user }`.
2. **Login (`POST /api/auth/login`):** Verifies credentials and issues a 7-day HS256 JWT containing `{ sub, email, role }`.
3. **Protected Routes (`authenticate` + `requireRole`):** Enforces server-side RBAC on `POST /api/matches` and `POST /api/matches/:id/simulate` (returning `401` for unauthenticated requests and `403` for `FAN` users).

## 4. Database Relationships (Day 1 + Day 2)

- **`User` (`users`):** `id`, `name`, `email` (unique), `passwordHash`, `role` (`FAN | ADMIN`), `createdAt`, `updatedAt`.
- **`Match` (`matches`):** `id`, `title`, `team1`, `team2`, `status`, `currentCycle`, `currentInnings`, `createdAt`, `updatedAt`.
- **`Innings` (`innings`):** `id`, `matchId`, `cycle`, `inningsNumber`, `battingTeam`, `bowlingTeam`, `runs`, `wickets`, `legalBalls`, `status` (`ACTIVE | COMPLETED`), `striker`, `nonStriker`, `currentBowler`. Unique constraint on `(matchId, cycle, inningsNumber)`.
- **`Ball` (`balls`):** `id`, `matchId`, `inningsId`, `cycle`, `inningsNumber`, `seq`, `over`, `ball`, `batterName`, `bowlerName`, `runs`, `extras`, `extrasType`, `totalRuns`, `isLegal`, `wicket`, `wicketType`, `dismissedBatter`, `scoreRuns`, `scoreWickets`, `scoreLegalBalls`, `createdAt`. Unique constraint on `(matchId, seq)` and indexes on `(matchId, seq)`, `(inningsId, seq)`, `(matchId, cycle, inningsNumber)`.

## 5. Ball & Innings Lifecycle

### Delivery Scoring Flow
1. `generateRealisticDelivery(rng)` (or an explicit admin `DeliveryInput`) produces a typed delivery event.
2. `calculateDelivery(input)` in `scoringEngine.ts` computes `runs`, `extras`, `totalRuns`, `isLegal`, `legalBallsAdded`, `wicket`, and `wicketsAdded`.
3. `processDelivery(matchId, input)` opens a PostgreSQL transaction and acquires a row-level lock on `matches` (`SELECT id FROM matches WHERE id = $1 FOR UPDATE`).
4. Within the transaction:
   - Ensures an `ACTIVE` `Innings` exists for `(matchId, currentCycle, currentInnings)`.
   - Computes `seq = MAX(seq) + 1` for `matchId` and zero-based `(over, ball)` from `innings.legalBalls`.
   - Inserts the `Ball` row with post-delivery score snapshot (`scoreRuns`, `scoreWickets`, `scoreLegalBalls`).
   - Rotates strike on odd runs and at over completion; updates bowler on over completion; brings in next batter on wicket.
   - Updates `Innings` totals atomically.

### Innings Lifecycle & Infinite Demo Cycles
- An innings completes when `wickets >= 10` or `legalBalls >= 120` (20 overs).
- When Innings 1 completes, `Innings` is marked `COMPLETED`, `Match.currentInnings` becomes `2`, and Innings 2 begins with swapped `battingTeam` / `bowlingTeam`.
- When Innings 2 completes on `demo` (or `autoCycle: true`), `Match.currentCycle` increments, `Match.currentInnings` resets to `1`, and a new Innings 1 begins with alternated starting teams.

### Sequence Numbering Strategy
- `seq` is scoped per `matchId` (`@@unique([matchId, seq])`) and strictly monotonically increasing starting at `1`.
- `seq` **never** resets when a new over, innings, or demo cycle starts.
- Cursor-based polling (`GET /api/matches/:id/balls?since=:seq`) queries `WHERE matchId = :id AND seq > :since ORDER BY seq ASC` using the `(matchId, seq)` index.

## 6. Simulator Scheduling & Reliability

- `DemoMatchSimulator` (`simulatorService.ts`) runs a single singleton loop per backend process (`matchId = 'demo'`, `intervalMs = 2500`).
- Uses awaited sequential `setTimeout` scheduling instead of `setInterval`, plus an `inFlightTick` guard so slow database operations never cause overlapping ticks.
- On backend restart, `ensureDemoMatchExists()` uses `prisma.match.upsert(..., update: {})`, preserving all existing innings, balls, and sequence numbers.
- On `SIGINT` / `SIGTERM`, `stopDemoSimulator()` clears the pending timer and awaits any in-flight tick before disconnecting Prisma.

## 7. Database Transaction & Error-Handling Strategy

- All score-changing operations execute inside `prisma.$transaction` with `FOR UPDATE` row locking on the parent `Match` row, preventing race conditions between the autonomous simulator and admin `/simulate` calls.
- Retryable Prisma errors (`P2002`, `P2034`) are retried up to 3 times before surfacing an `AppError`.
- Zod validation middleware (`validateBody`) and controller parameter parsers (`parseMatchId`, `parseSinceCursor`) reject malformed inputs with structured `400` JSON errors before reaching services.

## 8. Future WebSocket Architecture (Day 3+)

On Day 3, `apps/api` will emit `ball:recorded` and `score:updated` events **after** `processDelivery` commits to PostgreSQL, and `apps/web/hooks/useLiveMatch.ts` will swap its REST polling transport for WebSocket subscriptions without altering scoreboard UI components.
