"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronDown } from "lucide-react";
import {
  computeRunDriftStats,
  computeRunVolatility,
  computeStabilityScore,
  selectLatestRun,
  selectRunAsOf,
} from "@/lib/domain/analytics";
import { DEFAULT_LOCATION, makeLocationKey } from "@/lib/domain/locations";
import {
  ALL_METRIC_KEYS,
  getDefaultMetrics,
  groupMetricsForCharts,
} from "@/lib/domain/metrics";
import {
  buildRulerStops,
  buildVisibleTimeline,
  clampDurationAfter,
  clampDurationBefore,
  clampRulerSpan,
  computeFetchDays,
  DEFAULT_RULER_STEP,
  DEFAULT_TIMELINE_WINDOW,
  getRulerSpanHours,
  isValidRulerStep,
  RULER_SPAN_LIMITS,
} from "@/lib/domain/timeline";
import type {
  ForecastResponse,
  Granularity,
  Locale,
  LocationPoint,
  MetricKey,
  ProviderId,
  ProviderMetadata,
  RulerMode,
  RulerStep,
  SnapshotSummary,
  TrackedLocationRecord,
  UnitSystem,
} from "@/lib/domain/types";
import {
  formatRunLabel,
  getDictionary,
  isSupportedLocale,
  resolveInitialLocale,
} from "@/lib/i18n";
import { I18nProvider } from "@/lib/i18n/I18nProvider";
import { LocationBar } from "./LocationBar";
import { MetricChartCard } from "./MetricChartCard";
import { MetricFilter } from "./MetricFilter";
import { SnapshotDrawer } from "./SnapshotDrawer";
import { SourceSelector } from "./SourceSelector";
import { TimelineSettingsPanel } from "./TimelineSettingsPanel";
import { TimeScrubberDock } from "./TimeScrubberDock";

interface WeatherDriftAppProps {
  availableProviders: ProviderMetadata[];
}

const STORAGE_SAVED_KEY = "weather-drift:saved-locations:v1";
const STORAGE_THEME_KEY = "weather-drift:theme:v1";
const STORAGE_UNITS_KEY = "weather-drift:units:v1";
const STORAGE_LOCALE_KEY = "weather-drift:locale:v1";

function isMetricKey(v: string): v is MetricKey {
  return (ALL_METRIC_KEYS as string[]).includes(v);
}

export function WeatherDriftApp({ availableProviders }: WeatherDriftAppProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const validProviderIds = useMemo(
    () => new Set(availableProviders.map((p) => p.providerId)),
    [availableProviders]
  );

  // Language / Locale state (EN + HU, extensible)
  const [locale, setLocaleState] = useState<Locale>(() => {
    const rawLang = searchParams.get("lang");
    return isSupportedLocale(rawLang) ? rawLang : "en";
  });
  const hasUrlLangRef = useRef(Boolean(searchParams.get("lang")));
  const t = useMemo(() => getDictionary(locale), [locale]);

  const handleLocaleChange = useCallback((next: Locale) => {
    setLocaleState(next);
    try {
      localStorage.setItem(STORAGE_LOCALE_KEY, next);
    } catch {
      // Ignore storage errors
    }
  }, []);

  // Initialize core state from URL query params when present
  const [location, setLocation] = useState<LocationPoint>(() => {
    const lat = Number(searchParams.get("lat"));
    const lon = Number(searchParams.get("lon"));
    if (
      Number.isFinite(lat) &&
      Number.isFinite(lon) &&
      searchParams.get("lat")
    ) {
      return {
        id: makeLocationKey(lat, lon),
        name:
          searchParams.get("name") || `${lat.toFixed(2)}, ${lon.toFixed(2)}`,
        country: searchParams.get("country") || undefined,
        latitude: lat,
        longitude: lon,
      };
    }
    return DEFAULT_LOCATION;
  });

  const initialGranularity: Granularity =
    searchParams.get("g") === "hourly" ? "hourly" : "daily";

  const [granularity, setGranularity] =
    useState<Granularity>(initialGranularity);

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
    if (
      initialGranularity === "hourly" &&
      searchParams.get("before") !== null
    ) {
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

  // Independent ruler lookback timespan (days for daily, hours for hourly)
  const [dailyRulerSpan, setDailyRulerSpan] = useState<number>(() => {
    if (initialGranularity === "daily" && searchParams.get("rspan") !== null) {
      return clampRulerSpan(Number(searchParams.get("rspan")), "daily");
    }
    return RULER_SPAN_LIMITS.daily.defaultSpan;
  });

  const [hourlyRulerSpan, setHourlyRulerSpan] = useState<number>(() => {
    if (initialGranularity === "hourly" && searchParams.get("rspan") !== null) {
      return clampRulerSpan(Number(searchParams.get("rspan")), "hourly");
    }
    return RULER_SPAN_LIMITS.hourly.defaultSpan;
  });

  // Independent ruler step resolutions ("1h" | "3h" | "6h" | "12h" | "1d") for both daily & hourly
  const [dailyRulerStep, setDailyRulerStep] = useState<RulerStep>(() => {
    const raw = searchParams.get("rstep");
    if (initialGranularity === "daily" && isValidRulerStep(raw)) return raw;
    return DEFAULT_RULER_STEP.daily;
  });

  const [hourlyRulerStep, setHourlyRulerStep] = useState<RulerStep>(() => {
    const raw = searchParams.get("rstep");
    if (initialGranularity === "hourly" && isValidRulerStep(raw)) return raw;
    return DEFAULT_RULER_STEP.hourly;
  });

  const [rulerMode, setRulerMode] = useState<RulerMode>(() =>
    searchParams.get("ruler") === "asof" ? "as_of_cursor" : "fixed_now"
  );

  const [selectedProviders, setSelectedProviders] = useState<ProviderId[]>(
    () => {
      const raw = searchParams.get("sources");
      if (raw) {
        const parsed = raw
          .split(",")
          .filter((s): s is ProviderId =>
            validProviderIds.has(s as ProviderId)
          );
        if (parsed.length > 0) return parsed;
      }
      return ["open_meteo_best"];
    }
  );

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

  const [locationPanelOpen, setLocationPanelOpen] = useState(false);
  const [timelinePanelOpen, setTimelinePanelOpen] = useState(false);
  const [metricsPanelOpen, setMetricsPanelOpen] = useState(true);
  const [sourcesPanelOpen, setSourcesPanelOpen] = useState(true);

  // Scrubber & overlays state: track semantic leadHours (default 72h = D-3 so drift vs Latest is visible immediately)
  const [selectedLeadHours, setSelectedLeadHours] = useState<number>(() => {
    const rawHours = searchParams.get("leadH");
    if (rawHours !== null && Number.isFinite(Number(rawHours))) {
      return Math.max(0, Number(rawHours));
    }
    const rawDays = searchParams.get("lead");
    if (rawDays !== null && Number.isFinite(Number(rawDays))) {
      return Math.max(0, Math.round(Number(rawDays) * 24));
    }
    return 72;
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
  const [trackedLocations, setTrackedLocations] = useState<
    TrackedLocationRecord[]
  >([]);
  const [recentSnapshots, setRecentSnapshots] = useState<SnapshotSummary[]>([]);
  const [shareCopied, setShareCopied] = useState(false);
  const hasUrlUnitsRef = useRef(Boolean(searchParams.get("units")));
  const bottomSettingsRef = useRef<HTMLDivElement>(null);

  const beforeCursor = granularity === "daily" ? dailyBefore : hourlyBefore;
  const afterCursor = granularity === "daily" ? dailyAfter : hourlyAfter;
  const rulerSpan = granularity === "daily" ? dailyRulerSpan : hourlyRulerSpan;
  const rulerStep = granularity === "daily" ? dailyRulerStep : hourlyRulerStep;
  const rulerSpanHours = useMemo(
    () => getRulerSpanHours(rulerSpan, granularity),
    [granularity, rulerSpan]
  );

  const targetFetchQuery = useMemo(() => {
    const days = computeFetchDays(
      granularity,
      beforeCursor,
      afterCursor,
      Math.ceil(rulerSpanHours / 24)
    );
    return {
      pastDays: days.pastDays,
      forecastDays: days.forecastDays,
      rulerSpanHours,
      rulerStep,
    };
  }, [afterCursor, beforeCursor, granularity, rulerSpanHours, rulerStep]);

  // Debounce range/step upstream fetches slightly while keeping client-side UI instant
  const [debouncedFetchQuery, setDebouncedFetchQuery] =
    useState(targetFetchQuery);
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedFetchQuery((prev) =>
        prev.pastDays === targetFetchQuery.pastDays &&
        prev.forecastDays === targetFetchQuery.forecastDays &&
        prev.rulerSpanHours === targetFetchQuery.rulerSpanHours &&
        prev.rulerStep === targetFetchQuery.rulerStep
          ? prev
          : targetFetchQuery
      );
    }, 200);
    return () => clearTimeout(timer);
  }, [targetFetchQuery]);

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
        if (!hasUrlLangRef.current) {
          const savedLang = localStorage.getItem(STORAGE_LOCALE_KEY);
          const resolved = resolveInitialLocale({
            storedLang: savedLang,
            navigatorLang: navigator.language,
          });
          setLocaleState(resolved);
        }
      } catch {
        // Ignore storage errors
      }
    });
    return () => window.cancelAnimationFrame(raf);
  }, []);

  // Apply theme & lang attributes to document root
  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    try {
      localStorage.setItem(STORAGE_THEME_KEY, theme);
    } catch {
      // Ignore
    }
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.title = t.app.title;
  }, [locale, t.app.title]);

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
      pastDays: String(debouncedFetchQuery.pastDays),
      forecastDays: String(debouncedFetchQuery.forecastDays),
      rulerSpanHours: String(debouncedFetchQuery.rulerSpanHours),
      rulerStep: debouncedFetchQuery.rulerStep,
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
    debouncedFetchQuery.forecastDays,
    debouncedFetchQuery.pastDays,
    debouncedFetchQuery.rulerSpanHours,
    debouncedFetchQuery.rulerStep,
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

  // Generate ruler stops directly from the user's configured timespan & step resolution
  const scrubberStops = useMemo(
    () =>
      buildRulerStops({
        spanHours: rulerSpanHours,
        step: rulerStep,
        referenceNowIso: forecast?.generatedAt,
      }),
    [forecast?.generatedAt, rulerSpanHours, rulerStep]
  );

  // Derive active scrubber index purely from semantic selectedLeadHours
  const safeStopIndex = useMemo(() => {
    if (scrubberStops.length === 0) return 0;
    let bestIdx = scrubberStops.length - 1;
    let bestDiff = Infinity;
    scrubberStops.forEach((stop, idx) => {
      const diff = Math.abs(stop.leadHours - selectedLeadHours);
      if (diff < bestDiff) {
        bestDiff = diff;
        bestIdx = idx;
      }
    });
    return bestIdx;
  }, [scrubberStops, selectedLeadHours]);

  const activeLeadHours = scrubberStops[safeStopIndex]?.leadHours ?? 0;
  const activeLeadDays = scrubberStops[safeStopIndex]?.leadDays ?? 0;

  const setStopByIndex = useCallback(
    (idx: number) => {
      const clamped = Math.max(0, Math.min(scrubberStops.length - 1, idx));
      const target = scrubberStops[clamped];
      if (target) {
        setSelectedLeadHours(target.leadHours);
      }
    },
    [scrubberStops]
  );

  // Build canonical visible timeline window for active granularity, before/after cursor, and ruler mode
  const visibleTimeline = useMemo(() => {
    if (!forecast) return null;
    return buildVisibleTimeline({
      nowIso: forecast.nowIso,
      nowLocalHourIso: forecast.nowLocalHourIso,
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
    params.set("rspan", String(rulerSpan));
    params.set("rstep", rulerStep);
    params.set("ruler", rulerMode === "as_of_cursor" ? "asof" : "fixed");
    params.set("group", combineSameMeasurement ? "1" : "0");
    params.set("sources", selectedProviders.join(","));
    params.set("metrics", activeMetrics.join(","));
    params.set("units", units);
    params.set("lang", locale);
    if (scrubberStops.length > 0) {
      params.set("leadH", String(activeLeadHours));
    }
    router.replace(`/?${params.toString()}`, { scroll: false });
  }, [
    activeLeadHours,
    activeMetrics,
    afterCursor,
    beforeCursor,
    combineSameMeasurement,
    granularity,
    locale,
    location,
    router,
    rulerMode,
    rulerSpan,
    rulerStep,
    scrubberStops.length,
    selectedProviders,
    units,
  ]);

  // Playback timer
  useEffect(() => {
    if (!isPlaying || scrubberStops.length <= 1) return;
    const baseDelay =
      scrubberStops.length > 40 ? 180 : scrubberStops.length > 16 ? 320 : 650;
    const delayMs =
      playSpeed === 2
        ? Math.max(90, Math.round(baseDelay / 2))
        : playSpeed === 1
          ? baseDelay
          : baseDelay * 2;
    const timer = setInterval(() => {
      const nextIdx = (safeStopIndex + 1) % scrubberStops.length;
      const nextStop = scrubberStops[nextIdx];
      if (nextStop) {
        setSelectedLeadHours(nextStop.leadHours);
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

  const handleRulerSpanChange = (value: number) => {
    const clamped = clampRulerSpan(value, granularity);
    if (granularity === "daily") {
      setDailyRulerSpan(clamped);
    } else {
      setHourlyRulerSpan(clamped);
    }
  };

  const handleRulerStepChange = (step: RulerStep) => {
    if (granularity === "daily") {
      setDailyRulerStep(step);
    } else {
      setHourlyRulerStep(step);
    }
  };

  const handleResetTimelineDefaults = () => {
    const defaults = DEFAULT_TIMELINE_WINDOW[granularity];
    if (granularity === "daily") {
      setDailyBefore(defaults.before);
      setDailyAfter(defaults.after);
      setDailyRulerSpan(RULER_SPAN_LIMITS.daily.defaultSpan);
      setDailyRulerStep(DEFAULT_RULER_STEP.daily);
    } else {
      setHourlyBefore(defaults.before);
      setHourlyAfter(defaults.after);
      setHourlyRulerSpan(RULER_SPAN_LIMITS.hourly.defaultSpan);
      setHourlyRulerStep(DEFAULT_RULER_STEP.hourly);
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

  // Compute primary KPI stats & active source run for the scrubber dock
  const primaryMetric: MetricKey =
    activeMetrics[0] ?? getDefaultMetrics(granularity)[0];
  const primaryBundle = forecast?.providers[0] ?? null;

  const { primaryDriftStats, primaryStability, activeSourceRunLabel } =
    useMemo(() => {
      if (!primaryBundle || !forecast || !visibleTimeline) {
        return {
          primaryDriftStats: null,
          primaryStability: null,
          activeSourceRunLabel: null,
        };
      }
      const scrubbed = selectRunAsOf(primaryBundle.runs, activeLeadDays);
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
      return {
        primaryDriftStats: stats,
        primaryStability: stability,
        activeSourceRunLabel: scrubbed ? formatRunLabel(scrubbed, locale) : null,
      };
    }, [
      activeLeadDays,
      forecast,
      locale,
      primaryBundle,
      primaryMetric,
      visibleTimeline,
    ]);

  return (
    <I18nProvider locale={locale} setLocale={handleLocaleChange}>
      <main className="app-shell">
        <LocationBar
          location={forecast?.location ?? location}
          savedLocations={savedLocations}
          granularity={granularity}
          beforeCursor={beforeCursor}
          afterCursor={afterCursor}
          rulerSpan={rulerSpan}
          rulerStep={rulerStep}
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

        <TimelineSettingsPanel
          open={timelinePanelOpen}
          granularity={granularity}
          beforeCursor={beforeCursor}
          afterCursor={afterCursor}
          rulerSpan={rulerSpan}
          rulerStep={rulerStep}
          rulerMode={rulerMode}
          onGranularityChange={handleGranularityChange}
          onBeforeCursorChange={handleBeforeCursorChange}
          onAfterCursorChange={handleAfterCursorChange}
          onRulerSpanChange={handleRulerSpanChange}
          onRulerStepChange={handleRulerStepChange}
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
            aria-label={t.app.loadingAria}
          >
            <div className="loading-bar-inner" />
          </div>
        )}

        {error && (
          <div className="notice-bar" role="alert">
            <strong>{t.app.errorPrefix}</strong> {error}
          </div>
        )}

        <TimeScrubberDock
          stops={scrubberStops}
          activeIndex={safeStopIndex}
          activeRunLabel={activeSourceRunLabel}
          isPlaying={isPlaying}
          playSpeed={playSpeed}
          rulerMode={rulerMode}
          rulerStep={rulerStep}
          cursorIso={visibleTimeline?.cursorIso ?? forecast?.nowIso ?? ""}
          cursorHourIso={
            visibleTimeline?.cursorHourIso ?? forecast?.nowLocalHourIso ?? ""
          }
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
          onRulerStepChange={handleRulerStepChange}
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

        {forecast && visibleTimeline && (
          <section
            className={`charts-grid ${
              twoColumnLayout && chartGroups.length > 1 ? "two-col" : ""
            }`}
            aria-label={t.chart.sectionAria}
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

        <div className="settings-divider" ref={bottomSettingsRef}>
          <span className="panel-label">
            <ChevronDown size={13} />
            {t.app.settingsDivider}
          </span>
          <span className="search-option-sub mono">
            {t.app.chartsCount(
              chartGroups.length,
              activeMetrics.length,
              selectedProviders.length
            )}
          </span>
        </div>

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
    </I18nProvider>
  );
}
