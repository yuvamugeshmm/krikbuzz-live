# KRIKBUZZ LIVE

A real-time cricket match centre built with the MERN stack and WebSockets (`ws`).

> **Status:**
> - **Day 1 Complete:** Foundation, MongoDB Atlas (`krikbuzz_live`), JWT + bcrypt auth, RBAC (`fan` / `admin`), Admin login checkbox + `/admin/login` + `/admin`, responsive React UI.
> - **Day 2 Complete:** Persistent `demo` match & ball models, atomic sequence counter, official cricket scoring engine, automatic 3-second ball simulator, REST match APIs, `/ws` WebSocket live engine with lossless reconnect replay, mobile-first Scoreboard & Ball-by-Ball Feed, and automated tests.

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
│       ├── components/          # Scoreboard, BallFeed, Navbar, ProtectedRoute, AdminRoute
│       ├── context/             # AuthContext (JWT session state)
│       ├── hooks/               # useMatchSocket (REST hydration + WS reconnect/dedup)
│       ├── pages/               # HomePage, LoginPage, AdminLoginPage, SignupPage, AdminPage
│       └── services/            # api.js (Axios + Bearer interceptor)
└── server/                      # Node.js + Express + Mongoose + ws + Jest + Supertest
    ├── src/
    │   ├── config/              # env loader & MongoDB Atlas connection
    │   ├── controllers/         # health, auth, admin, match handlers
    │   ├── middleware/          # JWT auth, role guard, 404 & error handler
    │   ├── models/              # User, Match, Ball, Counter
    │   ├── routes/              # /api/health, /api/auth, /api/admin, /api/matches
    │   ├── services/            # authService, scoringService, matchService, simulatorService, wsHub
    │   ├── utils/               # validators, token, formatUser, AppError, seedAdmin
    │   ├── app.js               # Express app (used by server.js & tests)
    │   └── server.js            # HTTP + WebSocket server + auto-simulator bootstrap
    └── tests/                   # auth.test.js, scoring.test.js, match.test.js
```

---

## Database Models (MongoDB Atlas — `krikbuzz_live`)

1. **`User`** — `name`, `email` (unique), `passwordHash` (`select: false`), `role` (`fan` | `admin`), `createdAt`.
2. **`Counter`** — `{ _id: "ball_seq:demo", seq: Number }`. Atomically incremented with `$inc` (`findOneAndUpdate`) so sequence numbers never collide or reset after restarts. On startup, `ensureDemoMatch()` syncs the counter with the highest `Ball.seq` stored in MongoDB.
3. **`Match`** — permanent `matchId: "demo"` holding teams, batting/bowling team, innings, totalRuns, wickets, legalBalls, overs, runRate, target, status, `loopNumber`, `lastSeq`, active batters & bowler, timestamps.
4. **`Ball`** — permanent log of every delivery with `matchId`, `innings`, unique `seq`, `loopNumber`, `overNumber`, `ballNumber`, `batter`, `bowler`, `runs`, `extras`, `extraType`, `totalRuns`, `isLegal`, `isWicket`, `wicketType`, `commentary`, `scoreAfter`, `timestamp`. Indexed on `{ matchId: 1, seq: 1 }`.

---

## How the Simulator, Sequence Numbers & Reconnect Replay Work (Beginner-Friendly)

1. **Automatic Simulator (`simulatorService.js`):**
   - Starts automatically when `server.js` boots (with a singleton flag so two simulators can never start in the same server process).
   - Bowls a weighted realistic delivery every 3 seconds (`SIMULATOR_INTERVAL_MS`), even when zero users are connected.
   - When an innings finishes, it sets `target = firstInningsScore + 1` and flips to Innings 2. When Innings 2 finishes, it increments `loopNumber` and starts the next loop while **never** resetting `seq`.
2. **DB-First Persistence & Atomic `seq` (`matchService.js`):**
   - Every delivery (automatic or admin-triggered) runs through a per-match queue so two balls never race.
   - First it gets the next unique `seq` from MongoDB `Counter`.
   - Next it saves the `Ball` document and updates the `Match` scoreboard in MongoDB.
   - **Only after** the DB write succeeds does it broadcast the ball over WebSocket.
3. **Zero-Gap, Zero-Duplicate WebSocket Replay (`wsHub.js`):**
   - When a client reconnects to `/ws?matchId=demo&since=42`:
     1. The server immediately marks the socket as `replaying = true`.
     2. Any new live balls emitted while MongoDB is queried go into that socket's `buffer`.
     3. Missed balls (`seq > 42`) are read from MongoDB and sent in ascending `seq` order.
     4. Buffered live balls are sorted and sent only if `seq > lastSentSeq`.
     5. Then `replaying` flips to `false`, `sync_complete` is sent, and live broadcasting continues.
   - On the frontend, `useMatchSocket` also tracks seen `seq` numbers in a `Set` as a second layer of duplicate protection.

---

## REST API Endpoints

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Returns `{ "status": "ok" }` |
| `POST` | `/api/auth/signup` | Public | Creates a `fan` user and returns JWT + user |
| `POST` | `/api/auth/login` | Public | Authenticates user and returns JWT + user |
| `POST` | `/api/auth/admin/login` | Public (admin role checked) | Admin-only login (`403` for fans) |
| `GET` | `/api/auth/me` | JWT | Returns current logged-in user |
| `GET` | `/api/admin/status` | JWT + `admin` | Admin verification endpoint |
| `GET` | `/api/matches` | Public | Returns all matches including `demo` scoreboard |
| `GET` | `/api/matches/:id/balls?since=<seq>` | Public | Returns missed deliveries (`seq > since`) ascending; latest 50 if omitted |
| `POST` | `/api/matches/:id/simulate` | JWT + `admin` | Manually bowls, saves, and broadcasts one delivery (`403` for fans) |

## WebSocket Endpoint

`ws://localhost:5000/ws?matchId=demo&since=<lastSeq>`

Ball message format:
```json
{
  "type": "ball",
  "seq": 12,
  "matchId": "demo",
  "ball": { "...": "full delivery details" },
  "match": { "...": "updated scoreboard" }
}
```

---

## Environment Setup

Copy `.env.example` to `server/.env` (or root `.env`):

```env
MONGO_URI=your_mongodb_atlas_connection_string
JWT_SECRET=your_long_random_secret
PORT=5000
SIMULATOR_INTERVAL_MS=3000
DEMO_MATCH_OVERS=5
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=your_strong_admin_password
CLIENT_ORIGIN=http://localhost:5173
```

Never commit `.env` files to GitHub.

---

## Running Locally

```bash
# Terminal 1 — Backend (Express + WebSocket + Auto Simulator)
cd server
npm install
npm run dev

# Terminal 2 — Frontend (React + Vite)
cd client
npm install
npm run dev
```

- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:5000`
- Health Check: `http://localhost:5000/api/health`
- WebSocket: `ws://localhost:5000/ws?matchId=demo&since=0`

## Running Tests

```bash
cd server
npm test
```

Runs `auth.test.js`, `scoring.test.js`, and `match.test.js` against an isolated in-memory MongoDB (`mongodb-memory-server`).

---

## Deploying to Render

1. **Backend (Web Service)**
   - Root Directory: `server`
   - Build Command: `npm install`
   - Start Command: `npm start`
   - Render supports WebSockets (`wss://`) natively on the same HTTP server port.
   - Environment variables: `MONGO_URI`, `JWT_SECRET`, `CLIENT_ORIGIN` (your frontend Render URL), `SIMULATOR_INTERVAL_MS=3000`, `DEMO_MATCH_OVERS=5`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `NODE_ENV=production`.
   - Health check path: `/api/health`.
2. **Frontend (Static Site)**
   - Root Directory: `client`
   - Build Command: `npm install && npm run build`
   - Publish Directory: `dist`
   - Environment variables:
     - `VITE_API_URL=https://<your-backend>.onrender.com/api`
     - `VITE_WS_URL=wss://<your-backend>.onrender.com/ws`
   - Add rewrite rule: `/*` → `/index.html` for React Router routes.

---

## Roadmap (Future Days)
- Match predictions & leaderboard
- Real-time fan chat
- Gemini AI commentary, moderation & match Q&A
