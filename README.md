# KRIKBUZZ LIVE — Real-Time Cricket Match Centre

## 1. Project Overview
**Krikbuzz Live** is a full-stack real-time cricket match centre where fans can watch live ball-by-ball cricket updates, predict upcoming overs, climb a live leaderboard, chat with other fans in real time, and ask grounded AI questions about the match.

## 2. Problem Statement
Cricket fans want a single, fast, mobile-friendly platform combining live scores, friendly over-by-over predictions, safe community chat, and accurate instant match stats without refreshing the page or dealing with abusive spam and hallucinated AI stats.

## 3. Objectives
- Deliver reliable real-time ball-by-ball updates with **zero missed or duplicate balls** across reconnects.
- Enforce official cricket scoring rules and fair server-side prediction locking.
- Provide safe fan chat with rate limiting, word-boundary filtering, and Gemini AI moderation.
- Integrate Google Gemini AI safely on the backend only, with deterministic fallbacks and verified numeric answers.

## 4. Key Features
- **Authentication & RBAC:** Signup (always `fan`), Login, separate Admin Login checkbox + `/admin/login`, protected `/admin` panel, JWT Bearer auth, bcrypt hashing.
- **Live Cricket Engine:** Permanent `demo` match (`Mumbai Mavericks` vs `Chennai Chargers`, `5` overs/innings, continuous loops), automatic 3-second simulator, official cricket scoring, active Striker/Non-Striker runs (balls), 3-second full-screen Match Winner overlay.
- **Real-Time WebSocket (`/ws`):** Broadcasts `ball`, `commentary`, `chat`, and `leaderboard` on one connection with buffered reconnect replay.
- **Predictions & Leaderboard:** Next-over run buckets (`0-5`, `6-10`, `11+`), server-side locking, atomic scoring (`10` / `3` / `0` pts including extras), live competition-ranked leaderboard.
- **Live Fan Chat:** Match-scoped real-time chat, rolling `5 messages / 10s` per-user rate limit (`429`), word-boundary abuse filter (`422`), Gemini AI moderation.
- **Gemini AI Integration:** AI chat moderation, non-blocking async ball commentary (`AI` badge), and grounded **Ask the Match** side-by-side with the live scoreboard.

## 5. Technology Stack
- **Frontend:** React 18, Vite 6, Tailwind CSS 3, React Router 6, Axios, native WebSocket
- **Backend:** Node.js, Express 4, Mongoose 8, `ws`, `bcryptjs`, `jsonwebtoken`, `cors`, `dotenv`
- **Database:** MongoDB Atlas (free `Cluster0`, database `krikbuzz_live`)
- **AI:** Google Gemini via official `@google/genai` SDK (`gemini-3.5-flash-lite`)
- **Testing:** Jest 29, Supertest 7, `mongodb-memory-server`, custom 50-client WS load test

## 6. Architecture Overview
See [ARCHITECTURE.md](./ARCHITECTURE.md) for the complete Mermaid system diagram, request flows, schemas, trade-offs, and security design.

## 7. Folder Structure
```text
criclive/
├── .env                         # Local secrets (gitignored — NEVER commit)
├── .env.example                 # Safe placeholder template
├── .gitignore
├── SPEC.md                      # Project specification
├── ARCHITECTURE.md              # Architecture diagram, flows, schemas & trade-offs
├── README.md
├── client/                      # React + Vite + Tailwind frontend
│   └── src/
│       ├── components/          # Scoreboard, BallFeed, PredictionPanel, LeaderboardPanel,
│       │                        # ChatPanel, AskMatchPanel, MatchWinnerOverlay, Navbar, guards
│       ├── context/             # AuthContext
│       ├── hooks/               # useMatchSocket (single /ws connection)
│       ├── pages/               # HomePage, LoginPage, AdminLoginPage, SignupPage, AdminPage
│       └── services/            # api.js (Axios + Bearer interceptor)
└── server/                      # Node.js + Express + Mongoose + ws backend
    ├── scripts/                 # loadTestWs.js (50-client WS load test)
    ├── src/
    │   ├── config/              # env.js, db.js
    │   ├── controllers/         # health, auth, admin, match, prediction, chat, ask
    │   ├── middleware/          # authMiddleware, roleMiddleware, errorMiddleware
    │   ├── models/              # User, Counter, Match, Ball, Prediction, ChatMessage
    │   ├── routes/              # healthRoutes, authRoutes, adminRoutes, matchRoutes
    │   ├── services/            # auth, scoring, match, simulator, wsHub,
    │   │                        # prediction, chat, gemini, moderation, commentary, askMatch
    │   ├── utils/               # AppError, validators, token, formatUser, seedAdmin, abuseFilter, rateLimiter
    │   ├── app.js               # Express app
    │   └── server.js            # HTTP + WS server + simulator bootstrap
    └── tests/                   # auth, scoring, match, day3, day4
```

## 8. Installation Requirements
- Node.js 20+ (developed on `v24.12.0`)
- npm 10+ (developed on `11.6.2`)
- Free MongoDB Atlas cluster (`Cluster0`)
- Optional Google AI Studio API key (for live Gemini AI; safe fallbacks work without it)

## 9. Local Setup Instructions
```bash
git clone https://github.com/yuvamugeshmm/krikbuzz-live.git
cd krikbuzz-live

cd server && npm install
cd ../client && npm install
```
Copy `.env.example` to `.env` (or `server/.env`) and fill in your local values.

## 10. Environment Variables
See [.env.example](./.env.example) for the full annotated list:
- **Backend (`server/.env` or root `.env`):** `MONGO_URI`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `NODE_ENV`, `PORT`, `CLIENT_ORIGIN`, `SIMULATOR_INTERVAL_MS`, `DEMO_MATCH_OVERS`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME`, `CHAT_BLOCKED_WORDS`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_TIMEOUT_MS`.
- **Frontend (`client/.env` for separate deployment):** `VITE_API_URL`, `VITE_WS_URL` (leave empty locally to use Vite's `/api` and `/ws` proxy).

## 11. MongoDB Atlas Configuration
1. Create or reuse your free `M0` cluster (`Cluster0`).
2. Under **Database Access**, create a database user with read/write privileges.
3. Under **Network Access**, allow your IP (or `0.0.0.0/0` for Render deployment).
4. Copy your SRV connection string into `MONGO_URI` (remove `<` and `>` around the password).
5. The backend connects explicitly to database `krikbuzz_live`.

## 12. Starting Backend & Frontend
```bash
# Terminal 1 — Backend (http://localhost:5000 & ws://localhost:5000/ws)
cd server
npm run dev

# Terminal 2 — Frontend (http://localhost:5173)
cd client
npm run dev
```

## 13. Test Login Accounts
Do **not** commit real passwords into Git. Create test accounts locally:
- **Fan account:** Sign up at `http://localhost:5173/signup` (public signup always creates role `fan`).
- **Admin account:** Set `ADMIN_EMAIL` and `ADMIN_PASSWORD` in your local `.env`, then run:
  ```bash
  cd server
  npm run seed:admin
  ```
  Log in via `/admin/login` or tick **Log in as Admin** on `/login`.

## 14. API Documentation
| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Returns `{ "status": "ok" }` |
| `POST` | `/api/auth/signup` | Public | Registers a `fan` user and returns JWT + user |
| `POST` | `/api/auth/login` | Public | Logs in any user and returns JWT + user |
| `POST` | `/api/auth/admin/login` | Public (admin checked) | Admin-only login (`403` for fans) |
| `GET` | `/api/auth/me` | JWT | Returns current user |
| `GET` | `/api/admin/status` | JWT + `admin` | Admin verification |
| `GET` | `/api/matches` | Public | Returns all matches including `demo` |
| `GET` | `/api/matches/:id/balls?since=<seq>` | Public | Returns missed deliveries ascending (latest 50 if omitted) |
| `POST` | `/api/matches/:id/simulate` | JWT + `admin` | Manually bowls, stores, and broadcasts one ball |
| `GET` | `/api/matches/:id/predictions` | JWT | Current over, lock state, and user predictions |
| `POST` | `/api/matches/:id/predictions` | JWT | Submits next-over prediction (`0-5` / `6-10` / `11+`) |
| `GET` | `/api/matches/:id/leaderboard` | Public | Ranked leaderboard (no sensitive data) |
| `GET` | `/api/matches/:id/chat` | Public | Recent match chat messages |
| `POST` | `/api/matches/:id/chat` | JWT | Sends chat message (`422` moderated, `429` rate limit) |
| `POST` | `/api/matches/:id/ask` | JWT | Grounded Ask the Match AI assistant |

## 15. WebSocket Documentation
Endpoint: `ws://localhost:5000/ws?matchId=demo&since=<lastSeq>` (use `wss://` in production).

| `type` | Direction | Description |
| --- | --- | --- |
| `snapshot` | Server → Client | Initial scoreboard when connecting without `since` |
| `ball` | Server → Client | New or replayed ball + updated scoreboard |
| `sync_complete` | Server → Client | Sent after missed-ball replay + buffer drain |
| `commentary` | Server → Client | Async AI/template commentary update for existing `seq` |
| `chat` | Server → Client | Accepted match-scoped fan chat message |
| `leaderboard` | Server → Client | Updated rankings after an over is scored |
| `error` | Server → Client | Invalid `matchId`, invalid `since`, or sync failure |

## 16. Cricket Simulator, Predictions, Leaderboard & Chat
- **Simulator:** Starts with the server (singleton guard), bowls every 3s continuously, assigns atomic monotonic `seq` via `Counter`, loops Innings 1 → Innings 2 → Loop #N+1 without resetting `seq`.
- **Predictions:** One prediction per `(matchId, innings, over, userId, loopNumber)`. Shared per-match queue locks an over the instant any ball (even a wide) is bowled. Scoring adds all extras: Exact = `10`, Neighbour = `3`, Incorrect = `0`.
- **Leaderboard:** Competition ranking (`1, 1, 3`) sorted by `points DESC`, `correctPredictions DESC`, `totalPredictions ASC`, `name ASC`.
- **Chat & Moderation:** Rolling `5 accepted messages / 10s` per user (`HTTP 429`), hard word-boundary filter (`abuseFilter.js`), and Gemini moderation (`HTTP 422`). Rejected messages are never saved, broadcast, or counted.

## 17. Gemini AI Usage Log
- Uses official `@google/genai` SDK (`gemini-3.5-flash-lite`) strictly on the backend.
- **Chat Moderation:** Classifies untrusted chat text inside `<USER_MESSAGE>` tags; falls back to the word filter on timeout/quota/error/invalid JSON.
- **Commentary:** Runs asynchronously **after** ball persistence & broadcast; validates single short line against real ball facts; falls back to template commentary.
- **Ask the Match:** Sends verified MongoDB context inside `<MATCH_DATA>` tags; checks both structured `citedNumbers` and regex-extracted numbers against DB values; falls back to direct DB-verified answers on mismatch or failure.
- No API keys or confidential prompts are committed to the repo.

## 18. Testing Instructions
```bash
# All automated unit & integration tests (mocked Gemini — 0 API cost)
cd server
npm test

# 50-client WebSocket load test (local backend must be running)
cd server
npm run loadtest:ws

# Production frontend build
cd client
npm run build
```
To test a deployed backend with the load test:
```bash
WS_URL=wss://<your-backend>.onrender.com/ws MATCH_ID=demo CLIENT_COUNT=50 npm --prefix server run loadtest:ws
```

## 19. Deployment Instructions (Render)
1. **Backend (Web Service):** Root `server`, Build `npm install`, Start `npm start`, Health Check `/api/health`.
   - Env vars: `MONGO_URI`, `JWT_SECRET`, `CLIENT_ORIGIN` (frontend URL), `SIMULATOR_INTERVAL_MS=3000`, `DEMO_MATCH_OVERS=5`, `NODE_ENV=production`, `GEMINI_API_KEY`, `GEMINI_MODEL=gemini-3.5-flash-lite`, `GEMINI_TIMEOUT_MS=8000`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`.
2. **Frontend (Static Site):** Root `client`, Build `npm install && npm run build`, Publish `dist`.
   - Env vars: `VITE_API_URL=https://<backend>.onrender.com/api`, `VITE_WS_URL=wss://<backend>.onrender.com/ws`.
   - Rewrite rule: `/*` → `/index.html`.
3. After frontend deploys, update backend `CLIENT_ORIGIN` to match your exact Render frontend URL.

## 20. Known Limitations
- In-memory chat rate limiter resets on restart and is per server instance.
- Single-instance simulator (no distributed lock / Redis pub/sub yet).
- Render free tier sleeps after ~15 minutes of inactivity.
- Basic word filter fallback is not a full AI moderation system.
- Individual dismissed-batter scorecards and bowler economy figures are not stored (Ask the Match politely reports them as unavailable).

## 21. Feature Status
| Feature | Status |
| --- | --- |
| Authentication & RBAC | Completed |
| Live simulator & scoring | Completed |
| WebSocket & reconnect replay | Completed |
| Predictions & locking | Completed |
| Live leaderboard | Completed |
| Fan chat & rate limiting | Completed |
| AI moderation (with fallback) | Completed |
| Async AI commentary (with fallback) | Completed |
| Ask the Match (DB-grounded + verified) | Completed |
| Live Render deployment | Pending (local verified) |
