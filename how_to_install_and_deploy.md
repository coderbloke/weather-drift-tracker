# How to Install and Deploy Weather Drift Tracker

Welcome! This manual walks you through getting your own live copy of **Weather Drift Tracker** up and running—starting from zero.

- **New to programming or servers?** Start with [Part 1: Non-Technical Guide (Web Browser Only — No Terminal)](#part-1-non-technical-guide-web-browser-only--no-terminal). Every step happens in your browser using GitHub and the Google Cloud Console.
- **Comfortable with Git, Node.js, and the command line?** Jump to [Part 2: Developer Guide (Local Setup & `gcloud` CLI)](#part-2-developer-guide-local-setup--gcloud-cli).
- **Want to split the frontend files, backend scripts, and database across separate hosts?** See [Part 3: Hosting Files, Scripts, and the Database Separately](#part-3-hosting-files-scripts-and-the-database-separately).

---

## Before You Start: What This App Needs

Weather Drift Tracker is a **Next.js 16 (Node.js 22+)** web application.

- **No weather API keys required:** Open-Meteo (`Best Match`, `ECMWF`, `GFS`, `ICON`) and MET Norway work out of the box for free.
- **No external database required to start:** Open-Meteo provides instant `D-7` to `Latest` historical forecast runs automatically. The app also includes a built-in SQLite store (`data/snapshots.db`) for optional MET Norway snapshot tracking.
- **Zero-cost friendly hosting:** Using **Google Cloud Run** in `us-east1` (a Tier-1 Always Free region) with scale-to-zero (`min instances = 0`), personal and low-traffic usage comfortably fits within Google Cloud's [Always Free tier](https://docs.cloud.google.com/free/docs/free-cloud-features) (2 million requests/month, 180,000 vCPU-seconds, and 360,000 GiB-seconds per month).

---

## Part 1: Non-Technical Guide (Web Browser Only — No Terminal)

This path deploys Weather Drift Tracker directly from GitHub to **Google Cloud Run** using only web pages. You do **not** need to install Node.js, Git, or type any terminal commands on your computer.

### Step 1: Copy the Repository to Your Own GitHub Account

1. Create a free account (or sign in) at [github.com](https://github.com).
2. Open the Weather Drift Tracker repository page:
   `https://github.com/coderbloke/weather-drift-tracker`
3. In the top-right corner of the page, click **Fork**.
4. Keep the default repository name (`weather-drift-tracker`), make sure **Copy the `main` / default branch** (or uncheck it to include all branches such as `v1-prototype`) is set to the branch you want to deploy, and click **Create fork**.

You now have your own copy of the app at `https://github.com/<your-username>/weather-drift-tracker`.

---

### Step 2: Create a Google Cloud Project & Set a Safety Budget Alert

1. Open the [Google Cloud Console](https://console.cloud.google.com/?utm_source=antigravity) and sign in with your personal Google Account.
2. Go to [Create a Project](https://console.cloud.google.com/projectcreate?utm_source=antigravity):
   - **Project name:** `Weather Drift Tracker`
   - **Project ID:** Google generates a unique ID (or click **Edit** to pick one like `weather-drift-tracker-1234`).
   - Click **Create**, then make sure your new project is selected in the top-left project dropdown.
3. **Link a Billing Account:**
   - Open [Billing](https://console.cloud.google.com/billing?utm_source=antigravity) and link (or create) a billing account for your new project.
   - *(Why is a billing account needed for a free app? Standard Google Cloud projects require a billing account on file to enable Cloud Run, even when your usage stays 100% within the monthly Always Free tier.)*
4. **Recommended — Add a $1 Budget Alert so you are never surprised:**
   - In the left menu under **Billing**, click **Budgets & alerts** → **Create budget**.
   - Name it `Weather Drift Tracker Safety Cap`, select your new project, set **Target amount** to `$1` (USD), keep the default email alert thresholds (`50%`, `90%`, `100%`), and click **Finish**.

---

### Step 3: Deploy the App on Google Cloud Run (Click-by-Click)

1. Open [Cloud Run](https://console.cloud.google.com/run?utm_source=antigravity) in the Google Cloud Console.
   - If prompted that the **Cloud Run Admin API** is not enabled, click **Enable** and wait a few seconds.
2. Click **Deploy container** → **Service** (or **Create Service**).
3. Under **Source**, choose **Continuously deploy from a repository (source or function)** and click **Set up with Cloud Build**:
   - **Repository provider:** `GitHub` → click **Authenticate** and grant access to your forked `weather-drift-tracker` repository.
   - **Repository:** select `<your-username>/weather-drift-tracker`.
   - Click **Next**.
   - **Branch:** enter the branch name you forked (for example `^v1-prototype$` or `^main$`).
   - **Build Type:** select **Go, Node.js, Python, Java, .NET Core, Ruby or PHP via Google Cloud's buildpacks**.
   - Click **Save**.
4. Configure the **Service settings** on the main Cloud Run page:
   - **Service name:** `weather-drift-tracker`
   - **Region:** select **`us-east1` (South Carolina)** — this is a Tier-1 region covered by the Cloud Run Always Free tier.
   - **Authentication:** select **Allow public access** (unauthenticated invocations) so you and anyone with the link can open the website in a browser.
   - **Billing / Scaling (to stay zero-cost):**
     - **Billing:** **Request-based** (only counts CPU while serving a page request).
     - **Minimum number of instances:** `0` (scales to zero when nobody is using it).
     - **Maximum number of instances:** `1` or `2` (prevents unexpected traffic spikes).
5. Expand **Container(s), Volumes, Networking, Security** → **Variables & Secrets** tab → click **Add variable** twice:
   - Name: `SNAPSHOT_DB_PATH` · Value: `/tmp/snapshots.db`
   - Name: `SNAPSHOT_POLL_INTERVAL_MINUTES` · Value: `0`
   - *(Optional)* Name: `MET_NORWAY_USER_AGENT` · Value: `WeatherDriftTracker/1.0 (mailto:your-email@example.com)` — recommended by `api.met.no` so they can identify your app.
6. Click **Create**.

Google Cloud will automatically download your GitHub code, build the Next.js app, and start it (typically 2–4 minutes on the first build).

---

### Step 4: Open and Use Your Live Website

When the green checkmark appears at the top of the Cloud Run service page:

1. Click the **URL** shown at the top (it looks like `https://weather-drift-tracker-xxxxxxxxxx.us-east1.run.app`).
2. Your personal **Weather Drift Tracker** is now live!
   - Search any city worldwide, toggle **Daily (14d)** / **Hourly (3d)**, switch models (`Best Match`, `ECMWF`, `GFS`, `ICON`, `MET Norway`), and scrub through past forecast runs (`D-7` → `Latest`).
   - Any time you push changes to your GitHub fork, Google Cloud will automatically rebuild and update your live site.

> **Important note on SQLite snapshots on Cloud Run:** Setting `SNAPSHOT_DB_PATH=/tmp/snapshots.db` stores MET Norway snapshots in temporary container memory. Open-Meteo historical runs (`D-7` → `Latest`) always work immediately without any database, while manually captured MET Norway snapshots will reset when the container scales to zero. If you want permanent MET Norway snapshot history, see [Part 3: Option A (External Database)](#scenario-a-hosting-the-database-separately).

---

### Step 5: How to Pause or Delete Everything Later (Web Console)

- **Remove the live site:** Go to [Cloud Run](https://console.cloud.google.com/run?utm_source=antigravity), check `weather-drift-tracker`, and click **Delete**.
- **Remove the entire project (stops all possible billing):** Go to [Manage Resources](https://console.cloud.google.com/cloud-resource-manager?utm_source=antigravity), select your project, and click **Delete**.

---

## Part 2: Developer Guide (Local Setup & `gcloud` CLI)

### 2.1 Running Locally

#### Prerequisites

- **Node.js 22.x LTS** (required for Node's built-in `node:sqlite` module used by `src/lib/storage/sqlite-store.ts`)
- **npm** (bundled with Node.js)
- **Git**

#### Clone, Install, and Run

```bash
git clone https://github.com/coderbloke/weather-drift-tracker.git
cd weather-drift-tracker
npm ci
```

- **Development server (with Turbopack hot reload):**

  ```bash
  npm run dev
  ```

  Open `http://localhost:3000`.

- **Production build & server locally:**

  ```bash
  npm run build
  npm run start
  ```

- **Verify tests and linting:**

  ```bash
  npm test
  npm run lint
  ```

> **Next.js 16 note when testing behind a reverse proxy or iframe:** `next dev` enforces cross-origin checks on `/_next/static/*` via `allowedDevOrigins`. If you access `next dev` through a tunnel or embedded preview host, either add your tunnel hostname to `allowedDevOrigins` in `next.config.ts` or run the production server (`npm run build && npm run start`).

---

### 2.2 Deploying to Google Cloud Run via `gcloud` CLI (Fast `--no-build` Upload)

This is the exact **Google Cloud-only** deployment flow used to host Weather Drift Tracker on Cloud Run without needing a `Dockerfile`, Cloud Build, or GCS staging buckets.

#### Prerequisites

- [Google Cloud CLI (`gcloud`)](https://cloud.google.com/sdk/docs/install) version `595.0.0` or newer (with the `alpha` component installed)
- Authenticated with your Google Account (`gcloud auth login`)

#### 1. Create and Configure Your Project

Choose a globally unique `PROJECT_ID` (6–30 lowercase letters, digits, or hyphens) and locate your billing account ID:

```bash
gcloud billing accounts list --format="table(name,displayName,open)" --limit=10 --quiet
```

Create the project, set it active, link billing, and enable the Cloud Run Admin API:

```bash
export PROJECT_ID="weather-drift-tracker-2601"
export BILLING_ACCOUNT="XXXXXX-XXXXXX-XXXXXX"
export REGION="us-east1"

CLOUDSDK_CORE_INTERACTIVE_UX_STYLE=OFF gcloud projects create "${PROJECT_ID}" \
  --name="Weather Drift Tracker" --quiet

gcloud config set project "${PROJECT_ID}" --quiet

gcloud billing projects link "${PROJECT_ID}" \
  --billing-account="${BILLING_ACCOUNT}" --quiet

CLOUDSDK_CORE_INTERACTIVE_UX_STYLE=OFF gcloud services enable run.googleapis.com \
  --project="${PROJECT_ID}" --quiet
```

> **Using Google Cloud Starter Tier?** If your account is eligible for a free billing-less **Starter Tier** sandbox project, you do **not** link a billing account or run `gcloud services enable` (Cloud Run is pre-enabled). Instead, append `--max=1 --no-cpu-boost` to the `gcloud alpha run deploy` command below.

#### 2. Add `.gcloudignore` (Keep Upload Under 250 MiB)

`gcloud alpha run deploy --no-build --run-upload` uploads your pre-built app directly onto Cloud Run's `nodejs22` base image without running Cloud Build. Create a `.gcloudignore` file in the repository root that **keeps** `node_modules/` and `.next/` while excluding caches, dev artifacts, source maps, and local data:

```text
.git/
.gitignore
.env*
.venv/
venv/
__pycache__/
*.pyc
.next/cache/
.next/dev/
node_modules/.cache/
.cache/
.turbo/
coverage/
*.map
*.d.ts
*.tsbuildinfo
data/
design_plan.md
AGENTS.md
README.md
vitest.config.ts
eslint.config.mjs
```

> Do **not** commit `.firebaserc` or environment files containing project IDs or API keys into public Git repositories.

#### 3. Build, Prune Dev Dependencies, and Deploy

Build the production Next.js bundle, strip `devDependencies` (keeping the upload lean), and deploy directly to Cloud Run:

```bash
npm ci
npm run build
npm prune --omit=dev

CLOUDSDK_CORE_INTERACTIVE_UX_STYLE=OFF gcloud alpha run deploy weather-drift-tracker \
  --project="${PROJECT_ID}" \
  --source . --no-build --base-image=nodejs22 --run-upload \
  --region="${REGION}" --allow-unauthenticated \
  --set-env-vars SNAPSHOT_DB_PATH=/tmp/snapshots.db,SNAPSHOT_POLL_INTERVAL_MINUTES=0 \
  --labels=managed-by=antigravity --quiet
```

Why these flags matter:
- `--no-build --base-image=nodejs22 --run-upload`: Runs your locally built Next.js app directly on Google's managed Node.js 22 runtime (`next start` automatically reads `$PORT` and binds `0.0.0.0`).
- `SNAPSHOT_DB_PATH=/tmp/snapshots.db`: Uses Cloud Run's writable in-memory `/tmp` directory for SQLite.
- `SNAPSHOT_POLL_INTERVAL_MINUTES=0`: Disables the in-process `setInterval` poller so idle containers scale cleanly to zero.
- *(Optional for cost capping on standard projects)*: Add `--max-instances=2` if you want a hard ceiling on concurrency.

#### 4. Verify Readiness and Get Your Live URL

```bash
gcloud run services describe weather-drift-tracker \
  --project="${PROJECT_ID}" --region="${REGION}" \
  --format="value(status.url)" --quiet

gcloud run services describe weather-drift-tracker \
  --project="${PROJECT_ID}" --region="${REGION}" \
  --format="yaml(status.conditions)" --quiet
```

Confirm that `type: Ready` has `status: 'True'`.

#### 5. Optional: Map a Free `<subdomain>.cloud.run` Custom URL

You can map a cleaner, free `.cloud.run` subdomain (6–63 lowercase alphanumeric characters and hyphens; no reserved names like `google`, `gcp`, `cloud`, `admin`, `api`, `auth`, `prod`, or `www`):

```bash
gcloud alpha run domain-mappings create \
  --service=weather-drift-tracker \
  --domain=my-weather-drift.cloud.run \
  --project="${PROJECT_ID}" --region="${REGION}" --quiet
```

> `https://my-weather-drift.cloud.run` takes **8–10 seconds** to propagate. Your default `.run.app` URL always stays active alongside it.

#### 6. Optional: Tear Down Resources

If you mapped a custom domain, delete both the service and the domain mapping:

```bash
gcloud run services delete weather-drift-tracker \
  --project="${PROJECT_ID}" --region="${REGION}" --quiet

gcloud alpha run domain-mappings delete \
  --domain=my-weather-drift.cloud.run \
  --project="${PROJECT_ID}" --region="${REGION}" --quiet
```

---

## Part 3: Hosting Files, Scripts, and the Database Separately

Out of the box, Weather Drift Tracker runs as a **single unified Next.js application** where three layers live together:

| Layer | What It Does | Where It Lives in the Repo |
| --- | --- | --- |
| **1. Static Files & Frontend UI** | Browser UI, React charts, CSS, icons, static chunks | `public/`, `src/app/page.tsx`, `src/components/*`, built into `.next/static/` |
| **2. Server Scripts & API Routes** | Proxies Open-Meteo & MET Norway, geocodes cities, aggregates runs, runs snapshot polling | `src/app/api/forecast/route.ts`, `src/app/api/geocode/route.ts`, `src/app/api/snapshots/route.ts`, `src/app/api/snapshots/poll/route.ts`, `src/lib/storage/poller.ts` |
| **3. Database** | Persists tracked cities & MET Norway / custom forecast snapshots | `src/lib/storage/sqlite-store.ts` (`SqliteSnapshotStore`), `src/lib/storage/types.ts` (`SnapshotStore`), `src/lib/providers/custom-db-skeleton.ts` (`CustomDatabaseConnector`) |

If you want to host any of these layers on different services (for example: static UI on Cloudflare Pages / S3 / GCS, API scripts on Cloud Run / Fly.io / a VPS, scheduled polling on Cloud Scheduler / GitHub Actions, and data in PostgreSQL / Turso / Cloud SQL / Firestore), below are the **exact configuration and code changes** required.

---

### Scenario A: Hosting the Database Separately

#### Option A1: Persistent SQLite on a Mounted Volume (Zero Code Changes)

If you move the app to a host that supports persistent block storage (a VPS, Docker Compose volume, Fly.io Volume, or Railway Volume):

1. Mount a persistent disk (e.g., `/mnt/weather-data`).
2. Set the environment variable:
   ```env
   SNAPSHOT_DB_PATH=/mnt/weather-data/snapshots.db
   ```
3. Run a **single writer instance** (`max-instances = 1`), since SQLite WAL mode (`PRAGMA journal_mode = WAL` in `src/lib/storage/sqlite-store.ts`) does not support multi-host concurrent writes over network filesystems like GCS FUSE or NFS.
4. *(Optional)* Use [Litestream](https://litestream.io/) to continuously replicate `/mnt/weather-data/snapshots.db` to Google Cloud Storage or Amazon S3 for disaster recovery.

#### Option A2: Connect an External Snapshot Service via `CustomDatabaseConnector` (Minimal Code Changes)

The codebase already includes an async extension hook in `src/lib/providers/custom-db-skeleton.ts`:

1. Set these environment variables on your backend host (on standard Google Cloud projects, store secrets in **Cloud Secret Manager** and mount with `--set-secrets` rather than plaintext `--set-env-vars`):
   ```env
   CUSTOM_WEATHER_DB_URL=https://your-collector-service.example.com
   CUSTOM_WEATHER_DB_API_KEY=your-secret-token
   ```
2. Implement `fetchHistoricalRunsFromRemoteDb(location, granularity)` in `src/lib/providers/custom-db-skeleton.ts` to query your external REST/gRPC service or database and return `ForecastRun[]`.
3. Once `fetchHistoricalRunsFromRemoteDb` returns non-empty runs, `CustomDatabaseConnector` automatically switches out of synthetic demo mode (`isSkeleton: false`) and renders your remote runs in the scrubber UI.

#### Option A3: Replace SQLite Completely with a Managed Database (PostgreSQL / TimescaleDB / Turso / Cloud SQL / Firestore)

Because `SqliteSnapshotStore` uses Node's synchronous `node:sqlite` driver, moving the primary `SnapshotStore` to a networked database requires making the storage interface asynchronous:

1. **Provision the schema** in your external database (equivalent to `src/lib/storage/sqlite-store.ts`):
   ```sql
   CREATE TABLE tracked_locations (
     location_key TEXT PRIMARY KEY,
     name TEXT NOT NULL,
     country TEXT,
     admin1 TEXT,
     latitude DOUBLE PRECISION NOT NULL,
     longitude DOUBLE PRECISION NOT NULL,
     timezone TEXT,
     created_at TIMESTAMPTZ NOT NULL,
     last_polled_at TIMESTAMPTZ
   );

   CREATE TABLE forecast_snapshots (
     id BIGSERIAL PRIMARY KEY,
     location_key TEXT NOT NULL,
     provider_id TEXT NOT NULL,
     granularity TEXT NOT NULL,
     issued_at TIMESTAMPTZ NOT NULL,
     captured_at TIMESTAMPTZ NOT NULL,
     payload_json JSONB NOT NULL,
     point_count INTEGER NOT NULL,
     UNIQUE(location_key, provider_id, granularity, issued_at)
   );

   CREATE INDEX idx_snapshots_lookup
     ON forecast_snapshots (location_key, provider_id, granularity, issued_at DESC);
   ```
2. **Update the `SnapshotStore` interface** in `src/lib/storage/types.ts` so its methods return `Promise<...>` (or `T | Promise<T>`), then add `await` at each call site in:
   - `src/lib/providers/registry.ts`
   - `src/lib/providers/met-norway.ts`
   - `src/lib/storage/poller.ts`
   - `src/app/api/snapshots/route.ts`
   - `src/app/api/snapshots/poll/route.ts`
3. **Create a new store implementation** (for example `src/lib/storage/postgres-store.ts` using `pg`, or `firestore-store.ts` using `@google-cloud/firestore`) and export a factory (e.g., `getSnapshotStore()`) that selects it when `DATABASE_URL` is configured, falling back to `getSqliteSnapshotStore()` locally.
4. **Update `next.config.ts`:** Keep or remove `serverExternalPackages: ["node:sqlite"]` as needed (and add native DB drivers like `pg` if required by your bundler).

---

### Scenario B: Hosting Scheduled Polling Scripts Separately (External Cron / Worker)

In serverless environments like Cloud Run, in-process timers (`setInterval` in `src/lib/storage/poller.ts`) stop whenever the container scales to zero.

1. **Disable the in-process timer** on the web/API server:
   ```env
   SNAPSHOT_POLL_INTERVAL_MINUTES=0
   ```
2. **Protect the poll endpoint with a secret token:** Add a header check to `src/app/api/snapshots/poll/route.ts` so random visitors cannot trigger mass polling:
   ```ts
   const cronSecret = process.env.POLL_CRON_SECRET;
   if (cronSecret && request.headers.get("authorization") !== `Bearer ${cronSecret}`) {
     return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
   }
   ```
   *(If you keep the UI's "Capture Now" button working for public visitors, only require the token when `body.location` is omitted—i.e., bulk polling all tracked locations.)*
3. **Trigger `POST https://<your-api-host>/api/snapshots/poll` on a schedule** from any external scheduler:
   - **Google Cloud Scheduler** (3 jobs/month included in the Always Free tier): schedule every 3 hours (`0 */3 * * *`) sending `POST` with `{}` and `Authorization: Bearer <POLL_CRON_SECRET>`.
   - **GitHub Actions Cron:** add a `.github/workflows/poll-weather.yml` workflow with `on: { schedule: [{ cron: "0 */3 * * *" }] }` that runs `curl -X POST -H "Authorization: Bearer ${{ secrets.POLL_CRON_SECRET }}" https://<your-api-host>/api/snapshots/poll`.
   - **Standalone Worker Script:** alternatively, extract `pollAllTrackedLocations` from `src/lib/storage/poller.ts` into a separate Node.js 22 CLI script / Cloud Run Job that connects directly to your external database (Scenario A) on a schedule.

---

### Scenario C: Hosting Static Files (Frontend) Separately from API Scripts (Backend)

There are two levels of separating files from server scripts:

#### Option C1: Keep Next.js SSR on Cloud Run, Offload Static Files to a Separate CDN Bucket

If you only want static bundles (`_next/static/*`) served from a separate CDN (Cloud Storage + Cloud CDN, Cloudflare R2, or AWS S3 + CloudFront):

1. Set `assetPrefix` in `next.config.ts`:
   ```ts
   import type { NextConfig } from "next";

   const nextConfig: NextConfig = {
     serverExternalPackages: ["node:sqlite"],
     assetPrefix: process.env.NEXT_PUBLIC_ASSET_PREFIX || undefined,
   };

   export default nextConfig;
   ```
2. Build with `NEXT_PUBLIC_ASSET_PREFIX="https://cdn.yourdomain.com"` and upload `.next/static/` to `https://cdn.yourdomain.com/_next/static/` (and `public/` files as needed).

#### Option C2: Fully Separate Static Frontend (Cloudflare Pages / Netlify / GitHub Pages / GCS / S3) + Separate API Server (Cloud Run / Fly.io / VPS)

Currently, the browser UI fetches relative `/api/*` endpoints on the same origin. To host the static frontend on `https://app.yourdomain.com` and the API scripts on `https://api.yourdomain.com`:

1. **Make the API base URL configurable in the frontend:**
   Create a small helper (e.g., `src/lib/api-base.ts`):
   ```ts
   export const API_BASE_URL = (process.env.NEXT_PUBLIC_API_BASE_URL ?? "").replace(/\/$/, "");
   ```
   Prefix all relative `fetch("/api/...")` calls with `${API_BASE_URL}` in:
   - `src/components/WeatherDriftApp.tsx` (`/api/forecast`, `/api/snapshots`, `/api/snapshots/poll`)
   - `src/components/LocationBar.tsx` (`/api/geocode`)
2. **Enable CORS on the Backend API Server:**
   Add CORS headers in `next.config.ts` on the backend deployment (and handle `OPTIONS` preflight requests for `POST /api/snapshots` and `POST /api/snapshots/poll` inside those route handlers or a Next.js proxy/middleware):
   ```ts
   // next.config.ts (Backend API deployment)
   import type { NextConfig } from "next";

   const allowedOrigin = process.env.CORS_ALLOWED_ORIGIN ?? "https://app.yourdomain.com";

   const nextConfig: NextConfig = {
     serverExternalPackages: ["node:sqlite"],
     async headers() {
       return [
         {
           source: "/api/:path*",
           headers: [
             { key: "Access-Control-Allow-Origin", value: allowedOrigin },
             { key: "Access-Control-Allow-Methods", value: "GET,POST,OPTIONS" },
             { key: "Access-Control-Allow-Headers", value: "Content-Type,Authorization" },
           ],
         },
       ];
     },
   };

   export default nextConfig;
   ```
3. **Export the Frontend as Pure Static Files (`out/`):**
   - Next.js `output: "export"` cannot bundle dynamic Route Handlers (`src/app/api/**`). To produce a static build for Cloudflare Pages / Netlify / S3 / GCS:
     - Either split `src/app/api/**` + `src/lib/providers/**` + `src/lib/storage/**` into a separate backend package/service, **or** temporarily exclude `src/app/api` during the static frontend build CI step while setting `output: "export"` in `next.config.ts`.
   - Build the static frontend with:
     ```bash
     NEXT_PUBLIC_API_BASE_URL="https://api.yourdomain.com" npm run build
     ```
   - Upload the resulting `out/` directory to your static file host (GCS bucket, Cloudflare Pages, Netlify, GitHub Pages, or S3 + CloudFront).
4. **Deploy the Backend API separately:**
   - Deploy the server (with `src/app/api/**` intact) to Google Cloud Run (using Part 2), Fly.io, Render, or a Node.js 22 VPS, with `CORS_ALLOWED_ORIGIN=https://app.yourdomain.com` set.
   - *(Tip)* Because `/api/forecast` and `/api/geocode` are public read endpoints, you can also add `Cache-Control: public, s-maxage=300, stale-while-revalidate=600` to their responses if you place a CDN in front of the API.

---

## Environment Variables Reference

| Variable | Default | Used By | Purpose |
| --- | --- | --- | --- |
| `PORT` | `3000` (Cloud Run injects `8080`) | `next start` | Port the HTTP server listens on (`0.0.0.0`). |
| `SNAPSHOT_DB_PATH` | `./data/snapshots.db` | `src/lib/storage/sqlite-store.ts` | File path for the SQLite snapshot database. Use `/tmp/snapshots.db` on Cloud Run or a mounted volume path on a VPS. |
| `SNAPSHOT_POLL_INTERVAL_MINUTES` | `180` | `src/lib/storage/poller.ts` | Background polling interval in minutes. Set to `0` on serverless hosts (Cloud Run) to disable the in-process timer and allow scale-to-zero. |
| `MET_NORWAY_USER_AGENT` | `WeatherDriftTracker/0.1 (https://github.com/coderbloke/weather-drift-tracker)` | `src/lib/providers/met-norway.ts` | Identifying `User-Agent` sent to `api.met.no` (recommended to include your contact email or site URL per MET Norway terms). |
| `CUSTOM_WEATHER_DB_URL` | *(unset)* | `src/lib/providers/custom-db-skeleton.ts` | Base URL for a custom external forecast database/collector API. |
| `CUSTOM_WEATHER_DB_API_KEY` | *(unset)* | `src/lib/providers/custom-db-skeleton.ts` | Secret API token for `CUSTOM_WEATHER_DB_URL`. Store in Cloud Secret Manager (`--set-secrets`) on standard GCP projects. |
| `NEXT_PUBLIC_API_BASE_URL` *(custom)* | *(same origin)* | Frontend (Scenario C2 only) | Required only if you split the static frontend and backend API onto different domains. |
| `CORS_ALLOWED_ORIGIN` *(custom)* | *(same origin)* | Backend API (Scenario C2 only) | Frontend origin allowed to call `/api/*` when frontend and backend are hosted separately. |

---

## Troubleshooting

- **Cloud Run deploy fails with `SERVICE_DISABLED` (`run.googleapis.com`):**
  Enable the Cloud Run Admin API in the [API Library](https://console.cloud.google.com/apis/library/run.googleapis.com?utm_source=antigravity) or run:
  ```bash
  gcloud services enable run.googleapis.com --project="${PROJECT_ID}" --quiet
  ```
- **Upload fails or times out (`--no-build` archive too large):**
  Ensure `.gcloudignore` excludes `.git/`, `.next/cache/`, `.next/dev/`, `*.map`, and `*.d.ts`, and run `npm prune --omit=dev` after `npm run build`.
- **SQLite `SQLITE_READONLY` or directory permission error on Cloud Run:**
  Make sure `SNAPSHOT_DB_PATH=/tmp/snapshots.db` is set in the service environment variables.
- **MET Norway returns `403 Forbidden`:**
  Set `MET_NORWAY_USER_AGENT` to a unique application identifier containing your website URL or email address (as required by `api.met.no`'s Terms of Service).
- **Local `node:sqlite` import error:**
  Check `node -v` — Weather Drift Tracker requires **Node.js 22.x** or newer.
