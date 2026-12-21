# Krikbuzz Live — Build Log

## Day 1: Foundation, Authentication & Editorial UI

### Implemented Today (Day 1)
- **Monorepo & Infrastructure:**
  - Configured `npm` workspaces (`apps/web`, `apps/api`) with root scripts for development, builds, testing, and database management.
  - Added `docker-compose.yml` for PostgreSQL 16 with persistent volume and healthcheck.
  - Created `.env.example` and `.gitignore`.
- **Database & Prisma:**
  - Defined `User` and `Match` models with `Role` (`FAN`, `ADMIN`) and `MatchStatus` enums in `prisma/schema.prisma`.
  - Created initial Prisma migration and idempotent `prisma/seed.ts` (seeds `demo` match and optional admin bootstrap via `ADMIN_EMAIL` / `ADMIN_PASSWORD`).
- **Backend API (`apps/api`, Port 4000):**
  - `GET /api/health` returning `{ "status": "ok" }`.
  - `POST /api/auth/signup` (enforces `FAN` role, hashes password with `bcryptjs`, rejects duplicate emails with `409`).
  - `POST /api/auth/login` (verifies credentials, returns JWT + sanitized user).
  - `GET /api/auth/me` (protected profile endpoint).
  - `GET /api/matches` & `GET /api/matches/:id` (lists available fixtures including `demo`).
  - `POST /api/matches` (protected by `authenticate` and `requireRole(Role.ADMIN)`).
  - Zod request validation, centralised error handling, `helmet`, and restricted CORS.
- **Frontend (`apps/web`, Next.js App Router):**
  - Implemented editorial cricket broadcast UI palette (`#F5F5EF` background, `#176B45` pitch green, `#17241D` deep forest, `#E5A33B` accent amber, `#E5484D` live red) with `Inter` typography and tabular numbers.
  - Built responsive `Navbar`, `Footer`, `Logo`, `DemoScoreboardCard` (explicitly labeled `DEMO`), and `AuthForm`.
  - Implemented Homepage (`/`), Login (`/login`), Signup (`/signup`), Match Centre (`/match-centre`), Leaderboard (`/leaderboard`), and About (`/about`).
  - Connected authentication and match listing to the live Express API with session persistence and backend-unavailable handling.
- **Testing:**
  - Added Vitest + Supertest integration suite (`tests/api.test.ts`) covering health, signup, duplicate email, validation, login, invalid password, JWT auth, FAN vs ADMIN RBAC, and demo match availability.

### Upcoming (Day 2+ — Not Implemented Yet)
- Deterministic Ball-by-Ball Simulator engine.
- WebSockets / real-time scoreboard streaming.
- Live AI commentary & "Ask the Match AI" assistant.
- Fan predictions & live leaderboard scoring.
- Moderated real-time fan chat.
