# KRIKBUZZ LIVE — Project Specification (`SPEC.md`)

## 1. Project Overview
**KRIKBUZZ LIVE** is a real-time cricket match centre designed for fans to follow live cricket action, interact with each other, and test their match knowledge.

Long-term capabilities:
- View live cricket scores
- Follow ball-by-ball updates
- Make match predictions
- Chat with other fans
- Ask AI questions about the match (Gemini AI)
- View prediction leaderboards
- AI commentary & AI chat moderation
- Real-time updates via WebSockets and a cricket ball simulator

---

## 2. Technology Stack
- **Frontend:** React.js, Vite, Tailwind CSS, React Router, Axios
- **Backend:** Node.js, Express.js
- **Database:** MongoDB Atlas (free `Cluster0`, separate database named `krikbuzz_live`) with Mongoose
- **Authentication:** JWT (`jsonwebtoken`) + bcrypt password hashing (`bcryptjs`)
- **Testing:** Jest, Supertest, `mongodb-memory-server`
- **Version Control:** Git + GitHub

---

## 3. Day 1 Scope (Implemented Now)

### Backend APIs
- `GET /api/health` → `{ "status": "ok" }`
- `POST /api/auth/signup`
  - Request: `{ "name": "Fan", "email": "fan@example.com", "password": "password123" }`
  - Validates input, rejects duplicate emails (`409`), hashes password with bcrypt, always assigns `role: "fan"`, never returns `passwordHash`, returns `{ token, user }`.
- `POST /api/auth/login`
  - Request: `{ "email": "fan@example.com", "password": "password123" }`
  - Validates input, verifies password with bcrypt, never returns `passwordHash`, returns `{ token, user }`.
- `GET /api/auth/me`
  - Protected by JWT middleware; returns the authenticated user profile.
- `GET /api/admin/status`
  - Protected by JWT middleware + `requireRole('admin')`; returns `403` for `fan` and `200` for `admin`.

### Database Schema — `User`
- `name` (String, required, 2–60 chars)
- `email` (String, required, unique, lowercase, trimmed)
- `passwordHash` (String, required, excluded from default queries)
- `role` (`"fan"` | `"admin"`, default `"fan"`)
- `createdAt` (Date, default `Date.now`)

### Authorization
- JWT verification middleware (`protect`)
- Role-based authorization middleware (`requireRole`)
- Admin seed script (`server/src/utils/seedAdmin.js`) reading `ADMIN_EMAIL` and `ADMIN_PASSWORD` from env vars
- Public signup **never** allows choosing `admin` role

### Frontend
- Mobile-first, cricket-inspired dark navy & green scoreboard theme
- Pages:
  - `/signup` — Signup page with validation, loading state, error banner
  - `/login` — Login page with validation, loading state, error banner
  - `/` — Protected Home / Dashboard page with welcome message, role badge, logout button, and placeholder for upcoming live matches
- Auth state managed with React Context + Axios API client

### Testing
- Health API returns `{ status: "ok" }`
- Successful signup creates `fan` role and hides `passwordHash`
- Duplicate email signup is rejected (`409`)
- Successful login returns JWT and user object
- Invalid password login is rejected (`401`)
- JWT middleware rejects missing/invalid tokens (`401`) and accepts valid tokens (`200`)
- Fan cannot access admin-only route (`403`)
- Admin can access admin-only route (`200`)

---

## 4. Day 2 Scope (Implemented)
- **Models:** `Counter` (atomic seq generator), `Match` (`demo` match, scoreboard fields, `loopNumber`), `Ball` (unique `seq`, full delivery snapshot, `scoreAfter`, compound index `{ matchId, seq }`).
- **Scoring Engine (`scoringService.js`):** Official rules for legal balls, wides, no-balls, byes, leg-byes, wickets, overs (`legalBalls`), run rate (`totalRuns / decimalOvers`), innings transition with `target`, and loop restart.
- **Automatic Simulator (`simulatorService.js`):** Starts automatically with the backend (singleton guard), bowls every 3s continuously even with 0 clients connected, persists before broadcasting, handles graceful shutdown.
- **REST APIs:**
  - `GET /api/matches`
  - `GET /api/matches/:id/balls?since=<seq>&limit=<n>`
  - `POST /api/matches/:id/simulate` (JWT + `admin` role required; fans get `403`)
- **WebSocket Engine (`ws`):** `/ws?matchId=<id>&since=<seq>` with buffered replay-to-live sync ensuring zero missing and zero duplicate deliveries across reconnects.
- **Frontend:** Mobile-first live `Scoreboard`, scrollable color-coded `BallFeed`, auto-reconnecting `useMatchSocket` hook (`Live` / `Reconnecting` / `Disconnected`), and Admin `Simulate Next Ball` button.

---

## 5. Day 3 Scope (Implemented)
- **Over Predictions:** `POST /api/matches/:id/predictions` (`0-5` | `6-10` | `11+`), `GET /api/matches/:id/predictions` (status + user predictions). Server-side locking via the shared per-match queue, unique compound index `{ matchId, innings, over, userId, loopNumber }`.
- **Automatic Over Scoring:** Triggered inside `matchService.js` when an over/innings finishes (plus restart catch-up). Exact = `10` pts, neighbouring = `3` pts, incorrect = `0` pts, extras included, atomic `isScored: false` guard.
- **Live Leaderboard:** `GET /api/matches/:id/leaderboard` with descending points, competition ranks, stable tie-breaking, zero sensitive fields, and live WebSocket broadcasts (`type: "leaderboard"`).
- **Live Fan Chat:** `GET /api/matches/:id/chat`, `POST /api/matches/:id/chat`, match-scoped WebSocket broadcast (`type: "chat"`), DB-first persistence.
- **Chat Rate Limiting:** In-memory per-user rolling window (`5` accepted messages per `10s`, HTTP `429`). Resets on restart / single-instance.
- **Basic Abuse Filter:** Configurable word-boundary filter (`CHAT_BLOCKED_WORDS`, HTTP `422`). Not an AI moderation system.

---

## 6. Day 4 Scope (Implemented)
- **Gemini Backend Config:** Official `@google/genai` SDK (`gemini-3.5-flash-lite` via `GEMINI_MODEL`, key via `GEMINI_API_KEY`, timeout via `GEMINI_TIMEOUT_MS`). Backend only — never exposed to frontend.
- **AI Chat Moderation (`moderationService.js`):** Existing word filter runs as a hard floor + fallback on timeout/quota/error/invalid output. Gemini classifies untrusted message inside `<USER_MESSAGE>` tags. Rejected messages return `HTTP 422`, never stored/broadcast/rate-counted.
- **Async AI Commentary (`commentaryService.js`):** Fired strictly after DB save and WS `type: "ball"` broadcast. Validates single short non-hallucinated line, updates the same ball doc (`aiCommentaryDone` atomic guard), emits `type: "commentary"`, falls back to deterministic template commentary on failure.
- **Grounded Ask the Match (`askMatchService.js`):** `POST /api/matches/:id/ask` (JWT) retrieves verified MongoDB stats, checks both structured `citedNumbers` and regex-extracted numbers against DB values, refuses unsupported/unrelated questions, and falls back to direct DB-verified answers on errors or numeric mismatch.
- **Frontend:** In-place `type: "commentary"` updates with `AI` badge in `BallFeed`, plus mobile-first `AskMatchPanel` on `HomePage`.

---

## 7. Future Phases
- Redis pub/sub & distributed rate limiting
- Multi-match fixtures & custom admin match creation
