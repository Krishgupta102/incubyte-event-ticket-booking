# Outpost Tickets

Outpost Tickets is an event booking app. Customers can create an account, find upcoming events, book seats, and cancel eligible bookings. Administrators can create and edit events, add seats, and remove events from discovery.

The API uses Node.js, TypeScript, Express, Zod, JWT, Prisma, and PostgreSQL. The SPA uses React, TypeScript, Vite, Tailwind CSS, and semantic HTML. Both projects live in npm workspaces.

## Live demo

Try the deployed app on AWS Lightsail. Register a customer account to explore events, book tickets, and manage your bookings. [Open Outpost Tickets](https://outpost-tickets.duckdns.org/)

## Run locally

Install Node.js 22.16+ and npm, and start Docker with Compose v2. From the repository root, copy the example environment file.

```sh
cp .env.example .env
```

Fill the empty values in `.env`. Generate a URL-safe random database password with `openssl rand -hex 24` and a separate signing secret with `openssl rand -hex 32`. Set the two database URLs to:

```text
DATABASE_URL=postgresql://tickets:<database-password>@127.0.0.1:5432/ticket_dev
TEST_DATABASE_URL=postgresql://tickets:<database-password>@127.0.0.1:5432/ticket_test
```

Substitute the generated password and change both URLs if you change the Compose username or port. Set an admin email and choose a password of 12–128 characters. Seeding creates or updates the account under that email and creates missing sample events. It preserves existing sample events and inventory. Choose an email reserved for the local admin.

| Variable | Purpose |
| --- | --- |
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_PORT` | Compose database credentials and host port |
| `DATABASE_URL` | Main PostgreSQL connection string |
| `TEST_DATABASE_URL` | Separate PostgreSQL connection string with database name `ticket_test` |
| `JWT_SECRET` | Server signing secret, at least 32 characters |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Local seed and Playwright admin credentials |
| `PORT`, `API_HOST` | API binding, defaults to port `3000` on `127.0.0.1` |
| `VITE_API_TARGET` | Vite development and preview proxy target, defaults to `http://127.0.0.1:3000` |

Install dependencies, start the database, apply migrations, and seed sample data. Source `.env` from the repository root when running Prisma and the test commands.

```sh
npm ci
docker compose up -d --wait
set -a
. ./.env
set +a
npm run prisma -w api -- generate
npm run prisma -w api -- migrate deploy
DATABASE_URL="$TEST_DATABASE_URL" npm run prisma -w api -- migrate deploy
npm run seed -w api
```

Compose creates `ticket_test` when PostgreSQL first initializes the volume. If you use an existing cluster, create the two databases yourself. The integration suite deletes application rows between tests and checks that its database name is `ticket_test`.

Start the API and Vite in separate terminals from the repository root.

```sh
npm run dev -w api
```

```sh
npm run dev -w web
```

Open [http://localhost:5173](http://localhost:5173). Use the seeded credentials for admin access or **Create account** for a customer account. For a production build, run `npm run build`. The compiled API runs with `npm start -w api`. Host `web/dist` on a static server that forwards `/api` to the API on the same origin. Vite preview provides that proxy during browser tests.

## REST API

All protected routes use `Authorization: Bearer <token>`. API errors return a JSON `message` and include field issues for schema validation failures.

| Method | Path | Success | Access and input |
| --- | --- | --- | --- |
| POST | `/api/auth/register` | 201 | Public. `email`, `password`. |
| POST | `/api/auth/login` | 200 | Public. `email`, `password`. Returns a token and public user fields. |
| GET | `/api/events` | 200 | Signed-in users. Lists upcoming events in start-time order. |
| GET | `/api/events/search` | 200 | Signed-in users. Accepts `name`, `venue`, `category`, `from`, `to`, `minPrice`, `maxPrice`. |
| POST | `/api/events` | 201 | Admin. `code`, `name`, `venue`, `category`, `startsAt`, `price`, `availableSeats`. |
| PUT | `/api/events/:id` | 200 | Admin. Supply any editable event fields. |
| DELETE | `/api/events/:id` | 204 | Admin. Soft-deletes an event. |
| POST | `/api/events/:id/add-seats` | 200 | Admin. `{ "seats": 50 }`. |
| POST | `/api/events/:id/book` | 201 | Signed-in users. `{ "tickets": 2 }`. |
| GET | `/api/bookings/me` | 200 | Signed-in users. Returns the caller’s bookings with event details. |
| POST | `/api/bookings/:id/cancel` | 200 | Owner of a confirmed booking before its event starts. |

Use ISO 8601 timestamps with an explicit offset or UTC suffix. Search bounds are inclusive and combine with AND. Text filters use case-insensitive substring matches. The UI converts UTC dates to whole-day bounds and displays times in UTC. Event codes are trimmed and uppercased, with uniqueness enforced in PostgreSQL, including soft-deleted events. The UI displays USD and the API returns database decimals as strings.

### Business rules

- Events leave discovery when their start time arrives. Booking and cancellation check PostgreSQL time after acquiring the event row lock.
- A purchase locks the event row, checks inventory and the start time, decrements seats, and inserts the booking in one transaction. Prices use PostgreSQL decimals. The total remains fixed when an event’s price changes.
- An event edit can change event details, including its scheduled time. The dedicated seat endpoint adds inventory and reserves capacity for outstanding confirmed tickets. The admin workspace operates on events visible in discovery.
- Cancellation uses the same event lock and a conditional status change so competing requests can restore seats only once. A deleted event remains in existing bookings. Its owner can cancel a confirmed booking before the scheduled start, and restored seats stay on the hidden event.
- Public registration grants the customer role. The server reads the current role from PostgreSQL for each authenticated request. Passwords are salted and hashed with scrypt. JWTs expire after two hours.

The event routes and filters live in `api/src/events.ts`, booking and cancellation in `api/src/bookings.ts`, and the shared row-lock and database-time operations in `api/src/inventory.ts`.

## Verification

Load `.env` and apply both migrations as shown above before running the checks. Browser tests run against the production build on ports 3100 and 4173. Use a seeded local development database with the four upcoming samples, including **After Hours Jazz** with at least two seats. Browser tests create local accounts and a transient event, and cancel the customer booking they create.

```sh
npm run lint
npm run typecheck
npm test
npm test -w api -- --coverage
npm test -w web -- --coverage
npm run build
npx playwright install chromium
npm run test:e2e
```

See [TEST-REPORT.md](TEST-REPORT.md) for observed results. The Git history records the verified Red and Green steps for each backend slice and the first React workflows.

## Screenshots

Captured in Chromium against the running production build.

| Event discovery | Customer booking |
| --- | --- |
| ![Upcoming event cards and discovery filters](docs/screenshots/explore.png) | ![A confirmed booking with the cancellation action](docs/screenshots/bookings.png) |

| Admin event editor | Mobile discovery |
| --- | --- |
| ![Admin create-event form](docs/screenshots/admin.png) | ![Explore page at a mobile viewport](docs/screenshots/mobile.png) |

Regenerate the screenshots with `CAPTURE_SCREENSHOTS=1 npm run test:e2e`.

## My AI Usage

I used ChatGPT to draft the initial build prompt for the assessment, then gave that prompt to OpenAI Codex. Codex set up the workspace, implemented the application in test-first slices, ran the API and browser tests, and captured the screenshots. The Git history records the Red and Green steps, and the AI-assisted commits credit OpenAI Codex.

I used the ChatGPT prompt as a brief for the build and the automated checks as evidence that the implementation worked. I also ran the app locally and personally verified that I could sign in and access the admin controls. That walkthrough let me check the experience a reviewer would see when running the app.

The [prompts directory](prompts/) contains the ChatGPT planning link and the Codex build transcript.

## Submission

Submit the public repository URL, or create and verify a bundle from the committed repository:

```sh
git bundle create Krish-Gupta.bundle --all
git bundle verify Krish-Gupta.bundle
```
