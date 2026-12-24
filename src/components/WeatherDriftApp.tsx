"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronDown } from "lucide-react";
import {
  computeRunDriftStats,
  computeRunVolatility,
  computeStabilityScore,
  selectClosestRun,
  selectLatestRun,
} from "@/lib/domain/analytics";
import { DEFAULT_LOCATION, makeLocationKey } from "@/lib/domain/locations";
import {
  ALL_METRIC_KEYS,
  getDefaultMetrics,
  groupMetricsForCharts,
} from "@/lib/domain/metrics";
import {
  buildVisibleTimeline,
  clampDurationAfter,
  clampDurationBefore,
  computeFetchDays,
  DEFAULT_TIMELINE_WINDOW,
} from "@/lib/domain/timeline";
import type {
  ForecastResponse,
  Granularity,
  LocationPoint,
  MetricKey,
  ProviderId,
  ProviderMetadata,
  RulerMode,
  SnapshotSummary,
  TrackedLocationRecord,
  UnitSystem,
} from "@/lib/domain/types";
import { LocationBar } from "./LocationBar";
import { MetricChartCard } from "./MetricChartCard";
import { MetricFilter } from "./MetricFilter";
import { SnapshotDrawer } from "./SnapshotDrawer";
import { SourceSelector } from "./SourceSelector";
import { TimelineSettingsPanel } from "./TimelineSettingsPanel";
import { type ScrubberStop, TimeScrubberDock } from "./TimeScrubberDock";

interface WeatherDriftAppProps {
  availableProviders: ProviderMetadata[];
}

const STORAGE_SAVED_KEY = "weather-drift:saved-locations:v1";
const STORAGE_THEME_KEY = "weather-drift:theme:v1";
const STORAGE_UNITS_KEY = "weather-drift:units:v1";

function isMetricKey(v: string): v is MetricKey {
  return (ALL_METRIC_KEYS as string[]).includes(v);
}

function buildScrubberStops(forecast: ForecastResponse | null): ScrubberStop[] {
  if (!forecast || forecast.providers.length === 0) return [];

  const byBucket = new Map<
    number,
    { stop: ScrubberStop; priority: number }
  >();

  for (const bundle of forecast.providers) {
    for (const run of bundle.runs) {
      const bucket = Math.round(run.leadDays * 10) / 10;
      const priority =
        run.sourceKind === "live" || run.sourceKind === "previous_runs"
          ? 3
          : run.sourceKind === "sqlite_snapshot"
            ? 2
            : 1;
      const existing = byBucket.get(bucket);
      if (!existing || priority > existing.priority) {
        const shortLabel =
          bucket === 0
            ? "Latest"
            : bucket < 1
              ? `-${Math.max(1, Math.round(bucket * 24))}h`
              : `D-${Number.isInteger(bucket) ? bucket : bucket.toFixed(1)}`;
        byBucket.set(bucket, {
          priority,
          stop: {
            leadDays: bucket,
            label: run.label,
            shortLabel,
            issuedAt: run.issuedAt,
          },
        });
      }
    }
  }

  return Array.from(byBucket.values())
    .map((entry) => entry.stop)
    .sort((a, b) => b.leadDays - a.leadDays);
}

export function WeatherDriftApp({ availableProviders }: WeatherDriftAppProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const validProviderIds = useMemo(
    () => new Set(availableProviders.map((p) => p.providerId)),
    [availableProviders]
  );

  // Initialize core state from URL query params when present
  const [location, setLocation] = useState<LocationPoint>(() => {
    const lat = Number(searchParams.get("lat"));
    const lon = Number(searchParams.get("lon"));
    if (Number.isFinite(lat) && Number.isFinite(lon) && searchParams.get("lat")) {
      return {
        id: makeLocationKey(lat, lon),
        name: searchParams.get("name") || `${lat.toFixed(2)}, ${lon.toFixed(2)}`,
        country: searchParams.get("country") || undefined,
        latitude: lat,
        longitude: lon,
      };
    }
    return DEFAULT_LOCATION;
  });

  const initialGranularity: Granularity =
    searchParams.get("g") === "hourly" ? "hourly" : "daily";

  const [granularity, setGranularity] = useState<Granularity>(initialGranularity);

  // Preserve independent daily & hourly before/after cursor durations
  const [dailyBefore, setDailyBefore] = useState<number>(() => {
    if (initialGranularity === "daily" && searchParams.get("before") !== null) {
      return clampDurationBefore(Number(searchParams.get("before")), "daily");
    }
    return DEFAULT_TIMELINE_WINDOW.daily.before;
  });

  const [dailyAfter, setDailyAfter] = useState<number>(() => {
    if (initialGranularity === "daily" && searchParams.get("after") !== null) {
      return clampDurationAfter(Number(searchParams.get("after")), "daily");
    }
    return DEFAULT_TIMELINE_WINDOW.daily.after;
  });

  const [hourlyBefore, setHourlyBefore] = useState<number>(() => {
    if (initialGranularity === "hourly" && searchParams.get("before") !== null) {
      return clampDurationBefore(Number(searchParams.get("before")), "hourly");
    }
    return DEFAULT_TIMELINE_WINDOW.hourly.before;
  });

  const [hourlyAfter, setHourlyAfter] = useState<number>(() => {
    if (initialGranularity === "hourly" && searchParams.get("after") !== null) {
      return clampDurationAfter(Number(searchParams.get("after")), "hourly");
    }
    return DEFAULT_TIMELINE_WINDOW.hourly.after;
  });

  const [rulerMode, setRulerMode] = useState<RulerMode>(() =>
    searchParams.get("ruler") === "asof" ? "as_of_cursor" : "fixed_now"
  );

  const [selectedProviders, setSelectedProviders] = useState<ProviderId[]>(() => {
    const raw = searchParams.get("sources");
    if (raw) {
      const parsed = raw
        .split(",")
        .filter((s): s is ProviderId => validProviderIds.has(s as ProviderId));
      if (parsed.length > 0) return parsed;
    }
    return ["open_meteo_best"];
  });

  const [compareMode, setCompareMode] = useState<boolean>(
    () => selectedProviders.length > 1
  );

  const [dailyMetrics, setDailyMetrics] = useState<MetricKey[]>(() => {
    if (initialGranularity === "daily") {
      const raw = searchParams.get("metrics");
      if (raw) {
        const parsed = raw.split(",").filter(isMetricKey);
        if (parsed.length > 0) return parsed;
      }
    }
    return getDefaultMetrics("daily");
  });

  const [hourlyMetrics, setHourlyMetrics] = useState<MetricKey[]>(() => {
    if (initialGranularity === "hourly") {
      const raw = searchParams.get("metrics");
      if (raw) {
        const parsed = raw.split(",").filter(isMetricKey);
        if (parsed.length > 0) return parsed;
      }
    }
    return getDefaultMetrics("hourly");
  });

  const activeMetrics = granularity === "daily" ? dailyMetrics : hourlyMetrics;
  const setActiveMetrics = useCallback(
    (updater: MetricKey[] | ((prev: MetricKey[]) => MetricKey[])) => {
      if (granularity === "daily") {
        setDailyMetrics(updater);
      } else {
        setHourlyMetrics(updater);
      }
    },
    [granularity]
  );

  const [combineSameMeasurement, setCombineSameMeasurement] = useState<boolean>(
    () => searchParams.get("group") !== "0"
  );

  const [units, setUnits] = useState<UnitSystem>(() =>
    searchParams.get("units") === "imperial" ? "imperial" : "metric"
  );

  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [savedLocations, setSavedLocations] = useState<LocationPoint[]>([]);
  const [twoColumnLayout, setTwoColumnLayout] = useState(true);

  // Collapsible section visibility states:
  // Top panels start collapsed so the ruler and charts sit near the top of the viewport.
  // Bottom panels (Metrics & Sources) start open below the charts and can be collapsed individually.
  const [locationPanelOpen, setLocationPanelOpen] = useState(false);
  const [timelinePanelOpen, setTimelinePanelOpen] = useState(false);
  const [metricsPanelOpen, setMetricsPanelOpen] = useState(true);
  const [sourcesPanelOpen, setSourcesPanelOpen] = useState(true);

  // Scrubber & overlays state: track semantic leadDays (default D-3 so drift vs Latest is visible immediately)
  const [selectedLeadDays, setSelectedLeadDays] = useState<number>(() => {
    const raw = searchParams.get("lead");
    const parsed = raw !== null ? Number(raw) : NaN;
    return Number.isFinite(parsed) ? parsed : 3;
  });

  const [isPlaying, setIsPlaying] = useState(false);
  const [playSpeed, setPlaySpeed] = useState<0.5 | 1 | 2>(1);
  const [showLatestOverlay, setShowLatestOverlay] = useState(true);
  const [showActualOverlay, setShowActualOverlay] = useState(true);
  const [showRunFan, setShowRunFan] = useState(false);
  const [pinnedLeadDays, setPinnedLeadDays] = useState<number | null>(null);

  // Data & SQLite drawer state
  const [forecast, setForecast] = useState<ForecastResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [tracked, setTracked] = useState(false);
  const [polling, setPolling] = useState(false);
  const [pollingAll, setPollingAll] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [trackedLocations, setTrackedLocations] = useState<TrackedLocationRecord[]>([]);
  const [recentSnapshots, setRecentSnapshots] = useState<SnapshotSummary[]>([]);
  const [shareCopied, setShareCopied] = useState(false);
  const hasUrlUnitsRef = useRef(Boolean(searchParams.get("units")));
  const bottomSettingsRef = useRef<HTMLDivElement>(null);

  const beforeCursor = granularity === "daily" ? dailyBefore : hourlyBefore;
  const afterCursor = granularity === "daily" ? dailyAfter : hourlyAfter;

  const targetFetchDays = useMemo(
    () => computeFetchDays(granularity, beforeCursor, afterCursor),
    [afterCursor, beforeCursor, granularity]
  );

  // Debounce range expansion fetches slightly while keeping client-side window updates instant
  const [debouncedFetchDays, setDebouncedFetchDays] = useState(targetFetchDays);
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedFetchDays((prev) =>
        prev.pastDays === targetFetchDays.pastDays &&
        prev.forecastDays === targetFetchDays.forecastDays
          ? prev
          : targetFetchDays
      );
    }, 180);
    return () => clearTimeout(timer);
  }, [targetFetchDays]);

  // Hydrate browser preferences from localStorage after mount (avoids SSR mismatch)
  useEffect(() => {
    const raf = window.requestAnimationFrame(() => {
      try {
        const savedRaw = localStorage.getItem(STORAGE_SAVED_KEY);
        if (savedRaw) {
          const parsed = JSON.parse(savedRaw) as LocationPoint[];
          if (Array.isArray(parsed)) setSavedLocations(parsed);
        }
        const savedTheme = localStorage.getItem(STORAGE_THEME_KEY);
        if (savedTheme === "dark" || savedTheme === "light") {
          setTheme(savedTheme);
        } else if (
          window.matchMedia?.("(prefers-color-scheme: dark)").matches
        ) {
          setTheme("dark");
        }
        if (!hasUrlUnitsRef.current) {
          const savedUnits = localStorage.getItem(STORAGE_UNITS_KEY);
          if (savedUnits === "imperial" || savedUnits === "metric") {
            setUnits(savedUnits);
          }
        }
      } catch {
        // Ignore storage errors
      }
    });
    return () => window.cancelAnimationFrame(raf);
  }, []);

  // Apply theme attribute to document root
  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    try {
      localStorage.setItem(STORAGE_THEME_KEY, theme);
    } catch {
      // Ignore
    }
  }, [theme]);

  // Fetch unified forecast data whenever query dependencies or reloadNonce change
  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    const params = new URLSearchParams({
      lat: location.latitude.toFixed(4),
      lon: location.longitude.toFixed(4),
      name: location.name,
      granularity,
      sources: selectedProviders.join(","),
      pastDays: String(debouncedFetchDays.pastDays),
      forecastDays: String(debouncedFetchDays.forecastDays),
    });
    if (location.country) params.set("country", location.country);
    if (location.admin1) params.set("admin1", location.admin1);
    if (location.timezone) params.set("tz", location.timezone);

    const run = async () => {
      try {
        const res = await fetch(`/api/forecast?${params.toString()}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!res.ok) {
          const errBody = (await res.json().catch(() => ({}))) as {
            error?: string;
          };
          throw new Error(errBody.error ?? `HTTP ${res.status}`);
        }
        const data = (await res.json()) as ForecastResponse;
        if (!active) return;
        setForecast(data);
        setTracked(data.tracked);
        setError(null);
      } catch (err) {
        if (!active || controller.signal.aborted) return;
        setError(
          err instanceof Error ? err.message : "Failed to load weather data"
        );
      } finally {
        if (active) setLoading(false);
      }
    };

    void run();

    return () => {
      active = false;
      controller.abort();
    };
  }, [
    debouncedFetchDays.forecastDays,
    debouncedFetchDays.pastDays,
    granularity,
    location,
    reloadNonce,
    selectedProviders,
  ]);

  const loadSnapshotDrawerData = useCallback(async () => {
    try {
      const res = await fetch("/api/snapshots", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as {
          trackedLocations: TrackedLocationRecord[];
          recentSnapshots: SnapshotSummary[];
        };
        setTrackedLocations(data.trackedLocations);
        setRecentSnapshots(data.recentSnapshots);
      }
    } catch {
      // Ignore transient errors
    }
  }, []);

  // Build scrubber stops from loaded runs
  const scrubberStops = useMemo(() => buildScrubberStops(forecast), [forecast]);

  // Derive active scrubber index purely from semantic selectedLeadDays
  const safeStopIndex = useMemo(() => {
    if (scrubberStops.length === 0) return 0;
    let bestIdx = scrubberStops.length - 1;
    let bestDiff = Infinity;
    scrubberStops.forEach((stop, idx) => {
      const diff = Math.abs(stop.leadDays - selectedLeadDays);
      if (diff < bestDiff) {
        bestDiff = diff;
        bestIdx = idx;
      }
    });
    return bestIdx;
  }, [scrubberStops, selectedLeadDays]);

  const activeLeadDays = scrubberStops[safeStopIndex]?.leadDays ?? 0;

  const setStopByIndex = useCallback(
    (idx: number) => {
      const clamped = Math.max(0, Math.min(scrubberStops.length - 1, idx));
      const target = scrubberStops[clamped];
      if (target) {
        setSelectedLeadDays(target.leadDays);
      }
    },
    [scrubberStops]
  );

  // Build canonical visible timeline window for active granularity, before/after cursor, and ruler mode
  const visibleTimeline = useMemo(() => {
    if (!forecast) return null;
    return buildVisibleTimeline({
      nowIso: forecast.nowIso,
      granularity: forecast.granularity,
      beforeCursor:
        forecast.granularity === "daily" ? dailyBefore : hourlyBefore,
      afterCursor: forecast.granularity === "daily" ? dailyAfter : hourlyAfter,
      rulerMode,
      scrubLeadDays: activeLeadDays,
    });
  }, [
    activeLeadDays,
    dailyAfter,
    dailyBefore,
    forecast,
    hourlyAfter,
    hourlyBefore,
    rulerMode,
  ]);

  // Group metrics that resolve into the same physical measurement onto shared charts
  const chartGroups = useMemo(
    () => groupMetricsForCharts(activeMetrics, combineSameMeasurement),
    [activeMetrics, combineSameMeasurement]
  );

  // Sync full view state to shareable URL query params
  useEffect(() => {
    const params = new URLSearchParams();
    params.set("lat", location.latitude.toFixed(4));
    params.set("lon", location.longitude.toFixed(4));
    params.set("name", location.name);
    if (location.country) params.set("country", location.country);
    params.set("g", granularity);
    params.set("before", String(beforeCursor));
    params.set("after", String(afterCursor));
    params.set("ruler", rulerMode === "as_of_cursor" ? "asof" : "fixed");
    params.set("group", combineSameMeasurement ? "1" : "0");
    params.set("sources", selectedProviders.join(","));
    params.set("metrics", activeMetrics.join(","));
    params.set("units", units);
    if (scrubberStops.length > 0) {
      params.set("lead", String(activeLeadDays));
    }
    router.replace(`/?${params.toString()}`, { scroll: false });
  }, [
    activeLeadDays,
    activeMetrics,
    afterCursor,
    beforeCursor,
    combineSameMeasurement,
    granularity,
    location,
    router,
    rulerMode,
    scrubberStops.length,
    selectedProviders,
    units,
  ]);

  // Playback timer
  useEffect(() => {
    if (!isPlaying || scrubberStops.length <= 1) return;
    const delayMs = playSpeed === 2 ? 320 : playSpeed === 1 ? 650 : 1200;
    const timer = setInterval(() => {
      const nextIdx = (safeStopIndex + 1) % scrubberStops.length;
      const nextStop = scrubberStops[nextIdx];
      if (nextStop) {
        setSelectedLeadDays(nextStop.leadDays);
      }
    }, delayMs);
    return () => clearInterval(timer);
  }, [isPlaying, playSpeed, safeStopIndex, scrubberStops]);

  // Keyboard shortcuts (ArrowLeft / ArrowRight / Space) when not typing in inputs
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === "ArrowLeft" && scrubberStops.length > 1) {
        e.preventDefault();
        setIsPlaying(false);
        setStopByIndex(safeStopIndex - 1);
      } else if (e.key === "ArrowRight" && scrubberStops.length > 1) {
        e.preventDefault();
        setIsPlaying(false);
        setStopByIndex(safeStopIndex + 1);
      } else if (e.key === " " && scrubberStops.length > 1) {
        e.preventDefault();
        setIsPlaying((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [safeStopIndex, scrubberStops.length, setStopByIndex]);

  const handleGranularityChange = (next: Granularity) => {
    if (next === granularity) return;
    setLoading(true);
    setGranularity(next);
    setPinnedLeadDays(null);
  };

  const handleBeforeCursorChange = (value: number) => {
    const clamped = clampDurationBefore(value, granularity);
    if (granularity === "daily") {
      setDailyBefore(clamped);
    } else {
      setHourlyBefore(clamped);
    }
  };

  const handleAfterCursorChange = (value: number) => {
    const clamped = clampDurationAfter(value, granularity);
    if (granularity === "daily") {
      setDailyAfter(clamped);
    } else {
      setHourlyAfter(clamped);
    }
  };

  const handleResetTimelineDefaults = () => {
    const defaults = DEFAULT_TIMELINE_WINDOW[granularity];
    if (granularity === "daily") {
      setDailyBefore(defaults.before);
      setDailyAfter(defaults.after);
    } else {
      setHourlyBefore(defaults.before);
      setHourlyAfter(defaults.after);
    }
  };

  const handleSelectProvider = (id: ProviderId) => {
    if (!compareMode) {
      setSelectedProviders([id]);
      return;
    }
    setSelectedProviders((prev) => {
      if (prev.includes(id)) {
        if (prev.length === 1) return prev;
        return prev.filter((item) => item !== id);
      }
      return [...prev, id];
    });
  };

  const handleToggleCompareMode = (nextCompare: boolean) => {
    setCompareMode(nextCompare);
    if (!nextCompare && selectedProviders.length > 1) {
      setSelectedProviders([selectedProviders[0]]);
    } else if (nextCompare && selectedProviders.length === 1) {
      const companion: ProviderId =
        selectedProviders[0] === "open_meteo_ecmwf"
          ? "open_meteo_gfs"
          : "open_meteo_ecmwf";
      setSelectedProviders([selectedProviders[0], companion]);
    }
  };

  const handleToggleMetric = (key: MetricKey) => {
    setActiveMetrics((prev) => {
      if (prev.includes(key)) {
        if (prev.length === 1) return prev;
        return prev.filter((m) => m !== key);
      }
      return [...prev, key];
    });
  };

  const handleToggleFavorite = (loc: LocationPoint) => {
    setSavedLocations((prev) => {
      const exists = prev.some((s) => s.id === loc.id);
      const next = exists
        ? prev.filter((s) => s.id !== loc.id)
        : [loc, ...prev].slice(0, 10);
      try {
        localStorage.setItem(STORAGE_SAVED_KEY, JSON.stringify(next));
      } catch {
        // Ignore
      }
      return next;
    });
  };

  const handleUnitsChange = (next: UnitSystem) => {
    setUnits(next);
    try {
      localStorage.setItem(STORAGE_UNITS_KEY, next);
    } catch {
      // Ignore
    }
  };

  const handleToggleTrack = async () => {
    try {
      const res = await fetch("/api/snapshots", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          tracked
            ? { action: "untrack", locationKey: location.id }
            : { action: "track", location }
        ),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          tracked: boolean;
          trackedLocations?: TrackedLocationRecord[];
          recentSnapshots?: SnapshotSummary[];
        };
        setTracked(data.tracked);
        if (data.trackedLocations) setTrackedLocations(data.trackedLocations);
        if (data.recentSnapshots) setRecentSnapshots(data.recentSnapshots);
      }
    } catch {
      // Ignore
    }
  };

  const handlePollNow = async () => {
    setPolling(true);
    try {
      await fetch("/api/snapshots/poll", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ location }),
      });
      setLoading(true);
      setReloadNonce((n) => n + 1);
      if (drawerOpen) await loadSnapshotDrawerData();
    } finally {
      setPolling(false);
    }
  };

  const handlePollAll = async () => {
    setPollingAll(true);
    try {
      await fetch("/api/snapshots/poll", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      await loadSnapshotDrawerData();
      setLoading(true);
      setReloadNonce((n) => n + 1);
    } finally {
      setPollingAll(false);
    }
  };

  const handleUntrackFromDrawer = async (locationKey: string) => {
    const res = await fetch("/api/snapshots", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "untrack", locationKey }),
    });
    if (res.ok) {
      if (locationKey === location.id) setTracked(false);
      await loadSnapshotDrawerData();
    }
  };

  const handleCopyShareLink = async () => {
    if (typeof window === "undefined") return;
    try {
      await navigator.clipboard.writeText(window.location.href);
      setShareCopied(true);
      setTimeout(() => setShareCopied(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  // Compute primary KPI stats for the scrubber dock over the active visible timeline
  const primaryMetric: MetricKey =
    activeMetrics[0] ?? getDefaultMetrics(granularity)[0];
  const primaryBundle = forecast?.providers[0] ?? null;

  const { primaryDriftStats, primaryStability } = useMemo(() => {
    if (!primaryBundle || !forecast || !visibleTimeline) {
      return { primaryDriftStats: null, primaryStability: null };
    }
    const scrubbed = selectClosestRun(primaryBundle.runs, activeLeadDays);
    const latest = selectLatestRun(primaryBundle.runs);
    const allowedSet = new Set(visibleTimeline.times);
    const stats = computeRunDriftStats(
      scrubbed,
      latest,
      forecast.observed,
      primaryMetric,
      allowedSet
    );
    const volatility = computeRunVolatility(
      primaryBundle.runs,
      visibleTimeline.times,
      primaryMetric
    );
    const stability = computeStabilityScore(volatility, primaryMetric);
    return { primaryDriftStats: stats, primaryStability: stability };
  }, [activeLeadDays, forecast, primaryBundle, primaryMetric, visibleTimeline]);

  return (
    <main className="app-shell">
      {/* Compact single-row top header with collapsible Location & Tracking + Timeline trigger */}
      <LocationBar
        location={forecast?.location ?? location}
        savedLocations={savedLocations}
        granularity={granularity}
        beforeCursor={beforeCursor}
        afterCursor={afterCursor}
        units={units}
        theme={theme}
        tracked={tracked}
        polling={polling}
        locationOpen={locationPanelOpen}
        timelineOpen={timelinePanelOpen}
        onToggleLocationOpen={() => setLocationPanelOpen((prev) => !prev)}
        onToggleTimelineOpen={() => setTimelinePanelOpen((prev) => !prev)}
        onSelectLocation={(loc) => {
          setLoading(true);
          setLocation(loc);
          setPinnedLeadDays(null);
        }}
        onToggleFavorite={handleToggleFavorite}
        onUnitsChange={handleUnitsChange}
        onToggleTheme={() =>
          setTheme((prev) => (prev === "dark" ? "light" : "dark"))
        }
        onToggleTrack={() => void handleToggleTrack()}
        onPollNow={() => void handlePollNow()}
        onOpenSnapshots={() => {
          const next = !drawerOpen;
          setDrawerOpen(next);
          if (next) void loadSnapshotDrawerData();
        }}
        onCopyShareLink={() => void handleCopyShareLink()}
        shareCopied={shareCopied}
      />

      {/* Collapsible Timeline Window & Ruler Settings */}
      <TimelineSettingsPanel
        open={timelinePanelOpen}
        granularity={granularity}
        beforeCursor={beforeCursor}
        afterCursor={afterCursor}
        rulerMode={rulerMode}
        onGranularityChange={handleGranularityChange}
        onBeforeCursorChange={handleBeforeCursorChange}
        onAfterCursorChange={handleAfterCursorChange}
        onRulerModeChange={setRulerMode}
        onResetDefaults={handleResetTimelineDefaults}
      />

      <SnapshotDrawer
        open={drawerOpen}
        trackedLocations={trackedLocations}
        recentSnapshots={recentSnapshots}
        pollingAll={pollingAll}
        onClose={() => setDrawerOpen(false)}
        onPollAll={() => void handlePollAll()}
        onSelectLocation={(loc) => {
          setLoading(true);
          setLocation(loc);
          setDrawerOpen(false);
        }}
        onUntrackLocation={(key) => void handleUntrackFromDrawer(key)}
      />

      {loading && (
        <div
          className="loading-bar"
          role="progressbar"
          aria-label="Loading forecast runs"
        >
          <div className="loading-bar-inner" />
        </div>
      )}

      {error && (
        <div className="notice-bar" role="alert">
          <strong>Error loading forecast:</strong> {error}
        </div>
      )}

      {/* Primary Time-Travel Ruler Dock — positioned right at the top above the charts */}
      <TimeScrubberDock
        stops={scrubberStops}
        activeIndex={safeStopIndex}
        isPlaying={isPlaying}
        playSpeed={playSpeed}
        rulerMode={rulerMode}
        cursorIso={visibleTimeline?.cursorIso ?? forecast?.nowIso ?? ""}
        granularity={forecast?.granularity ?? granularity}
        showLatestOverlay={showLatestOverlay}
        showActualOverlay={showActualOverlay}
        showRunFan={showRunFan}
        pinnedLeadDays={pinnedLeadDays}
        primaryMetric={primaryMetric}
        primaryDriftStats={primaryDriftStats}
        stabilityScore={primaryStability}
        units={units}
        onIndexChange={(idx) => {
          setIsPlaying(false);
          setStopByIndex(idx);
        }}
        onRulerModeChange={setRulerMode}
        onTogglePlay={() => setIsPlaying((prev) => !prev)}
        onCycleSpeed={() =>
          setPlaySpeed((prev) => (prev === 0.5 ? 1 : prev === 1 ? 2 : 0.5))
        }
        onToggleLatest={() => setShowLatestOverlay((prev) => !prev)}
        onToggleActuals={() => setShowActualOverlay((prev) => !prev)}
        onToggleRunFan={() => setShowRunFan((prev) => !prev)}
        onTogglePin={() =>
          setPinnedLeadDays((prev) => (prev !== null ? null : activeLeadDays))
        }
      />

      {/* Synchronized Weather Drift Charts — immediately below the ruler */}
      {forecast && visibleTimeline && (
        <section
          className={`charts-grid ${
            twoColumnLayout && chartGroups.length > 1 ? "two-col" : ""
          }`}
          aria-label="Synchronized weather drift charts"
        >
          {chartGroups.map((group) => (
            <MetricChartCard
              key={group.id}
              group={group}
              granularity={forecast.granularity}
              units={units}
              timelineTimes={visibleTimeline.times}
              cursorIso={visibleTimeline.cursorIso}
              realNowIso={visibleTimeline.realNowIso}
              showRealNowMarker={visibleTimeline.showRealNowMarker}
              rulerMode={rulerMode}
              observed={forecast.observed}
              bundles={forecast.providers}
              scrubLeadDays={activeLeadDays}
              pinnedLeadDays={pinnedLeadDays}
              showLatestOverlay={showLatestOverlay}
              showActualOverlay={showActualOverlay}
              showRunFan={showRunFan}
            />
          ))}
        </section>
      )}

      {/* Subtle divider & anchor into advanced setup panels below the charts */}
      <div className="settings-divider" ref={bottomSettingsRef}>
        <span className="panel-label">
          <ChevronDown size={13} />
          Chart Metrics &amp; Data Source Settings
        </span>
        <span className="search-option-sub mono">
          {chartGroups.length} chart{chartGroups.length === 1 ? "" : "s"} ·{" "}
          {activeMetrics.length} metric{activeMetrics.length === 1 ? "" : "s"} ·{" "}
          {selectedProviders.length} source
          {selectedProviders.length === 1 ? "" : "s"}
        </span>
      </div>

      {/* Advanced / one-time setup panels moved below the charts, all collapsible */}
      <MetricFilter
        granularity={granularity}
        units={units}
        activeMetrics={activeMetrics}
        chartCount={chartGroups.length}
        bundles={forecast?.providers ?? []}
        twoColumnLayout={twoColumnLayout}
        combineSameMeasurement={combineSameMeasurement}
        open={metricsPanelOpen}
        onToggleOpen={() => setMetricsPanelOpen((prev) => !prev)}
        onToggleMetric={handleToggleMetric}
        onSelectMetrics={setActiveMetrics}
        onToggleLayout={() => setTwoColumnLayout((prev) => !prev)}
        onToggleCombineSameMeasurement={() =>
          setCombineSameMeasurement((prev) => !prev)
        }
      />

      <SourceSelector
        availableProviders={availableProviders}
        selectedProviders={selectedProviders}
        compareMode={compareMode}
        bundles={forecast?.providers ?? []}
        open={sourcesPanelOpen}
        onToggleOpen={() => setSourcesPanelOpen((prev) => !prev)}
        onToggleCompareMode={(next) => {
          setLoading(true);
          handleToggleCompareMode(next);
        }}
        onSelectProvider={(id) => {
          setLoading(true);
          handleSelectProvider(id);
        }}
      />
    </main>
  );
}
