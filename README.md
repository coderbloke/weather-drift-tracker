# Weather Drift Tracker

A responsive **Next.js + TypeScript** web application for exploring how weather forecasts evolve as time passes—tracking both upcoming forecast drift and retrospective accuracy against observed weather.

See [design_plan.md](./design_plan.md) for the full architecture and product specification.

## Key Features

- **Time-Travel Scrubber**: Scrub across past forecast runs (`D-7` → `Latest` and exact SQLite snapshot timestamps) with Play/Pause animation, playback speed control, keyboard shortcuts (`←`, `→`, `Space`), and run pinning.
- **Always-On Reference Overlays**: Compare scrubbed historical predictions directly against **Current Latest Forecast** (dashed) and **Observed Actuals** (past period), plus an optional faint **Run Fan**.
- **Daily (14-Day) & Hourly (3-Day) Timelines**: Switch between a 2-week daily view (recent past + upcoming forecast) and a 72-hour hourly timeline with window shifting.
- **Single or Multi-Source Comparison**: Focus on a single model for clarity or compare multiple sources side-by-side:
  - **Open-Meteo Previous Runs**: `Best Match`, `ECMWF IFS 0.25°`, `NOAA GFS Seamless`, `DWD ICON Seamless` (instant `D-7` history for any city worldwide, no API key required).
  - **MET Norway (`api.met.no`)**: Live server-proxied forecasts automatically persisted into a local SQLite snapshot store (`data/snapshots.db`) so history accumulates immediately.
  - **Custom DB Connector Skeleton** (`src/lib/providers/custom-db-skeleton.ts`): Ready-to-implement template for plugging in your own external polling/database solution.
- **Quantitative Metric Filtering**: 20+ quantitative weather variables across Thermal, Precipitation, Wind, Atmosphere & Sky, and Solar/UV categories, synchronized across stacked charts with Metric/Imperial conversion and shareable URL state.

## Running Locally

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

## Running Tests & Build Verification

```bash
npm test
npm run lint
npm run build
```

## Configuration (Optional Environment Variables)

- `SNAPSHOT_DB_PATH`: Path to the local SQLite database file (defaults to `data/snapshots.db`).
- `SNAPSHOT_POLL_INTERVAL_MINUTES`: Background polling interval for tracked locations (defaults to `180`; set `0` to disable background interval).
- `MET_NORWAY_USER_AGENT`: Custom compliant `User-Agent` header for `api.met.no`.
- `CUSTOM_WEATHER_DB_URL` / `CUSTOM_WEATHER_DB_API_KEY`: Future external database/collector endpoint for `CustomDatabaseConnector`.
