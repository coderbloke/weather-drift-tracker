"use client";

import { useEffect, useRef, useState } from "react";
import {
  Calendar,
  Check,
  ChevronDown,
  ChevronUp,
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
} from "lucide-react";
import {
  formatLocationSubtitle,
  PRESET_LOCATIONS,
} from "@/lib/domain/locations";
import { formatTimelineSummary } from "@/lib/domain/timeline";
import type { Granularity, LocationPoint, UnitSystem } from "@/lib/domain/types";

interface LocationBarProps {
  location: LocationPoint;
  savedLocations: LocationPoint[];
  granularity: Granularity;
  beforeCursor: number;
  afterCursor: number;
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

  const timelineSummary = formatTimelineSummary(
    granularity,
    beforeCursor,
    afterCursor
  );

  return (
    <header className="top-header compact-header">
      <div className="header-row">
        <div className="brand-group">
          <div className="brand-mark" aria-hidden="true">
            <Compass size={17} />
          </div>
          <h1 className="brand-title">Weather Drift Tracker</h1>

          <button
            id="toggle-location-panel"
            type="button"
            className={`btn btn-sm ${locationOpen ? "btn-active" : ""}`}
            onClick={onToggleLocationOpen}
            aria-expanded={locationOpen}
            title="Open or collapse location search, favorites, and SQLite tracking"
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
            title="Configure timeline timebase (days/hours), duration before/after cursor, and ruler mode"
          >
            {granularity === "daily" ? (
              <Calendar size={13} />
            ) : (
              <Clock size={13} />
            )}
            <span>{timelineSummary}</span>
            {timelineOpen ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
          </button>
        </div>

        <div className="header-actions">
          <div className="segmented" role="group" aria-label="Measurement units">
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
            title="Copy shareable URL with current location, timeline, sources, metrics, and scrubber position"
          >
            {shareCopied ? <Check size={13} /> : <Link2 size={13} />}
            <span className="hide-sm">{shareCopied ? "Copied" : "Share"}</span>
          </button>

          <button
            id="open-snapshots-drawer"
            type="button"
            className="btn btn-sm"
            onClick={onOpenSnapshots}
            title="Inspect SQLite snapshot poller & custom DB connector"
          >
            <Database size={13} />
            <span className="hide-sm">Snapshots</span>
          </button>

          <button
            id="toggle-theme"
            type="button"
            className="btn btn-sm btn-icon"
            onClick={onToggleTheme}
            aria-label="Toggle dark and light theme"
            title="Toggle light/dark theme"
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
                <div
                  className="search-dropdown"
                  role="listbox"
                  aria-label="City search results"
                >
                  {searching && (
                    <div className="search-option">
                      <span className="search-option-sub">
                        Searching locations...
                      </span>
                    </div>
                  )}
                  {!searching && displayedResults.length === 0 && (
                    <div className="search-option">
                      <span className="search-option-sub">
                        No matching cities found.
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
                title={
                  isFavorite
                    ? "Remove from saved locations"
                    : "Save location locally"
                }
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
        </div>
      )}
    </header>
  );
}
