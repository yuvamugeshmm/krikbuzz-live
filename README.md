# KRIKBUZZ LIVE

A real-time cricket match centre built with the MERN stack.

> **Status:** Day 1 complete — project foundation, MongoDB Atlas connection (`krikbuzz_live`), JWT + bcrypt authentication, role-based authorization (`fan` / `admin`), responsive React frontend, and automated Jest/Supertest tests.

---

## Project Structure

```text
criclive/
├── .env                  # Local environment secrets (ignored by Git)
├── .env.example          # Placeholder environment variable template
├── .gitignore
├── SPEC.md               # Full project specification (Day 1 + roadmap)
├── README.md
├── client/               # React + Vite + Tailwind CSS + React Router + Axios
└── server/               # Node.js + Express + Mongoose + Jest + Supertest
    ├── package.json
    ├── src/
    │   ├── config/       # env loader & MongoDB Atlas connection
    │   ├── controllers/  # HTTP request handlers
    │   ├── middleware/   # JWT auth, role guard, 404 & error handler
    │   ├── models/       # Mongoose User schema
    │   ├── routes/       # health, auth, and admin routes
    │   ├── services/     # Auth business logic
    │   ├── utils/        # Validation, JWT, formatter, admin seed script
    │   ├── app.js        # Express app (used by server.js & tests)
    │   └── server.js     # Entry point (connects DB & starts server)
    └── tests/            # Jest + Supertest integration tests
```

---

## Environment Setup

Copy `.env.example` into `server/.env` (or keep a `.env` file at the project root — the backend checks `server/.env` first and falls back to the root `.env`):

```env
MONGO_URI=your_mongodb_atlas_connection_string
JWT_SECRET=your_long_random_secret
PORT=5000
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=your_strong_admin_password
CLIENT_ORIGIN=http://localhost:5173
```

The backend always connects to the **`krikbuzz_live`** database inside your MongoDB Atlas cluster (`Cluster0`), so you do not need to create another cluster.

> **Security:** Never commit `.env` files or paste real secrets into GitHub, screenshots, or documentation.

---

## Installation

Open a terminal in the project root folder and install dependencies separately for backend and frontend:

```bash
cd server
npm install

cd ../client
npm install
```

---

## Running the App Locally (2 Terminals)

### Terminal 1 — Backend (Express API)
```bash
cd server
npm run dev
```
Backend runs at `http://localhost:5000`. Check health at `http://localhost:5000/api/health`.

### Terminal 2 — Frontend (React + Vite)
```bash
cd client
npm run dev
```
Frontend runs at `http://localhost:5173`.

---

## Seeding an Admin Account

Add `ADMIN_EMAIL` and `ADMIN_PASSWORD` (and optionally `ADMIN_NAME`) to your `.env`, then run:

```bash
cd server
npm run seed:admin
```

Public signup **always** creates a `fan` account — users can never pick the `admin` role during registration.

---

## Running Automated Tests

```bash
cd server
npm test
```

Tests run against an isolated in-memory MongoDB (`mongodb-memory-server`) so your real Atlas database stays clean.

---

## API Endpoints (Day 1)

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Returns `{ "status": "ok" }` |
| `POST` | `/api/auth/signup` | Public | Registers a new `fan` user and returns JWT + user |
| `POST` | `/api/auth/login` | Public | Authenticates user and returns JWT + user |
| `GET` | `/api/auth/me` | JWT | Returns current logged-in user |
| `GET` | `/api/admin/status` | JWT + `admin` | Admin-only verification endpoint |

---

## Deploying to Render (Overview)

1. **Backend (Web Service)**
   - Root Directory: `server`
   - Build Command: `npm install`
   - Start Command: `npm start`
   - Add environment variables: `MONGO_URI`, `JWT_SECRET`, `CLIENT_ORIGIN` (your frontend Render URL), `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `NODE_ENV=production`.
2. **Frontend (Static Site)**
   - Root Directory: `client`
   - Build Command: `npm install && npm run build`
   - Publish Directory: `dist`
   - Add environment variable: `VITE_API_URL=https://<your-backend>.onrender.com/api`
   - Add a rewrite rule: `/*` → `/index.html` so React Router routes work on page refresh.

---

## Roadmap (Future Days)
- Cricket ball simulator & live match engine
- Real-time WebSocket updates
- Match predictions & leaderboard
- Fan chat
- Gemini AI commentary, moderation & match Q&A
