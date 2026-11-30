# Implementation Progress

Status: **all phases complete** (2026-11-26). See README.md for setup and documentation.

## Design decisions

| Topic | Decision |
|---|---|
| Response format | `{success, message, data}` / `{success, message, error: {code, details}}` for every response, including framework errors |
| Auth | 15-min JWT access token held in memory + rotating refresh token (httpOnly, SameSite=Strict cookie; SHA-256 hash stored; reuse revokes all sessions) |
| Passwords | Argon2id via pwdlib; transparent rehash on login if parameters change |
| Ticket number | `HD-000123` from PostgreSQL sequence `ticket_number_seq` |
| Status flow | Table in `app/core/permissions.py` (mirrored in `frontend/src/constants/tickets.ts`); invalid moves → 400 |
| Close / delete | Creator may withdraw open, close resolved, reopen; staff may do all transitions; only admins delete |
| Assignees | Active IT staff only |
| Departments | Free-text field on users |
| Notifications | DB-backed; UI polls every 30 s + on navigation |
| Activity monitoring | `ticket_history` (per ticket) + `activity_logs` (account/admin events) |
| Database (local) | PostgreSQL 17 in Docker Compose (`db` service) |

## Checklist

- [x] Phase 1 – Project setup (FastAPI app factory, config validation, logging, envelopes; Vite/React/TS/Tailwind)
- [x] Phase 2 – Database (7 models, relationships, indexes, constraints; Alembic initial migration; upgrade/downgrade verified)
- [x] Phase 3 – Authentication (register/login/refresh/logout/me/change-password, Argon2, JWT, role dependencies, rate limiting)
- [x] Phase 4 – Backend APIs (users, tickets, assignment, status, priority, comments, history, notifications, admin stats, filtering/pagination)
- [x] Phase 5 – Frontend (15 pages, role dashboards, Axios client + interceptors, contexts, hooks, responsive layout, charts)
- [x] Phase 6 – Integration (headless-Chrome end-to-end run of all major workflows: 27/27 checks, dev server and Docker)
- [x] Phase 7 – Testing & security (backend 143 tests, frontend 49 tests; lint/type checks clean; no secrets in logs)
- [x] Phase 8 – Docker Compose stack, GitHub Actions CI, README, Postman collection
