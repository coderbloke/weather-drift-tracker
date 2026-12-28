"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Calendar,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Compass,
  Database,
  Globe,
  Link2,
  MapPin,
  Moon,
  Radio,
  RefreshCw,
  Search,
  Star,
  Sun,
} from "lucide-react";
import {
  formatLocationSubtitle,
  PRESET_LOCATIONS,
} from "@/lib/domain/locations";
import { formatTimelineSummary } from "@/lib/domain/timeline";
import type {
  Granularity,
  LocationPoint,
  RulerStep,
  UnitSystem,
} from "@/lib/domain/types";
import { SUPPORTED_LOCALES } from "@/lib/i18n";
import { useI18n } from "@/lib/i18n/I18nProvider";

interface LocationBarProps {
  location: LocationPoint;
  savedLocations: LocationPoint[];
  granularity: Granularity;
  beforeCursor: number;
  afterCursor: number;
  rulerSpan: number;
  rulerStep: RulerStep;
  units: UnitSystem;
  theme: "light" | "dark";
  tracked: boolean;
  polling: boolean;
  locationOpen: boolean;
  timelineOpen: boolean;
  onToggleLocationOpen: () => void;
  onToggleTimelineOpen: () => void;
  onSelectLocation: (loc: LocationPoint) => void;
  onToggleFavorite: (loc: LocationPoint) => void;
  onUnitsChange: (u: UnitSystem) => void;
  onToggleTheme: () => void;
  onToggleTrack: () => void;
  onPollNow: () => void;
  onOpenSnapshots: () => void;
  onCopyShareLink: () => void;
  shareCopied: boolean;
}

export function LocationBar({
  location,
  savedLocations,
  granularity,
  beforeCursor,
  afterCursor,
  rulerSpan,
  rulerStep,
  units,
  theme,
  tracked,
  polling,
  locationOpen,
  timelineOpen,
  onToggleLocationOpen,
  onToggleTimelineOpen,
  onSelectLocation,
  onToggleFavorite,
  onUnitsChange,
  onToggleTheme,
  onToggleTrack,
  onPollNow,
  onOpenSnapshots,
  onCopyShareLink,
  shareCopied,
}: LocationBarProps) {
  const { locale, setLocale, t } = useI18n();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<LocationPoint[]>(PRESET_LOCATIONS);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const [geoLoading, setGeoLoading] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);

  const isFavorite = savedLocations.some((s) => s.id === location.id);

  useEffect(() => {
    const onDocClick = (event: MouseEvent) => {
      if (
        searchRef.current &&
        !searchRef.current.contains(event.target as Node)
      ) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(
          `/api/geocode?q=${encodeURIComponent(trimmed)}`,
          { signal: controller.signal }
        );
        if (res.ok) {
          const data = (await res.json()) as { results?: LocationPoint[] };
          setResults(data.results ?? []);
        }
      } catch {
        // Ignore aborted or transient search errors
      } finally {
        setSearching(false);
      }
    }, 220);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const displayedResults =
    query.trim().length < 2 ? PRESET_LOCATIONS : results;

  const handleGeolocate = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) return;
    setGeoLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(4));
        const lon = Number(pos.coords.longitude.toFixed(4));
        onSelectLocation({
          id: `${lat.toFixed(3)},${lon.toFixed(3)}`,
          name: t.header.myLocation,
          latitude: lat,
          longitude: lon,
        });
        setGeoLoading(false);
      },
      () => {
        setGeoLoading(false);
      },
      { timeout: 8000 }
    );
  };

  const timelineSummary = formatTimelineSummary(
    granularity,
    beforeCursor,
    afterCursor,
    {
      days: t.timeline.days,
      hours: t.timeline.hours,
      dayShort: t.timeline.dayShort,
      hourShort: t.timeline.hourShort,
    }
  );
  const spanUnit =
    granularity === "daily" ? t.timeline.dayShort : t.timeline.hourShort;

  return (
    <header className="top-header compact-header">
      <div className="header-row">
        <div className="brand-group">
          <div className="brand-mark" aria-hidden="true">
            <Compass size={17} />
          </div>
          <h1 className="brand-title">{t.app.title}</h1>

          <button
            id="toggle-location-panel"
            type="button"
            className={`btn btn-sm ${locationOpen ? "btn-active" : ""}`}
            onClick={onToggleLocationOpen}
            aria-expanded={locationOpen}
            title={t.header.locationToggleTitle}
          >
            <MapPin size={13} color="var(--accent-primary)" />
            <span id="active-location-display">{location.name}</span>
            {location.country && (
              <span className="search-option-sub hide-sm">
                {location.country}
              </span>
            )}
            {locationOpen ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
          </button>

          <button
            id="toggle-timeline-panel"
            type="button"
            className={`btn btn-sm mono ${timelineOpen ? "btn-active" : ""}`}
            onClick={onToggleTimelineOpen}
            aria-expanded={timelineOpen}
            title={t.header.timelineToggleTitle}
          >
            {granularity === "daily" ? (
              <Calendar size={13} />
            ) : (
              <Clock size={13} />
            )}
            <span>
              {timelineSummary} · {rulerSpan}
              {spanUnit}/{t.timeline.rulerStepLabels[rulerStep]}
            </span>
            {timelineOpen ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
          </button>
        </div>

        <div className="header-actions">
          <div
            className="segmented"
            role="group"
            aria-label={t.header.languageAria}
            title={t.header.languageAria}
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
                id={`lang-switch-${opt.code}`}
                type="button"
                className={`segmented-btn mono ${locale === opt.code ? "active" : ""}`}
                onClick={() => setLocale(opt.code)}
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
              id="units-metric"
              type="button"
              className={`segmented-btn ${units === "metric" ? "active" : ""}`}
              onClick={() => onUnitsChange("metric")}
            >
              °C
            </button>
            <button
              id="units-imperial"
              type="button"
              className={`segmented-btn ${units === "imperial" ? "active" : ""}`}
              onClick={() => onUnitsChange("imperial")}
            >
              °F
            </button>
          </div>

          <button
            id="copy-share-link"
            type="button"
            className="btn btn-sm"
            onClick={onCopyShareLink}
            title={t.header.shareTitle}
          >
            {shareCopied ? <Check size={13} /> : <Link2 size={13} />}
            <span className="hide-sm">
              {shareCopied ? t.header.copied : t.header.share}
            </span>
          </button>

          <Link
            id="open-live-debug-page"
            href={`/live?lat=${location.latitude.toFixed(4)}&lon=${location.longitude.toFixed(4)}&name=${encodeURIComponent(location.name)}${location.country ? `&country=${encodeURIComponent(location.country)}` : ""}&units=${units}&lang=${locale}`}
            className="btn btn-sm"
            style={{ textDecoration: "none" }}
            title={t.header.livePageLinkTitle}
          >
            <Radio size={13} />
            <span className="hide-sm">{t.header.livePageLink}</span>
          </Link>

          <button
            id="open-snapshots-drawer"
            type="button"
            className="btn btn-sm"
            onClick={onOpenSnapshots}
            title={t.header.snapshotsTitle}
          >
            <Database size={13} />
            <span className="hide-sm">{t.header.snapshots}</span>
          </button>

          <button
            id="toggle-theme"
            type="button"
            className="btn btn-sm btn-icon"
            onClick={onToggleTheme}
            aria-label={t.header.themeAria}
            title={t.header.themeTitle}
          >
            {theme === "dark" ? <Sun size={14} /> : <Moon size={14} />}
          </button>
        </div>
      </div>

      {locationOpen && (
        <div className="collapsible-header-body" id="location-settings-body">
          <div className="location-row">
            <div className="location-search-wrap" ref={searchRef}>
              <div className="search-input-box">
                <Search size={15} color="var(--text-muted)" />
                <input
                  id="location-search-input"
                  type="text"
                  className="search-input"
                  placeholder={t.header.searchPlaceholder}
                  value={query}
                  onFocus={() => setDropdownOpen(true)}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setDropdownOpen(true);
                  }}
                />
                <button
                  id="geolocate-btn"
                  type="button"
                  className="btn btn-sm"
                  onClick={handleGeolocate}
                  disabled={geoLoading}
                  title={t.header.nearMeTitle}
                >
                  <MapPin size={13} />
                  {geoLoading ? "..." : t.header.nearMe}
                </button>
              </div>

              {dropdownOpen && (
                <div
                  className="search-dropdown"
                  role="listbox"
                  aria-label={t.header.searchPlaceholder}
                >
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
                        onSelectLocation(item);
                        setQuery("");
                        setDropdownOpen(false);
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
              <div className="active-location-pill">
                <MapPin size={14} color="var(--accent-primary)" />
                <span>{location.name}</span>
                <span className="search-option-sub">
                  {formatLocationSubtitle(location)}
                </span>
              </div>

              <button
                id="toggle-favorite-location"
                type="button"
                className={`btn btn-sm ${isFavorite ? "btn-active" : ""}`}
                onClick={() => onToggleFavorite(location)}
                title={isFavorite ? t.header.unsaveTitle : t.header.saveTitle}
              >
                <Star size={13} fill={isFavorite ? "currentColor" : "none"} />
                {isFavorite ? t.header.saved : t.header.save}
              </button>

              <button
                id="toggle-sqlite-tracking"
                type="button"
                className={`btn btn-sm ${tracked ? "btn-active" : ""}`}
                onClick={onToggleTrack}
                title={t.header.trackTitle}
              >
                <Database size={13} />
                {tracked ? t.header.trackingSqlite : t.header.trackSnapshots}
              </button>

              <button
                id="poll-location-now"
                type="button"
                className="btn btn-sm"
                onClick={onPollNow}
                disabled={polling}
                title={t.header.captureTitle}
              >
                <RefreshCw size={13} className={polling ? "spin" : ""} />
                {polling ? t.header.polling : t.header.captureNow}
              </button>
            </div>
          </div>

          {savedLocations.length > 0 && (
            <div className="favorites-strip" aria-label={t.header.savedStripLabel}>
              <span className="panel-label" style={{ marginRight: 4 }}>
                {t.header.savedStripLabel}
              </span>
              {savedLocations.map((fav) => (
                <button
                  key={fav.id}
                  type="button"
                  className={`btn btn-sm ${fav.id === location.id ? "btn-active" : ""}`}
                  onClick={() => onSelectLocation(fav)}
                >
                  {fav.name}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </header>
  );
}
