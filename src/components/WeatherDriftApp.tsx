"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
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
  getMetricsForGranularity,
} from "@/lib/domain/metrics";
import type {
  ForecastResponse,
  Granularity,
  LocationPoint,
  MetricKey,
  ProviderId,
  ProviderMetadata,
  SnapshotSummary,
  TrackedLocationRecord,
  UnitSystem,
} from "@/lib/domain/types";
import { LocationBar } from "./LocationBar";
import { MetricChartCard } from "./MetricChartCard";
import { MetricFilter } from "./MetricFilter";
import { SnapshotDrawer } from "./SnapshotDrawer";
import { SourceSelector } from "./SourceSelector";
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

  // Sort oldest (highest leadDays) -> newest (0)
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

  const [granularity, setGranularity] = useState<Granularity>(() =>
    searchParams.get("g") === "hourly" ? "hourly" : "daily"
  );

  const [hourlyDayOffset, setHourlyDayOffset] = useState<number>(() => {
    const n = Number(searchParams.get("dayOffset") ?? "0");
    return Number.isFinite(n) ? Math.max(-2, Math.min(5, Math.trunc(n))) : 0;
  });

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

  const [activeMetrics, setActiveMetrics] = useState<MetricKey[]>(() => {
    const raw = searchParams.get("metrics");
    if (raw) {
      const parsed = raw.split(",").filter(isMetricKey);
      if (parsed.length > 0) return parsed;
    }
    return getDefaultMetrics(
      searchParams.get("g") === "hourly" ? "hourly" : "daily"
    );
  });

  const [units, setUnits] = useState<UnitSystem>(() =>
    searchParams.get("units") === "imperial" ? "imperial" : "metric"
  );

  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [savedLocations, setSavedLocations] = useState<LocationPoint[]>([]);
  const [twoColumnLayout, setTwoColumnLayout] = useState(true);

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
      dayOffset: String(hourlyDayOffset),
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
  }, [granularity, hourlyDayOffset, location, reloadNonce, selectedProviders]);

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

  // Sync full view state to shareable URL query params
  useEffect(() => {
    const params = new URLSearchParams();
    params.set("lat", location.latitude.toFixed(4));
    params.set("lon", location.longitude.toFixed(4));
    params.set("name", location.name);
    if (location.country) params.set("country", location.country);
    params.set("g", granularity);
    if (granularity === "hourly" && hourlyDayOffset !== 0) {
      params.set("dayOffset", String(hourlyDayOffset));
    }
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
    granularity,
    hourlyDayOffset,
    location,
    router,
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
    setGranularity(next);
    setPinnedLeadDays(null);
    const validForNext = new Set(
      getMetricsForGranularity(next).map((m) => m.key)
    );
    const remapped = activeMetrics
      .map((m): MetricKey => {
        if (validForNext.has(m)) return m;
        if (m === "temperature_2m_max" || m === "temperature_2m_min") {
          return "temperature_2m";
        }
        return "temperature_2m";
      })
      .filter((m, idx, arr) => validForNext.has(m) && arr.indexOf(m) === idx);

    setActiveMetrics(remapped.length > 0 ? remapped : getDefaultMetrics(next));
  };

  const handleSelectProvider = (id: ProviderId) => {
    if (!compareMode) {
      setSelectedProviders([id]);
      return;
    }
    setSelectedProviders((prev) => {
      if (prev.includes(id)) {
        if (prev.length === 1) return prev; // Keep at least one active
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
      // Conveniently add a second model so comparison is immediate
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

  // Compute primary KPI stats for the scrubber dock (based on first active metric & first provider)
  const primaryMetric: MetricKey =
    activeMetrics[0] ?? getDefaultMetrics(granularity)[0];
  const primaryBundle = forecast?.providers[0] ?? null;

  const { primaryDriftStats, primaryStability } = useMemo(() => {
    if (!primaryBundle || !forecast) {
      return { primaryDriftStats: null, primaryStability: null };
    }
    const scrubbed = selectClosestRun(primaryBundle.runs, activeLeadDays);
    const latest = selectLatestRun(primaryBundle.runs);
    const stats = computeRunDriftStats(
      scrubbed,
      latest,
      forecast.observed,
      primaryMetric
    );
    const volatility = computeRunVolatility(
      primaryBundle.runs,
      forecast.timelineTimes,
      primaryMetric
    );
    const stability = computeStabilityScore(volatility, primaryMetric);
    return { primaryDriftStats: stats, primaryStability: stability };
  }, [activeLeadDays, forecast, primaryBundle, primaryMetric]);

  return (
    <main className="app-shell">
      <LocationBar
        location={forecast?.location ?? location}
        savedLocations={savedLocations}
        granularity={granularity}
        hourlyDayOffset={hourlyDayOffset}
        units={units}
        theme={theme}
        tracked={tracked}
        polling={polling}
        onSelectLocation={(loc) => {
          setLoading(true);
          setLocation(loc);
          setPinnedLeadDays(null);
        }}
        onToggleFavorite={handleToggleFavorite}
        onGranularityChange={(next) => {
          if (next !== granularity) setLoading(true);
          handleGranularityChange(next);
        }}
        onHourlyDayOffsetChange={(offset) => {
          setLoading(true);
          setHourlyDayOffset(offset);
        }}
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

      <SourceSelector
        availableProviders={availableProviders}
        selectedProviders={selectedProviders}
        compareMode={compareMode}
        bundles={forecast?.providers ?? []}
        onToggleCompareMode={(next) => {
          setLoading(true);
          handleToggleCompareMode(next);
        }}
        onSelectProvider={(id) => {
          setLoading(true);
          handleSelectProvider(id);
        }}
      />

      <MetricFilter
        granularity={granularity}
        units={units}
        activeMetrics={activeMetrics}
        bundles={forecast?.providers ?? []}
        twoColumnLayout={twoColumnLayout}
        onToggleMetric={handleToggleMetric}
        onSelectMetrics={setActiveMetrics}
        onToggleLayout={() => setTwoColumnLayout((prev) => !prev)}
      />

      {loading && (
        <div className="loading-bar" role="progressbar" aria-label="Loading forecast runs">
          <div className="loading-bar-inner" />
        </div>
      )}

      {error && (
        <div className="notice-bar" role="alert">
          <strong>Error loading forecast:</strong> {error}
        </div>
      )}

      <TimeScrubberDock
        stops={scrubberStops}
        activeIndex={safeStopIndex}
        isPlaying={isPlaying}
        playSpeed={playSpeed}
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
        onTogglePlay={() => setIsPlaying((prev) => !prev)}
        onCycleSpeed={() =>
          setPlaySpeed((prev) => (prev === 0.5 ? 1 : prev === 1 ? 2 : 0.5))
        }
        onToggleLatest={() => setShowLatestOverlay((prev) => !prev)}
        onToggleActuals={() => setShowActualOverlay((prev) => !prev)}
        onToggleRunFan={() => setShowRunFan((prev) => !prev)}
        onTogglePin={() =>
          setPinnedLeadDays((prev) =>
            prev !== null ? null : activeLeadDays
          )
        }
      />

      {forecast && (
        <section
          className={`charts-grid ${
            twoColumnLayout && activeMetrics.length > 1 ? "two-col" : ""
          }`}
          aria-label="Synchronized weather drift charts"
        >
          {activeMetrics.map((metricKey) => (
            <MetricChartCard
              key={metricKey}
              metricKey={metricKey}
              granularity={forecast.granularity}
              units={units}
              timelineTimes={forecast.timelineTimes}
              nowIso={forecast.nowIso}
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
    </main>
  );
}
