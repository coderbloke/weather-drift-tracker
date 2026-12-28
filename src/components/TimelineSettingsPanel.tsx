"use client";

import {
  Calendar,
  Clock,
  Crosshair,
  Gauge,
  History,
  RotateCcw,
  Sliders,
} from "lucide-react";
import {
  DEFAULT_RULER_STEP,
  DEFAULT_TIMELINE_WINDOW,
  RULER_SPAN_LIMITS,
  RULER_STEP_OPTIONS,
  TIMELINE_LIMITS,
} from "@/lib/domain/timeline";
import type { Granularity, RulerMode, RulerStep } from "@/lib/domain/types";
import { useI18n } from "@/lib/i18n/I18nProvider";

interface TimelineSettingsPanelProps {
  open: boolean;
  granularity: Granularity;
  beforeCursor: number;
  afterCursor: number;
  rulerSpan: number;
  rulerStep: RulerStep;
  rulerMode: RulerMode;
  onGranularityChange: (g: Granularity) => void;
  onBeforeCursorChange: (value: number) => void;
  onAfterCursorChange: (value: number) => void;
  onRulerSpanChange: (value: number) => void;
  onRulerStepChange: (step: RulerStep) => void;
  onRulerModeChange: (mode: RulerMode) => void;
  onResetDefaults: () => void;
}

export function TimelineSettingsPanel({
  open,
  granularity,
  beforeCursor,
  afterCursor,
  rulerSpan,
  rulerStep,
  rulerMode,
  onGranularityChange,
  onBeforeCursorChange,
  onAfterCursorChange,
  onRulerSpanChange,
  onRulerStepChange,
  onRulerModeChange,
  onResetDefaults,
}: TimelineSettingsPanelProps) {
  const { t } = useI18n();

  if (!open) return null;

  const limits = TIMELINE_LIMITS[granularity];
  const spanLimits = RULER_SPAN_LIMITS[granularity];
  const unitShort =
    granularity === "daily" ? t.timeline.dayShort : t.timeline.hourShort;
  const unitLabel =
    granularity === "daily" ? t.timeline.daysUnit : t.timeline.hoursUnit;

  const totalSpan = Math.max(1, beforeCursor + afterCursor);
  const beforePct = (beforeCursor / totalSpan) * 100;
  const defaults = DEFAULT_TIMELINE_WINDOW[granularity];
  const isDefault =
    beforeCursor === defaults.before &&
    afterCursor === defaults.after &&
    rulerSpan === spanLimits.defaultSpan &&
    rulerStep === DEFAULT_RULER_STEP[granularity];

  return (
    <section
      className="control-panel timeline-settings-panel"
      id="timeline-settings-panel"
      aria-label={t.timeline.panelAria}
    >
      <div className="panel-header">
        <span className="panel-label">
          <Sliders size={14} />
          {t.timeline.panelTitle}
        </span>

        <div className="header-actions">
          <div
            className="segmented"
            role="group"
            aria-label={t.timeline.timebaseAria}
          >
            <button
              id="granularity-daily"
              type="button"
              className={`segmented-btn ${granularity === "daily" ? "active" : ""}`}
              onClick={() => onGranularityChange("daily")}
            >
              <Calendar size={13} />
              {t.timeline.days}
            </button>
            <button
              id="granularity-hourly"
              type="button"
              className={`segmented-btn ${granularity === "hourly" ? "active" : ""}`}
              onClick={() => onGranularityChange("hourly")}
            >
              <Clock size={13} />
              {t.timeline.hours}
            </button>
          </div>

          <button
            id="timeline-reset-defaults"
            type="button"
            className="btn btn-sm"
            disabled={isDefault}
            onClick={onResetDefaults}
            title={t.timeline.resetTitle}
          >
            <RotateCcw size={12} />
            {t.timeline.reset}
          </button>
        </div>
      </div>

      <div className="timeline-controls-grid">
        {/* Duration before cursor */}
        <div className="timeline-control-card">
          <div className="timeline-control-head">
            <label
              htmlFor="duration-before-range"
              className="timeline-control-label"
            >
              {t.timeline.beforeCursor}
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
                aria-label={`${t.timeline.beforeCursor} (${unitLabel})`}
              />
              <span className="timeline-unit-label mono">{unitLabel}</span>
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
                {preset === 0
                  ? t.timeline.zeroCursor
                  : `-${preset}${unitShort}`}
              </button>
            ))}
          </div>
        </div>

        {/* Duration after cursor */}
        <div className="timeline-control-card">
          <div className="timeline-control-head">
            <label
              htmlFor="duration-after-range"
              className="timeline-control-label"
            >
              {t.timeline.afterCursor}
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
                aria-label={`${t.timeline.afterCursor} (${unitLabel})`}
              />
              <span className="timeline-unit-label mono">{unitLabel}</span>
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
                {unitShort}
              </button>
            ))}
          </div>
        </div>

        {/* Ruler Lookback Timespan (Days for Daily, Hours for Hourly) */}
        <div className="timeline-control-card">
          <div className="timeline-control-head">
            <label
              htmlFor="ruler-span-range"
              className="timeline-control-label"
            >
              {t.timeline.rulerSpan}
            </label>
            <div className="timeline-number-wrap">
              <input
                id="ruler-span-number"
                type="number"
                className="timeline-number-input mono"
                min={spanLimits.min}
                max={spanLimits.max}
                step={1}
                value={rulerSpan}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (Number.isFinite(val)) onRulerSpanChange(val);
                }}
                aria-label={`${t.timeline.rulerSpan} (${unitLabel})`}
              />
              <span className="timeline-unit-label mono">{unitLabel}</span>
            </div>
          </div>

          <input
            id="ruler-span-range"
            type="range"
            className="scrubber-range"
            min={spanLimits.min}
            max={spanLimits.max}
            step={spanLimits.step}
            value={rulerSpan}
            onChange={(e) => onRulerSpanChange(Number(e.target.value))}
          />

          <div className="chip-row">
            {spanLimits.presets.map((preset) => (
              <button
                key={preset}
                id={`ruler-span-preset-${preset}`}
                type="button"
                className={`btn btn-sm mono ${rulerSpan === preset ? "btn-active" : ""}`}
                onClick={() => onRulerSpanChange(preset)}
              >
                {preset}
                {unitShort}
              </button>
            ))}
          </div>

          <p className="ruler-mode-desc" style={{ margin: 0 }}>
            {granularity === "daily"
              ? t.timeline.rulerSpanHintDaily
              : t.timeline.rulerSpanHintHourly}
          </p>
        </div>

        {/* Ruler Step Resolution (1h, 3h, 6h, 12h, 1d — available in BOTH Daily & Hourly) */}
        <div className="timeline-control-card">
          <div className="timeline-control-head">
            <span className="timeline-control-label">
              <Gauge
                size={13}
                style={{ verticalAlign: "-2px", marginRight: 5 }}
              />
              {t.timeline.rulerStep}
            </span>
          </div>

          <div
            className="segmented"
            role="group"
            aria-label={t.timeline.rulerStep}
            style={{ alignSelf: "flex-start", flexWrap: "wrap" }}
          >
            {RULER_STEP_OPTIONS.map((stepOpt) => (
              <button
                key={stepOpt}
                id={`ruler-step-${stepOpt}`}
                type="button"
                className={`segmented-btn mono ${rulerStep === stepOpt ? "active" : ""}`}
                onClick={() => onRulerStepChange(stepOpt)}
                title={t.timeline.rulerStepDescriptions[stepOpt]}
              >
                {t.timeline.rulerStepLabels[stepOpt]}
              </button>
            ))}
          </div>

          <p className="ruler-mode-desc" style={{ margin: 0 }}>
            {t.timeline.rulerStepDescriptions[rulerStep]}
          </p>
          <p className="ruler-mode-desc" style={{ margin: 0, opacity: 0.85 }}>
            {t.timeline.rulerStepHint}
          </p>
        </div>

        {/* Ruler cursor mode selector */}
        <div className="timeline-control-card">
          <div className="timeline-control-head">
            <span className="timeline-control-label">
              {t.timeline.rulerMode}
            </span>
          </div>

          <div
            className="ruler-mode-options"
            role="radiogroup"
            aria-label={t.timeline.rulerMode}
          >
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
                {t.timeline.fixedToday}
              </span>
              <span className="ruler-mode-desc">
                {t.timeline.fixedTodayDesc}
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
                {t.timeline.asOfForecastDay}
              </span>
              <span className="ruler-mode-desc">
                {t.timeline.asOfForecastDayDesc}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Visual proportion preview bar */}
      <div
        className="timeline-preview-bar"
        aria-label={t.timeline.cursorPreviewTitle}
      >
        <span className="mono timeline-preview-edge">
          -{beforeCursor}
          {unitShort}
        </span>
        <div className="timeline-preview-track">
          <div
            className="timeline-preview-past"
            style={{ width: `${beforePct}%` }}
          />
          <div
            className="timeline-preview-cursor"
            style={{ left: `${beforePct}%` }}
            title={t.timeline.cursorPreviewTitle}
          />
        </div>
        <span className="mono timeline-preview-edge">
          +{afterCursor}
          {unitShort}
        </span>
        <span className="search-option-sub mono">
          {t.timeline.totalLabel(beforeCursor + afterCursor, unitLabel)}
        </span>
      </div>
    </section>
  );
}
