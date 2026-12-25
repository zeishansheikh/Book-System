# Folio Bookstore — Setup Guide

Follow these steps to run **Folio** (React + Vite frontend, Node.js + Express backend, PostgreSQL + Sequelize database) on your computer.

---

## 1. Prerequisites

Install these before starting:

- **Node.js 20+** (tested with v22.18.0) and **npm** — [nodejs.org](https://nodejs.org/)
- **Docker Desktop** (recommended, easiest way to run PostgreSQL) — [docker.com](https://www.docker.com/products/docker-desktop/)
  - *Don't want Docker? See [Section 6 (Without Docker)](#6-optional-running-without-docker).*

---

## 2. Install Project Dependencies

Unzip the project, open a terminal inside the project folder, and run:

```sh
npm install
```

---

## 3. Configure Environment Variables (`.env`)

Copy `.env.example` to `.env`:

- **macOS / Linux:**
  ```sh
  cp .env.example .env
  ```
- **Windows (PowerShell):**
  ```powershell
  Copy-Item .env.example .env
  ```

Open `.env` and fill in these values:

1. **`POSTGRES_PASSWORD`** — pick a local password (for example `folio_local_dev`) and put the **same password** in `DATABASE_URL` and `TEST_DATABASE_URL`:
   ```env
   POSTGRES_PASSWORD=folio_local_dev
   DATABASE_URL=postgres://folio:folio_local_dev@localhost:5440/folio_dev
   TEST_DATABASE_URL=postgres://folio:folio_local_dev@localhost:5440/folio_test
   ```
2. **`SESSION_SECRET`** — generate a random secret with:
   ```sh
   node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
   ```
   Paste the output into `SESSION_SECRET=...`.
3. **Seed account passwords** (choose any passwords at least 8 characters long):
   ```env
   DEV_CUSTOMER_PASSWORD=YourCustomerPass123!
   DEV_ADMIN_PASSWORD=YourAdminPass123!
   ```
   *(If you leave these blank, `npm run seed:dev` will generate random passwords and print them once in your terminal.)*

---

## 4. Start PostgreSQL & Load the Database

Make sure **Docker Desktop is running**, then start PostgreSQL:

```sh
docker compose up -d --wait
```

> This starts PostgreSQL 16 on port `5440` and automatically creates both `folio_dev` and `folio_test`.

Now choose **Option A** (fresh setup — recommended) or **Option B** (exact snapshot backup):

### Option A — Fresh Migration + Seed (Recommended)

```sh
npm run db:migrate
npm run seed:dev
```

This creates all tables and inserts:
- **32 books** (including *The Midnight Library* at 3 copies and *Seven Brief Lessons on Physics* at 0 copies)
- **3 customer accounts:** `sara@folio.demo`, `ali@folio.demo`, `noor@folio.demo`
- **1 admin account:** `admin@folio.demo`
- **3 historical orders**

### Option B — Restore Exact Database Snapshot (`folio_dev_backup.sql`)

If you want the exact snapshot exported from the sender's database (including extra test accounts/orders placed after seeding):

- **macOS / Linux:**
  ```sh
  docker exec -i folio-postgres psql -U folio -d folio_dev < server/db/folio_dev_backup.sql
  ```
- **Windows (PowerShell):**
  ```powershell
  Get-Content server/db/folio_dev_backup.sql -Raw | docker exec -i folio-postgres psql -U folio -d folio_dev
  ```

> **Note:** If you restore the backup snapshot, existing account passwords stay set to the sender's hashed passwords (so either ask them for the login passwords or register a new customer account from the UI).

---

## 5. Run the App

Start both the backend and frontend with one command:

```sh
npm run dev
```

Open in your browser:
- **Frontend (Folio website):** http://localhost:5173
- **Backend API:** http://localhost:3000
- **Health / DB check:** http://localhost:5173/api/ready (should show `"database":"connected"`)

### Sign-in Accounts (Option A)

| Role | Email | Password |
| --- | --- | --- |
| Customer | `sara@folio.demo` | `DEV_CUSTOMER_PASSWORD` from your `.env` |
| Customer | `ali@folio.demo` | `DEV_CUSTOMER_PASSWORD` from your `.env` |
| Customer | `noor@folio.demo` | `DEV_CUSTOMER_PASSWORD` from your `.env` |
| Admin | `admin@folio.demo` | `DEV_ADMIN_PASSWORD` from your `.env` |

You can also create new customer accounts at http://localhost:5173/register.

---

## 6. Optional: Running Without Docker

If you already have PostgreSQL installed locally:

1. Create two databases: `folio_dev` and `folio_test`.
2. Update `DATABASE_URL` and `TEST_DATABASE_URL` in `.env` with your local PostgreSQL username, password, and port (usually `5432`):
   ```env
   DATABASE_URL=postgres://YOUR_USER:YOUR_PASSWORD@localhost:5432/folio_dev
   TEST_DATABASE_URL=postgres://YOUR_USER:YOUR_PASSWORD@localhost:5432/folio_test
   ```
3. Run:
   ```sh
   npm run db:migrate
   npm run seed:dev
   npm run dev
   ```

---

## 7. Run Tests & Production Build

```sh
npm test          # Frontend unit & HTTP client tests
npm run test:api  # Backend API, auth, security & concurrency tests (uses folio_test)
npm run build     # Builds production frontend into dist/
npm run test:e2e  # Playwright browser tests (run `npx playwright install chromium` once first)
```

To run the production build locally (serves both SPA and API from port `3000`):

```sh
npm run build
NODE_ENV=production COOKIE_SECURE=false SERVE_STATIC=true npm start
```

---

## 8. Troubleshooting

- **`listen EADDRINUSE :::3000` or port `5173` in use:** Another process is already using the port. Stop the old process or restart your terminal.
- **Port `5440` already in use:** Change `POSTGRES_PORT` in `.env` (for example to `5441`) and update the port in `DATABASE_URL` and `TEST_DATABASE_URL`, then run `docker compose up -d --wait`.
- **Database connection failed:** Make sure Docker Desktop is running and `docker compose ps` shows `folio-postgres` as `healthy`.
- **`SESSION_SECRET` / `DATABASE_URL` error on startup:** Double-check that `.env` exists in the project root and `SESSION_SECRET` is at least 16 characters long (32+ in production).

