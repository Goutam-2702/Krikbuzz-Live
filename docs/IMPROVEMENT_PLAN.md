# Krikbuzz Live — Improvement Plan

**Date:** 2026-12-26  
**Baseline Commit:** `5313b7d` (`fix(ai): update default Gemini model to gemini-2.5-flash`)

## Verified Bugs & Gaps Found During Audit

| Priority | Area | Verified Issue | Planned Fix |
| :--- | :--- | :--- | :--- |
| **P0** | WebSocket Replay Pagination (`matchScoringService.ts`, `wsServer.ts`) | `getBallsSince` has `take: 500`, so reconnecting clients that missed > 500 balls lose deliveries. | Implement bounded cursor-based batch pagination (`getBallsBatchSince` / `streamBallsSince`) in `wsServer.ts` and `GET /balls?since=&limit=` so replay loops cleanly until caught up. |
| **P0** | Frontend WS Initialization & Memory (`useLiveMatch.ts`) | `lastSeqRef.current` resets to `0` on mount, `getScorecard` does not return `latestSeq`, and `seenSeqsRef` is an unbounded `Set<number>`. | Include `latestSeq` and `recentBalls` in `GET /api/matches/:id/scorecard`, initialize `lastSeqRef` from `scorecard.latestSeq`, connect WS with `?since=latestSeq`, and bound recent sequence tracking (sliding window of max 500 seqs + `lastSeqRef` floor). Also handle `visibilitychange`. |
| **P0** | Prediction Locking Race (`predictionService.ts`) | `submitPrediction` does not acquire `SELECT id FROM matches WHERE id = ... FOR UPDATE`, racing with `processDelivery`'s first ball of an over. | Acquire `SELECT id FROM matches WHERE id = ${matchId} FOR UPDATE` at the start of `submitPrediction`'s transaction, matching `processDelivery`'s lock order. |
| **P1** | Load Testing (`tests/load/`) | Only `ws-50-clients.ts` exists (fixed 50 clients, no CLI args for 100/500 or production URL). | Create `tests/load/websocket-load-test.ts` supporting configurable `--clients` (50/100/500) and `--url` (local ephemeral or production `wss://`), plus `test:load`, `test:load:local`, `test:load:production` scripts. |
| **P1** | Observability & Diagnostics | No request IDs, no `/api/ready` readiness endpoint, no admin diagnostics endpoint (`GET /api/admin/diagnostics`) for DB/Redis/WS/Simulator/AI status. | Add `requestId` middleware, `GET /api/ready`, WS active connection counter, background failure counter, and `GET /api/admin/diagnostics` (Admin-only) + UI in `/admin`. |
| **P2** | Homepage & UI Polish | Homepage still shows `"Day 2 Live · Ball-by-Ball Scoring Engine"` and `"LIVE"` even if simulator is offline; needs cleaner editorial cricket presentation. | Remove development-day labels, derive `LIVE` indicator from actual backend connectivity, polish scoreboard & mobile responsiveness. |
| **P2** | Cricket Analytics, Players, AI Insights, History | Missing `/matches/[id]/analytics` (Manhattan, Worm, Run-rate, Wicket timeline, Boundaries), `/matches/[id]/players` (batting & bowling cards), grounded AI tactical insights, and `/matches/[id]/history` + enriched `/profile`. | Build deterministic backend analytics/player/history endpoints + grounded AI insights service + dedicated Next.js pages. |
| **P1/P2** | CI/CD & Docs Sync | No `.github/workflows/ci.yml`; `docs/ARCHITECTURE.md` still needs updated replay/locking/analytics diagrams and `README.md` needs CI badges & synced status. | Add GitHub Actions CI workflow (PostgreSQL + Redis services, lint, typecheck, test, build) and synchronize all docs. |

## Execution Order
1. **Phase 1:** P0 Data Integrity (Replay pagination, Snapshot cursor + bounded dedup, Prediction `FOR UPDATE` locking).
2. **Phase 2:** P1 Testing & Reliability (1,500–5,000 ball replay tests, concurrency tests, configurable load test, request IDs, `/api/ready`, admin diagnostics).
3. **Phase 3:** P2 Frontend Polish (Homepage cleanup, live scoreboard & mobile polish).
4. **Phase 4:** P2 Product Differentiation (Analytics, Player Performance Centre, AI Tactical Insights, Match History, enriched Profile).
5. **Phase 5:** Documentation Sync, GitHub Actions CI, Regression Suite, and Push.
