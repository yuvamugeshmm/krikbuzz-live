# KRIKBUZZ LIVE

A real-time cricket match centre built with the MERN stack, WebSockets (`ws`), and **Google Gemini AI** (`@google/genai`).

> **Status:**
> - **Day 1 Complete:** Foundation, MongoDB Atlas (`krikbuzz_live`), JWT + bcrypt auth, RBAC (`fan` / `admin`), Admin login checkbox + `/admin/login` + `/admin`, responsive React UI.
> - **Day 2 Complete:** Persistent `demo` match & ball models, atomic sequence counter, official cricket scoring engine, automatic 3-second ball simulator, REST match APIs, `/ws` WebSocket with lossless reconnect replay, mobile-first Scoreboard, Striker/Non-Striker runs (balls), 3-second Match Winner overlay, and Ball-by-Ball Feed.
> - **Day 3 Complete:** Over predictions (`0-5`, `6-10`, `11+`) with server-side locking, automatic over-completion scoring (10 / 3 / 0 pts), live Leaderboard, real-time Fan Chat on `/ws`, per-user rolling rate limiter (5 / 10s), and basic word-boundary abuse filter.
> - **Day 4 Complete:** Google Gemini AI backend integration (`@google/genai` + `gemini-3.5-flash-lite`) for **AI chat moderation**, **async ball-by-ball commentary**, and **grounded Ask the Match** with numeric verification and safe fallbacks.

---

## Gemini AI Architecture (Day 4)

All Gemini calls run **strictly on the backend**. Your `GEMINI_API_KEY` is never sent to React, the browser, or GitHub.

1. **`geminiService.js`** — single reusable wrapper around the official `@google/genai` SDK with:
   - Configurable model (`GEMINI_MODEL`, default `gemini-3.5-flash-lite`)
   - Hard request timeout (`GEMINI_TIMEOUT_MS`, default `8000`)
   - Quota / timeout / error classification
   - Secret-redacting error logs
2. **AI Chat Moderation (`moderationService.js`)**
   - Always runs the existing word-boundary filter (`abuseFilter.js`) first so banned words are **never** allowed even if Gemini fails or misses them.
   - Sends safe-looking messages wrapped inside `<USER_MESSAGE>...</USER_MESSAGE>` tags so users cannot override Gemini's system instructions.
   - Returns **`HTTP 422`** for abusive messages (never stored, never broadcast, never counted toward the 5-in-10s rate limit).
   - If Gemini is missing, times out, hits quota, or returns invalid JSON, safely falls back to the word filter.
3. **Async AI Commentary (`commentaryService.js`)**
   - Execution order never blocks live cricket:
     1. Simulator creates the delivery.
     2. Saved permanently in MongoDB (`Ball.create`).
     3. Broadcast immediately as `type: "ball"` over `/ws`.
     4. Gemini commentary runs **asynchronously in the background**.
     5. Validates single short line against real ball facts (rejects fake wickets/sixes/fours).
     6. Updates the **same** ball record atomically (`aiCommentaryDone: true` prevents duplicates).
     7. Broadcasts a separate `type: "commentary"` update with the same `seq`.
   - Falls back immediately to crisp template commentary when Gemini is unavailable, slow, or invalid.
4. **Grounded Ask the Match (`askMatchService.js` — `POST /api/matches/:id/ask`)**
   - Fetches verified statistics directly from MongoDB (`Match` + current innings `Ball` docs + computed completed over totals).
   - Never lets Gemini invent stats or send personal user data.
   - **Numeric verification:** Checks BOTH Gemini's structured `citedNumbers` array AND every number extracted from the answer text against the exact numbers present in MongoDB.
   - If any unverified number appears — or if Gemini is unavailable/times out — returns a direct DB-verified fallback answer instead.

---

## Environment Variables (`server/.env` or root `.env`)

```env
MONGO_URI=your_mongodb_atlas_connection_string
JWT_SECRET=your_long_random_secret
PORT=5000
SIMULATOR_INTERVAL_MS=3000
DEMO_MATCH_OVERS=5
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=your_strong_admin_password
CLIENT_ORIGIN=http://localhost:5173
CHAT_BLOCKED_WORDS=
# Day 4 Gemini AI (get a free key at https://aistudio.google.com/apikey)
GEMINI_API_KEY=your_gemini_api_key
GEMINI_MODEL=gemini-3.5-flash-lite
GEMINI_TIMEOUT_MS=8000
```

> **Security:** Never commit `.env` files or paste real API keys into screenshots, chat, or GitHub.

---

## API Endpoints

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | `{ "status": "ok" }` |
| `POST` | `/api/auth/signup` | Public | Creates a `fan` account |
| `POST` | `/api/auth/login` | Public | Logs in and returns JWT + user |
| `POST` | `/api/auth/admin/login` | Public (admin role checked) | Admin-only login (`403` for fans) |
| `GET` | `/api/auth/me` | JWT | Returns current user |
| `GET` | `/api/admin/status` | JWT + `admin` | Admin check |
| `GET` | `/api/matches` | Public | All matches including `demo` scoreboard |
| `GET` | `/api/matches/:id/balls?since=<seq>` | Public | Missed deliveries ascending |
| `POST` | `/api/matches/:id/simulate` | JWT + `admin` | Manually bowls one delivery |
| `GET` | `/api/matches/:id/predictions` | JWT | Prediction lock state & user history |
| `POST` | `/api/matches/:id/predictions` | JWT | Submit next-over prediction (`0-5`/`6-10`/`11+`) |
| `GET` | `/api/matches/:id/leaderboard` | Public | Ranked leaderboard |
| `GET` | `/api/matches/:id/chat` | Public | Recent match chat messages |
| `POST` | `/api/matches/:id/chat` | JWT | Send chat message (`422` moderated, `429` rate limit) |
| `POST` | `/api/matches/:id/ask` | JWT | Ask the Match AI assistant (DB-grounded + verified) |

## WebSocket Events (`/ws?matchId=demo&since=<seq>`)
- `type: "ball"` — new or replayed delivery + scoreboard
- `type: "commentary"` — async AI/template commentary update for existing `seq`
- `type: "chat"` — accepted live fan chat message (match-scoped)
- `type: "leaderboard"` — live rankings after an over finishes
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

# All Automated Tests (Day 1–4, with mocked Gemini — zero API credits spent!)
cd server
npm test
```

## Deploying to Render

1. **Backend (Web Service):** Root `server`, Build `npm install`, Start `npm start`, Health Check `/api/health`.
   - Set env vars: `MONGO_URI`, `JWT_SECRET`, `CLIENT_ORIGIN`, `SIMULATOR_INTERVAL_MS=3000`, `DEMO_MATCH_OVERS=5`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `NODE_ENV=production`, `GEMINI_API_KEY`, `GEMINI_MODEL=gemini-3.5-flash-lite`, `GEMINI_TIMEOUT_MS=8000`.
2. **Frontend (Static Site):** Root `client`, Build `npm install && npm run build`, Publish `dist`.
   - Set env vars: `VITE_API_URL=https://<backend>.onrender.com/api`, `VITE_WS_URL=wss://<backend>.onrender.com/ws`.
   - Rewrite rule: `/*` → `/index.html`.
