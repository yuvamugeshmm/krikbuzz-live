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

## 4. Future Phases (Explicitly Excluded on Day 1)
- Cricket ball simulator
- WebSocket live updates
- Match predictions
- Prediction leaderboard
- Real-time fan chat
- Gemini AI integration
- AI commentary & moderation
