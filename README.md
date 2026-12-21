# Krikbuzz Live

**Krikbuzz Live** is a full-stack live cricket match centre with AI, built for a competitive hackathon with an editorial sports broadcast aesthetic.

## Technology Stack

- **Frontend (`apps/web`):** Next.js (App Router), React, TypeScript (strict), Tailwind CSS, Lucide React
- **Backend (`apps/api`):** Node.js, Express.js, TypeScript, Zod, JWT (`jsonwebtoken`), `bcryptjs`, Helmet, CORS
- **Database:** PostgreSQL 16, Prisma ORM
- **Testing:** Vitest, Supertest
- **Infrastructure:** Docker Compose, npm workspaces

## Day 1 Features

- Monorepo architecture (`apps/web`, `apps/api`, `prisma/`, `docs/`, `tests/`)
- PostgreSQL + Prisma schema, migrations, and idempotent seeding (`demo` match + optional admin bootstrap)
- JWT authentication (`signup`, `login`, `me`) with `FAN` and `ADMIN` role separation
- Match listing (`GET /api/matches`) and admin-only fixture creation (`POST /api/matches`)
- Editorial cricket UI: Homepage (with explicitly labeled `DEMO` fixture preview), Login, Signup, and Match Centre

> **Note:** Ball-by-ball simulation, WebSockets, live predictions, AI commentary, and fan chat are scheduled for Day 2+ and are not active on Day 1.

## Local Setup

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env` and fill in your values:
```bash
cp .env.example .env
```

Required variables:
- `DATABASE_URL` — PostgreSQL connection string
- `JWT_SECRET` — Secret key for signing JWTs
- `API_PORT` — Backend port (default: `4000`)
- `FRONTEND_ORIGIN` — Allowed CORS origin (default: `http://localhost:3000`)
- `NEXT_PUBLIC_API_URL` — API base URL for the Next.js frontend (default: `http://localhost:4000`)
- `ADMIN_EMAIL` / `ADMIN_PASSWORD` — Optional credentials for bootstrapping an admin user via `npm run db:seed`

### 3. Start PostgreSQL
```bash
docker compose up -d
```

### 4. Generate Prisma Client, Run Migrations, and Seed
```bash
npm run db:generate
npm run db:migrate
npm run db:seed
```

### 5. Run Development Servers
```bash
npm run dev
```
- Frontend: `http://localhost:3000`
- Backend API: `http://localhost:4000`

## Testing & Verification

```bash
# Run API integration tests (Vitest + Supertest)
npm run test

# TypeScript checks
npm run typecheck

# Frontend ESLint
npm run lint

# Production build (API + Web)
npm run build
```

## API Reference (Day 1)

| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | Returns `{ "status": "ok" }` |
| `POST` | `/api/auth/signup` | Public | Registers a `FAN` user and returns `{ token, user }` |
| `POST` | `/api/auth/login` | Public | Authenticates user and returns `{ token, user }` |
| `GET` | `/api/auth/me` | Bearer JWT | Returns the authenticated user's profile |
| `GET` | `/api/matches` | Public | Lists available fixtures (including `demo`) |
| `GET` | `/api/matches/:id` | Public | Fetches a single fixture by ID |
| `POST` | `/api/matches` | Admin JWT | Creates a new fixture (returns `403` for `FAN`) |

## Documentation

- [System Architecture](docs/ARCHITECTURE.md)
- [Build Log](docs/BUILD_LOG.md)

## Project Status

- **Day 1:** Complete — Foundation, PostgreSQL/Prisma, JWT Auth & RBAC, Editorial UI, API Tests, and Documentation.
- **Day 2+:** Upcoming — Ball-by-ball simulator, WebSockets, AI commentary, predictions, and fan chat.
