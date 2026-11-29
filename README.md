# FiWi Services

Trusted local work marketplace: IT Capstone 1, Group 96.

```
fiwi-services/
├── backend/    Express REST API + Knex (SQLite now, PostgreSQL later)
├── frontend/   Next.js website
└── package.json  runs both with one command
```

## Quick start (Windows, macOS or Linux)

Needs **Node.js 22.13 or newer** (install the LTS version from nodejs.org).

```bash
npm install        # installs the tool that runs both parts
npm run setup      # installs everything, creates .env files, builds the database with demo data
npm run dev        # starts the API (port 4000) and the website (port 3000)
```

Open http://localhost:3000.

Group test accounts (password `FiWi@2026`):

| Email | Role |
| --- | --- |
| jjohnson40@stu.ucc.edu.jm | Admin |
| awilliams101@stu.ucc.edu.jm | Employer (hirer) |
| jahdai@stu.ucc.edu.jm | Employer (hirer) |
| dmccubbin@stu.ucc.edu.jm | Worker (IT support, licensed) |
| nathanael@stu.ucc.edu.jm | Worker (gardener) |

Demo accounts (password `Password123!`):

| Email | Role |
| --- | --- |
| hirer@fiwi.test | Hirer |
| cafe@fiwi.test | Hirer (business) |
| andre@fiwi.test | Worker (electrician); also kemar@, tanisha@, dwayne@, shanice@, ricardo@ |
| admin@fiwi.test | Admin |

## Everyday commands (run in the `fiwi-services` folder)

| Command | What it does |
| --- | --- |
| `npm run dev` | Start API + website (Ctrl + C to stop) |
| `npm test` | Run the backend tests (uses a throwaway database) |
| `npm run db:reset` | Wipe the database and reload demo data |
| `npm run demo:missed-checkin -- <bookingId>` | Demo: trigger the automatic missed check-in alert |
| `npm run migrate --prefix backend` | Apply new database migrations |
| `npm run make:migration --prefix backend -- add_something` | Create a new migration file |

## API reference

Base URL `http://localhost:4000/api`. Send `Authorization: Bearer <token>` for routes marked 🔒.

| Method | Path | Who | Purpose |
| --- | --- | --- | --- |
| GET | /health | anyone | Server and database check |
| POST | /auth/register | anyone | Create account → `{ token, user }` |
| POST | /auth/login | anyone | Sign in → `{ token, user }` |
| GET / PATCH | /auth/me | 🔒 | Read / update my profile |
| GET | /categories | anyone | Job categories |
| GET | /workers?q=&location=&categoryId=&licensed=1 | anyone | Search workers |
| GET | /workers/:id | anyone | Worker profile, reviews, trust factors |
| POST | /verifications | 🔒 | Submit ID or licence |
| GET | /verifications/:id/file | 🔒 admin or owner | The uploaded document itself (JPG, PNG, WEBP or PDF) |
| GET | /verifications/me | 🔒 | My verification status |
| GET / PATCH | /verifications, /verifications/:id | 🔒 admin | Review queue / approve or reject |
| POST | /jobs | 🔒 hirer | Post a job |
| GET | /jobs/mine, /jobs/open | 🔒 hirer / worker | My jobs / open jobs in my trade |
| GET | /jobs/:id/matches | 🔒 hirer | Smart worker matches for a job |
| POST | /bookings | 🔒 hirer | Book a worker |
| GET | /bookings/mine, /bookings/:id | 🔒 | My bookings / booking detail |
| PATCH | /bookings/:id/status | 🔒 | accept, decline, arrived, in_progress, completed, cancelled |
| POST | /bookings/:id/sos | 🔒 | Raise SOS (optional latitude/longitude) |
| POST | /bookings/:id/payment | 🔒 hirer | Record payment sent |
| POST | /bookings/:id/payment/confirm | 🔒 worker | Confirm payment received |
| POST | /bookings/:id/reviews | 🔒 | Rate the other party |
| GET | /messages/conversations | 🔒 hirer / worker | My chats (accepted bookings) with the latest message |
| GET | /messages/:bookingId | 🔒 | Messages for a booking (only once it is accepted) |
| POST | /messages/:bookingId | 🔒 hirer / worker | Send a message `{ body }` |
| GET / PATCH | /admin/alerts, /admin/alerts/:id | 🔒 admin | Safety alerts / resolve |
| GET | /admin/stats | 🔒 admin | Platform numbers |

## Switching to PostgreSQL

In `backend/.env` set:

```
DATABASE_CLIENT=pg
DATABASE_URL=postgres://USER:PASSWORD@HOST:5432/fiwi_services
```

Then run `npm run setup --prefix backend` (creates the tables and demo data). The code and migrations are the same for both databases.

## Not built yet (prototype limits)

- Notifications are written to the API log (`[notify] ...`), not sent as SMS or email. See `backend/src/services/notify.js`.
- Uploaded documents are saved in `backend/uploads` on the server (5 MB limit). For a live site, move them to cloud storage.
- Trust score and matching are rule-based (`backend/src/services/trust.js`, `matching.js`), ready to swap for a trained model.
- Payments are recorded and confirmed by both sides; no money moves through the platform.
