import type { TranslationDictionary } from "./types";

export const enDictionary: TranslationDictionary = {
  locale: "en",
  bcp47: "en-US",
  app: {
    title: "Weather Drift Tracker",
    loadingTitle: "Loading Weather Drift Tracker...",
    loadingAria: "Loading forecast runs",
    errorPrefix: "Error loading forecast:",
    settingsDivider: "Chart Metrics & Data Source Settings",
    chartsCount: (charts, metrics, sources) =>
      `${charts} chart${charts === 1 ? "" : "s"} · ${metrics} metric${metrics === 1 ? "" : "s"} · ${sources} source${sources === 1 ? "" : "s"}`,
  },
  header: {
    locationToggleTitle:
      "Open or collapse location search, favorites, and SQLite tracking",
    timelineToggleTitle:
      "Configure timeline timebase (days/hours), cursor window, ruler timespan, step size, and ruler mode",
    unitsAria: "Measurement units",
    languageAria: "Display language",
    share: "Share",
    copied: "Copied",
    shareTitle:
      "Copy shareable URL with current location, timeline, sources, metrics, language, and ruler position",
    snapshots: "Snapshots",
    snapshotsTitle: "Inspect SQLite snapshot poller & custom DB connector",
    themeAria: "Toggle dark and light theme",
    themeTitle: "Toggle light/dark theme",
    searchPlaceholder:
      "Search city or coordinates (e.g. Budapest, Oslo, Zurich)...",
    nearMe: "Near me",
    nearMeTitle: "Use browser location",
    searchingLocations: "Searching locations...",
    noCitiesFound: "No matching cities found.",
    myLocation: "My Location",
    save: "Save",
    saved: "Saved",
    saveTitle: "Save location locally",
    unsaveTitle: "Remove from saved locations",
    trackSnapshots: "Track Snapshots",
    trackingSqlite: "Tracking SQLite",
    trackTitle: "Track this city in local SQLite snapshot poller",
    captureNow: "Capture Now",
    polling: "Polling...",
    captureTitle: "Capture a MET Norway snapshot into SQLite now",
    savedStripLabel: "Saved:",
  },
  timeline: {
    panelTitle: "Timeline Window & Ruler Settings",
    panelAria: "Timeline window and ruler behavior settings",
    timebaseAria: "Forecast chart timebase",
    days: "Days",
    hours: "Hours",
    dayShort: "d",
    hourShort: "h",
    daysUnit: "days",
    hoursUnit: "hours",
    reset: "Reset",
    resetTitle: "Reset timeline window and ruler settings to defaults",
    beforeCursor: "Before Cursor",
    afterCursor: "After Cursor",
    zeroCursor: "0 (Cursor)",
    rulerSpan: "Ruler Lookback Span",
    rulerSpanHintDaily:
      "How many days back the ruler can scrub (Open-Meteo Previous Runs covers 7d; Single Runs & SQLite extend further).",
    rulerSpanHintHourly:
      "How many hours back the ruler can scrub across archived cycles and snapshots.",
    rulerStep: "Ruler Step Resolution",
    rulerStepHint:
      "Slide by 1h, 3h, 6h, 12h, or 1d in both daily and hourly forecasts (global models update every 6h; Open-Meteo archive every 3–6h; MET Norway & SQLite snapshots up to every 1h).",
    rulerStepLabels: {
      "1h": "1h",
      "3h": "3h",
      "6h": "6h",
      "12h": "12h",
      "1d": "1d",
    },
    rulerStepDescriptions: {
      "1h": "Hourly (1h) — finest resolution (MET Norway / SQLite / active cycle)",
      "3h": "3-hourly (3h) — Open-Meteo Single Runs & regional models",
      "6h": "6-hourly (6h) — Global NWP cycles (00/06/12/18 UTC)",
      "12h": "12-hourly (12h) — Synoptic cycles (00/12 UTC)",
      "1d": "Daily (1d) — Classic day-by-day runs (D-0, D-1, ...)",
    },
    rulerMode: "Ruler Cursor Mode",
    fixedToday: "Fixed Today",
    fixedTodayDesc:
      "Cursor stays on today; scrubbing swaps which past forecast run is shown on the same calendar dates.",
    asOfForecastDay: "As-Of Forecast Day",
    asOfForecastDayDesc:
      "Cursor stays visually in place while the timeline shifts to the scrubbed day/hour — just like opening a weather app back then.",
    totalLabel: (total, unit) => `Total: ${total} ${unit}`,
    cursorPreviewTitle: "Cursor position on chart",
  },
  scrubber: {
    aria: "Forecast time-travel ruler",
    rulerLabel: "Ruler",
    noRuns: "No runs available",
    viewingAsOf: "Viewing as of",
    issuedApprox: "Target",
    sourceRun: "Active run",
    latest: "Latest",
    fixedTodayShort: "Fixed Today",
    fixedTodayTitle:
      "Cursor stays on Today; forecast curve updates as you scrub",
    asOfDayShort: "As-Of Day",
    asOfDayTitle:
      "Cursor stays visually in place and shows the forecast as seen on that previous day/hour",
    rulerModeAria: "Ruler mode",
    earlier: "Earlier",
    earlierTitle: "Step to earlier ruler position (Left Arrow)",
    play: "Play",
    pause: "Pause",
    playTitle: "Play or pause forecast evolution animation (Space)",
    newer: "Newer",
    newerTitle: "Step to newer ruler position (Right Arrow)",
    speedTitle: "Cycle playback speed",
    collapseFooterTitle: "Collapse overlays & drift KPIs",
    expandFooterTitle: "Expand overlays & drift KPIs",
    sliderAria: "Scrub forecast issue time",
    latestRef: "Latest Ref",
    observedActuals: "Observed Actuals",
    runFan: "Run Fan",
    runFanTitle: "Show faint historical spaghetti curves from all runs",
    pinRun: "Pin Run",
    pinnedClear: "Pinned (Clear)",
    pinnedAt: (leadText) => `Pinned ${leadText}`,
    pinTitle:
      "Pin the current scrubbed run on the chart while you scrub elsewhere",
    unpinTitle: "Unpin baseline run",
    avgDrift: (metricShort) => `Avg ${metricShort} Drift:`,
    avgDriftTitle: (metricLabel) =>
      `Average shift (Latest − Scrubbed) for ${metricLabel}`,
    biggestFlip: (dateStr) => `Biggest Flip (${dateStr}):`,
    biggestFlipTitle:
      "Largest single-day/hour shift between scrubbed run and latest forecast",
    pastMae: "Past MAE:",
    pastMaeTitle:
      "Mean Absolute Error of this scrubbed run vs observed past actuals",
    stability: "Stability:",
    stabilityTitle:
      "0–100 consistency score across all forecast runs (higher = more stable predictions)",
  },
  chart: {
    sectionAria: "Synchronized weather drift charts",
    deltaLatest: "Δ Latest:",
    deltaLatestTitle: (metricLabel) =>
      `Mean shift from scrubbed run to latest forecast for ${metricLabel} (Latest − Scrubbed)`,
    mae: "MAE:",
    maeTitle: (metricLabel) =>
      `Mean Absolute Error of scrubbed run against observed actuals for ${metricLabel}`,
    stability: "Stability:",
    stabilityTitle: (metricLabel) =>
      `Consistency score across historical runs for ${metricLabel} (0–100%)`,
    noDataPrefix: "No data for",
    noDataSuffix:
      "from the currently selected weather source(s). Try enabling Best Match or GFS.",
    now: "Now",
    nowD0: "Now (D-0)",
    realNow: "Real Now",
    badgeObserved: "OBSERVED",
    badgeForecast: "FORECAST",
    badgeBeforeRun: "BEFORE RUN",
    badgePastForecast: "PAST FORECAST",
    observedActual: "Observed Actual",
    actualShort: "Act",
    scrubbedTag: "Scrubbed",
    latestRef: "Latest Ref",
    pinnedRun: "Pinned Run",
    pinnedBaseline: "Pinned Baseline",
    combinedDesc: (names) => `Combined on shared scale: ${names}`,
  },
  metricsPanel: {
    aria: "Quantitative metric filters",
    title: (active, total) => `Quantitative Metrics (${active}/${total})`,
    summary: (charts, combined) =>
      `${charts} chart${charts === 1 ? "" : "s"} · ${
        combined ? "Shared units combined" : "Separate charts"
      }`,
    sameUnitsCombined: "Same Units Combined",
    splitCharts: "Split Charts",
    combineTitle:
      "Combine metrics with the same measurement unit (e.g. High/Low/Feels-Like Temp) onto one chart",
    oneColWide: "1-Col Wide",
    twoColGrid: "2-Col Grid",
    layoutTitle: "Switch between 1-column wide charts and 2-column grid",
    allSupported: "All Supported",
    groupByCategory: "Group by Category",
    compactChips: "Compact Chips",
    filterPlaceholder: "Filter metrics...",
    pickerHint:
      'Metrics with matching units automatically share one chart when "Same Units Combined" is active.',
    unsupportedHint: "Not provided by currently active sources",
    presets: {
      core: "Core",
      thermal: "All Temps",
      precipitation: "Precipitation",
      wind: "Wind",
      atmosphere: "Atmosphere",
      radiation: "Solar & UV",
    },
    categories: {
      thermal: "Thermal",
      precipitation: "Precipitation",
      wind: "Wind",
      atmosphere: "Atmosphere & Sky",
      radiation: "Radiation & UV",
    },
  },
  sourcesPanel: {
    aria: "Forecast sources and models",
    title: "Weather Models & Data Sources",
    singleModeShort: "Single",
    compareModeShort: "Compare",
    singleView: "Single View",
    compareMultiple: "Compare Multiple",
    modeAria: "Source selection mode",
    instantTag: "Instant D-7",
    sqlitePollerTag: "SQLite Poller",
    skeletonDemoTag: "Skeleton Demo",
    runsCount: (n) => `${n} run${n === 1 ? "" : "s"}`,
    snapsCount: (n) => `${n} snap${n === 1 ? "" : "s"}`,
    descriptions: {
      open_meteo_best:
        "Seamless blend of the highest-resolution regional and global NWP models with instant D-7 previous runs and archived 3h/6h single runs.",
      open_meteo_ecmwf:
        "European Centre for Medium-Range Weather Forecasts global IFS model with instant D-7 previous runs and 6-hourly archived single runs.",
      open_meteo_gfs:
        "US NOAA Global Forecast System seamless blend with instant D-7 previous runs and 6-hourly archived single runs.",
      open_meteo_icon:
        "German Weather Service (DWD) ICON seamless model with instant D-5 previous runs and 6-hourly archived single runs.",
      met_norway:
        "Norwegian Meteorological Institute Locationforecast 2.0. Live hourly updates are automatically recorded into your local SQLite snapshot store over time.",
      custom_db_skeleton:
        "Pluggable demo extension skeleton ready to connect to your own scheduled weather polling & database service.",
    },
  },
  snapshotDrawer: {
    aria: "SQLite Snapshot Store and Custom DB Connector",
    title: "SQLite Snapshot Store & Custom DB Extension",
    pollAllTracked: "Poll All Tracked",
    pollingAll: "Polling All...",
    close: "Close",
    intro:
      "Live MET Norway runs are automatically persisted into data/snapshots.db (Node 22 node:sqlite) and deduplicated by upstream forecast issue timestamp. Tracked cities are also polled on a background schedule. To connect your own external database later, implement CustomDatabaseConnector in src/lib/providers/custom-db-skeleton.ts.",
    trackedLocationsTitle: (count) => `Tracked Locations (${count})`,
    noTracked:
      'No cities tracked yet. Open Location search and click "Track Snapshots" to start scheduled SQLite capture for the current city.',
    colCity: "City",
    colCoords: "Coordinates",
    colSnapshots: "Snapshots",
    colLastPolled: "Last Polled (UTC)",
    never: "Never",
    untrackTitle: "Stop tracking this location",
    recentSnapshotsTitle: (count) => `Recent Recorded Snapshots (${count})`,
    noSnapshots:
      'No snapshots stored yet. Enable MET Norway or click "Capture Now" to record your first snapshot.',
    colLocationKey: "Location Key",
    colProvider: "Provider",
    colGranularity: "Granularity",
    colIssuedAt: "Issued At (UTC)",
    colCapturedAt: "Captured At (UTC)",
    colPoints: "Points",
  },
  metrics: {
    temperature_2m: {
      label: "Air Temperature (2m)",
      shortLabel: "Temp",
      description: "2-meter air temperature (daily mean in daily view).",
    },
    temperature_2m_max: {
      label: "Daily High Temperature",
      shortLabel: "High Temp",
      description: "Maximum 2-meter air temperature forecasted for the day.",
    },
    temperature_2m_min: {
      label: "Daily Low Temperature",
      shortLabel: "Low Temp",
      description: "Minimum 2-meter air temperature forecasted for the day.",
    },
    apparent_temperature: {
      label: "Feels-Like Temperature",
      shortLabel: "Feels Like",
      description:
        "Perceived temperature combining wind chill, humidity, and solar load.",
    },
    dew_point_2m: {
      label: "Dew Point (2m)",
      shortLabel: "Dew Point",
      description:
        "Temperature at which air saturates and condensation begins.",
    },
    precipitation: {
      label: "Total Precipitation",
      shortLabel: "Precip",
      description:
        "Total liquid-equivalent precipitation (rain + showers + snow).",
    },
    precipitation_probability: {
      label: "Precipitation Probability",
      shortLabel: "Precip Prob",
      description:
        "Probability of measurable precipitation during the interval.",
    },
    rain: {
      label: "Rain Volume",
      shortLabel: "Rain",
      description: "Liquid rain volume excluding snow.",
    },
    snowfall: {
      label: "Snowfall",
      shortLabel: "Snow",
      description: "Accumulated snowfall depth.",
    },
    wind_speed_10m: {
      label: "Wind Speed (10m)",
      shortLabel: "Wind",
      description:
        "Sustained wind speed at 10 meters above ground (daily max in daily view).",
    },
    wind_gusts_10m: {
      label: "Wind Gusts (10m)",
      shortLabel: "Gusts",
      description: "Peak wind gust speed at 10 meters above ground.",
    },
    wind_direction_10m: {
      label: "Wind Direction (10m)",
      shortLabel: "Wind Dir",
      description:
        "Meteorological wind direction (0° = North, 90° = East, 180° = South).",
    },
    relative_humidity_2m: {
      label: "Relative Humidity",
      shortLabel: "Humidity",
      description: "Relative air humidity at 2 meters.",
    },
    cloud_cover: {
      label: "Total Cloud Cover",
      shortLabel: "Clouds",
      description: "Fraction of sky obscured by clouds.",
    },
    cloud_cover_low: {
      label: "Low Cloud Cover",
      shortLabel: "Low Clouds",
      description: "Cloud fraction below ~3 km altitude.",
    },
    cloud_cover_mid: {
      label: "Mid Cloud Cover",
      shortLabel: "Mid Clouds",
      description: "Cloud fraction between ~3 km and ~8 km altitude.",
    },
    cloud_cover_high: {
      label: "High Cloud Cover",
      shortLabel: "High Clouds",
      description: "Cloud fraction above ~8 km altitude.",
    },
    surface_pressure: {
      label: "Surface Pressure",
      shortLabel: "Pressure",
      description: "Atmospheric barometric pressure.",
    },
    visibility: {
      label: "Visibility",
      shortLabel: "Visibility",
      description: "Horizontal atmospheric visibility distance.",
    },
    uv_index: {
      label: "UV Index",
      shortLabel: "UV",
      description: "Peak solar ultraviolet radiation index.",
    },
    shortwave_radiation: {
      label: "Solar Radiation",
      shortLabel: "Solar",
      description: "Global horizontal shortwave solar irradiance.",
    },
  },
  groupTitles: {
    temperature: "Temperature",
    liquid_precip: "Precipitation (Liquid)",
    snowfall: "Snowfall",
    wind_speed: "Wind Speed & Gusts",
    wind_direction: "Wind Direction",
    percentage: "Sky, Humidity & Precip Probability",
    cloud_cover_only: "Cloud Cover",
    pressure: "Surface Pressure",
    visibility: "Visibility",
    uv_index: "UV Index",
    radiation: "Solar Radiation",
  },
};
