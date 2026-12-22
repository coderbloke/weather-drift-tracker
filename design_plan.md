# Forecast Drift — Weather Forecast Evolution App

A responsive **Next.js + TypeScript** web app for watching how weather forecasts evolve as time passes—both for upcoming weather and retrospectively against actual observed conditions—driven by a **Time-Travel Scrubber**, multi-source comparison, quantitative metric filtering, and a pluggable data/storage layer.

---

## 1. Product Summary & Core User Flows

| Capability | Design Decision |
| :--- | :--- |
| **Core Use Cases** | Track how upcoming forecasts change over time **and** compare past predictions against actual observed weather. |
| **Time Granularity** | **Daily timeline** (~14-day window spanning recent past + upcoming forecast) and **Hourly timeline** (3-day / 72-hour window, with date-slice selection). |
| **Primary Interaction** | **Time-Travel Scrubber** (slider + play/pause + keyboard step controls) that scrubs across forecast issue times (`D-7` → `Latest` or exact snapshot timestamps) and morphs the forecast curves live. |
| **Reference Overlays** | Scrubbed historical forecast is always overlaid against **Current Latest Forecast** and **Observed Actuals**, with toggles to hide overlays or pin any specific historical run as a comparison baseline. |
| **Source Comparison** | View **one source** for a clean single-model view, or toggle **multiple sources** simultaneously (ECMWF, GFS, ICON, Best Match, MET Norway, Custom DB). |
| **Metrics** | Broad quantitative coverage (temperature, feels-like, dew point, precipitation amount/rain/snow/probability, wind speed/gusts/direction, humidity, cloud cover layers, pressure, visibility, UV, solar radiation + derived forecast-drift deltas & error metrics), with user-controlled metric filters & presets. |
| **Persistence & Sharing** | No login required. Saved locations & preferences stored in `localStorage`; full view state (location, span, sources, metrics, scrubbed offset, units) synced to **shareable URL query parameters**. |

---

## 2. System Architecture

```mermaid
flowchart LR
    UI["Next.js App Router UI<br/>(Scrubber, Synced Charts, Metric Filter)"]
    API["Next.js API Routes<br/>(/api/forecast, /api/locations, /api/snapshots)"]
    REG["Provider Registry<br/>(Unified ForecastProvider Interface)"]

    OM["Open-Meteo Adapter<br/>(Previous Runs + Forecast + Archive)"]
    MET["MET Norway Adapter<br/>(Locationforecast 2.0 + User-Agent Proxy)"]
    SQL["SQLite Snapshot Store & Poller<br/>(Records live runs over time)"]
    CUSTOM["Custom DB Connector Skeleton<br/>(Template for future polling/DB backend)"]

    UI --> API
    API --> REG
    REG --> OM
    REG --> MET
    REG --> SQL
    REG --> CUSTOM
    MET -.->|"persists snapshots"| SQL
    OM -.->|"optional snapshots"| SQL
```

### Pluggable Provider & Storage Abstractions

1. **`WeatherProvider` interface** (`src/lib/providers/types.ts`):
   - Normalizes every weather source into one canonical schema:
     - `ForecastRun`: `{ providerId, modelId, issuedAt, leadDays?, granularity, points[] }`
     - `ObservedSeries`: `{ location, granularity, points[] }`
     - `MetricKey`: typed registry of quantitative variables (unit, category, chart type: line/bar/area/vector, aggregation rule).
2. **Built-in Free, No-Key Providers**:
   - **Open-Meteo Multi-Model** (`best_match`, `ecmwf_ifs`, `gfs_seamless`, `icon_seamless`):
     - Queries `previous-runs-api.open-meteo.com` for instant historical runs (`D-1`..`D-7`), current forecast (`D-0`), and past observed/reanalysis actuals—working out of the box for any location worldwide.
   - **MET Norway** (`api.met.no/weatherapi/locationforecast/2.0/complete`):
     - Proxied via Next.js server routes with a compliant `User-Agent` header and short TTL caching.
     - Automatically records snapshots into the local SQLite store whenever fetched or polled so MET Norway builds real historical runs immediately as the app runs.
3. **Working SQLite Snapshot Store + Poller** (`src/lib/storage/sqlite-store.ts`):
   - Stores tracked locations, snapshot metadata (`provider_id`, `issued_at`, `granularity`), and normalized payload JSON in a local SQLite file (`data/snapshots.db`).
   - Supports **Track this location** from the UI + a lightweight snapshot poll endpoint (`/api/snapshots/poll`) and configurable background interval (e.g. every 3 hours) so tracked locations accumulate timestamped history automatically.
4. **Custom DB Connector Skeleton** (`src/lib/providers/custom-db-skeleton.ts`):
   - Fully typed, documented reference adapter implementing both `WeatherProvider` and `SnapshotStore`.
   - Pre-wired into the provider registry (toggleable via env/UI flag) with clear `TODO` integration seams (`fetchHistoricalRuns`, `fetchActuals`, `writeSnapshot`) so it can later connect directly to an external Postgres/TimescaleDB/ClickHouse polling service without touching UI code.

---

## 3. Quantitative Metrics & Filtering

Users can filter metrics individually or pick quick presets (**Core**, **Precipitation**, **Wind**, **Atmosphere & Sky**, **All**):

- **Thermal**: Temperature (2m, daily min/max/mean), Apparent / Feels-like Temp, Dew Point
- **Precipitation**: Total Precipitation (mm / in), Rain, Snowfall, Precipitation Probability (%)
- **Wind**: Wind Speed (10m), Wind Gusts (10m), Wind Direction (°)
- **Atmosphere & Radiation**: Relative Humidity (%), Cloud Cover (Total / Low / Mid / High %), Surface Pressure (hPa / inHg), Visibility, UV Index, Shortwave Solar Radiation (W/m²)
- **Derived Drift & Accuracy Signals**:
  - **Delta vs. Latest** (how much the scrubbed run differs from today's forecast)
  - **Error vs. Actual** (MAE & bias over the observed past window)
  - **Forecast Volatility** (spread across runs `D-7` → `D-0` for each target day/hour)

> [!NOTE]
> Not every provider/model supplies every variable (for example, MET Norway omits precipitation probability on long-range intervals or solar radiation). The metric filter clearly badges which active sources support each variable and gracefully renders partial coverage without breaking charts.

---

## 4. UI Layout & Interaction Design

1. **Top Bar**:
   - Location search autocomplete (Open-Meteo Geocoding API) + browser Geolocation button + Saved Locations drawer (`localStorage`) + **"Track snapshots"** toggle (registers location with the SQLite poller).
   - **Timeline Mode Switch**: `Daily (14d)` | `Hourly (3d)` (with 3-day window picker).
   - **Units Toggle** (`Metric` / `Imperial`), **Share Link** button (copies URL with full state), and **Theme** toggle (dark/light).
2. **Control Strip**:
   - **Source Picker**: Single-select click or multi-select comparison toggles (`Open-Meteo Best Match`, `ECMWF`, `GFS`, `ICON`, `MET Norway`, `Custom DB Skeleton`), each with a consistent signature color.
   - **Metric Filter**: Searchable multi-select chips & category presets controlling the stacked, synchronized chart cards below.
3. **Sticky Time-Travel Scrubber Dock**:
   - Horizontal scrubber across available forecast issue times (`7 days ago` → `Now`, plus exact SQLite snapshot timestamps when recorded).
   - **Play / Pause** button (animates forecast morphing at 0.5x / 1x / 2x), **Step Back / Forward** buttons, and **Overlay Controls** (`Show Latest`, `Show Actuals`, `Pin Current Scrubbed Run`, `Show Faint Run Fan`).
   - Live KPI summary pills for the scrubbed run: **Avg Temp Shift**, **Precip Shift**, **Past Accuracy (MAE vs. Actuals)**, and **Biggest Flip**.
4. **Synchronized Chart Workspace**:
   - One clean, responsive chart card per selected metric (using a shared synchronized crosshair across all visible metrics so hovering Tuesday 15:00 inspects temp, rain, wind, and pressure simultaneously).
   - Visual encoding:
     - **Solid bold line**: Currently scrubbed forecast run(s) per active source
     - **Dashed muted line**: Latest forecast reference
     - **Shaded / dotted-marker line (past zone)**: Observed actual weather + vertical **"Now"** divider
     - **Delta band / tooltip**: Exact numeric diff (`Scrubbed` vs. `Latest` vs. `Actual`).

---

## 5. Implementation Plan

1. **Scaffold Next.js + TypeScript App**:
   - Initialize Next.js (App Router, TypeScript, Tailwind CSS) in the workspace, configure charting (Recharts / ECharts), icons (Lucide), and unit tests (Vitest).
2. **Core Domain Types & Metric Registry**:
   - Define normalized forecast/observation schemas, unit conversion utilities, metric metadata registry, and drift/accuracy calculators.
3. **Provider Adapters & SQLite Snapshot Layer**:
   - Implement Open-Meteo multi-model adapter (`previous-runs` + `forecast` + `archive`).
   - Implement MET Norway proxy adapter with compliant `User-Agent` & response caching.
   - Implement SQLite snapshot store (`data/snapshots.db`) + snapshot polling service/API.
   - Implement the documented `CustomDatabaseConnector` skeleton adapter.
4. **API Routes**:
   - `/api/geocode` (location search)
   - `/api/forecast` (aggregates requested sources, granularity, and SQLite snapshots into one normalized payload)
   - `/api/snapshots` & `/api/snapshots/poll` (manage tracked locations and trigger/inspect recorded snapshots)
5. **Interactive Frontend & Time-Travel Scrubber**:
   - Build location search, saved favorites, URL-state sync, source selector, metric filter, sticky scrubber dock with playback animation, and synchronized multi-metric charts with overlays & tooltips.
6. **Verification**:
   - Unit tests for provider normalization, drift/MAE calculations, and SQLite snapshot read/write.
   - End-to-end verification in a live running dev server (testing daily 14d & hourly 3d views, scrubbing across runs, multi-model comparison, MET Norway snapshot capture, and metric filtering).
