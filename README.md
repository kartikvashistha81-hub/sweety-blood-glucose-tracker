# sweety-blood-glucose-tracker
<<<<<<< HEAD
# Sweety – Blood Glucose Tracker

Sweety is a small full-stack web app where a registered user records up to four blood glucose readings a day (in **mg/dL**), manages them, and sees daily, month-to-date and previous-month reports with highest, lowest, average and count.

**Stack:** React (Vite) · Node.js + Express · PostgreSQL (`pg`) · JWT + bcrypt

## Features

- Sign up and log in (bcrypt password hashing, signed JWT)
- Add, view, edit and delete readings; four time slots: Morning (fasting), After breakfast, After lunch, After dinner
- Reports: **daily**, **month-to-date**, **previous month** — highest, lowest, average (1 decimal) and count, calculated by PostgreSQL
- Each user can only see and change their own data
- Friendly validation messages (checked in the browser **and** on the server), empty states, loading states, delete confirmation
- Responsive layout (desktop, tablet, phone), keyboard friendly, labelled form fields
- Bonus: paginated "All readings" list (`GET /api/readings?page=1&limit=20`)

## Screenshots

| Login | Dashboard |
| --- | --- |
| ![Login](screenshots/login.png) | ![Dashboard](screenshots/dashboard.png) |

| Add reading | Mobile |
| --- | --- |
| ![Add reading](screenshots/add-reading.png) | <img src="screenshots/dashboard-mobile.png" width="240" alt="Mobile dashboard"> |

Signup page: `screenshots/signup.png`. The screenshots were taken from the real app (React → Express → PostgreSQL) using the demo data created by the seed script.

## Folder structure

```
sweety-blood-glucose-tracker/
├── client/                    React + Vite frontend
│   ├── src/components/        Navbar, ReadingForm, ReadingList, ReadingCard, ReportCard, ConfirmDialog, ProtectedRoute
│   ├── src/pages/             Login, Signup, Dashboard
│   ├── src/services/api.js    Axios client + all API calls
│   ├── src/context/           AuthContext
│   ├── src/styles/main.css
│   ├── src/utils/format.js    slots, date helpers, form validation
│   └── .env.example
├── server/                    Express API
│   ├── src/config/db.js       PostgreSQL pool
│   ├── src/controllers/       auth, readings, reports
│   ├── src/middleware/        JWT auth, error handling
│   ├── src/routes/
│   ├── src/services/reportService.js
│   ├── src/utils/             validation, error helpers
│   ├── tests/                 auth, readings, reports (node:test + Supertest)
│   ├── scripts/               initDb.js, seed.js
│   └── .env.example
├── database/schema.sql
├── screenshots/
├── package.json               optional shortcut scripts
├── LICENSE
└── README.md
```

## Prerequisites

- Node.js 18 or newer (`node -v`)
- PostgreSQL 14 or newer, with `psql` available
- Git

## Setup

### 1. Create the databases

Open `psql` as a PostgreSQL superuser (on Windows use "SQL Shell (psql)") and run:

```sql
CREATE DATABASE sweety_db;     -- the app
CREATE DATABASE sweety_test;   -- used only by the automated tests (they delete its data!)
```

### 2. Backend

```bash
cd server
cp .env.example .env          # Windows: copy .env.example .env
```

Edit `server/.env`: set the password in `DATABASE_URL` / `TEST_DATABASE_URL`, and set `JWT_SECRET` to a long random string, e.g. `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`.

```bash
npm install
npm run db:init               # creates the tables (safe to repeat)
npm run seed                  # optional: demo user + sample readings
npm start                     # http://localhost:5000
```

### 3. Frontend (second terminal)

```bash
cd client
cp .env.example .env          # Windows: copy .env.example .env
npm install
npm run dev                   # http://localhost:5173
```

Open http://localhost:5173.

### Demo login (after `npm run seed`)

| Email | Password |
| --- | --- |
| `demo@sweetyapp.com` | `Demo@12345` |

The seed script creates about 70 days of made-up readings ending today. It can be run repeatedly; existing rows are skipped. These are sample values, not real patient data.

## Environment variables

`server/.env`

| Name | Meaning |
| --- | --- |
| `PORT` | API port (default 5000) |
| `DATABASE_URL` | PostgreSQL connection string |
| `JWT_SECRET` | Secret used to sign tokens (the server refuses to start without it) |
| `JWT_EXPIRES_IN` | Token lifetime, e.g. `1d` |
| `CLIENT_URL` | The only browser origin allowed by CORS |
| `TEST_DATABASE_URL` | Database for `npm test`; its name must contain `test` |

`client/.env` → `VITE_API_URL=http://localhost:5000/api`

`.env` files are git-ignored. Only the `.env.example` files are committed, and they contain no real secrets.

## Running the tests

```bash
cd server
npm test
```

The tests use a **real PostgreSQL database** (`TEST_DATABASE_URL`) and refuse to run if its name does not contain "test". They apply `database/schema.sql` and empty the tables first.

Frontend production build check: `cd client && npm run build`.

## API

Base URL `http://localhost:5000/api`. Private endpoints need `Authorization: Bearer <token>`. Every response uses this shape:

```json
{ "success": true,  "message": "Reading added successfully.", "data": { } }
{ "success": false, "message": "Value must be between 40 and 600 mg/dl." }
```

| Method | Path | Notes |
| --- | --- | --- |
| POST | `/auth/signup` | `{ name, email, password }` → 201 `{ user, token }`, 409 if the email exists |
| POST | `/auth/login` | `{ email, password }` → 200 `{ user, token }`, 401 on bad credentials |
| GET | `/auth/me` | current user |
| POST | `/readings` | `{ readingDate: "YYYY-MM-DD", timeSlot, value }` → 201 |
| GET | `/readings?page=1&limit=20` | own readings, newest date first, with `pagination` |
| GET | `/readings/:id` | 404 if it does not exist **or belongs to someone else** |
| PUT | `/readings/:id` | same body as POST |
| DELETE | `/readings/:id` | |
| GET | `/reports/daily?date=YYYY-MM-DD` | includes the individual readings |
| GET | `/reports/month-to-date?date=YYYY-MM-DD` | 1st of that month → the date, inclusive |
| GET | `/reports/monthly?date=YYYY-MM-DD` | the whole previous calendar month |
| GET | `/health` | public |

`timeSlot` is one of `morning`, `after_breakfast`, `after_lunch`, `after_dinner`. If `date` is left out of a report request, today is used.

Example report response (`GET /reports/daily?date=2026-12-20`):

```json
{
  "success": true,
  "message": "Report generated.",
  "data": { "report": {
    "type": "daily", "selectedDate": "2026-12-20",
    "range": { "from": "2026-12-20", "to": "2026-12-20" },
    "highest": 139, "lowest": 91, "average": 125.5, "count": 4,
    "empty": false, "message": null,
    "readings": [ { "id": 7, "readingDate": "2026-12-20", "timeSlot": "morning", "value": 91 } ]
  } }
}
```

When there is nothing in the range, `highest`/`lowest`/`average` are `null`, `count` is `0`, `empty` is `true` and the message is *"No readings found for this period. Add your first reading to get started."*

Status codes: 200, 201, 400 (validation), 401 (not logged in / bad token), 404, 409 (duplicate), 500 (generic message only).

## Validation rules

| Rule | Message |
| --- | --- |
| Value missing | Please enter a glucose value. |
| Not a whole number, or outside 40–600 | Value must be between 40 and 600 mg/dl. |
| Slot already used on that date | You already have an *<slot>* reading for this date. |
| Fifth reading on one day | You can add only 4 readings per day. |
| Date after today | Date cannot be in the future. |
| Unknown time slot / impossible date (e.g. 2026-02-31) | Please choose a valid time slot. / Please enter a valid date (YYYY-MM-DD). |
| Password | 8–72 characters with at least one letter and one number |

## Security

- Passwords hashed with **bcrypt** (cost 10); the hash is never returned by the API.
- **JWT** (HS256, expiry from `JWT_EXPIRES_IN`) verified on every private route. The user id always comes from the verified token; a `user_id` in a request body is ignored.
- Every reading query includes `AND user_id = <token user>`, so other users' rows are invisible (no IDOR). Other people's readings answer **404**, not 403, so ids cannot be probed.
- All SQL is parameterized.
- Server-side validation for everything; database `CHECK`, `UNIQUE` and foreign-key constraints as a second line of defence.
- Errors go through one handler: users get safe messages, never stack traces or SQL details. Passwords and tokens are not logged.
- CORS allows only `CLIENT_URL`. `helmet` adds standard security headers. Request bodies are limited to 10 KB.
- Secrets live in `.env` (git-ignored).

**Token storage trade-off:** the JWT is kept in `localStorage` and sent as a `Bearer` header. This is simple and has no CSRF risk, but any XSS bug could steal the token. React escapes all output and the app never uses `dangerouslySetInnerHTML`. A stricter option is an HttpOnly cookie plus CSRF protection; it was not used to keep the project simple, and the two approaches are deliberately not mixed.

## Notes and assumptions

- **Four readings per day.** `POST`/`PUT` run in a transaction that first locks the user's row (`SELECT … FOR UPDATE`), so two simultaneous requests from one user are handled one after another and the count check cannot be raced. The `UNIQUE (user_id, reading_date, time_slot)` constraint independently blocks duplicate slots. The count is checked *before* the duplicate check, so a fifth reading gets the "only 4 per day" message (with only four slots, a fifth reading would otherwise always look like a duplicate).
- **Date ranges.** Daily = the selected date. Month-to-date = the 1st of the selected date's month through the selected date, inclusive. Previous month = the whole calendar month before the selected date's month (January → December of the previous year; leap years handled). The range maths is plain `YYYY-MM-DD` string arithmetic, and PostgreSQL `DATE` values are returned as strings, so time zones cannot move a reading to another day.
- **"Today" / future dates** are judged in the **server's** local time zone. Run the server and browser in the same time zone (normal for local use).
- **Empty reports** return 200 with `empty: true`, null statistics and the friendly message.
- **Average** is `ROUND(AVG(value), 1)` calculated in SQL.
- Reports can be requested for any valid date, including future ones (they will simply be empty or partial).
- The monthly line chart (Recharts bonus) was not implemented.

## What was verified

Results from the build environment (Node 22, PostgreSQL 16):

- `npm test` in `server/`: **44 tests, 44 passed**, run twice against a real PostgreSQL database. This covers all the auth, reading and report cases listed in the assignment, user isolation, a concurrency test (12 simultaneous requests → exactly 4 rows), and database constraints.
- `npm run build` in `client/`: succeeds.
- `npm run seed` run twice: first run added 241 readings, second added 0.
- A browser run (Playwright/Chromium, script not included in the repo) against the real API and database covered signup, login, wrong password, add/edit/delete with confirmation, all value validations, the fifth-reading error, report numbers cross-checked against an independent SQL query, logout, user isolation, invalid saved token and the mobile layout. All checks passed; one check in the first run failed because the test looked before the page had finished loading, and it passed when repeated with proper waiting.

## Known limitations

- No password reset, email verification, or rate limiting on login.
- Tokens cannot be revoked before they expire (log out only removes the token from the browser).
- Units are mg/dL only. No charts.
- No automated frontend tests.
- Not intended for real medical use; it is a learning/assignment project.

## What I would improve with more time

Rate limiting and account lockout, HttpOnly-cookie sessions with CSRF protection, refresh tokens, a monthly line chart (Recharts), CSV export, frontend component tests and Playwright tests in CI, database migrations (e.g. `node-pg-migrate`), per-user time zones, and mmol/L display.

## Publishing to GitHub

```bash
git remote add origin https://github.com/<your-username>/sweety-blood-glucose-tracker.git
git branch -M main
git push -u origin main
```

Create the empty repository on github.com first. Check `git status` first: `.env` files must not appear.

## Author

**Your Name** — [github.com/your-username](https://github.com/your-username)

## License

MIT — see [LICENSE](LICENSE).
=======
# sweety-blood-glucose-tracker
>>>>>>> origin/main
