# KRIKBUZZ LIVE — Architecture (`ARCHITECTURE.md`)

This document describes the **actual implemented architecture** of Krikbuzz Live (Days 1–5).

---

## 1. System Architecture Diagram

```mermaid
flowchart TD
    User["Fan / Admin Browser (React + Vite + Tailwind)"]
    REST["REST API Layer (Express Routes & Controllers)"]
    WS["WebSocket Hub (/ws via ws library)"]
    Auth["JWT Auth & Role Middleware (protect / requireRole)"]
    Sim["Automatic Cricket Simulator (3s singleton loop)"]
    MatchSvc["Match & Scoring Service (per-match queue)"]
    PredSvc["Prediction & Leaderboard Service"]
    ChatSvc["Chat Service (5/10s limiter + abuse filter)"]
    ModSvc["AI Moderation Service"]
    CommSvc["Async Commentary Service"]
    AskSvc["Ask the Match Service (numeric guard)"]
    Gemini["Google Gemini API (@google/genai · gemini-3.5-flash-lite)"]
    DB[("MongoDB Atlas — krikbuzz_live")]

    User -->|"HTTPS JSON (Axios)"| REST
    User <-->|"WebSocket (ball, commentary, chat, leaderboard)"| WS
    REST --> Auth
    Auth --> MatchSvc
    Auth --> PredSvc
    Auth --> ChatSvc
    Auth --> AskSvc

    Sim -->|"Every 3s"| MatchSvc
    MatchSvc -->|"1. Atomic seq + Ball + Match"| DB
    MatchSvc -->|"2. Broadcast ball immediately"| WS
    MatchSvc -->|"3. Trigger async after broadcast"| CommSvc
    MatchSvc -->|"4. On over end"| PredSvc

    PredSvc --> DB
    PredSvc -->|"Leaderboard update"| WS

    ChatSvc --> ModSvc
    ModSvc -->|"Primary classify"| Gemini
    ChatSvc -->|"Save accepted message"| DB
    ChatSvc -->|"Broadcast chat"| WS

    CommSvc -->|"One-line commentary"| Gemini
    CommSvc -->|"Update Ball doc"| DB
    CommSvc -->|"Broadcast commentary"| WS

    AskSvc -->|"Read verified stats"| DB
    AskSvc -->|"Grounded Q&A JSON"| Gemini
    WS -->|"Missed-ball replay (since)"| DB
```

---

## 2. Request & Event Flows

1. **Signup & Login:** React form → `POST /api/auth/signup` (always creates `fan`, hashes password with `bcryptjs`) or `POST /api/auth/login` / `POST /api/auth/admin/login` → returns signed JWT + safe user profile (never `passwordHash`).
2. **User Authentication:** Axios interceptor attaches `Authorization: Bearer <token>`. Backend `protect` verifies signature, loads user from MongoDB, and attaches `req.user`. `requireRole('admin')` enforces server-side RBAC (`403` for fans).
3. **Automatic Cricket Simulation:** `server.js` runs `ensureDemoMatch()` → `catchUpUnscoredPredictions()` → attaches `wsHub` → starts singleton `simulatorService` (1 delivery every `SIMULATOR_INTERVAL_MS`, default `3000ms`). Continues even with 0 clients connected.
4. **Database Delivery Storage:** `simulateNextBall()` executes inside a per-match Promise queue (`enqueueForMatch`). Allocates unique incrementing `seq` from MongoDB `Counter` (`$inc`), inserts `Ball` document, updates `Match` state.
5. **WebSocket Broadcasting:** Only **after** MongoDB persistence succeeds, `wsHub` broadcasts `{ type: "ball", seq, matchId, ball, match }` to all clients subscribed to `matchId`.
6. **Reconnection & Replay:** Client connects to `/ws?matchId=demo&since=<lastSeq>`. Server registers the socket with `replaying = true` **before** querying MongoDB, buffers any concurrent live balls, streams missed balls from MongoDB ascending, drains the buffer deduplicated (`seq > lastSentSeq`), flips `replaying = false`, and emits `sync_complete`.
7. **Prediction Submission & Locking:** `POST /api/matches/:id/predictions` runs inside the **same** per-match queue as `simulateNextBall()`, preventing race conditions. Any delivery (including wide/no-ball) in an over locks it (`HTTP 409`). Unique compound index blocks duplicates.
8. **Over Scoring:** When an over completes (6 legal balls, innings end, or loop restart), `scoreCompletedOver()` sums `totalRuns` (including all extras) and scores unscored predictions atomically (`isScored: false` guard): exact = `10`, neighbour = `3`, incorrect = `0`.
9. **Leaderboard Calculation:** MongoDB aggregation sums points, exact predictions, and total predictions per user, joins only safe `User.name`, sorts by `points DESC, correctPredictions DESC, totalPredictions ASC, name ASC`, assigns competition ranks (`1, 1, 3`), and broadcasts `type: "leaderboard"`.
10. **Chat Moderation & Broadcasting:** `POST /api/matches/:id/chat` validates length (`1–300`), checks rolling 5-in-10s rate limit (`429`), runs hard word-boundary filter then Gemini classification (`422` if abusive; fallback to word filter on timeout/error/invalid JSON), saves accepted messages to MongoDB, records rate-limit hit, and broadcasts `type: "chat"` only to clients watching that `matchId`.
11. **Gemini Commentary Generation:** Runs asynchronously **after** the ball broadcast. Validates single short line without hallucinated wickets/sixes/fours; falls back immediately to deterministic template lines on failure. Updates the existing ball document (`aiCommentaryDone: true`) and broadcasts `type: "commentary"`.
12. **Ask the Match Retrieval:** `POST /api/matches/:id/ask` loads verified `Match` + current-innings `Ball` stats from MongoDB, sends structured `<MATCH_DATA>` to Gemini expecting JSON `{ answer, status, citedNumbers }`, validates **both** `citedNumbers` and every number extracted from the answer text against DB values, and returns a direct verified DB fallback answer on any error or numeric mismatch.

---

## 3. Data Models & Indexes (`krikbuzz_live`)

| Model | Purpose | Key Indexes |
| --- | --- | --- |
| `User` | Accounts (`name`, `email`, `passwordHash` with `select: false`, `role`, `createdAt`) | Unique `email` |
| `Counter` | Atomic monotonic sequence generator (`_id: "ball_seq:demo"`, `seq`) | Primary `_id` |
| `Match` | Live scoreboard state (`matchId: "demo"`, teams, runs, wickets, overs, `runRate`, `target`, active batters/bowler + runs/balls, `loopNumber`, `lastWinner`, `lastSeq`) | Unique `matchId` |
| `Ball` | Permanent delivery log (`seq`, `innings`, `loopNumber`, `overNumber`, `ballNumber`, `batter`, `bowler`, `runs`, `extras`, `extraType`, `totalRuns`, `isLegal`, `isWicket`, `commentary`, `commentarySource`, `aiCommentaryDone`, `scoreAfter`, `timestamp`) | Unique `seq`, `{ matchId: 1, seq: 1 }` |
| `Prediction` | Fan over predictions (`matchId`, `userId`, `loopNumber`, `innings`, `over`, `bucket`, `points`, `actualRuns`, `result`, `isScored`, `createdAt`, `scoredAt`) | Unique `{ matchId: 1, innings: 1, over: 1, userId: 1, loopNumber: 1 }`, scoring `{ matchId: 1, loopNumber: 1, innings: 1, over: 1, isScored: 1 }` |
| `ChatMessage` | Fan chat history (`matchId`, `userId`, `userName`, `text`, `createdAt`) | `matchId`, `userId`, `createdAt`, `{ matchId: 1, createdAt: -1 }` |

---

## 4. Technology Trade-offs & Current Limitations

- **React + Vite + Tailwind CSS:** Fast dev HMR, lightweight static bundle, clean responsive utilities.
- **Node.js + Express + `ws`:** Single runtime handles both REST and raw WebSockets cleanly on Render without extra Socket.IO protocol overhead.
- **MongoDB Atlas (Free M0):** Zero-cost persistent cloud DB; trade-offs include shared IOPS/storage limits (continuous simulator writes grow `balls` over time).
- **In-memory Rate Limiter (`rateLimiter.js`):** Simple, zero-dependency, fast; **trade-off:** resets on server restart and applies per server instance (no Redis implemented yet).
- **Single-instance Simulator:** Works reliably on one Node process with a singleton guard; **trade-off:** horizontal scaling across multiple backend instances would require a distributed lock / leader election + Redis pub/sub for WebSocket fan-out.
- **Google Gemini AI (`@google/genai`):** Fast & free-tier friendly via `gemini-3.5-flash-lite`; **trade-offs:** external API latency, quota limits, and potential hallucinations — mitigated by async non-blocking commentary, template/word-filter fallbacks, and numeric verification.
- **Render Free Tier:** Easy zero-cost deployment; **trade-off:** sleeps after ~15 minutes of inactivity.

---

## 5. Reliability & Security

- Passwords hashed with `bcryptjs` (salt rounds: 10); `passwordHash` excluded by default (`select: false`) and stripped by `formatUser()`.
- JWT verification + server-side `requireRole('admin')` on all admin routes (public signup hardcodes `role: 'fan'`).
- Input validation on auth, predictions, chat, and Ask the Match.
- All secrets loaded from `.env` (ignored by Git); API keys never sent to frontend or echoed in logs.
- Prompt-injection boundaries (`<USER_MESSAGE>`, `<QUESTION>`, `<MATCH_DATA>`) plus deterministic output/numeric guards.
- Unique DB indexes enforce prediction uniqueness and ball sequence uniqueness.
- Graceful shutdown stops the simulator, closes WebSockets, closes HTTP server, and disconnects MongoDB cleanly.
