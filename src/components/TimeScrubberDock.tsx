"use client";

import {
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
import type { DriftStats, MetricKey, UnitSystem } from "@/lib/domain/types";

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
  showLatestOverlay: boolean;
  showActualOverlay: boolean;
  showRunFan: boolean;
  pinnedLeadDays: number | null;
  primaryMetric: MetricKey;
  primaryDriftStats: DriftStats | null;
  stabilityScore: number | null;
  units: UnitSystem;
  onIndexChange: (index: number) => void;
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
      : dt.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  }
  const day = timeIso.slice(5, 10);
  const hr = timeIso.slice(11, 16);
  return `${day} ${hr}`;
}

export function TimeScrubberDock({
  stops,
  activeIndex,
  isPlaying,
  playSpeed,
  showLatestOverlay,
  showActualOverlay,
  showRunFan,
  pinnedLeadDays,
  primaryMetric,
  primaryDriftStats,
  stabilityScore,
  units,
  onIndexChange,
  onTogglePlay,
  onCycleSpeed,
  onToggleLatest,
  onToggleActuals,
  onToggleRunFan,
  onTogglePin,
}: TimeScrubberDockProps) {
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
            Time-Travel Scrubber
          </span>
          {currentStop ? (
            <>
              <span className="run-readout mono" id="scrubber-active-label">
                {currentStop.label}
              </span>
              <span className="run-issued-meta mono">
                Issued ~{currentStop.issuedAt.slice(0, 16).replace("T", " ")} UTC
              </span>
            </>
          ) : (
            <span className="run-issued-meta">No runs available</span>
          )}
        </div>

        <div className="playback-controls">
          <button
            id="scrubber-step-back"
            type="button"
            className="btn btn-sm"
            disabled={safeIndex <= 0}
            onClick={() => onIndexChange(Math.max(0, safeIndex - 1))}
            title="Step to earlier forecast run (Left Arrow)"
          >
            <SkipBack size={13} />
            Earlier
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
            {isPlaying ? "Pause" : "Play Evolution"}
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
            Newer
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
                ? "Pinned (Click to Clear)"
                : `Pinned D-${pinnedLeadDays.toFixed(pinnedLeadDays % 1 === 0 ? 0 : 1)}`
              : "Pin This Run"}
          </button>
        </div>

        <div className="kpi-strip">
          <span className="kpi-item" title={`Average shift (Latest − Scrubbed) for ${primaryDef.label}`}>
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
              <span>Biggest Flip ({formatFlipDate(primaryDriftStats.biggestFlip.time)}):</span>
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
    </section>
  );
}
