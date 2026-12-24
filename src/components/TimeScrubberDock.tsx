"use client";

import { useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  Crosshair,
  Eye,
  EyeOff,
  History,
  Pause,
  Pin,
  PinOff,
  Play,
  SkipBack,
  SkipForward,
  Waves,
} from "lucide-react";
import {
  formatMetricDelta,
  formatMetricValue,
  METRIC_DEFINITIONS,
} from "@/lib/domain/metrics";
import type {
  DriftStats,
  Granularity,
  MetricKey,
  RulerMode,
  UnitSystem,
} from "@/lib/domain/types";

export interface ScrubberStop {
  leadDays: number;
  label: string;
  shortLabel: string;
  issuedAt: string;
}

interface TimeScrubberDockProps {
  stops: ScrubberStop[];
  activeIndex: number;
  isPlaying: boolean;
  playSpeed: 0.5 | 1 | 2;
  rulerMode: RulerMode;
  cursorIso: string;
  granularity: Granularity;
  showLatestOverlay: boolean;
  showActualOverlay: boolean;
  showRunFan: boolean;
  pinnedLeadDays: number | null;
  primaryMetric: MetricKey;
  primaryDriftStats: DriftStats | null;
  stabilityScore: number | null;
  units: UnitSystem;
  onIndexChange: (index: number) => void;
  onRulerModeChange: (mode: RulerMode) => void;
  onTogglePlay: () => void;
  onCycleSpeed: () => void;
  onToggleLatest: () => void;
  onToggleActuals: () => void;
  onToggleRunFan: () => void;
  onTogglePin: () => void;
}

function formatFlipDate(timeIso: string): string {
  if (timeIso.length === 10) {
    const dt = new Date(`${timeIso}T12:00:00Z`);
    return Number.isNaN(dt.getTime())
      ? timeIso
      : dt.toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
          timeZone: "UTC",
        });
  }
  const day = timeIso.slice(5, 10);
  const hr = timeIso.slice(11, 16);
  return `${day} ${hr}`;
}

function formatCursorReadout(cursorIso: string, granularity: Granularity): string {
  if (!cursorIso) return "";
  const dt = new Date(`${cursorIso.slice(0, 10)}T12:00:00Z`);
  const dayStr = Number.isNaN(dt.getTime())
    ? cursorIso.slice(0, 10)
    : dt.toLocaleDateString("en-US", {
        weekday: "short",
        month: "short",
        day: "numeric",
        timeZone: "UTC",
      });
  if (granularity === "daily") return dayStr;
  return `${dayStr} · ${cursorIso.slice(11, 16)}`;
}

export function TimeScrubberDock({
  stops,
  activeIndex,
  isPlaying,
  playSpeed,
  rulerMode,
  cursorIso,
  granularity,
  showLatestOverlay,
  showActualOverlay,
  showRunFan,
  pinnedLeadDays,
  primaryMetric,
  primaryDriftStats,
  stabilityScore,
  units,
  onIndexChange,
  onRulerModeChange,
  onTogglePlay,
  onCycleSpeed,
  onToggleLatest,
  onToggleActuals,
  onToggleRunFan,
  onTogglePin,
}: TimeScrubberDockProps) {
  const [footerOpen, setFooterOpen] = useState(true);

  const safeIndex = Math.max(0, Math.min(stops.length - 1, activeIndex));
  const currentStop = stops[safeIndex];
  const primaryDef = METRIC_DEFINITIONS[primaryMetric];

  const isPinnedHere =
    pinnedLeadDays !== null &&
    currentStop &&
    Math.abs(pinnedLeadDays - currentStop.leadDays) < 0.01;

  return (
    <section
      className="scrubber-dock"
      aria-label="Forecast time-travel scrubber"
    >
      <div className="scrubber-top">
        <div className="scrubber-title-group">
          <span className="panel-label">
            <History size={14} />
            Ruler
          </span>
          {currentStop ? (
            <>
              <span className="run-readout mono" id="scrubber-active-label">
                {currentStop.label}
              </span>
              {rulerMode === "as_of_cursor" ? (
                <span className="run-issued-meta mono" id="scrubber-cursor-readout">
                  Viewing as of <strong>{formatCursorReadout(cursorIso, granularity)}</strong>
                </span>
              ) : (
                <span className="run-issued-meta mono hide-sm">
                  Issued ~{currentStop.issuedAt.slice(0, 16).replace("T", " ")} UTC
                </span>
              )}
            </>
          ) : (
            <span className="run-issued-meta">No runs available</span>
          )}
        </div>

        <div className="playback-controls">
          <div
            className="segmented"
            role="group"
            aria-label="Ruler mode"
            title="Switch between keeping Today fixed on the chart vs. keeping the cursor visually fixed while shifting the calendar to the forecast day"
          >
            <button
              id="ruler-mode-fixed"
              type="button"
              className={`segmented-btn ${rulerMode === "fixed_now" ? "active" : ""}`}
              onClick={() => onRulerModeChange("fixed_now")}
              title="Cursor stays on Today; forecast curve updates as you scrub"
            >
              <Crosshair size={12} />
              Fixed Today
            </button>
            <button
              id="ruler-mode-asof"
              type="button"
              className={`segmented-btn ${rulerMode === "as_of_cursor" ? "active" : ""}`}
              onClick={() => onRulerModeChange("as_of_cursor")}
              title="Cursor stays visually in place and shows the forecast as seen on that previous day"
            >
              <History size={12} />
              As-Of Day
            </button>
          </div>

          <button
            id="scrubber-step-back"
            type="button"
            className="btn btn-sm"
            disabled={safeIndex <= 0}
            onClick={() => onIndexChange(Math.max(0, safeIndex - 1))}
            title="Step to earlier forecast run (Left Arrow)"
          >
            <SkipBack size={13} />
            <span className="hide-sm">Earlier</span>
          </button>

          <button
            id="scrubber-play-pause"
            type="button"
            className="btn btn-sm btn-primary"
            disabled={stops.length <= 1}
            onClick={onTogglePlay}
            title="Play or pause forecast evolution animation (Space)"
          >
            {isPlaying ? <Pause size={13} /> : <Play size={13} />}
            {isPlaying ? "Pause" : "Play"}
          </button>

          <button
            id="scrubber-step-forward"
            type="button"
            className="btn btn-sm"
            disabled={safeIndex >= stops.length - 1}
            onClick={() =>
              onIndexChange(Math.min(stops.length - 1, safeIndex + 1))
            }
            title="Step to newer forecast run (Right Arrow)"
          >
            <span className="hide-sm">Newer</span>
            <SkipForward size={13} />
          </button>

          <button
            id="scrubber-speed-btn"
            type="button"
            className="btn btn-sm mono"
            onClick={onCycleSpeed}
            title="Cycle playback speed"
          >
            {playSpeed}×
          </button>

          <button
            id="toggle-scrubber-footer"
            type="button"
            className="btn btn-sm btn-icon"
            onClick={() => setFooterOpen((prev) => !prev)}
            aria-expanded={footerOpen}
            title={
              footerOpen
                ? "Collapse overlays & drift KPIs"
                : "Expand overlays & drift KPIs"
            }
          >
            {footerOpen ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
          </button>
        </div>
      </div>

      {stops.length > 0 && (
        <div className="scrubber-track-wrap">
          <input
            id="time-travel-slider"
            type="range"
            className="scrubber-range"
            min={0}
            max={Math.max(0, stops.length - 1)}
            step={1}
            value={safeIndex}
            disabled={stops.length <= 1}
            onChange={(e) => onIndexChange(Number(e.target.value))}
            aria-label="Scrub forecast issue time"
          />

          <div className="scrubber-ticks">
            {stops.map((stop, idx) => (
              <button
                key={`${stop.leadDays}-${idx}`}
                id={`scrubber-tick-${idx}`}
                type="button"
                className={`tick-btn mono ${idx === safeIndex ? "active" : ""}`}
                onClick={() => onIndexChange(idx)}
              >
                {stop.shortLabel}
              </button>
            ))}
          </div>
        </div>
      )}

      {footerOpen && (
        <div className="scrubber-footer">
          <div className="overlay-toggles">
            <button
              id="overlay-toggle-latest"
              type="button"
              className={`btn btn-sm ${showLatestOverlay ? "btn-active" : ""}`}
              onClick={onToggleLatest}
            >
              {showLatestOverlay ? <Eye size={13} /> : <EyeOff size={13} />}
              Latest Ref
            </button>

            <button
              id="overlay-toggle-actuals"
              type="button"
              className={`btn btn-sm ${showActualOverlay ? "btn-active" : ""}`}
              onClick={onToggleActuals}
            >
              {showActualOverlay ? <Eye size={13} /> : <EyeOff size={13} />}
              Observed Actuals
            </button>

            <button
              id="overlay-toggle-fan"
              type="button"
              className={`btn btn-sm ${showRunFan ? "btn-active" : ""}`}
              onClick={onToggleRunFan}
              title="Show faint historical spaghetti curves from all runs"
            >
              <Waves size={13} />
              Run Fan
            </button>

            <button
              id="overlay-toggle-pin"
              type="button"
              className={`btn btn-sm ${pinnedLeadDays !== null ? "btn-active" : ""}`}
              onClick={onTogglePin}
              disabled={!currentStop}
              title={
                pinnedLeadDays !== null
                  ? "Unpin baseline run"
                  : "Pin the current scrubbed run on the chart while you scrub elsewhere"
              }
            >
              {pinnedLeadDays !== null ? <PinOff size={13} /> : <Pin size={13} />}
              {pinnedLeadDays !== null
                ? isPinnedHere
                  ? "Pinned (Clear)"
                  : `Pinned D-${pinnedLeadDays.toFixed(pinnedLeadDays % 1 === 0 ? 0 : 1)}`
                : "Pin Run"}
            </button>
          </div>

          <div className="kpi-strip">
            <span
              className="kpi-item"
              title={`Average shift (Latest − Scrubbed) for ${primaryDef.label}`}
            >
              <span>Avg {primaryDef.shortLabel} Drift:</span>
              <span
                className={`kpi-val mono ${
                  primaryDriftStats?.avgShiftFromScrubbed !== null &&
                  primaryDriftStats?.avgShiftFromScrubbed !== undefined
                    ? primaryDriftStats.avgShiftFromScrubbed > 0.05
                      ? "delta-pos"
                      : primaryDriftStats.avgShiftFromScrubbed < -0.05
                        ? "delta-neg"
                        : ""
                    : ""
                }`}
              >
                {formatMetricDelta(
                  primaryMetric,
                  primaryDriftStats?.avgShiftFromScrubbed,
                  units
                )}
              </span>
            </span>

            {primaryDriftStats?.biggestFlip && (
              <span
                className="kpi-item"
                title="Largest single-day/hour shift between scrubbed run and latest forecast"
              >
                <span>
                  Biggest Flip ({formatFlipDate(primaryDriftStats.biggestFlip.time)}):
                </span>
                <span className="kpi-val mono">
                  {formatMetricDelta(
                    primaryMetric,
                    primaryDriftStats.biggestFlip.shift,
                    units
                  )}
                </span>
              </span>
            )}

            {primaryDriftStats?.maeVsActual !== null &&
              primaryDriftStats?.maeVsActual !== undefined && (
                <span
                  className="kpi-item"
                  title="Mean Absolute Error of this scrubbed run vs observed past actuals"
                >
                  <span>Past MAE:</span>
                  <span className="kpi-val mono">
                    {formatMetricValue(
                      primaryMetric,
                      primaryDriftStats.maeVsActual,
                      units
                    )}
                  </span>
                </span>
              )}

            {stabilityScore !== null && (
              <span
                className="kpi-item"
                title="0–100 consistency score across all forecast runs (higher = more stable predictions)"
              >
                <span>Stability:</span>
                <span className="kpi-val mono">{stabilityScore}%</span>
              </span>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
