# Powder-Predictor

[Powder-Predictor Link](https://powder-predictor.vercel.app/)

A small Next.js web app that estimates snow conditions at ski hills around the GTA. It pulls a 7-day hourly forecast for each hill from [Open-Meteo](https://open-meteo.com/), gives every hour a powder score from 0 to 100, and shows which hill looks best today and when to go.

## Table of Contents
* [Features](#features)
* [Tech Stack](#tech-stack)
* [How It Works](#how-it-works)
* [Powder Score](#powder-score)
* [Installation & Guide](#installation--guide)
* [API Routes](#api-routes)
* [Project Structure](#project-structure)

## Features
* **Home page**: today's best hill, with its score, temperature range, new snow and best time window, plus a short explanation of what goes into the score.
* **Hills list** (`/hills`): every hill ranked by today's peak powder score, with snowfall, temperatures, wind and lift risk.
* **Hill detail** (`/hills/[id]`): daily stats, hours of operation, and hourly forecast charts (powder score, temperature, wind, gusts, snowfall, rain, snow depth) over 24 hours, 3 days or 7 days.
* **Best window**: the best 2-hour block during operating hours where the average score is 40 or higher.
* **Lift risk**: Low / Moderate / High, based on the day's peak wind speed (under 40 km/h, under 65 km/h, 65+ km/h).
* **Accounts**: save hills, mark the score that should flag them, rate days and report conditions. Everything else works without one.
* **"Why" bullets**: plain-language reasons behind each hill's score (untracked snow, base, surface, lifts), read from the stored score parts.

## Tech Stack
* [Next.js 16](https://nextjs.org/) (App Router) with React 19 and TypeScript
* [Tailwind CSS 4](https://tailwindcss.com/)
* [Recharts](https://recharts.org/) for forecast charts
* [Neon](https://neon.tech/) serverless Postgres via `@neondatabase/serverless`
* [Open-Meteo Forecast API](https://open-meteo.com/en/docs) for weather data (free, no API key)
* GitHub Actions for the daily data refresh

## How It Works
A GitHub Actions workflow (`.github/workflows/sync.yml`) runs once a day at 04:00 UTC and can also be started by hand. It calls four protected API routes in order:

1. **`/api/sync-weather`**: fetches the hourly 7-day forecast (temperature, wind, gusts, snowfall, rain, snow depth) for every hill in the `hills` table and upserts it into `hill_conditions`. It also steps each hill's snow (`hill_state`) through every finished day since the last sync. A new hill starts from 92 past days.
2. **`/api/sync-base`**: reads base depth and open status from the report pages of the hills in `src/lib/base-reports.ts`, at most twice a day each. It checks robots.txt on every run.
3. **`/api/predictor-score`**: starts from `hill_state`, steps the snow through today and the forecast, and stores each hour's score and its parts in `powder_prediction_score`.
4. **`/api/clean-up-weather`**: deletes forecast and score rows from days that are over.

The pages read from `/api/hills` and `/api/hills/[id]`, which aggregate the stored data for the current day in the `America/Toronto` time zone. Forecast hours are stored as `timestamptz`, so each row is an exact instant.

If any hill fails to sync, the sync route answers 502 and lists the hill IDs. The hills that worked keep their new data.

## Powder Score
The score depends on the snow a hill has built up as well as on the current weather. `src/lib/powder-score.ts` steps each hill hour by hour and tracks natural snow, untracked fresh snow, surface water and ice. Then it multiplies four factors, each from 0 to 1:

`score = 100 × base × lifts × surface × (0.5 + 0.5 × powder)`

| Factor | Effect |
| --- | --- |
| Base | 0 at 15 cm or less, 1 from 40 cm |
| Lifts | Falls as gusts pass 40 km/h, and reaches 0.1 at 90 km/h |
| Surface | Falls with ice, warmth and rain. Fresh snow buries ice |
| Powder | Rises with the depth of untracked snow, most for light snow near 80 kg/m³ |

A groomed hill with a full base and no new snow scores 50. Skiers, wind, melt, rain and settling use up fresh snow.

A day's score is the mean over the hill's opening hours, and its peak is the best of those hours.

The snowpack constants (`SNOWPACK`) were fitted to Ontario station records by `scripts/fit.ts`. Do not change them by hand. To refit, download the NOAA files the script names and run `node scripts/fit.ts <folder>`.

### Where the base depth comes from
The score uses the first of these it has:

1. The hill's own report, if it is under 5 days old.
2. The last base an admin entered.
3. The model: natural snow plus an estimate of snowmaking.

A report or an entry fades into the model as it ages. The site shows "reported" or "estimated" with a date. Hills that report they are not running rank last.

To enter a base by hand:

```bash
curl -X POST -H "Authorization: Bearer $SECRET_KEY_CRON" -H "Content-Type: application/json" \
  -d '{"hill_id": 1, "base_low_cm": 40, "base_high_cm": 60, "is_open": true}' http://localhost:3000/api/base-reports
```

### How today compares
`npm run season-model` scores the last 10 finished winters for every hill from the Open-Meteo archive and stores them in `season_scores`. "Better than N% of days this time of year" compares today with days within a week of this date in those winters. The current winter is never part of the comparison. Run the script once per new hill and once each summer.

### How good the forecast is
Each score run logs the day scores it forecasts, up to 6 days ahead, in `forecast_scores`. The next sync adds the score that day's archived weather gave. `GET /api/forecast-accuracy` reports the mean error and bias by days ahead.

## Installation & Guide

### Prerequisites
* Node.js 24+
* A Postgres database (the project uses [Neon](https://neon.tech/), which has a free tier)

### 1. Clone and install
```bash
git clone https://github.com/droxuz/powder-predictor.git
cd powder-predictor
npm install
```

### 2. Set up the database
Point `MIGRATE_DATABASE_URL` at a local database or a Neon branch, then run the migrations:

```bash
MIGRATE_DATABASE_URL="postgresql://..." npm run migrate
```

The script applies `src/sql-schema/schema.sql` to an empty database, then each file in `src/sql-schema/migrations` once. It never reads `DATABASE_URL`, so it cannot change production by accident.

To work with no Neon account, start a local database with `npm run db:local`. Then set `NEON_LOCAL_PROXY=http://127.0.0.1:5488/sql` for the migration and for the app.

The main tables are:

* `hills`: name, location, coordinates, description and hours of operation
* `hill_conditions`: hourly forecast data per hill
* `powder_prediction_score`: hourly score per hill
* `user`, `session`, `account`, `verification`: [Better Auth](https://better-auth.com/) accounts
* `saved_hills`, `day_ratings`: a member's saved hills with an alert mark, and their 1 to 5 ratings of days
* `condition_reports`: rider reports of snow conditions per hill, and the rider's own 1 to 10 score

Then add the hills you want to track, for example:

```sql
INSERT INTO hills (name, location, latitude, longitude, description, open_time, close_time)
VALUES ('Example Hill', 'Example, ON', 44.0000, -79.0000, 'Short description', '09:00', '21:00');
```

### 3. Configure environment variables
Create a `.env` file in the project root:

```env
DATABASE_URL=postgresql://user:password@host/dbname?sslmode=require
SECRET_KEY_CRON=some-long-random-string
APP_BASE_URL=http://localhost:3000
BETTER_AUTH_SECRET=another-long-random-string
BETTER_AUTH_URL=http://localhost:3000
NEXT_PUBLIC_EMAIL_ENABLED=false
RESEND_API_KEY=
EMAIL_FROM="Powder Predictor <hello@your-domain>"
```

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Postgres connection string |
| `SECRET_KEY_CRON` | Bearer token the sync, score and cleanup routes require |
| `APP_BASE_URL` | Base URL of the deployed app (used by the GitHub Actions workflow) |
| `BETTER_AUTH_SECRET` | Signs sessions. Use at least 32 random characters. Without it, accounts are off and public pages still work |
| `BETTER_AUTH_URL` | The site's own address, used in email links. Falls back to `APP_BASE_URL` |
| `NEXT_PUBLIC_EMAIL_ENABLED` | `true` turns on email confirmation and password reset. Anything else leaves them off: sign-up logs the member straight in, and nobody can reset a forgotten password. Rebuild after changing it. Members who joined while it was off must confirm their email once it is on |
| `RESEND_API_KEY`, `EMAIL_FROM` | Used only when email is on. Send confirmation and reset emails through [Resend](https://resend.com/). In development, an email with no key is printed to the console |

### 4. Run the app
```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### 5. Load forecast data
The database starts empty. To fill it locally, call the routes in order with your secret:

```bash
curl -H "Authorization: Bearer $SECRET_KEY_CRON" http://localhost:3000/api/sync-weather
curl -H "Authorization: Bearer $SECRET_KEY_CRON" http://localhost:3000/api/predictor-score
curl -H "Authorization: Bearer $SECRET_KEY_CRON" http://localhost:3000/api/clean-up-weather
```

### 6. Daily refresh (deployed)
For the scheduled workflow to run, add `APP_BASE_URL` (your deployed URL) and `SECRET_KEY_CRON` as repository secrets under **Settings → Secrets and variables → Actions**.

### Scripts
| Command | Description |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` | Build for production |
| `npm run start` | Serve the production build |
| `npm run lint` | Run ESLint |
| `npm test` | Run the tests against an in-process Postgres |
| `npm run migrate` | Apply pending migrations to `MIGRATE_DATABASE_URL` |
| `npm run season-model` | Fill `season_scores` in `MIGRATE_DATABASE_URL` from past winters |
| `npm run db:local` | Start a local database for development |

## API Routes
| Route | Auth | Description |
| --- | --- | --- |
| `GET /api/hills` | None | All hills with today's summary, score, lift risk, best window and reasons, sorted by peak score |
| `GET /api/hills/[id]` | None | One hill's daily summary plus hourly data for the next 7 days |
| `GET /api/hills/[id]/reports` | None | Rider condition reports for one hill from the last 3 days |
| `POST /api/hills/[id]/reports` | Session | Post a condition report (one per hill every 24 hours) |
| `/api/auth/*` | Varies | Better Auth: sign up, confirm email, log in and out, reset password, delete account. Its other routes answer 404 |
| `GET /api/session` | None | The signed-in member, or null |
| `GET /api/me/hills` | Session | The member's saved hills |
| `PUT` / `DELETE /api/me/hills/[id]` | Session | Save a hill with an optional alert mark, or remove it |
| `GET` / `PUT /api/me/ratings` | Session | The member's day ratings, or rate a day 1 to 5 |
| `GET /api/forecast-accuracy` | None | Mean forecast error and bias by days ahead |
| `GET /api/sync-weather` | Bearer | Pull forecasts from Open-Meteo into `hill_conditions` |
| `GET /api/sync-base` | Bearer | Read base depth from hills' own report pages |
| `POST /api/base-reports` | Bearer | Enter a hill's base depth or open status by hand |
| `GET /api/predictor-score` | Bearer | Calculate and store powder scores |
| `GET /api/clean-up-weather` | Bearer | Delete past forecast days |

### Limits
| Request | Limit |
| --- | --- |
| Log in | 5 a minute per address |
| Sign up, ask for a reset, set a new password, resend a confirmation | 3 an hour each per address |
| Other account requests | 30 a minute per address |
| Saving hills, rating days, posting reports | 30 a minute per member |

A request over the limit gets a 429 with a `Retry-After` header. Counts are kept in the `rateLimit` table. The client address comes from `x-vercel-forwarded-for`, which Vercel sets. On another host, change `ipAddressHeaders` in `src/db-connection/auth.ts` to a header that host sets, or every visitor shares one count.

The CDN keeps public `GET` replies for 10 minutes.

## Project Structure
```
src/
├── app/
│   ├── api/                 # API routes (see above)
│   ├── hills/               # Hills list and hill detail pages
│   ├── layout.tsx
│   └── page.tsx             # Home page
├── components/              # UI components and forecast charts
├── db-connection/
│   ├── db.ts                # Neon client
│   ├── member-route.ts      # Session check and write limit for member routes
│   ├── neon-dialect.ts      # Lets Better Auth use the Neon client
│   ├── auth.ts              # Better Auth setup and the current member
│   └── hill-summaries.ts    # Today's summary per hill
├── lib/                     # Shared hill helpers and data-fetching hook
└── sql-schema/schema.sql    # Database schema
```
