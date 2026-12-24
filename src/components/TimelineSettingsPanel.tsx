"use client";

import { Calendar, Clock, Crosshair, History, RotateCcw, Sliders } from "lucide-react";
import {
  DEFAULT_TIMELINE_WINDOW,
  TIMELINE_LIMITS,
} from "@/lib/domain/timeline";
import type { Granularity, RulerMode } from "@/lib/domain/types";

interface TimelineSettingsPanelProps {
  open: boolean;
  granularity: Granularity;
  beforeCursor: number;
  afterCursor: number;
  rulerMode: RulerMode;
  onGranularityChange: (g: Granularity) => void;
  onBeforeCursorChange: (value: number) => void;
  onAfterCursorChange: (value: number) => void;
  onRulerModeChange: (mode: RulerMode) => void;
  onResetDefaults: () => void;
}

export function TimelineSettingsPanel({
  open,
  granularity,
  beforeCursor,
  afterCursor,
  rulerMode,
  onGranularityChange,
  onBeforeCursorChange,
  onAfterCursorChange,
  onRulerModeChange,
  onResetDefaults,
}: TimelineSettingsPanelProps) {
  if (!open) return null;

  const limits = TIMELINE_LIMITS[granularity];
  const totalSpan = Math.max(1, beforeCursor + afterCursor);
  const beforePct = (beforeCursor / totalSpan) * 100;
  const defaults = DEFAULT_TIMELINE_WINDOW[granularity];
  const isDefault =
    beforeCursor === defaults.before && afterCursor === defaults.after;

  return (
    <section
      className="control-panel timeline-settings-panel"
      id="timeline-settings-panel"
      aria-label="Timeline window and ruler behavior settings"
    >
      <div className="panel-header">
        <span className="panel-label">
          <Sliders size={14} />
          Timeline Window &amp; Ruler Settings
        </span>

        <div className="header-actions">
          <div className="segmented" role="group" aria-label="Timeline timebase">
            <button
              id="granularity-daily"
              type="button"
              className={`segmented-btn ${granularity === "daily" ? "active" : ""}`}
              onClick={() => onGranularityChange("daily")}
            >
              <Calendar size={13} />
              Days
            </button>
            <button
              id="granularity-hourly"
              type="button"
              className={`segmented-btn ${granularity === "hourly" ? "active" : ""}`}
              onClick={() => onGranularityChange("hourly")}
            >
              <Clock size={13} />
              Hours
            </button>
          </div>

          <button
            id="timeline-reset-defaults"
            type="button"
            className="btn btn-sm"
            disabled={isDefault}
            onClick={onResetDefaults}
            title="Reset duration before/after cursor to defaults"
          >
            <RotateCcw size={12} />
            Reset
          </button>
        </div>
      </div>

      <div className="timeline-controls-grid">
        {/* Duration before cursor */}
        <div className="timeline-control-card">
          <div className="timeline-control-head">
            <label htmlFor="duration-before-range" className="timeline-control-label">
              Before Cursor
            </label>
            <div className="timeline-number-wrap">
              <input
                id="duration-before-number"
                type="number"
                className="timeline-number-input mono"
                min={limits.minBefore}
                max={limits.maxBefore}
                step={1}
                value={beforeCursor}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (Number.isFinite(val)) onBeforeCursorChange(val);
                }}
                aria-label={`Duration before cursor in ${limits.unitLabel}`}
              />
              <span className="timeline-unit-label mono">{limits.unitLabel}</span>
            </div>
          </div>

          <input
            id="duration-before-range"
            type="range"
            className="scrubber-range"
            min={limits.minBefore}
            max={limits.maxBefore}
            step={limits.step}
            value={beforeCursor}
            onChange={(e) => onBeforeCursorChange(Number(e.target.value))}
          />

          <div className="chip-row">
            {limits.beforePresets.map((preset) => (
              <button
                key={preset}
                type="button"
                className={`btn btn-sm mono ${beforeCursor === preset ? "btn-active" : ""}`}
                onClick={() => onBeforeCursorChange(preset)}
              >
                {preset === 0 ? "0 (Cursor)" : `-${preset}${limits.unitShort}`}
              </button>
            ))}
          </div>
        </div>

        {/* Duration after cursor */}
        <div className="timeline-control-card">
          <div className="timeline-control-head">
            <label htmlFor="duration-after-range" className="timeline-control-label">
              After Cursor
            </label>
            <div className="timeline-number-wrap">
              <input
                id="duration-after-number"
                type="number"
                className="timeline-number-input mono"
                min={limits.minAfter}
                max={limits.maxAfter}
                step={1}
                value={afterCursor}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (Number.isFinite(val)) onAfterCursorChange(val);
                }}
                aria-label={`Duration after cursor in ${limits.unitLabel}`}
              />
              <span className="timeline-unit-label mono">{limits.unitLabel}</span>
            </div>
          </div>

          <input
            id="duration-after-range"
            type="range"
            className="scrubber-range"
            min={limits.minAfter}
            max={limits.maxAfter}
            step={limits.step}
            value={afterCursor}
            onChange={(e) => onAfterCursorChange(Number(e.target.value))}
          />

          <div className="chip-row">
            {limits.afterPresets.map((preset) => (
              <button
                key={preset}
                type="button"
                className={`btn btn-sm mono ${afterCursor === preset ? "btn-active" : ""}`}
                onClick={() => onAfterCursorChange(preset)}
              >
                +{preset}
                {limits.unitShort}
              </button>
            ))}
          </div>
        </div>

        {/* Ruler behavior selector */}
        <div className="timeline-control-card">
          <div className="timeline-control-head">
            <span className="timeline-control-label">Ruler Cursor Mode</span>
          </div>

          <div className="ruler-mode-options" role="radiogroup" aria-label="Ruler behavior mode">
            <button
              id="timeline-ruler-mode-fixed"
              type="button"
              role="radio"
              aria-checked={rulerMode === "fixed_now"}
              className={`ruler-mode-card ${rulerMode === "fixed_now" ? "active" : ""}`}
              onClick={() => onRulerModeChange("fixed_now")}
            >
              <span className="ruler-mode-title">
                <Crosshair size={13} />
                Fixed Today
              </span>
              <span className="ruler-mode-desc">
                Cursor stays on today; scrubbing swaps which past forecast run is shown on the same calendar dates.
              </span>
            </button>

            <button
              id="timeline-ruler-mode-asof"
              type="button"
              role="radio"
              aria-checked={rulerMode === "as_of_cursor"}
              className={`ruler-mode-card ${rulerMode === "as_of_cursor" ? "active" : ""}`}
              onClick={() => onRulerModeChange("as_of_cursor")}
            >
              <span className="ruler-mode-title">
                <History size={13} />
                As-Of Forecast Day
              </span>
              <span className="ruler-mode-desc">
                Cursor stays visually in place while the timeline shifts to the scrubbed day — just like opening a weather app on that day.
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Visual proportion preview bar */}
      <div className="timeline-preview-bar" aria-label="Timeline cursor placement preview">
        <span className="mono timeline-preview-edge">
          -{beforeCursor}
          {limits.unitShort}
        </span>
        <div className="timeline-preview-track">
          <div
            className="timeline-preview-past"
            style={{ width: `${beforePct}%` }}
          />
          <div
            className="timeline-preview-cursor"
            style={{ left: `${beforePct}%` }}
            title="Cursor position on chart"
          />
        </div>
        <span className="mono timeline-preview-edge">
          +{afterCursor}
          {limits.unitShort}
        </span>
        <span className="search-option-sub mono">
          Total: {beforeCursor + afterCursor} {limits.unitLabel}
        </span>
      </div>
    </section>
  );
}
