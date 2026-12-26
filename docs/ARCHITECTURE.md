# Krikbuzz Live — System Architecture

## 1. High-Level Design

I separated Krikbuzz Live into a Next.js App Router frontend (`apps/web`) and a persistent Express + `ws` backend (`apps/api`) backed by PostgreSQL (Prisma) and Redis.

```
┌────────────────────────┐   HTTPS / WSS + JWT    ┌──────────────────────────────┐
│   Next.js App Router   │ ─────────────────────▶ │   Express + ws Server        │
│      (apps/web)        │ ◀───────────────────── │        (apps/api)            │
│  Vercel / Port 3000    │                        │   Railway / Port 4000        │
└────────────────────────┘                        └──────┬───────────────┬───────┘
                                                         │               │
                                             Prisma ORM  ▼               ▼ ioredis
                                                  ┌────────────┐   ┌───────────┐
                                                  │ PostgreSQL │   │   Redis   │
                                                  │  (Truth)   │   │ (Pub/Sub) │
                                                  └────────────┘   └───────────┘
```

Because the backend hosts stateful WebSocket connections and an autonomous match simulator, it is designed to run on a persistent Node/Docker host (Railway) rather than stateless serverless functions.

## 2. Cricket Scoring & Data Integrity

### Pure Scoring Engine (`apps/api/src/services/scoringEngine.ts`)
All cricket rules live in pure, side-effect-free functions:
- **Legal balls vs. deliveries:** Wides and no-balls add runs (`totalRuns = runs + extras`) without incrementing `legalBalls`. Byes, leg-byes, and bat-run deliveries increment `legalBalls` by `1`.
- **Overs notation:** `legalBalls` is stored as an integer and formatted as `${Math.floor(legalBalls / 6)}.${legalBalls % 6}` — avoiding floating-point `.6` bugs.
- **Innings & cycle transitions:** An innings ends at `10` wickets or `120` legal balls (20 overs). On `demo`, completing Innings 2 increments `Match.currentCycle` and starts a fresh Innings 1 with alternated teams while `Ball.seq` continues monotonically.

### Transactional Row Locking (`matchScoringService.ts` & `predictionService.ts`)
Both `processDelivery` and `submitPrediction` execute inside `prisma.$transaction` and acquire the exact same row-level lock first:
```sql
SELECT id FROM matches WHERE id = $1 FOR UPDATE
```
Using the same lock order prevents deadlocks and eliminates the race condition where a fan submits an over prediction at the exact millisecond the first ball of that over is being persisted.

## 3. Ball Event & Race-Free WebSocket Replay

```
Simulator / Admin
  │
  ▼
processDelivery() [PostgreSQL Transaction + FOR UPDATE]
  │
  ├──▶ Commit Ball + Innings Totals
  │
  ├──▶ realtimeBus.publish(matchId, ballEvent) ──▶ Redis Pub/Sub ──▶ All WS Instances ──▶ Clients
  │
  └──▶ Async Workers (non-blocking):
         ├── enqueueCommentaryGeneration()
         ├── scorePredictionsForOver() [on over end]
         └── enqueueInningsSummary()   [on innings end]
```

### Reconnection & Bounded Pagination (`wsServer.ts`)
When a client connects to `/ws?matchId=:id&since=:seq`:
1. The server subscribes the client to `realtimeBus` **immediately** and sets `replaying = true`, buffering any live events that arrive during replay.
2. Historical deliveries with `seq > since` are streamed from PostgreSQL in bounded 200-row batches (`getBallsBatchSince`) using the `(matchId, seq)` index — so even a 5,000-ball disconnect never loads the entire match into memory.
3. Buffered live events are drained in order: duplicates (`seq <= lastSentSeq`) are dropped, and if a gap (`seq > lastSentSeq + 1`) is detected, missing rows are fetched from PostgreSQL before switching to normal live streaming.
4. On the frontend (`useLiveMatch.ts`), the initial `scorecard` fetch supplies `latestSeq` and the last 30 balls, so new visitors connect their WebSocket from `latestSeq` instead of replaying from `0`, and a sliding window caps sequence deduplication memory at 500 entries.

## 4. Grounded AI Pipeline

- **Ask the Match (`askMatchService.ts`):** Classifies incoming questions into 10 supported intents (refusing anything else with `"I can't answer that from the available match data."`), runs deterministic TypeScript queries against PostgreSQL (never LLM-generated SQL), and passes only verified facts to Gemini/Groq for natural-language phrasing.
- **Commentary & Moderation (`commentaryService.ts`, `chatService.ts`):** Commentary runs asynchronously after commit with deterministic fallbacks on provider failure/rate limits. Chat moderation runs a conservative deterministic profanity/spam filter first, then calls the AI provider; failures never silently mark unsafe messages as safe.

## 5. Multi-Instance Scaling with Redis

When `REDIS_URL` is configured:
- `RealtimeBus` publishes match, chat, leaderboard, and innings-summary events over `krikbuzz:match:<matchId>` so multiple backend instances fan out to their own WebSocket clients.
- `DemoMatchSimulator` acquires/renews a distributed Redis leader lock (`lock:simulator:demo`) so only one backend instance generates deliveries for the demo match.
- Chat rate limiting (`5 messages / 10s`) uses Redis `INCR` + `PEXPIRE` with an in-memory sliding-window fallback for single-instance runs.

## 6. Cricket Analytics & Player Statistics (`analyticsService.ts`)

All charts and player scorecards are computed deterministically from persisted `Ball` and `Innings` rows for the current cycle:
- **Analytics (`GET /api/matches/:id/analytics`):** Over-by-over Manhattan bars (including extras & wickets), cumulative Worm progression, over/cumulative/required run-rate progression, wicket timeline, and boundary/dot-ball percentages.
- **Player Performance (`GET /api/matches/:id/players`):** Batting cards exclude wides from `ballsFaced` while including legal deliveries and no-balls; bowling cards exclude byes and leg-byes from `runsConceded` and do not credit run-outs to the bowler.
