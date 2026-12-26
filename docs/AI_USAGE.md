# Krikbuzz Live — AI Usage & Grounding Architecture

## 1. Provider Abstraction (`apps/api/src/services/aiProvider.ts`)

Krikbuzz Live uses a provider-independent AI client supporting:
- **Google Gemini** (`GEMINI_API_KEY`, `GEMINI_MODEL`, default `gemini-2.0-flash`)
- **Groq** (`GROQ_API_KEY`, `GROQ_MODEL`, default `llama-3.1-8b-instant`)
- **Deterministic Fallback** (`AI_PROVIDER=fallback` or automatic fallback on missing credentials, HTTP errors, or timeouts)

Every AI call uses an explicit `AbortController` timeout (2.5s–4s) and logs structured usage telemetry (`component: "ai-usage"`, `task`, `provider`, `model`, `latencyMs`).

## 2. AI Ball-by-Ball Commentary (`commentaryService.ts`)

- Triggered **asynchronously** after `processDelivery` commits to PostgreSQL and broadcasts the `ball` WebSocket event.
- **Never delays ball delivery.**
- Generates **exactly one** `Commentary` record per `Ball` (`ballId @unique` + `(matchId, seq)` unique constraint).
- Retries up to 2 times; on failure or missing provider key, persists a crisp deterministic cricket commentary line (`source: "FALLBACK"`).

## 3. Grounded Ask the Match (`askMatchService.ts`)

```
User Question
  → Intent Classification (10 supported intents + UNSUPPORTED)
  → Predefined PostgreSQL Query Handler (no LLM-generated SQL)
  → Deterministic TypeScript Calculation of Match Facts
  → Optional LLM Natural-Language Phrasing (facts-only prompt)
  → Validated Answer
```

- Supported intents: `TOP_SCORER`, `CURRENT_SCORE`, `RUN_RATE`, `WICKETS`, `SIXES`, `FOURS`, `PREVIOUS_OVER`, `LAST_BALL`, `PARTNERSHIP`, `MOST_WICKETS`.
- Unsupported questions return the exact refusal: `"I can't answer that from the available match data."`
- Provider outages fall back to deterministic templates without breaking the live scoreboard.

## 4. Fan Chat Moderation (`chatService.ts`)

- Always runs a conservative deterministic profanity/harassment/spam filter first.
- When an AI provider is configured, runs structured JSON moderation (`{"safe": boolean, "reason": string}`).
- If the AI provider fails or times out, the conservative deterministic filter remains active—never silently approving unsafe messages.
- Rejected messages return **HTTP 422** and are never persisted or broadcast.

## 5. AI Innings Summary (`inningsSummaryService.ts`)

- Runs asynchronously when an innings completes (`wickets >= 10` or `legalBalls >= 120`).
- Computes top 3 batting highlights, top 3 bowling highlights, and top 3 key scoring overs directly from persisted `Ball` records.
- Persists `InningsSummary` (`inningsId @unique`) and broadcasts `innings_summary` over WebSocket.
