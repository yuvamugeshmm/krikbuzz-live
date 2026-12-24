# KRIKBUZZ LIVE

A real-time cricket match centre built with the MERN stack and WebSockets (`ws`).

> **Status:**
> - **Day 1 Complete:** Foundation, MongoDB Atlas (`krikbuzz_live`), JWT + bcrypt auth, RBAC (`fan` / `admin`), Admin login checkbox + `/admin/login` + `/admin`, responsive React UI.
> - **Day 2 Complete:** Persistent `demo` match & ball models, atomic sequence counter, official cricket scoring engine, automatic 3-second ball simulator, REST match APIs, `/ws` WebSocket with lossless reconnect replay, mobile-first Scoreboard, Striker/Non-Striker runs (balls), 3-second Match Winner overlay, and Ball-by-Ball Feed.
> - **Day 3 Complete:** Over predictions (`0-5`, `6-10`, `11+`) with server-side locking, automatic over-completion scoring (10 / 3 / 0 pts), live Leaderboard, real-time Fan Chat on `/ws`, per-user rolling rate limiter (5 / 10s), and basic word-boundary abuse filter.

---

## Architecture Overview

```text
criclive/
├── .env                         # Local secrets (ignored by Git)
├── .env.example                 # Safe placeholder template
├── .gitignore
├── SPEC.md                      # Complete project specification
├── README.md
├── client/                      # React + Vite + Tailwind CSS + React Router + Axios
│   └── src/
│       ├── components/          # Scoreboard, BallFeed, MatchWinnerOverlay,
│       │                        # PredictionPanel, LeaderboardPanel, ChatPanel, Navbar
│       ├── context/             # AuthContext (JWT session state)
│       ├── hooks/               # useMatchSocket (single /ws for ball, chat & leaderboard)
│       ├── pages/               # HomePage, LoginPage, AdminLoginPage, SignupPage, AdminPage
│       └── services/            # api.js (Axios + Bearer interceptor)
└── server/                      # Node.js + Express + Mongoose + ws + Jest + Supertest
    ├── src/
    │   ├── config/              # env loader & MongoDB Atlas connection
    │   ├── controllers/         # health, auth, admin, match, prediction, chat handlers
    │   ├── middleware/          # JWT auth, role guard, 404 & error handler
    │   ├── models/              # User, Match, Ball, Counter, Prediction, ChatMessage
    │   ├── routes/              # /api/health, /api/auth, /api/admin, /api/matches
    │   ├── services/            # authService, scoringService, matchService,
    │   │                        # simulatorService, predictionService, chatService, wsHub
    │   ├── utils/               # validators, token, formatUser, AppError,
    │   │                        # seedAdmin, abuseFilter, rateLimiter
    │   ├── app.js               # Express app (used by server.js & tests)
    │   └── server.js            # HTTP + WebSocket server + auto-simulator bootstrap
    └── tests/                   # auth.test.js, scoring.test.js, match.test.js, day3.test.js
```

---

## Day 3 Features Explained (Beginner-Friendly)

### 1. Over Predictions & Locking (`predictionService.js`)
- Fans pick a run bucket for the **next upcoming over**: `0-5`, `6-10`, or `11+`.
- **Unique MongoDB index:** `{ matchId: 1, innings: 1, over: 1, userId: 1, loopNumber: 1 }` guarantees a fan can only submit **one** prediction per over (while letting them play again in Loop #2, Loop #3, etc.).
- **No race conditions:** Both `simulateNextBall()` and `submitPrediction()` run inside the same per-match async queue. As soon as **any** delivery (even a wide or no-ball) is bowled in an over, that over is **locked** (`HTTP 409`).

### 2. Automatic Scoring (10 / 3 / 0 Points)
- When an over finishes, the backend sums `totalRuns` of **every** ball in that over (including wides, no-balls, byes, and leg-byes).
- **Exact bucket:** `10` points.
- **Neighbouring bucket** (`0-5` ↔ `6-10`, `6-10` ↔ `11+`): `3` points.
- **Incorrect bucket** (`0-5` ↔ `11+`): `0` points.
- Atomic guard (`isScored: false`) guarantees no prediction is ever scored twice — even after a server restart (`catchUpUnscoredPredictions()` runs on startup).

### 3. Live Leaderboard
- Aggregates total points, exact predictions, and total predictions per user.
- Sorted by: `points DESC`, `correctPredictions DESC`, `totalPredictions ASC`, `name ASC`.
- Equal `(points, correctPredictions)` share the same rank (standard competition ranking: `1, 1, 3`).
- Never exposes emails, passwords, or JWTs. Updates live via WebSocket (`type: "leaderboard"`).

### 4. Live Fan Chat, Rate Limiting & Abuse Filter
- Messages are sent via `POST /api/matches/:id/chat`, saved to MongoDB **first**, and then broadcast to `/ws` clients watching **only** that `matchId` (`type: "chat"`).
- **Rate Limiter (`rateLimiter.js`):** Per-user rolling **5 accepted messages per 10 seconds**. Exceeding returns **`HTTP 429`**. Rejected messages (400/422) do **not** count against the limit.
  - *Note:* In-memory implementation for Day 3 — resets on server restart and applies per server instance (Redis can replace it when scaling horizontally).
- **Abuse Filter (`abuseFilter.js`):** Configurable word-boundary blocklist (`CHAT_BLOCKED_WORDS` env var). Case-insensitive, avoids simple substring false positives (e.g. `"classic"` is allowed). Blocked messages return **`HTTP 422`** and are never stored or broadcast. *(This is a basic word filter, not AI moderation.)*

---

## Database Models & Indexes (`krikbuzz_live`)

- **`User`** — `name`, `email` (unique), `passwordHash` (`select: false`), `role`, `createdAt`.
- **`Counter`** — atomic `$inc` sequence generator (`ball_seq:demo`).
- **`Match`** — permanent `demo` match state, batters/bowler, runs/balls, `loopNumber`, `lastWinner`, `lastResult`.
- **`Ball`** — unique `seq`, indexed `{ matchId: 1, seq: 1 }`.
- **`Prediction`** — unique `{ matchId: 1, innings: 1, over: 1, userId: 1, loopNumber: 1 }`, plus `{ matchId: 1, loopNumber: 1, innings: 1, over: 1, isScored: 1 }`.
- **`ChatMessage`** — indexed on `matchId`, `userId`, `createdAt`, plus `{ matchId: 1, createdAt: -1 }`.

---

## API Endpoints

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Returns `{ "status": "ok" }` |
| `POST` | `/api/auth/signup` | Public | Creates a `fan` account |
| `POST` | `/api/auth/login` | Public | Logs in and returns JWT + user |
| `POST` | `/api/auth/admin/login` | Public (admin role checked) | Admin-only login (`403` for fans) |
| `GET` | `/api/auth/me` | JWT | Returns current user |
| `GET` | `/api/admin/status` | JWT + `admin` | Admin check |
| `GET` | `/api/matches` | Public | Returns matches including `demo` scoreboard |
| `GET` | `/api/matches/:id/balls?since=<seq>` | Public | Missed deliveries ascending (latest 50 if omitted) |
| `POST` | `/api/matches/:id/simulate` | JWT + `admin` | Manually bowls & broadcasts one ball |
| `GET` | `/api/matches/:id/predictions` | JWT | Prediction lock status & user predictions |
| `POST` | `/api/matches/:id/predictions` | JWT | Submit prediction for upcoming over |
| `GET` | `/api/matches/:id/leaderboard` | Public | Ranked fan prediction leaderboard |
| `GET` | `/api/matches/:id/chat` | Public | Recent match chat messages |
| `POST` | `/api/matches/:id/chat` | JWT | Send chat message (`422` abuse, `429` rate limit) |

## WebSocket Endpoint (`/ws?matchId=demo&since=<seq>`)

Message types broadcast on the **same single connection**:
- `type: "ball"` — new or replayed cricket delivery + updated scoreboard
- `type: "chat"` — accepted live fan chat message for the subscribed match
- `type: "leaderboard"` — refreshed rankings right after an over is scored
- `type: "snapshot"` / `type: "sync_complete"` / `type: "error"`

---

## Running Locally & Testing

```bash
# Terminal 1 — Backend
cd server
npm install
npm run dev

# Terminal 2 — Frontend
cd client
npm install
npm run dev

# Automated Tests (all Day 1, 2 & 3 suites)
cd server
npm test
```

## Deploying to Render

1. **Backend (Web Service):** Root `server`, Build `npm install`, Start `npm start`, Health Check `/api/health`. Env vars: `MONGO_URI`, `JWT_SECRET`, `CLIENT_ORIGIN`, `SIMULATOR_INTERVAL_MS=3000`, `DEMO_MATCH_OVERS=5`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `NODE_ENV=production`, optional `CHAT_BLOCKED_WORDS`.
2. **Frontend (Static Site):** Root `client`, Build `npm install && npm run build`, Publish `dist`. Env vars: `VITE_API_URL=https://<backend>.onrender.com/api`, `VITE_WS_URL=wss://<backend>.onrender.com/ws`. Rewrite rule: `/*` → `/index.html`.
