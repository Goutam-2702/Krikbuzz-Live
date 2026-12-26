# Krikbuzz Live — Test & Verification Report

**Report Date:** 2026-12-26  
**Environment:** PostgreSQL 16 (`krikbuzz-postgres`), Redis 7 (`krikbuzz-redis`), Node.js, Vitest + Supertest

## 1. Automated Test Suites (`npm test` — 11 / 11 Suites, 61 / 61 Tests Passed)

### Unit Tests (25 Passed)
| Suite | Scope | Result |
| :--- | :--- | :--- |
| `tests/scoringEngine.test.ts` | Pure cricket scoring (legal/illegal deliveries, overs, run rate, strike rotation, innings completion) | 10/10 Passed |
| `tests/simulator.unit.test.ts` | Demo simulator loop, fake timers, non-overlapping ticks, error resilience, RNG distribution | 4/4 Passed |
| `tests/api.unit.test.ts` | Mocked Prisma API auth & RBAC | 9/9 Passed |
| `tests/google.auth.test.ts` | Google OAuth ID token verification, FAN creation, invalid/unverified token rejection | 2/2 Passed |

### Integration Tests (26 Passed)
| Suite | Scope | Result |
| :--- | :--- | :--- |
| `tests/api.test.ts` | PostgreSQL auth, signup, login, JWT, RBAC, demo match | 10/10 Passed |
| `tests/day2.api.test.ts` | Atomic persistence, innings/cycle transitions, monotonic `seq`, `/balls?since`, `/simulate` RBAC | 4/4 Passed |
| `tests/round2.features.test.ts` | Predictions/locking/leaderboard, chat/422 moderation/429 rate limit, Ask the Match/commentary/summary | 6/6 Passed |
| `tests/prediction.concurrency.test.ts` | `FOR UPDATE` prediction locking under concurrent submissions & simultaneous first-ball delivery | 3/3 Passed |
| `tests/analytics.players.test.ts` | Manhattan/Worm/Boundaries analytics, batting/bowling player attribution, insights, history, `/api/ready`, `/api/admin/diagnostics` | 3/3 Passed |

### Realtime & Replay Tests (10 Passed)
| Suite | Scope | Result |
| :--- | :--- | :--- |
| `tests/ws.realtime.test.ts` | Raw `/ws` match-room isolation, reconnection replay (`since`), Redis Pub/Sub cross-instance fan-out | 3/3 Passed |
| `tests/replay.pagination.test.ts` | Paginated WebSocket replay (100, 500, 501, 1,000, 1,500, and 5,000 missed balls + live merge) | 7/7 Passed |

## 2. WebSocket Load-Test Results (`tests/load/websocket-load-test.ts`)

### Local Load Test (`npm run test:load`, Ephemeral Server)
- **Target:** `ws://127.0.0.1:57914/ws?matchId=load-1798300060906`
- **Connected Clients:** 50 / 50 (`100%` success, `0` connection failures)
- **Events per Client:** 10 min / 10 max
- **p50 Latency:** 38 ms
- **p95 Latency:** 73 ms
- **p99 Latency:** 73 ms
- **Max Latency:** 73 ms (`< 1000 ms` target verified)
- **Duplicates / Out-of-Order / Missing:** 0 / 0 / 0

### Production Load Test (`npm run test:load:production`)
- **Status:** Pending — will be executed once the backend is deployed to Railway (`PROD_WS_URL=wss://<railway-domain>`).

## 3. Static Analysis & Production Build

- `npm run typecheck`: Passed (`apps/api` and `apps/web`)
- `npm run lint`: Passed (0 warnings, 0 errors)
- `npm run build`: Passed (`apps/api` `tsc` + Next.js production build across all 15 routes)
