"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  Bug,
  Calendar,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Code2,
  Copy,
  Globe,
  Layers,
  MapPin,
  Moon,
  Radio,
  RefreshCw,
  Search,
  Sun,
} from "lucide-react";
import type { LiveInspectorResponse } from "@/app/api/live/route";
import {
  DEFAULT_LOCATION,
  formatLocationSubtitle,
  makeLocationKey,
  PRESET_LOCATIONS,
} from "@/lib/domain/locations";
import { formatMetricValue } from "@/lib/domain/metrics";
import type {
  Granularity,
  Locale,
  LocationPoint,
  MetricKey,
  ProviderId,
  ProviderMetadata,
  UnitSystem,
} from "@/lib/domain/types";
import {
  getDictionary,
  isSupportedLocale,
  resolveInitialLocale,
  SUPPORTED_LOCALES,
} from "@/lib/i18n";

interface LiveForecastInspectorProps {
  availableProviders: ProviderMetadata[];
}

const STORAGE_THEME_KEY = "weather-drift:theme:v1";
const STORAGE_UNITS_KEY = "weather-drift:units:v1";
const STORAGE_LOCALE_KEY = "weather-drift:locale:v1";
const STORAGE_SAVED_KEY = "weather-drift:saved-locations:v1";

const HERO_METRICS_HOURLY: MetricKey[] = [
  "temperature_2m",
  "apparent_temperature",
  "precipitation",
  "precipitation_probability",
  "wind_speed_10m",
  "wind_gusts_10m",
  "relative_humidity_2m",
  "cloud_cover",
  "surface_pressure",
  "uv_index",
  "visibility",
  "shortwave_radiation",
];

const HERO_METRICS_DAILY: MetricKey[] = [
  "temperature_2m_max",
  "temperature_2m_min",
  "temperature_2m",
  "apparent_temperature",
  "precipitation",
  "precipitation_probability",
  "wind_speed_10m",
  "wind_gusts_10m",
  "relative_humidity_2m",
  "cloud_cover",
  "surface_pressure",
  "uv_index",
];

function formatRowTime(
  timeIso: string,
  granularity: Granularity,
  bcp47: string
): string {
  const dt = new Date(`${timeIso.slice(0, 10)}T12:00:00Z`);
  const dayStr = Number.isNaN(dt.getTime())
    ? timeIso.slice(0, 10)
    : dt.toLocaleDateString(bcp47, {
        weekday: "short",
        month: "short",
        day: "numeric",
        timeZone: "UTC",
      });
  if (granularity === "daily") return dayStr;
  return `${dayStr} · ${timeIso.slice(11, 16)}`;
}

export function LiveForecastInspector({
  availableProviders,
}: LiveForecastInspectorProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const validProviderIds = useMemo(
    () => new Set(availableProviders.map((p) => p.providerId)),
    [availableProviders]
  );

  const [locale, setLocaleState] = useState<Locale>(() => {
    const rawLang = searchParams.get("lang");
    return isSupportedLocale(rawLang) ? rawLang : "en";
  });
  const hasUrlLangRef = useRef(Boolean(searchParams.get("lang")));
  const hasUrlUnitsRef = useRef(Boolean(searchParams.get("units")));
  const t = useMemo(() => getDictionary(locale), [locale]);

  const handleLocaleChange = useCallback((next: Locale) => {
    setLocaleState(next);
    try {
      localStorage.setItem(STORAGE_LOCALE_KEY, next);
    } catch {
      // Ignore storage errors
    }
  }, []);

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
        timezone: searchParams.get("tz") || undefined,
        latitude: lat,
        longitude: lon,
      };
    }
    return DEFAULT_LOCATION;
  });

  const [selectedSource, setSelectedSource] = useState<ProviderId>(() => {
    const raw = searchParams.get("source") as ProviderId | null;
    if (raw && validProviderIds.has(raw)) return raw;
    return "open_meteo_best";
  });

  const [granularity, setGranularity] = useState<Granularity>(() =>
    searchParams.get("g") === "daily" ? "daily" : "hourly"
  );

  const [units, setUnits] = useState<UnitSystem>(() =>
    searchParams.get("units") === "imperial" ? "imperial" : "metric"
  );

  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [savedLocations, setSavedLocations] = useState<LocationPoint[]>([]);

  // Location search dropdown state
  const [locationOpen, setLocationOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<LocationPoint[]>(PRESET_LOCATIONS);
  const [searching, setSearching] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);

  // Data & debug UI state
  const [data, setData] = useState<LiveInspectorResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [showAllRows, setShowAllRows] = useState(false);
  const [debugOpen, setDebugOpen] = useState(true);
  const [rawJsonOpen, setRawJsonOpen] = useState(false);
  const [jsonCopied, setJsonCopied] = useState(false);

  // Hydrate saved theme/units/locale/favorites from localStorage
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
          setLocaleState(
            resolveInitialLocale({
              storedLang: savedLang,
              navigatorLang: navigator.language,
            })
          );
        }
      } catch {
        // Ignore storage errors
      }
    });
    return () => window.cancelAnimationFrame(raf);
  }, []);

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
    document.title = `${t.livePage.title} — ${t.app.title}`;
  }, [locale, t.app.title, t.livePage.title]);

  useEffect(() => {
    const onDocClick = (event: MouseEvent) => {
      if (
        searchRef.current &&
        !searchRef.current.contains(event.target as Node)
      ) {
        setLocationOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(
          `/api/geocode?q=${encodeURIComponent(trimmed)}`,
          { signal: controller.signal }
        );
        if (res.ok) {
          const body = (await res.json()) as { results?: LocationPoint[] };
          setResults(body.results ?? []);
        }
      } catch {
        // Ignore aborted searches
      } finally {
        setSearching(false);
      }
    }, 220);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  // Fetch single-source live output from /api/live
  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    const params = new URLSearchParams({
      lat: location.latitude.toFixed(4),
      lon: location.longitude.toFixed(4),
      name: location.name,
      source: selectedSource,
      granularity,
    });
    if (location.country) params.set("country", location.country);
    if (location.timezone) params.set("tz", location.timezone);

    const run = async () => {
      try {
        const res = await fetch(`/api/live?${params.toString()}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!res.ok) {
          const errBody = (await res.json().catch(() => ({}))) as {
            error?: string;
          };
          throw new Error(errBody.error ?? `HTTP ${res.status}`);
        }
        const payload = (await res.json()) as LiveInspectorResponse;
        if (!active) return;
        setData(payload);
        setError(null);
      } catch (err) {
        if (!active || controller.signal.aborted) return;
        setError(
          err instanceof Error ? err.message : "Failed to query live source"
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
  }, [granularity, location, reloadNonce, selectedSource]);

  // Keep /live URL query params synced for easy bookmarking/sharing
  useEffect(() => {
    const params = new URLSearchParams();
    params.set("lat", location.latitude.toFixed(4));
    params.set("lon", location.longitude.toFixed(4));
    params.set("name", location.name);
    if (location.country) params.set("country", location.country);
    params.set("source", selectedSource);
    params.set("g", granularity);
    params.set("units", units);
    params.set("lang", locale);
    router.replace(`/live?${params.toString()}`, { scroll: false });
  }, [granularity, locale, location, router, selectedSource, units]);

  const handleUnitsChange = (next: UnitSystem) => {
    setUnits(next);
    try {
      localStorage.setItem(STORAGE_UNITS_KEY, next);
    } catch {
      // Ignore
    }
  };

  const handleCopyJson = async () => {
    if (!data || typeof window === "undefined") return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(data, null, 2));
      setJsonCopied(true);
      setTimeout(() => setJsonCopied(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  const displayedResults =
    query.trim().length < 2 ? PRESET_LOCATIONS : results;

  const activeProviderMeta = availableProviders.find(
    (p) => p.providerId === selectedSource
  );

  const heroMetricKeys =
    granularity === "daily" ? HERO_METRICS_DAILY : HERO_METRICS_HOURLY;

  const visiblePoints = useMemo(() => {
    if (!data) return [];
    if (granularity === "daily" || showAllRows) return data.points;
    return data.points.slice(0, 24);
  }, [data, granularity, showAllRows]);

  const rawJsonText = useMemo(
    () => (rawJsonOpen && data ? JSON.stringify(data, null, 2) : ""),
    [data, rawJsonOpen]
  );

  const backHref = `/?lat=${location.latitude.toFixed(4)}&lon=${location.longitude.toFixed(4)}&name=${encodeURIComponent(location.name)}&units=${units}&lang=${locale}`;

  return (
    <main className="app-shell">
      {/* Compact Top Bar */}
      <header className="top-header compact-header">
        <div className="header-row">
          <div className="brand-group">
            <Link
              href={backHref}
              id="back-to-drift-tracker"
              className="btn btn-sm"
            >
              <ArrowLeft size={13} />
              {t.livePage.backToTracker}
            </Link>

            <div className="brand-mark" aria-hidden="true">
              <Radio size={16} />
            </div>
            <div>
              <h1 className="brand-title">{t.livePage.title}</h1>
            </div>
          </div>

          <div className="header-actions">
            <div
              className="segmented"
              role="group"
              aria-label={t.timeline.timebaseAria}
            >
              <button
                id="live-granularity-hourly"
                type="button"
                className={`segmented-btn ${granularity === "hourly" ? "active" : ""}`}
                onClick={() => {
                  if (granularity !== "hourly") {
                    setLoading(true);
                    setShowAllRows(false);
                    setGranularity("hourly");
                  }
                }}
              >
                <Clock size={13} />
                {t.timeline.hours}
              </button>
              <button
                id="live-granularity-daily"
                type="button"
                className={`segmented-btn ${granularity === "daily" ? "active" : ""}`}
                onClick={() => {
                  if (granularity !== "daily") {
                    setLoading(true);
                    setShowAllRows(false);
                    setGranularity("daily");
                  }
                }}
              >
                <Calendar size={13} />
                {t.timeline.days}
              </button>
            </div>

            <div
              className="segmented"
              role="group"
              aria-label={t.header.languageAria}
            >
              <Globe
                size={12}
                style={{
                  margin: "0 4px 0 6px",
                  color: "var(--text-muted)",
                  alignSelf: "center",
                }}
                aria-hidden="true"
              />
              {SUPPORTED_LOCALES.map((opt) => (
                <button
                  key={opt.code}
                  id={`live-lang-${opt.code}`}
                  type="button"
                  className={`segmented-btn mono ${locale === opt.code ? "active" : ""}`}
                  onClick={() => handleLocaleChange(opt.code)}
                  title={opt.nativeName}
                >
                  {opt.shortLabel}
                </button>
              ))}
            </div>

            <div
              className="segmented"
              role="group"
              aria-label={t.header.unitsAria}
            >
              <button
                id="live-units-metric"
                type="button"
                className={`segmented-btn ${units === "metric" ? "active" : ""}`}
                onClick={() => handleUnitsChange("metric")}
              >
                °C
              </button>
              <button
                id="live-units-imperial"
                type="button"
                className={`segmented-btn ${units === "imperial" ? "active" : ""}`}
                onClick={() => handleUnitsChange("imperial")}
              >
                °F
              </button>
            </div>

            <button
              id="live-refresh-btn"
              type="button"
              className="btn btn-sm btn-primary"
              disabled={loading}
              onClick={() => {
                setLoading(true);
                setReloadNonce((n) => n + 1);
              }}
            >
              <RefreshCw size={13} className={loading ? "spin" : ""} />
              {loading ? t.livePage.refreshing : t.livePage.refresh}
            </button>

            <button
              id="live-toggle-theme"
              type="button"
              className="btn btn-sm btn-icon"
              onClick={() =>
                setTheme((prev) => (prev === "dark" ? "light" : "dark"))
              }
              aria-label={t.header.themeAria}
            >
              {theme === "dark" ? <Sun size={14} /> : <Moon size={14} />}
            </button>
          </div>
        </div>

        {/* Location & Independent Source Selector Row */}
        <div className="location-row">
          <div className="location-search-wrap" ref={searchRef}>
            <div className="search-input-box">
              <Search size={15} color="var(--text-muted)" />
              <input
                id="live-location-search"
                type="text"
                className="search-input"
                placeholder={t.header.searchPlaceholder}
                value={query}
                onFocus={() => setLocationOpen(true)}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setLocationOpen(true);
                }}
              />
            </div>

            {locationOpen && (
              <div className="search-dropdown" role="listbox">
                {searching && (
                  <div className="search-option">
                    <span className="search-option-sub">
                      {t.header.searchingLocations}
                    </span>
                  </div>
                )}
                {!searching && displayedResults.length === 0 && (
                  <div className="search-option">
                    <span className="search-option-sub">
                      {t.header.noCitiesFound}
                    </span>
                  </div>
                )}
                {displayedResults.map((item) => (
                  <button
                    key={`${item.id}-${item.name}`}
                    type="button"
                    className="search-option"
                    onClick={() => {
                      setLoading(true);
                      setLocation(item);
                      setQuery("");
                      setLocationOpen(false);
                    }}
                  >
                    <span>
                      <strong>{item.name}</strong>{" "}
                      <span className="search-option-sub">
                        {formatLocationSubtitle(item)}
                      </span>
                    </span>
                    <span className="mono search-option-sub">
                      {item.latitude.toFixed(2)}, {item.longitude.toFixed(2)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="location-meta">
            <div className="active-location-pill" id="live-active-location">
              <MapPin size={14} color="var(--accent-primary)" />
              <span>{location.name}</span>
              <span className="search-option-sub">
                {formatLocationSubtitle(location)}
              </span>
            </div>

            {savedLocations.slice(0, 4).map((fav) => (
              <button
                key={fav.id}
                type="button"
                className={`btn btn-sm ${fav.id === location.id ? "btn-active" : ""}`}
                onClick={() => {
                  setLoading(true);
                  setLocation(fav);
                }}
              >
                {fav.name}
              </button>
            ))}
          </div>
        </div>
      </header>

      {/* Independent Single-Source Picker */}
      <section
        className="control-panel"
        id="live-source-selector"
        aria-label={t.livePage.sourceSelectorLabel}
      >
        <div className="panel-header">
          <span className="panel-label">
            <Layers size={14} />
            {t.livePage.sourceSelectorLabel}
          </span>
          {activeProviderMeta && (
            <span className="search-option-sub">
              {t.sourcesPanel.descriptions[activeProviderMeta.providerId] ??
                activeProviderMeta.description}
            </span>
          )}
        </div>

        <div className="chip-row">
          {availableProviders.map((provider) => {
            const isSelected = provider.providerId === selectedSource;
            return (
              <button
                key={provider.providerId}
                id={`live-source-${provider.providerId}`}
                type="button"
                className={`source-chip ${isSelected ? "selected" : ""}`}
                onClick={() => {
                  if (provider.providerId !== selectedSource) {
                    setLoading(true);
                    setSelectedSource(provider.providerId);
                  }
                }}
                aria-pressed={isSelected}
              >
                <span
                  className="color-dot"
                  style={{
                    backgroundColor: provider.color,
                    opacity: isSelected ? 1 : 0.45,
                  }}
                />
                <span>{provider.shortName}</span>
                <span className="source-tag mono">{provider.providerId}</span>
              </button>
            );
          })}
        </div>

        {data?.provider.warning && (
          <div className="notice-bar" role="status">
            <AlertCircle size={15} style={{ flexShrink: 0, marginTop: 1 }} />
            <div>
              <strong>{data.provider.shortName}:</strong> {data.provider.warning}
            </div>
          </div>
        )}
      </section>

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

      {/* Current Live Values Summary Cards */}
      {data && (
        <section
          className="control-panel"
          id="live-current-conditions"
          aria-label={t.livePage.currentConditions}
        >
          <div className="panel-header">
            <span className="panel-label">
              <Radio size={14} />
              {t.livePage.currentConditions} — {data.provider.name}
            </span>
            {data.currentPoint && (
              <span className="panel-summary-pill mono">
                {t.livePage.asOfPoint}{" "}
                <strong>
                  {formatRowTime(data.currentPoint.time, granularity, t.bcp47)}
                </strong>
              </span>
            )}
          </div>

          {!data.currentPoint ? (
            <div className="empty-state">{t.livePage.noPoints}</div>
          ) : (
            <div className="live-hero-grid">
              {heroMetricKeys.map((key) => {
                const rawVal = data.currentPoint?.values[key];
                const hasVal =
                  typeof rawVal === "number" && !Number.isNaN(rawVal);
                return (
                  <div
                    key={key}
                    className={`live-metric-tile ${hasVal ? "" : "muted"}`}
                    id={`live-card-${key}`}
                  >
                    <span className="live-metric-label">
                      {t.metrics[key].shortLabel}
                    </span>
                    <span className="live-metric-value mono">
                      {formatMetricValue(key, rawVal, units)}
                    </span>
                    <span className="live-metric-key mono">{key}</span>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Simple Live Forecast Table */}
      {data && (
        <section
          className="control-panel"
          id="live-forecast-table-section"
          aria-label={t.livePage.forecastTableTitle}
        >
          <div className="panel-header">
            <span className="panel-label">
              {granularity === "daily" ? (
                <Calendar size={14} />
              ) : (
                <Clock size={14} />
              )}
              {t.livePage.forecastTableTitle} ({data.points.length})
            </span>

            {granularity === "hourly" && data.points.length > 24 && (
              <button
                id="live-toggle-all-rows"
                type="button"
                className="btn btn-sm"
                onClick={() => setShowAllRows((prev) => !prev)}
              >
                {showAllRows
                  ? t.livePage.showCompactRows
                  : t.livePage.showAllRows(data.points.length)}
              </button>
            )}
          </div>

          {visiblePoints.length === 0 ? (
            <div className="empty-state">{t.livePage.noPoints}</div>
          ) : (
            <div className="snapshot-table-wrap">
              <table className="snapshot-table" id="live-forecast-table">
                <thead>
                  <tr>
                    <th>{t.livePage.colTime}</th>
                    <th>
                      {granularity === "daily"
                        ? t.livePage.colTempRange
                        : t.livePage.colTemp}
                    </th>
                    <th>{t.livePage.colFeelsLike}</th>
                    <th>{t.livePage.colPrecip}</th>
                    <th>{t.livePage.colWind}</th>
                    <th>{t.livePage.colHumidity}</th>
                    <th>{t.livePage.colClouds}</th>
                    <th>{t.livePage.colPressure}</th>
                  </tr>
                </thead>
                <tbody>
                  {visiblePoints.map((pt) => {
                    const isNow =
                      data.currentPoint && pt.time === data.currentPoint.time;
                    const v = pt.values;
                    return (
                      <tr
                        key={pt.time}
                        className={isNow ? "live-row-now" : undefined}
                      >
                        <td className="mono">
                          {formatRowTime(pt.time, granularity, t.bcp47)}
                          {isNow && (
                            <span className="live-now-badge">
                              {t.livePage.nowTag}
                            </span>
                          )}
                        </td>
                        <td className="mono">
                          {granularity === "daily" ? (
                            <>
                              {formatMetricValue(
                                "temperature_2m_min",
                                v.temperature_2m_min,
                                units,
                                false
                              )}{" "}
                              /{" "}
                              <strong>
                                {formatMetricValue(
                                  "temperature_2m",
                                  v.temperature_2m,
                                  units,
                                  false
                                )}
                              </strong>{" "}
                              /{" "}
                              {formatMetricValue(
                                "temperature_2m_max",
                                v.temperature_2m_max,
                                units
                              )}
                            </>
                          ) : (
                            <strong>
                              {formatMetricValue(
                                "temperature_2m",
                                v.temperature_2m,
                                units
                              )}
                            </strong>
                          )}
                        </td>
                        <td className="mono">
                          {formatMetricValue(
                            "apparent_temperature",
                            v.apparent_temperature,
                            units
                          )}
                        </td>
                        <td className="mono">
                          {formatMetricValue(
                            "precipitation",
                            v.precipitation,
                            units
                          )}
                          {typeof v.precipitation_probability === "number" && (
                            <span className="search-option-sub">
                              {" "}
                              (
                              {formatMetricValue(
                                "precipitation_probability",
                                v.precipitation_probability,
                                units
                              )}
                              )
                            </span>
                          )}
                        </td>
                        <td className="mono">
                          {formatMetricValue(
                            "wind_speed_10m",
                            v.wind_speed_10m,
                            units
                          )}
                          {typeof v.wind_gusts_10m === "number" && (
                            <span className="search-option-sub">
                              {" "}
                              /{" "}
                              {formatMetricValue(
                                "wind_gusts_10m",
                                v.wind_gusts_10m,
                                units
                              )}
                            </span>
                          )}
                        </td>
                        <td className="mono">
                          {formatMetricValue(
                            "relative_humidity_2m",
                            v.relative_humidity_2m,
                            units
                          )}
                        </td>
                        <td className="mono">
                          {formatMetricValue("cloud_cover", v.cloud_cover, units)}
                        </td>
                        <td className="mono">
                          {formatMetricValue(
                            "surface_pressure",
                            v.surface_pressure,
                            units
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Collapsible Engine Debug Inspector */}
      {data && (
        <section
          className="control-panel"
          id="live-engine-debugger"
          aria-label={t.livePage.debugSectionTitle}
        >
          <div className="panel-header">
            <button
              id="toggle-live-debug-section"
              type="button"
              className="panel-collapse-trigger"
              onClick={() => setDebugOpen((prev) => !prev)}
              aria-expanded={debugOpen}
            >
              <span className="panel-label">
                <Bug size={14} />
                {t.livePage.debugSectionTitle}
              </span>
              <span
                className={`status-pill mono status-${data.provider.status}`}
              >
                {data.provider.status.toUpperCase()}
              </span>
              <span className="panel-summary-pill mono">
                {data.latencyMs} ms · {data.provider.totalRunsInBundle} runs ·{" "}
                {data.points.length} pts
              </span>
              {debugOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
            </button>
          </div>

          {debugOpen && (
            <>
              <p className="chart-desc" style={{ margin: 0 }}>
                {t.livePage.debugSubtitle}
              </p>

              {/* Diagnostics metadata grid */}
              <div className="debug-meta-grid">
                <div className="debug-meta-item">
                  <span className="debug-meta-label">
                    {t.livePage.statusLabel}
                  </span>
                  <strong className="mono">
                    {data.provider.status.toUpperCase()}
                  </strong>
                </div>
                <div className="debug-meta-item">
                  <span className="debug-meta-label">
                    {t.livePage.latencyLabel}
                  </span>
                  <strong className="mono">{data.latencyMs} ms</strong>
                </div>
                <div className="debug-meta-item">
                  <span className="debug-meta-label">
                    {t.livePage.runIdLabel}
                  </span>
                  <strong className="mono">
                    {data.latestRun?.runId ?? "—"}
                  </strong>
                </div>
                <div className="debug-meta-item">
                  <span className="debug-meta-label">
                    {t.livePage.issuedAtLabel}
                  </span>
                  <strong className="mono">
                    {data.latestRun?.issuedAt
                      ? data.latestRun.issuedAt.slice(0, 19).replace("T", " ")
                      : "—"}
                  </strong>
                </div>
                <div className="debug-meta-item">
                  <span className="debug-meta-label">
                    {t.livePage.sourceKindLabel}
                  </span>
                  <strong className="mono">
                    {data.latestRun?.sourceKind ?? "—"}
                  </strong>
                </div>
                <div className="debug-meta-item">
                  <span className="debug-meta-label">
                    {t.livePage.runsInBundleLabel}
                  </span>
                  <strong className="mono">
                    {data.provider.totalRunsInBundle}
                  </strong>
                </div>
                <div className="debug-meta-item">
                  <span className="debug-meta-label">
                    {t.livePage.pointsReturnedLabel}
                  </span>
                  <strong className="mono">{data.points.length}</strong>
                </div>
                <div className="debug-meta-item">
                  <span className="debug-meta-label">
                    {t.livePage.snapshotsLabel}
                  </span>
                  <strong className="mono">
                    {data.provider.snapshotCount}
                  </strong>
                </div>
              </div>

              {/* Metric coverage matrix */}
              <div>
                <div className="metric-group-title" style={{ marginBottom: 6 }}>
                  {t.livePage.coverageTitle}
                </div>
                <div className="snapshot-table-wrap">
                  <table className="snapshot-table" id="live-coverage-table">
                    <thead>
                      <tr>
                        <th>{t.livePage.colMetric}</th>
                        <th>{t.livePage.colDeclared}</th>
                        <th>{t.livePage.colPopulated}</th>
                        <th>{t.livePage.colCurrent}</th>
                        <th>{t.livePage.colMinMax}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.metricCoverage.map((row) => {
                        const declaredButEmpty =
                          row.declared && row.nonNullCount === 0;
                        return (
                          <tr
                            key={row.key}
                            className={
                              declaredButEmpty ? "coverage-warn-row" : undefined
                            }
                          >
                            <td>
                              <strong>{t.metrics[row.key].label}</strong>{" "}
                              <span className="code-inline">{row.key}</span>
                            </td>
                            <td className="mono">
                              {row.declared ? t.livePage.yes : t.livePage.no}
                            </td>
                            <td className="mono">
                              {row.nonNullCount} / {row.totalPoints}
                              {declaredButEmpty && (
                                <span className="coverage-warn-tag">
                                  {t.livePage.missingWarning}
                                </span>
                              )}
                            </td>
                            <td className="mono">
                              {formatMetricValue(
                                row.key,
                                row.currentValue,
                                units
                              )}
                            </td>
                            <td className="mono">
                              {row.minValue !== null && row.maxValue !== null
                                ? `${formatMetricValue(row.key, row.minValue, units, false)} / ${formatMetricValue(row.key, row.maxValue, units)}`
                                : "—"}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Collapsible Raw JSON Inspector */}
              <div className="raw-json-box">
                <div className="panel-header">
                  <button
                    id="toggle-raw-json"
                    type="button"
                    className="panel-collapse-trigger"
                    onClick={() => setRawJsonOpen((prev) => !prev)}
                    aria-expanded={rawJsonOpen}
                  >
                    <span className="panel-label">
                      <Code2 size={14} />
                      {t.livePage.rawJsonTitle}
                    </span>
                    {rawJsonOpen ? (
                      <ChevronUp size={14} />
                    ) : (
                      <ChevronDown size={14} />
                    )}
                  </button>

                  <button
                    id="copy-raw-json-btn"
                    type="button"
                    className="btn btn-sm"
                    onClick={() => void handleCopyJson()}
                  >
                    {jsonCopied ? <Check size={13} /> : <Copy size={13} />}
                    {jsonCopied ? t.livePage.copiedJson : t.livePage.copyJson}
                  </button>
                </div>

                {rawJsonOpen && (
                  <pre className="raw-json-pre mono" id="live-raw-json-pre">
                    {rawJsonText}
                  </pre>
                )}
              </div>
            </>
          )}
        </section>
      )}
    </main>
  );
}
