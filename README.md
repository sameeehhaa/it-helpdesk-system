# IT Helpdesk Management System

A centralized IT support platform. Employees report technical issues and track them; IT support staff assign, prioritise and resolve tickets; administrators manage users and monitor the whole system.

Full stack: **React + TypeScript + Tailwind** frontend, **FastAPI** backend, **PostgreSQL** database, **JWT** auth with **Argon2** password hashing, **Docker Compose** for local runs, **GitHub Actions** CI. Built for local development; production deployment is intentionally out of scope.

---

## Contents

1. [Features](#1-features)
2. [Technology stack](#2-technology-stack)
3. [Architecture](#3-architecture)
4. [Prerequisites](#4-prerequisites)
5. [Quick start (Docker)](#5-quick-start-docker)
6. [Running without Docker](#6-running-without-docker)
7. [PostgreSQL configuration](#7-postgresql-configuration)
8. [Environment variables](#8-environment-variables)
9. [Database migrations](#9-database-migrations)
10. [Development accounts (seed data)](#10-development-accounts-seed-data)
11. [API documentation and endpoints](#11-api-documentation-and-endpoints)
12. [Authentication flow](#12-authentication-flow)
13. [Roles and permissions](#13-roles-and-permissions)
14. [Ticket lifecycle](#14-ticket-lifecycle)
15. [Testing](#15-testing)
16. [Project structure](#16-project-structure)
17. [Troubleshooting](#17-troubleshooting)
18. [Known limitations](#18-known-limitations)

---

## 1. Features

**Employees**
- Self-registration (always as Employee), sign in/out, profile and password changes
- Create tickets (title, description, category, priority) with a generated number such as `HD-000042`
- See only their own tickets: status, priority, assignee, comments, history and resolution notes
- Comment on their tickets, close a resolved ticket, reopen a resolved or closed ticket, withdraw an open one

**IT support staff**
- Dashboard with queue counts (unassigned, assigned to me, high priority), recently updated tickets and team workload
- View all tickets; search, filter, sort and paginate on the server
- Assign tickets to themselves or other IT staff, unassign, change status and priority, add resolution notes, reopen
- View employee details relevant to support

**Administrators**
- Everything IT staff can do (except being an assignee), plus:
- User management: create users with any role, edit details and roles, deactivate and reactivate (which revokes sessions)
- Delete tickets
- System dashboard: user and ticket totals, pending assignments, charts by status, category and priority, a 30-day created-vs-resolved trend, average resolution time, staff performance and a recent-activity feed

**Cross-cutting**
- In-app notifications (assignment, status, priority, comment and new-ticket events) with an unread badge
- A complete audit trail (`ticket_history`) for every important ticket change, plus a system activity log for account and admin events
- Consistent JSON response envelope and correct HTTP status codes everywhere
- Responsive layout (desktop table and mobile cards, collapsible navigation)

## 2. Technology stack

| Layer | Technologies |
|---|---|
| Frontend | React 19, TypeScript, Vite, Tailwind CSS v4, React Router, Axios, Context API + hooks, Recharts |
| Backend | Python 3.11+ (3.13 used), FastAPI, Uvicorn, Pydantic v2, SQLAlchemy 2, Alembic, PyJWT, pwdlib (Argon2) |
| Database | PostgreSQL (17 in Docker; any 14+ works) |
| Testing | Pytest, FastAPI TestClient/HTTPX, Vitest, React Testing Library, Postman collection |
| Tooling | Ruff, ESLint, Docker, Docker Compose, GitHub Actions |

## 3. Architecture

```
Browser (React SPA)
   │  Axios: one shared instance, Bearer access token, refresh-on-401 interceptor
   ▼
FastAPI  /api/v1
   ├─ middleware/        request logging (JSON), request IDs, 415 content-type check, CORS
   ├─ routes/            HTTP only: parse input, call a service, wrap the response
   ├─ core/dependencies  auth (current user, active check), role checks, ticket access
   ├─ core/permissions   pure authorization rules + status transition table
   ├─ services/          business logic; each operation commits once (single transaction)
   ├─ schemas/           Pydantic request/response models (validation and OpenAPI docs)
   └─ models/            SQLAlchemy ORM models
   ▼
PostgreSQL  (schema managed by Alembic)
```

**Design decisions**
- **Response envelope.** Success responses are `{"success": true, "message": "...", "data": ...}`. Errors are `{"success": false, "message": "...", "error": {"code": "...", "details": ...}}`. Global handlers cover 404, 405, 415, 422, 409 (DB integrity), 503 (DB down) and 500, without leaking stack traces or DB details.
- **Authorization lives in the backend.** Routes declare `StaffUser`, `AdminUser` or `ViewableTicket` dependencies. The frontend hides what a role can't do, purely for user experience.
- **Transactions.** A ticket change, its history rows and its notifications commit together. Writes lock the ticket row (`SELECT … FOR UPDATE`) to serialise concurrent edits.
- **Enums are VARCHAR + CHECK constraints** rather than native PostgreSQL enums, which keeps migrations simple.
- **Ticket numbers** come from a dedicated PostgreSQL sequence (`ticket_number_seq`) and look like `HD-000001`.
- **Departments** are a free-text user field. A separate department-management module was optional and isn't included.
- **Notifications** are stored in the database; the UI polls every 30 s and on navigation (no WebSockets).

### Database schema

| Table | Key columns | Relationships and constraints |
|---|---|---|
| `users` | id, full_name, email (unique), password_hash, role, department, is_active, created_at, updated_at | role CHECK; index on role |
| `tickets` | id, ticket_number (unique), title, description, category, priority, status, created_by, assigned_to, resolution_notes, created_at, updated_at, resolved_at, closed_at | `created_by` → users (RESTRICT); `assigned_to` → users (SET NULL); indexes on status, priority, category, created_by, assigned_to, created_at, (status, priority) |
| `comments` | id, ticket_id, user_id, comment, created_at | ticket → CASCADE; author → RESTRICT. Comments are immutable (no editing) |
| `ticket_history` | id, ticket_id, changed_by, action_type, old_value, new_value, description, changed_at | ticket → CASCADE; actor → SET NULL |
| `notifications` | id, user_id, ticket_id, title, message, is_read, created_at | user → CASCADE; ticket → SET NULL; index on (user_id, is_read) |
| `refresh_tokens` | id, user_id, token_hash (unique, SHA-256), expires_at, revoked_at, created_at | user → CASCADE |
| `activity_logs` | id, actor_id, action, target_user_id, description, ip_address, created_at | actor → SET NULL. Holds account and admin events for monitoring |

Users are never hard-deleted (deactivate instead), which keeps ticket authorship intact.

## 4. Prerequisites

- **Docker Desktop** (with Docker Compose v2), for the database and the containerised stack
- For running without Docker: **Python 3.11+** (3.13 recommended) and **Node.js 20+** (24 used)
- Free ports: 5432 (PostgreSQL), 8000 (API), 3000 (containerised UI) and 5173 (Vite dev server)

## 5. Quick start (Docker)

```bash
# 1. Create the root .env with a JWT secret (used by docker-compose.yml)
cp .env.example .env
python3 -c "import secrets; print(secrets.token_urlsafe(64))"   # paste the output into .env as JWT_SECRET_KEY

# 2. Build and start PostgreSQL, the backend and the frontend
docker compose up --build -d

# 3. Load development accounts and demo tickets (development only)
docker compose exec backend python -m app.seed
```

- UI: http://localhost:3000
- API docs: http://localhost:8000/docs (Swagger) and http://localhost:8000/redoc
- Health check: http://localhost:8000/api/v1/health

The backend container waits for PostgreSQL, runs `alembic upgrade head` and then starts Uvicorn. Every service has a health check, and the frontend starts only once the backend is healthy. Data persists in the `postgres_data` volume.

Useful commands:
```bash
docker compose logs -f backend      # follow API logs (structured JSON)
docker compose down                 # stop (data kept)
docker compose down -v              # stop AND delete the database volume (fresh start)
```

## 6. Running without Docker

You still need a PostgreSQL server. The simplest option is the Compose database service alone: `docker compose up -d db`. It also creates the `helpdesk_test` database used by the tests. To use your own PostgreSQL instead, see [section 7](#7-postgresql-configuration).

### Backend

```bash
cd backend
python3.13 -m venv .venv
source .venv/bin/activate                 # Windows: .venv\Scripts\activate
pip install -r requirements-dev.txt
cp .env.example .env                      # then set JWT_SECRET_KEY to a long random value
alembic upgrade head                      # create the schema
python -m app.seed                        # optional: development accounts and demo tickets
uvicorn app.main:app --reload             # http://localhost:8000
```

### Frontend

```bash
cd frontend
npm install
cp .env.example .env                      # VITE_API_URL=http://localhost:8000/api/v1
npm run dev                               # http://localhost:5173
```

Other scripts: `npm run build`, `npm run preview`, `npm run lint`, `npm run typecheck`, `npm test`.

## 7. PostgreSQL configuration

The Compose `db` service creates:

| Database | Purpose | User / password |
|---|---|---|
| `helpdesk` | development data | `helpdesk` / `helpdesk` (development only) |
| `helpdesk_test` | automated tests only (wiped between tests) | same |

To use an existing PostgreSQL server instead:
```sql
CREATE ROLE helpdesk WITH LOGIN PASSWORD 'choose-a-password';
CREATE DATABASE helpdesk OWNER helpdesk;
CREATE DATABASE helpdesk_test OWNER helpdesk;
```
Then set `DATABASE_URL` and `TEST_DATABASE_URL` in `backend/.env`. URLs may use `postgresql://`; they're converted to the `postgresql+psycopg://` driver automatically.

## 8. Environment variables

The backend validates its configuration at startup and refuses to start with missing or insecure values.

**`backend/.env`** (template: `backend/.env.example`)

| Variable | Required | Default | Notes |
|---|---|---|---|
| `DATABASE_URL` | yes | – | PostgreSQL only |
| `JWT_SECRET_KEY` | yes | – | at least 32 characters; the placeholder value is rejected |
| `JWT_ALGORITHM` | no | `HS256` | HS256, HS384 or HS512 |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | no | `15` | 1–1440 |
| `REFRESH_TOKEN_EXPIRE_DAYS` | no | `7` | 1–90 |
| `CORS_ORIGINS` | yes | – | comma-separated list of origins; `*` is rejected |
| `ENVIRONMENT` | no | `development` | `production` makes the refresh cookie HTTPS-only and blocks the seed script |
| `LOG_LEVEL` | no | `INFO` | |
| `RATE_LIMIT_ENABLED` | no | `true` | |
| `AUTH_RATE_LIMIT_PER_MINUTE` | no | `10` | per IP for login, register and change-password (refresh allows 6×) |
| `TEST_DATABASE_URL` | tests only | `…/helpdesk_test` | must point at a database whose name ends in `_test` |

**`frontend/.env`** (template: `frontend/.env.example`): `VITE_API_URL`, the API base URL including `/api/v1`.

**Root `.env`** (template: `.env.example`): used by Docker Compose. `JWT_SECRET_KEY` is required; `BACKEND_PORT` and `FRONTEND_PORT` are optional.

Real `.env` files are git-ignored. Never commit them.

## 9. Database migrations

Alembic reads `DATABASE_URL` from the same validated settings as the app, so `alembic.ini` contains no credentials. Run these from `backend/`:

```bash
alembic upgrade head                                  # apply all migrations
alembic downgrade -1                                  # roll back one revision
alembic downgrade base                                # remove everything
alembic revision --autogenerate -m "describe change"  # after editing models; then REVIEW the file
alembic check                                         # fails if models and migrations differ
alembic history                                       # list revisions
```

The initial migration (`alembic/versions/…_initial_schema.py`) was autogenerated and then reviewed. The `ticket_number_seq` sequence was added by hand, because autogenerate doesn't detect standalone sequences. The test suite migrates the test database `downgrade base` → `upgrade head` on every run, and `tests/test_database.py` runs `alembic check`, so migration drift fails the build. `Base.metadata.create_all()` is not used.

## 10. Development accounts (seed data)

`python -m app.seed` (or `docker compose exec backend python -m app.seed`) creates these **development-only** accounts, plus three demo tickets if the database has none. It's safe to re-run, and it refuses to run when `ENVIRONMENT=production`.

| Role | Email | Password |
|---|---|---|
| Administrator | `admin@example.com` | `Admin@12345` |
| IT staff | `it.staff@example.com` | `Staff@12345` |
| IT staff | `it.staff2@example.com` | `Staff@12345` |
| Employee | `employee@example.com` | `Employee@123` |
| Employee | `employee2@example.com` | `Employee@123` |

These passwords are public. Never seed a shared or production environment with them.

## 11. API documentation and endpoints

- Swagger UI: **http://localhost:8000/docs**. Sign in with `POST /auth/login`, click **Authorize** and paste the `access_token`.
- ReDoc: **http://localhost:8000/redoc**
- Postman: import `docs/postman/IT-Helpdesk.postman_collection.json`. The "Login as …" requests store the token automatically.

All paths are prefixed with `/api/v1`. **Auth** column: P = public, A = any signed-in user, S = IT staff or admin, AD = admin only.

| Method | Path | Auth | Description |
|---|---|---|---|
| POST | `/auth/register` | P | Register an employee (201; a `role` field is rejected with 422) |
| POST | `/auth/login` | P | Access token plus httpOnly refresh cookie |
| POST | `/auth/refresh` | cookie | Rotate the refresh token and issue a new access token |
| POST | `/auth/logout` | P | Revoke the refresh token and clear the cookie |
| GET | `/auth/me` | A | Current user |
| POST | `/auth/change-password` | A | Verify the current password; signs out other sessions |
| GET | `/users` | AD | Search, filter by role or active status, sort, paginate |
| POST | `/users` | AD | Create a user with any role (201) |
| GET | `/users/it-staff` | S | Active IT staff with their active ticket counts |
| PUT | `/users/me` | A | Update own name and department |
| GET | `/users/{id}` | S, or self | User details |
| PUT | `/users/{id}` | AD | Update name, email, department, role |
| PATCH | `/users/{id}/status` | AD | Activate or deactivate (deactivation revokes sessions) |
| POST | `/tickets` | A | Create a ticket (201) |
| GET | `/tickets` | A | Staff see all tickets; employees see their own |
| GET | `/tickets/my-tickets` | A | Tickets I created |
| GET | `/tickets/summary` | A | Dashboard counts (role-aware) |
| GET | `/tickets/{id}` | creator or S | Ticket details (403 for other employees) |
| PUT | `/tickets/{id}` | creator (while open) or S | Edit title, description, category; S may also set `resolution_notes` |
| DELETE | `/tickets/{id}` | AD | Delete (204) |
| PATCH | `/tickets/{id}/status` | creator (limited) or S | Status transition (see [section 14](#14-ticket-lifecycle)) |
| PATCH | `/tickets/{id}/priority` | S | Change priority |
| POST | `/tickets/{id}/assign` | S | Assign to active IT staff (409 if already assigned to that person) |
| PATCH | `/tickets/{id}/unassign` | S | Remove the assignee; back to `open` |
| POST | `/tickets/{id}/comments` | creator or S | Add a comment (201; not on closed tickets) |
| GET | `/tickets/{id}/comments` | creator or S | List comments |
| GET | `/tickets/{id}/history` | creator or S | Audit trail |
| GET | `/notifications` | A | Own notifications (`unread_only`, pagination, `unread_count`) |
| PATCH | `/notifications/{id}/read` | A (owner) | Mark one as read (404 for others' notifications) |
| PATCH | `/notifications/read-all` | A | Mark all as read |
| GET | `/admin/dashboard` | AD | Totals and recent activity |
| GET | `/admin/statistics` | AD | Charts data, 30-day trend, resolution time, staff performance |
| GET | `/health` | P | 200 if the API and DB are reachable, else 503 |

**Ticket list query parameters:** `search` (ticket number or title), `status`, `priority` and `category` (each repeatable, e.g. `status=open&status=assigned`), `assigned_to`, `unassigned=true|false`, `created_by`, `created_from` and `created_to` (YYYY-MM-DD, UTC), `sort_by` (`created_at`, `updated_at`, `priority`, `status`, `ticket_number`), `sort_order` (`asc`/`desc`), `page`, `page_size` (≤ 100). Unknown parameters are rejected with 422.

**Status codes used:** 200, 201, 204, 400 (invalid business operation, such as an invalid transition), 401, 403, 404, 405, 409, 415 (non-JSON body), 422, 429, 500, 503.

## 12. Authentication flow

1. **Login:** `POST /auth/login` verifies the Argon2 hash (pwdlib). If the email is unknown, a dummy verification still runs, so response timing doesn't reveal which emails exist.
2. The response body carries a **short-lived JWT access token** (15 min; claims `sub`, `role`, `type`, `iat`, `exp`, `jti`). The SPA keeps it **in memory only**, never in localStorage.
3. A **refresh token** (random, 7 days) is set as an `httpOnly`, `SameSite=Strict` cookie scoped to `/api/v1/auth`, and `Secure` in production. Only its SHA-256 hash is stored, in `refresh_tokens`.
4. Every API call sends `Authorization: Bearer <access token>`. The backend loads the user on each request, so deactivation and role changes take effect immediately.
5. **On a 401**, the Axios interceptor calls `POST /auth/refresh` once (concurrent requests share a single refresh) and retries the request. On page reload, the app restores the session the same way.
6. **Rotation:** each refresh token is single-use. Presenting an already-rotated token is treated as theft and **revokes all of the user's sessions**.
7. **Logout, password change and deactivation** revoke refresh tokens server-side.
8. Login, registration and password changes are **rate limited per IP** (429 with a `Retry-After` header).

Passwords must be 8–128 characters with uppercase, lowercase, a digit and a special character. This is enforced in the backend and mirrored in the UI.

## 13. Roles and permissions

| Capability | Employee | IT staff | Admin |
|---|:-:|:-:|:-:|
| Register self (always as employee) | ✓ | – | – |
| Create tickets, comment on own tickets | ✓ | ✓ | ✓ |
| View own tickets | ✓ | ✓ | ✓ |
| View all tickets, search and filter all | – | ✓ | ✓ |
| Assign or unassign, change priority, resolve, set resolution notes | – | ✓ | ✓ |
| Close or reopen | own ticket (see below) | ✓ | ✓ |
| Be assigned tickets | – | ✓ | – |
| View other users' details | – | ✓ | ✓ |
| Manage users and roles, activate or deactivate | – | – | ✓ |
| Delete tickets | – | – | ✓ |
| Admin dashboard and statistics | – | – | ✓ |

Every rule is enforced by backend dependencies (`app/core/dependencies.py`, `app/core/permissions.py`). Employees get **403** for other employees' tickets and for staff or admin endpoints. Admins can't change their own role or deactivate themselves, so the last admin can't be locked out. IT staff with active tickets can't be deactivated or demoted until those tickets are reassigned.

## 14. Ticket lifecycle

```
           assign                 work                 resolve (needs notes)
  Open ───────────▶ Assigned ───────────▶ In Progress ⇄ On Hold ───────────▶ Resolved ──▶ Closed
   │                                                                          │  ▲          │
   └─ close (withdraw)                                                reopen  ▼  │  reopen  │
                                                                         Reopened ◀──────────┘
```

| From | Allowed targets (via `PATCH /status`) |
|---|---|
| open | closed (Open → Assigned happens through `/assign`) |
| assigned | in_progress, on_hold, resolved, closed |
| in_progress | on_hold, resolved |
| on_hold | in_progress, resolved |
| resolved | closed, reopened |
| closed | reopened |
| reopened | in_progress, on_hold, resolved, closed (or `/assign` → assigned) |

Rules:
- `in_progress`, `on_hold` and `resolved` require an assignee.
- Resolving requires resolution notes.
- The **creator** may only withdraw an open ticket, close a resolved ticket and reopen a resolved or closed one.
- Closed tickets accept no edits or comments until reopened.
- Unassigning returns the ticket to `open`.

Every change (creation, edits, assignment, unassignment, status, priority, resolution notes, reopen, close) writes a `ticket_history` row with the actor and the old and new values.

## 15. Testing

**Backend** (Pytest, FastAPI TestClient/HTTPX, real PostgreSQL). Run from `backend/` with the venv active and the `db` service running:
```bash
pytest -q
ruff check . && ruff format --check .
```
- Tests use `TEST_DATABASE_URL` (default `…/helpdesk_test`) and **refuse to run** against a database whose name doesn't end in `_test`, so the development database is never touched.
- The schema is built with Alembic (`downgrade base` → `upgrade head`), and tables are truncated after every test.
- Coverage includes: registration (including duplicates and role smuggling), login success and failure, Argon2 hashing, JWT creation, expiry and tampering, refresh rotation and reuse detection, logout, password change, rate limiting, role-based access to every protected area, ticket visibility between employees, creation, edits, deletion, the full status lifecycle and invalid transitions, assignment, priority, comments, history, notifications, filters (search, status, priority, category, assignee, dates), sorting, pagination, invalid input (422/415), not-found (404), DB constraints and cascades, the admin statistics, and model/migration drift.

**Frontend** (Vitest + React Testing Library). Run from `frontend/`:
```bash
npm test
npm run lint && npm run typecheck && npm run build
```
Coverage includes: login and registration forms with validation, duplicate-submit prevention, API error display, protected and role-based routes, role-based navigation, dashboards (rendering, loading, error and retry), ticket creation (validation, success, server errors), ticket listing (badges, server-side filter parameters, pagination, empty and loading states), the Axios client (token attachment, refresh and retry, session expiry, error normalisation) and the shared rules.

**CI:** `.github/workflows/ci.yml` runs backend lint and tests against a PostgreSQL service, frontend lint, type check, tests and build, then builds both Docker images. No deployment.

## 16. Project structure

```
.
├── backend/
│   ├── app/
│   │   ├── main.py              # app factory: middleware, handlers, routers
│   │   ├── database.py          # engine, session dependency, declarative Base
│   │   ├── seed.py              # development-only seed data
│   │   ├── core/                # config, security, dependencies, permissions, exceptions, responses, rate_limit, logging
│   │   ├── middleware/          # request logging, JSON content-type (415)
│   │   ├── models/              # user, ticket, comment, ticket_history, notification, refresh_token, activity_log
│   │   ├── schemas/             # Pydantic models per resource
│   │   ├── routes/              # auth, users, tickets, assignments, comments, history, notifications, admin, health
│   │   └── services/            # auth, user, ticket, assignment, comment, notification, admin, activity, token
│   ├── alembic/                 # migration environment and versions
│   ├── tests/                   # pytest suite
│   ├── Dockerfile, docker-entrypoint.sh
│   ├── requirements.txt, requirements-dev.txt, pyproject.toml, alembic.ini, .env.example
├── frontend/
│   ├── src/
│   │   ├── api/                 # axios client and interceptors; auth, users, tickets, comments, notifications, admin services
│   │   ├── components/          # ui/, layout/, tickets/, charts/
│   │   ├── context/             # Auth, Toast, Notification providers
│   │   ├── hooks/               # useAuth, useFetch, useDebounce, useToast, useNotifications
│   │   ├── pages/               # all pages and role dashboards
│   │   ├── constants/, types/, utils/, test/
│   ├── Dockerfile, nginx.conf, vite.config.ts, .env.example
├── docker/postgres/             # creates the test database on first start
├── docs/postman/                # Postman collection
├── .github/workflows/ci.yml
├── docker-compose.yml, .env.example
```

## 17. Troubleshooting

| Problem | Fix |
|---|---|
| Backend exits with `validation error for Settings` | A required variable is missing or invalid; the message names it. Check `JWT_SECRET_KEY` (≥ 32 characters, not the placeholder), `DATABASE_URL` and `CORS_ORIGINS` (no `*`). |
| `GET /health` returns 503, or `connection refused` on port 5432 | PostgreSQL isn't running: `docker compose up -d db`, then wait for `healthy` (`docker ps`). |
| `relation "users" does not exist` | Migrations haven't been applied: `alembic upgrade head`. |
| Browser shows CORS errors | Add the UI origin (e.g. `http://localhost:5173`) to `CORS_ORIGINS` and restart the backend. |
| "Unable to reach the server" in the UI | Check that the backend is running and that `VITE_API_URL` points to it. Restart `npm run dev` after editing `.env`. For Docker, the URL is fixed at image build time, so rebuild with `docker compose up --build`. |
| Signed out after every reload | The refresh cookie isn't being stored. Use the same hostname for UI and API (`localhost` for both, not a mix of `localhost` and `127.0.0.1`). |
| `429 Too Many Requests` on login | Rate limit reached (10 per minute per IP). Wait a minute, or restart the backend in development. |
| Tests exit with "Refusing to run destructive tests" | `TEST_DATABASE_URL` must point at a database whose name ends in `_test`. |
| Port already in use | Stop the other process, or set `BACKEND_PORT`/`FRONTEND_PORT` in the root `.env`. |
| `docker compose up` doesn't pick up the `helpdesk_test` database | The init script only runs on a fresh volume. Create it manually: `docker exec helpdesk-db createdb -U helpdesk helpdesk_test`. |
| `npm` build fails with "Cannot find native binding" | An npm optional-dependency bug. Delete `frontend/node_modules` and `package-lock.json` and run `npm install` again. |

## 18. Known limitations

- **Rate limiting is in-memory** and per process. Limits reset on restart and aren't shared across multiple workers; a shared store (e.g. Redis) would be needed for a multi-instance deployment. The client IP comes from the direct connection, so behind a reverse proxy, proxy headers would need configuring.
- **Notifications use polling** (30 s and on navigation), not WebSockets or server-sent events. There are no email notifications.
- **Two tabs refreshing at the same instant** can trip refresh-token reuse detection and sign both out. This is a deliberate security trade-off; signing in again resolves it.
- **No file attachments** on tickets, and comments can't be edited or deleted.
- **Department management** is a free-text field, not a managed list.
- **Date filters** use UTC calendar days.
- **Deployment** (cloud, HTTPS, secrets management) is out of scope. The Docker setup is for local use.
