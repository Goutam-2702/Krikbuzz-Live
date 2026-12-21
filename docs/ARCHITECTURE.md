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
  - Owns routing, editorial sports UI components, client-side form validation, and session state (`AuthProvider` / `useAuth`).
  - Communicates with `apps/api` exclusively through `apps/web/lib/api.ts` using `NEXT_PUBLIC_API_URL`.
  - Never imports Prisma or connects directly to PostgreSQL.
- **`apps/api` (Express.js, TypeScript, Zod, Prisma):**
  - Layered architecture: `routes -> middleware -> controllers -> services -> prisma`.
  - Centralised error handling (`errorHandler.ts`) and Zod schema validation (`validate.ts`).
  - Security middleware: `helmet`, restricted `cors({ origin: FRONTEND_ORIGIN })`, `bcryptjs` hashing, and JWT verification.

## 3. Authentication & Role-Based Authorization Flow

1. **Public Signup (`POST /api/auth/signup`):**
   - Validates `name`, `email`, and `password` with Zod.
   - Always assigns `Role.FAN` server-side—any `role` field in the request body is ignored.
   - Hashes password with `bcryptjs` (12 salt rounds) and returns `{ token, user }`.
2. **Login (`POST /api/auth/login`):**
   - Verifies email + password hash and issues a 7-day HS256 JWT containing `{ sub, email, role }`.
3. **Protected Routes (`authenticate` + `requireRole`):**
   - `authenticate` extracts `Authorization: Bearer <token>`, verifies the signature, and attaches `req.user`.
   - `requireRole(Role.ADMIN)` enforces server-side RBAC (e.g., `POST /api/matches` returns `403 Forbidden` for `FAN` users).
4. **Admin Bootstrap:**
   - Administrators are created solely via `prisma/seed.ts` when `ADMIN_EMAIL` and `ADMIN_PASSWORD` are configured in `.env`.

## 4. Database Relationships

### Day 1 Models (`prisma/schema.prisma`)
- **`User` (`users`):** `id`, `name`, `email` (unique), `passwordHash`, `role` (`FAN | ADMIN`), `createdAt`, `updatedAt`.
- **`Match` (`matches`):** `id`, `title`, `team1`, `team2`, `status` (`UPCOMING | LIVE | COMPLETED | ABANDONED`), `currentInnings`, `createdAt`, `updatedAt`.

### Planned Day 2+ Models (Architectural Roadmap)
- `Innings` (1:N from `Match`): tracks batting/bowling sides, runs, wickets, overs.
- `Ball` (1:N from `Innings`): immutable ball-by-ball delivery log.
- `Commentary` (1:N from `Match`, optional 1:1 from `Ball`): broadcast & AI commentary entries.
- `Prediction` (N:1 `User`, N:1 `Match`): fan over/match predictions and scoring.
- `ChatMessage` (N:1 `User`, N:1 `Match`): moderated live match room messages.

## 5. Future WebSocket & Event-Driven Architecture (Day 2+)

On Day 2+, `apps/api` will host a Socket.IO / WebSocket gateway alongside Express:
- **Match Rooms:** Clients join `match:<matchId>` rooms upon opening a fixture.
- **Event Pipeline:** Ball Simulator Service -> Persist `Ball` + update `Innings` in PostgreSQL -> Emit `ball:recorded` & `score:updated` to `match:<matchId>` -> Trigger async AI commentary generation (`commentary:new`) and settle `Prediction` outcomes.
