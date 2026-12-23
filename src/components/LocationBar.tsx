"use client";

import { useEffect, useRef, useState } from "react";
import {
  Calendar,
  Clock,
  Compass,
  Database,
  Link2,
  MapPin,
  Moon,
  RefreshCw,
  Search,
  Star,
  Sun,
  Check,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import {
  formatLocationSubtitle,
  PRESET_LOCATIONS,
} from "@/lib/domain/locations";
import type { Granularity, LocationPoint, UnitSystem } from "@/lib/domain/types";

interface LocationBarProps {
  location: LocationPoint;
  savedLocations: LocationPoint[];
  granularity: Granularity;
  hourlyDayOffset: number;
  units: UnitSystem;
  theme: "light" | "dark";
  tracked: boolean;
  polling: boolean;
  onSelectLocation: (loc: LocationPoint) => void;
  onToggleFavorite: (loc: LocationPoint) => void;
  onGranularityChange: (g: Granularity) => void;
  onHourlyDayOffsetChange: (offset: number) => void;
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
  hourlyDayOffset,
  units,
  theme,
  tracked,
  polling,
  onSelectLocation,
  onToggleFavorite,
  onGranularityChange,
  onHourlyDayOffsetChange,
  onUnitsChange,
  onToggleTheme,
  onToggleTrack,
  onPollNow,
  onOpenSnapshots,
  onCopyShareLink,
  shareCopied,
}: LocationBarProps) {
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
          name: "My Location",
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

  const hourlyWindowLabel =
    hourlyDayOffset === 0
      ? "Past 24h + Next 48h"
      : hourlyDayOffset < 0
        ? `Shifted ${hourlyDayOffset}d (Earlier)`
        : `Shifted +${hourlyDayOffset}d (Ahead)`;

  return (
    <header className="top-header">
      <div className="header-row">
        <div className="brand-group">
          <div className="brand-mark" aria-hidden="true">
            <Compass size={19} />
          </div>
          <div>
            <h1 className="brand-title">Weather Drift Tracker</h1>
            <p className="brand-subtitle">
              Watch how weather forecasts evolve across runs &amp; compare against observed actuals
            </p>
          </div>
        </div>

        <div className="header-actions">
          <div className="segmented" role="group" aria-label="Timeline granularity">
            <button
              id="granularity-daily"
              type="button"
              className={`segmented-btn ${granularity === "daily" ? "active" : ""}`}
              onClick={() => onGranularityChange("daily")}
            >
              <Calendar size={14} />
              Daily (14d)
            </button>
            <button
              id="granularity-hourly"
              type="button"
              className={`segmented-btn ${granularity === "hourly" ? "active" : ""}`}
              onClick={() => onGranularityChange("hourly")}
            >
              <Clock size={14} />
              Hourly (3d)
            </button>
          </div>

          {granularity === "hourly" && (
            <div className="segmented" role="group" aria-label="Hourly 3-day window offset">
              <button
                id="hourly-window-prev"
                type="button"
                className="segmented-btn"
                disabled={hourlyDayOffset <= -2}
                onClick={() => onHourlyDayOffsetChange(hourlyDayOffset - 1)}
                title="Shift 3-day hourly window 1 day earlier"
              >
                <ChevronLeft size={14} />
              </button>
              <span
                className="segmented-btn mono"
                style={{ cursor: "default", fontSize: "0.74rem" }}
              >
                {hourlyWindowLabel}
              </span>
              <button
                id="hourly-window-next"
                type="button"
                className="segmented-btn"
                disabled={hourlyDayOffset >= 5}
                onClick={() => onHourlyDayOffsetChange(hourlyDayOffset + 1)}
                title="Shift 3-day hourly window 1 day forward"
              >
                <ChevronRight size={14} />
              </button>
            </div>
          )}

          <div className="segmented" role="group" aria-label="Measurement units">
            <button
              id="units-metric"
              type="button"
              className={`segmented-btn ${units === "metric" ? "active" : ""}`}
              onClick={() => onUnitsChange("metric")}
            >
              °C / km/h
            </button>
            <button
              id="units-imperial"
              type="button"
              className={`segmented-btn ${units === "imperial" ? "active" : ""}`}
              onClick={() => onUnitsChange("imperial")}
            >
              °F / mph
            </button>
          </div>

          <button
            id="copy-share-link"
            type="button"
            className="btn"
            onClick={onCopyShareLink}
            title="Copy shareable URL with current location, sources, metrics, and scrubber position"
          >
            {shareCopied ? <Check size={14} /> : <Link2 size={14} />}
            {shareCopied ? "Copied URL" : "Share"}
          </button>

          <button
            id="open-snapshots-drawer"
            type="button"
            className="btn"
            onClick={onOpenSnapshots}
            title="Inspect SQLite snapshot poller & custom DB connector"
          >
            <Database size={14} />
            Snapshots
          </button>

          <button
            id="toggle-theme"
            type="button"
            className="btn btn-icon"
            onClick={onToggleTheme}
            aria-label="Toggle dark and light theme"
            title="Toggle light/dark theme"
          >
            {theme === "dark" ? <Sun size={15} /> : <Moon size={15} />}
          </button>
        </div>
      </div>

      <div className="location-row">
        <div className="location-search-wrap" ref={searchRef}>
          <div className="search-input-box">
            <Search size={15} color="var(--text-muted)" />
            <input
              id="location-search-input"
              type="text"
              className="search-input"
              placeholder="Search city or coordinates (e.g. Budapest, Oslo, Zurich)..."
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
              title="Use browser location"
            >
              <MapPin size={13} />
              {geoLoading ? "..." : "Near me"}
            </button>
          </div>

          {dropdownOpen && (
            <div className="search-dropdown" role="listbox" aria-label="City search results">
              {searching && (
                <div className="search-option">
                  <span className="search-option-sub">Searching locations...</span>
                </div>
              )}
              {!searching && displayedResults.length === 0 && (
                <div className="search-option">
                  <span className="search-option-sub">No matching cities found.</span>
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
          <div className="active-location-pill" id="active-location-display">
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
            title={isFavorite ? "Remove from saved locations" : "Save location locally"}
          >
            <Star size={13} fill={isFavorite ? "currentColor" : "none"} />
            {isFavorite ? "Saved" : "Save"}
          </button>

          <button
            id="toggle-sqlite-tracking"
            type="button"
            className={`btn btn-sm ${tracked ? "btn-active" : ""}`}
            onClick={onToggleTrack}
            title="Track this city in local SQLite snapshot poller"
          >
            <Database size={13} />
            {tracked ? "Tracking SQLite" : "Track Snapshots"}
          </button>

          <button
            id="poll-location-now"
            type="button"
            className="btn btn-sm"
            onClick={onPollNow}
            disabled={polling}
            title="Capture a MET Norway snapshot into SQLite now"
          >
            <RefreshCw size={13} className={polling ? "spin" : ""} />
            {polling ? "Polling..." : "Capture Now"}
          </button>
        </div>
      </div>

      {savedLocations.length > 0 && (
        <div className="favorites-strip" aria-label="Saved locations">
          <span className="panel-label" style={{ marginRight: 4 }}>
            Saved:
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
    </header>
  );
}
