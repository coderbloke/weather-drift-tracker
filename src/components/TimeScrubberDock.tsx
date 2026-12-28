"use client";

import { useMemo, useState } from "react";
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
import { formatMetricDelta, formatMetricValue } from "@/lib/domain/metrics";
import { RULER_STEP_OPTIONS, selectTickIndices } from "@/lib/domain/timeline";
import type {
  DriftStats,
  Granularity,
  MetricKey,
  RulerMode,
  RulerStep,
  UnitSystem,
} from "@/lib/domain/types";
import { formatLeadLabel, formatLeadShort } from "@/lib/i18n";
import { useI18n } from "@/lib/i18n/I18nProvider";

export interface ScrubberStop {
  leadHours: number;
  leadDays: number;
  targetIssuedAt: string;
}

interface TimeScrubberDockProps {
  stops: ScrubberStop[];
  activeIndex: number;
  activeRunLabel?: string | null;
  isPlaying: boolean;
  playSpeed: 0.5 | 1 | 2;
  rulerMode: RulerMode;
  rulerStep: RulerStep;
  cursorIso: string;
  cursorHourIso: string;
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
  onRulerStepChange: (step: RulerStep) => void;
  onTogglePlay: () => void;
  onCycleSpeed: () => void;
  onToggleLatest: () => void;
  onToggleActuals: () => void;
  onToggleRunFan: () => void;
  onTogglePin: () => void;
}

function formatFlipDate(timeIso: string, bcp47: string): string {
  if (timeIso.length === 10) {
    const dt = new Date(`${timeIso}T12:00:00Z`);
    return Number.isNaN(dt.getTime())
      ? timeIso
      : dt.toLocaleDateString(bcp47, {
          month: "short",
          day: "numeric",
          timeZone: "UTC",
        });
  }
  const day = timeIso.slice(5, 10);
  const hr = timeIso.slice(11, 16);
  return `${day} ${hr}`;
}

function formatCursorReadout(
  cursorIso: string,
  cursorHourIso: string,
  granularity: Granularity,
  rulerStep: RulerStep,
  bcp47: string
): string {
  const iso = cursorIso || cursorHourIso;
  if (!iso) return "";
  const dt = new Date(`${iso.slice(0, 10)}T12:00:00Z`);
  const dayStr = Number.isNaN(dt.getTime())
    ? iso.slice(0, 10)
    : dt.toLocaleDateString(bcp47, {
        weekday: "short",
        month: "short",
        day: "numeric",
        timeZone: "UTC",
      });
  if (granularity === "hourly" || rulerStep !== "1d") {
    const hhmm =
      cursorHourIso.length >= 16
        ? cursorHourIso.slice(11, 16)
        : iso.length >= 16
          ? iso.slice(11, 16)
          : "00:00";
    return `${dayStr} · ${hhmm}`;
  }
  return dayStr;
}

export function TimeScrubberDock({
  stops,
  activeIndex,
  activeRunLabel,
  isPlaying,
  playSpeed,
  rulerMode,
  rulerStep,
  cursorIso,
  cursorHourIso,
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
  onRulerStepChange,
  onTogglePlay,
  onCycleSpeed,
  onToggleLatest,
  onToggleActuals,
  onToggleRunFan,
  onTogglePin,
}: TimeScrubberDockProps) {
  const { locale, t } = useI18n();
  const [footerOpen, setFooterOpen] = useState(true);

  const safeIndex = Math.max(0, Math.min(stops.length - 1, activeIndex));
  const currentStop = stops[safeIndex];
  const primaryText = t.metrics[primaryMetric];

  const tickIndices = useMemo(
    () => selectTickIndices(stops.length, 9),
    [stops.length]
  );

  const isPinnedHere =
    pinnedLeadDays !== null &&
    currentStop &&
    Math.abs(pinnedLeadDays - currentStop.leadDays) < 0.01;

  const pinnedLabel =
    pinnedLeadDays !== null
      ? formatLeadShort(pinnedLeadDays * 24, locale)
      : "";

  return (
    <section className="scrubber-dock" aria-label={t.scrubber.aria}>
      <div className="scrubber-top">
        <div className="scrubber-title-group">
          <span className="panel-label">
            <History size={14} />
            {t.scrubber.rulerLabel}
          </span>
          {currentStop ? (
            <>
              <span className="run-readout mono" id="scrubber-active-label">
                {formatLeadLabel(currentStop.leadHours, locale)}
              </span>
              {rulerMode === "as_of_cursor" ? (
                <span
                  className="run-issued-meta mono"
                  id="scrubber-cursor-readout"
                >
                  {t.scrubber.viewingAsOf}{" "}
                  <strong>
                    {formatCursorReadout(
                      cursorIso,
                      cursorHourIso,
                      granularity,
                      rulerStep,
                      t.bcp47
                    )}
                  </strong>
                </span>
              ) : (
                <span className="run-issued-meta mono hide-sm">
                  {t.scrubber.issuedApprox}{" "}
                  {currentStop.targetIssuedAt.slice(0, 16).replace("T", " ")}{" "}
                  UTC
                </span>
              )}
              {activeRunLabel && (
                <span
                  className="source-tag mono hide-sm"
                  id="scrubber-source-run-tag"
                  title={`${t.scrubber.sourceRun} ${activeRunLabel}`}
                >
                  {t.scrubber.sourceRun} {activeRunLabel}
                </span>
              )}
            </>
          ) : (
            <span className="run-issued-meta">{t.scrubber.noRuns}</span>
          )}
        </div>

        <div className="playback-controls">
          <div
            className="segmented"
            role="group"
            aria-label={t.timeline.rulerStep}
            title={t.timeline.rulerStepHint}
          >
            {RULER_STEP_OPTIONS.map((stepOpt) => (
              <button
                key={stepOpt}
                id={`scrubber-step-${stepOpt}`}
                type="button"
                className={`segmented-btn mono ${rulerStep === stepOpt ? "active" : ""}`}
                onClick={() => onRulerStepChange(stepOpt)}
                title={t.timeline.rulerStepDescriptions[stepOpt]}
              >
                {t.timeline.rulerStepLabels[stepOpt]}
              </button>
            ))}
          </div>

          <div
            className="segmented"
            role="group"
            aria-label={t.scrubber.rulerModeAria}
          >
            <button
              id="ruler-mode-fixed"
              type="button"
              className={`segmented-btn ${rulerMode === "fixed_now" ? "active" : ""}`}
              onClick={() => onRulerModeChange("fixed_now")}
              title={t.scrubber.fixedTodayTitle}
            >
              <Crosshair size={12} />
              {t.scrubber.fixedTodayShort}
            </button>
            <button
              id="ruler-mode-asof"
              type="button"
              className={`segmented-btn ${rulerMode === "as_of_cursor" ? "active" : ""}`}
              onClick={() => onRulerModeChange("as_of_cursor")}
              title={t.scrubber.asOfDayTitle}
            >
              <History size={12} />
              {t.scrubber.asOfDayShort}
            </button>
          </div>

          <button
            id="scrubber-step-back"
            type="button"
            className="btn btn-sm"
            disabled={safeIndex <= 0}
            onClick={() => onIndexChange(Math.max(0, safeIndex - 1))}
            title={t.scrubber.earlierTitle}
          >
            <SkipBack size={13} />
            <span className="hide-sm">{t.scrubber.earlier}</span>
          </button>

          <button
            id="scrubber-play-pause"
            type="button"
            className="btn btn-sm btn-primary"
            disabled={stops.length <= 1}
            onClick={onTogglePlay}
            title={t.scrubber.playTitle}
          >
            {isPlaying ? <Pause size={13} /> : <Play size={13} />}
            {isPlaying ? t.scrubber.pause : t.scrubber.play}
          </button>

          <button
            id="scrubber-step-forward"
            type="button"
            className="btn btn-sm"
            disabled={safeIndex >= stops.length - 1}
            onClick={() =>
              onIndexChange(Math.min(stops.length - 1, safeIndex + 1))
            }
            title={t.scrubber.newerTitle}
          >
            <span className="hide-sm">{t.scrubber.newer}</span>
            <SkipForward size={13} />
          </button>

          <button
            id="scrubber-speed-btn"
            type="button"
            className="btn btn-sm mono"
            onClick={onCycleSpeed}
            title={t.scrubber.speedTitle}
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
                ? t.scrubber.collapseFooterTitle
                : t.scrubber.expandFooterTitle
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
            aria-label={t.scrubber.sliderAria}
          />

          <div className="scrubber-ticks">
            {tickIndices.map((idx) => {
              const stop = stops[idx];
              if (!stop) return null;
              return (
                <button
                  key={`${stop.leadHours}-${idx}`}
                  id={`scrubber-tick-${idx}`}
                  type="button"
                  className={`tick-btn mono ${idx === safeIndex ? "active" : ""}`}
                  onClick={() => onIndexChange(idx)}
                >
                  {formatLeadShort(stop.leadHours, locale)}
                </button>
              );
            })}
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
              {t.scrubber.latestRef}
            </button>

            <button
              id="overlay-toggle-actuals"
              type="button"
              className={`btn btn-sm ${showActualOverlay ? "btn-active" : ""}`}
              onClick={onToggleActuals}
            >
              {showActualOverlay ? <Eye size={13} /> : <EyeOff size={13} />}
              {t.scrubber.observedActuals}
            </button>

            <button
              id="overlay-toggle-fan"
              type="button"
              className={`btn btn-sm ${showRunFan ? "btn-active" : ""}`}
              onClick={onToggleRunFan}
              title={t.scrubber.runFanTitle}
            >
              <Waves size={13} />
              {t.scrubber.runFan}
            </button>

            <button
              id="overlay-toggle-pin"
              type="button"
              className={`btn btn-sm ${pinnedLeadDays !== null ? "btn-active" : ""}`}
              onClick={onTogglePin}
              disabled={!currentStop}
              title={
                pinnedLeadDays !== null
                  ? t.scrubber.unpinTitle
                  : t.scrubber.pinTitle
              }
            >
              {pinnedLeadDays !== null ? (
                <PinOff size={13} />
              ) : (
                <Pin size={13} />
              )}
              {pinnedLeadDays !== null
                ? isPinnedHere
                  ? t.scrubber.pinnedClear
                  : t.scrubber.pinnedAt(pinnedLabel)
                : t.scrubber.pinRun}
            </button>
          </div>

          <div className="kpi-strip">
            <span
              className="kpi-item"
              title={t.scrubber.avgDriftTitle(primaryText.label)}
            >
              <span>{t.scrubber.avgDrift(primaryText.shortLabel)}</span>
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
              <span className="kpi-item" title={t.scrubber.biggestFlipTitle}>
                <span>
                  {t.scrubber.biggestFlip(
                    formatFlipDate(primaryDriftStats.biggestFlip.time, t.bcp47)
                  )}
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
                <span className="kpi-item" title={t.scrubber.pastMaeTitle}>
                  <span>{t.scrubber.pastMae}</span>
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
              <span className="kpi-item" title={t.scrubber.stabilityTitle}>
                <span>{t.scrubber.stability}</span>
                <span className="kpi-val mono">{stabilityScore}%</span>
              </span>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
