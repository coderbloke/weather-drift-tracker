"use client";

import { Fragment, useMemo } from "react";
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  computeRunDriftStats,
  computeRunVolatility,
  computeStabilityScore,
  selectLatestRun,
  selectRunAsOf,
} from "@/lib/domain/analytics";
import {
  convertMetricValue,
  formatMetricDelta,
  formatMetricValue,
  getMetricUnit,
  METRIC_DEFINITIONS,
  type MetricChartGroup,
} from "@/lib/domain/metrics";
import type {
  Granularity,
  MetricKey,
  ProviderBundle,
  RulerMode,
  UnitSystem,
  WeatherDataPoint,
} from "@/lib/domain/types";
import {
  formatLeadShort,
  formatRunLabel,
  getLocalizedGroupTitle,
} from "@/lib/i18n";
import { useI18n } from "@/lib/i18n/I18nProvider";

interface MetricChartCardProps {
  group: MetricChartGroup;
  granularity: Granularity;
  units: UnitSystem;
  timelineTimes: string[];
  cursorIso: string;
  realNowIso: string;
  showRealNowMarker: boolean;
  rulerMode: RulerMode;
  observed: WeatherDataPoint[];
  bundles: ProviderBundle[];
  scrubLeadDays: number;
  pinnedLeadDays: number | null;
  showLatestOverlay: boolean;
  showActualOverlay: boolean;
  showRunFan: boolean;
}

type ChartRow = {
  time: string;
  label: string;
  isBeforeCursor: boolean;
  isRealPast: boolean;
  [seriesKey: string]: string | number | boolean | null | undefined;
};

const METRIC_DASH_PATTERNS: Array<string | undefined> = [
  undefined,
  "7 3",
  "3 3",
  "10 3 2 3",
  "4 2 1 2",
];

function formatAxisTick(
  timeIso: string,
  granularity: Granularity,
  bcp47: string,
  hourShort: string
): string {
  if (granularity === "daily") {
    const dt = new Date(`${timeIso}T12:00:00Z`);
    if (Number.isNaN(dt.getTime())) return timeIso.slice(5);
    return dt.toLocaleDateString(bcp47, {
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    });
  }
  const hr = timeIso.slice(11, 13);
  if (hr === "00" || hr === "12") {
    const dt = new Date(`${timeIso.slice(0, 10)}T12:00:00Z`);
    const dayStr = Number.isNaN(dt.getTime())
      ? timeIso.slice(5, 10)
      : dt.toLocaleDateString(bcp47, {
          month: "short",
          day: "numeric",
          timeZone: "UTC",
        });
    return `${dayStr} ${hr}${hourShort}`;
  }
  return `${hr}:00`;
}

function formatTooltipHeader(
  timeIso: string,
  granularity: Granularity,
  bcp47: string
): string {
  if (granularity === "daily") {
    const dt = new Date(`${timeIso}T12:00:00Z`);
    if (Number.isNaN(dt.getTime())) return timeIso;
    return dt.toLocaleDateString(bcp47, {
      weekday: "short",
      month: "short",
      day: "numeric",
      year: "numeric",
      timeZone: "UTC",
    });
  }
  const dt = new Date(`${timeIso.slice(0, 10)}T12:00:00Z`);
  const dayStr = Number.isNaN(dt.getTime())
    ? timeIso.slice(0, 10)
    : dt.toLocaleDateString(bcp47, {
        weekday: "short",
        month: "short",
        day: "numeric",
        timeZone: "UTC",
      });
  return `${dayStr} · ${timeIso.slice(11, 16)}`;
}

function formatCursorShort(
  timeIso: string,
  granularity: Granularity,
  bcp47: string,
  hourShort: string
): string {
  const dt = new Date(`${timeIso.slice(0, 10)}T12:00:00Z`);
  const dayStr = Number.isNaN(dt.getTime())
    ? timeIso.slice(5, 10)
    : dt.toLocaleDateString(bcp47, {
        month: "short",
        day: "numeric",
        timeZone: "UTC",
      });
  if (granularity === "daily") return dayStr;
  return `${dayStr} ${timeIso.slice(11, 13)}${hourShort}`;
}

function indexMetric(
  points: WeatherDataPoint[] | undefined,
  metricKey: MetricKey
): Map<string, number | null> {
  const map = new Map<string, number | null>();
  if (!points) return map;
  for (const pt of points) {
    const v = pt.values[metricKey];
    map.set(pt.time, typeof v === "number" && !Number.isNaN(v) ? v : null);
  }
  return map;
}

interface RenderSeriesMeta {
  id: string;
  metricKey: MetricKey;
  metricShortLabel: string;
  providerId: string;
  providerShortName: string;
  scrubLabel: string;
  color: string;
  dashPattern?: string;
  hasDistinctLatest: boolean;
  scrubKey: string;
  latestKey: string;
  pinnedKey: string;
  rawScrubKey: string;
  rawLatestKey: string;
  rawPinnedKey: string;
}

export function MetricChartCard({
  group,
  granularity,
  units,
  timelineTimes,
  cursorIso,
  realNowIso,
  showRealNowMarker,
  rulerMode,
  observed,
  bundles,
  scrubLeadDays,
  pinnedLeadDays,
  showLatestOverlay,
  showActualOverlay,
  showRunFan,
}: MetricChartCardProps) {
  const { locale, t } = useI18n();
  const primaryMetric = group.primaryMetric;
  const primaryLoc = t.metrics[primaryMetric];
  const groupTitle = getLocalizedGroupTitle(group, t);
  const unitLabel = getMetricUnit(primaryMetric, units);
  const primaryBundle = bundles[0] ?? null;
  const isMultiMetric = group.metrics.length > 1;
  const isMultiProvider = bundles.length > 1;

  const {
    rows,
    cursorReferenceLabel,
    realNowReferenceLabel,
    firstLabel,
    hasAnyData,
    driftStats,
    stabilityScore,
    fanSeriesMeta,
    seriesMeta,
  } = useMemo(() => {
    const allowedSet = new Set(timelineTimes);

    const observedMaps = new Map<MetricKey, Map<string, number | null>>();
    for (const mKey of group.metrics) {
      observedMaps.set(mKey, indexMetric(observed, mKey));
    }

    const providerRuns = bundles.map((bundle) => {
      const scrubbed = selectRunAsOf(bundle.runs, scrubLeadDays);
      const latest = selectLatestRun(bundle.runs);
      const pinned =
        pinnedLeadDays !== null
          ? selectRunAsOf(bundle.runs, pinnedLeadDays)
          : null;

      const scrubbedMaps = new Map<MetricKey, Map<string, number | null>>();
      const latestMaps = new Map<MetricKey, Map<string, number | null>>();
      const pinnedMaps = new Map<MetricKey, Map<string, number | null>>();
      for (const mKey of group.metrics) {
        scrubbedMaps.set(mKey, indexMetric(scrubbed?.points, mKey));
        latestMaps.set(mKey, indexMetric(latest?.points, mKey));
        pinnedMaps.set(mKey, indexMetric(pinned?.points, mKey));
      }

      return {
        bundle,
        scrubbed,
        latest,
        pinned,
        scrubbedMaps,
        latestMaps,
        pinnedMaps,
      };
    });

    const fanRuns = showRunFan && primaryBundle ? primaryBundle.runs : [];
    const builtFanMeta: Array<{
      key: string;
      metricKey: MetricKey;
      color: string;
      map: Map<string, number | null>;
    }> = [];

    for (const mKey of group.metrics) {
      const mColor = isMultiMetric
        ? METRIC_DEFINITIONS[mKey].seriesColor
        : primaryBundle?.color ?? "#64748b";
      for (const run of fanRuns) {
        builtFanMeta.push({
          key: `fan__${mKey}__${run.runId}`,
          metricKey: mKey,
          color: mColor,
          map: indexMetric(run.points, mKey),
        });
      }
    }

    const cursorRef = timelineTimes.includes(cursorIso)
      ? cursorIso
      : timelineTimes.reduce<string | null>(
          (acc, tm) => (tm <= cursorIso ? tm : acc),
          null
        );

    const realNowRef =
      showRealNowMarker && timelineTimes.includes(realNowIso)
        ? realNowIso
        : null;

    const builtSeriesMeta: RenderSeriesMeta[] = [];
    group.metrics.forEach((mKey, metricIdx) => {
      const mDef = METRIC_DEFINITIONS[mKey];
      const mLoc = t.metrics[mKey];
      for (const pr of providerRuns) {
        const pid = pr.bundle.providerId;
        const color =
          isMultiMetric && !isMultiProvider
            ? mDef.seriesColor
            : pr.bundle.color;
        const dashPattern =
          isMultiMetric && isMultiProvider
            ? METRIC_DASH_PATTERNS[metricIdx % METRIC_DASH_PATTERNS.length]
            : undefined;

        builtSeriesMeta.push({
          id: `${mKey}__${pid}`,
          metricKey: mKey,
          metricShortLabel: mLoc.shortLabel,
          providerId: pid,
          providerShortName: pr.bundle.shortName,
          scrubLabel: pr.scrubbed
            ? formatRunLabel(pr.scrubbed, locale)
            : t.scrubber.noRuns,
          color,
          dashPattern,
          hasDistinctLatest: Boolean(
            pr.scrubbed && pr.latest && pr.scrubbed.runId !== pr.latest.runId
          ),
          scrubKey: `scrub__${mKey}__${pid}`,
          latestKey: `latest__${mKey}__${pid}`,
          pinnedKey: `pinned__${mKey}__${pid}`,
          rawScrubKey: `raw_scrub__${mKey}__${pid}`,
          rawLatestKey: `raw_latest__${mKey}__${pid}`,
          rawPinnedKey: `raw_pinned__${mKey}__${pid}`,
        });
      }
    });

    const builtRows: ChartRow[] = timelineTimes.map((time) => {
      const row: ChartRow = {
        time,
        label: formatAxisTick(time, granularity, t.bcp47, t.timeline.hourShort),
        isBeforeCursor: time <= cursorIso,
        isRealPast: time <= realNowIso,
      };

      for (const mKey of group.metrics) {
        const rawActual = observedMaps.get(mKey)?.get(time) ?? null;
        row[`actual__${mKey}`] = convertMetricValue(mKey, rawActual, units);
        row[`raw_actual__${mKey}`] = rawActual;

        for (const pr of providerRuns) {
          const pid = pr.bundle.providerId;
          const rawScrub = pr.scrubbedMaps.get(mKey)?.get(time) ?? null;
          const rawLatest = pr.latestMaps.get(mKey)?.get(time) ?? null;
          const rawPinned = pr.pinnedMaps.get(mKey)?.get(time) ?? null;

          row[`scrub__${mKey}__${pid}`] = convertMetricValue(
            mKey,
            rawScrub,
            units
          );
          row[`latest__${mKey}__${pid}`] = convertMetricValue(
            mKey,
            rawLatest,
            units
          );
          row[`pinned__${mKey}__${pid}`] = convertMetricValue(
            mKey,
            rawPinned,
            units
          );
          row[`raw_scrub__${mKey}__${pid}`] = rawScrub;
          row[`raw_latest__${mKey}__${pid}`] = rawLatest;
          row[`raw_pinned__${mKey}__${pid}`] = rawPinned;
        }
      }

      for (const fm of builtFanMeta) {
        row[fm.key] = convertMetricValue(
          fm.metricKey,
          fm.map.get(time) ?? null,
          units
        );
      }

      return row;
    });

    const foundData = builtRows.some((row) =>
      group.metrics.some((mKey) => {
        if (row[`actual__${mKey}`] !== null) return true;
        return providerRuns.some(
          (pr) =>
            row[`scrub__${mKey}__${pr.bundle.providerId}`] !== null ||
            row[`latest__${mKey}__${pr.bundle.providerId}`] !== null
        );
      })
    );

    const primaryScrubbed = primaryBundle
      ? selectRunAsOf(primaryBundle.runs, scrubLeadDays)
      : null;
    const primaryLatest = primaryBundle
      ? selectLatestRun(primaryBundle.runs)
      : null;

    const stats = computeRunDriftStats(
      primaryScrubbed,
      primaryLatest,
      observed,
      primaryMetric,
      allowedSet
    );

    const volatility = primaryBundle
      ? computeRunVolatility(primaryBundle.runs, timelineTimes, primaryMetric)
      : [];
    const stability = computeStabilityScore(volatility, primaryMetric);

    return {
      rows: builtRows,
      cursorReferenceLabel: cursorRef,
      realNowReferenceLabel: realNowRef,
      firstLabel: timelineTimes[0] ?? null,
      hasAnyData: foundData,
      driftStats: stats,
      stabilityScore: stability,
      fanSeriesMeta: builtFanMeta,
      seriesMeta: builtSeriesMeta,
    };
  }, [
    bundles,
    cursorIso,
    granularity,
    group.metrics,
    isMultiMetric,
    isMultiProvider,
    locale,
    observed,
    pinnedLeadDays,
    primaryBundle,
    primaryMetric,
    realNowIso,
    scrubLeadDays,
    showRealNowMarker,
    showRunFan,
    t,
    timelineTimes,
    units,
  ]);

  const yDomain: [number | string, number | string] = group.domain
    ? group.domain
    : group.nonNegative
      ? [0, "auto"]
      : ["auto", "auto"];

  const isBarGroup = group.chartStyle === "bar";
  const isAreaGroup = group.chartStyle === "area";

  const cursorLabelText =
    rulerMode === "fixed_now"
      ? t.chart.now
      : scrubLeadDays <= 0
        ? t.chart.nowD0
        : `${formatLeadShort(scrubLeadDays * 24, locale)} · ${formatCursorShort(
            cursorIso,
            granularity,
            t.bcp47,
            t.timeline.hourShort
          )}`;

  return (
    <article className="chart-card" id={`chart-card-${group.id}`}>
      <div className="chart-card-head">
        <div>
          <h2 className="chart-title">
            {groupTitle}
            <span className="chart-unit mono">{unitLabel}</span>
          </h2>
          {isMultiMetric ? (
            <div className="chart-metric-pills">
              {group.metrics.map((mKey) => {
                const mDef = METRIC_DEFINITIONS[mKey];
                const mLoc = t.metrics[mKey];
                return (
                  <span key={mKey} className="chart-metric-pill">
                    {!isMultiProvider && (
                      <span
                        className="color-dot"
                        style={{ backgroundColor: mDef.seriesColor }}
                      />
                    )}
                    {mLoc.shortLabel}
                  </span>
                );
              })}
            </div>
          ) : (
            <p className="chart-desc">{primaryLoc.description}</p>
          )}
        </div>

        <div className="chart-badges">
          {driftStats.avgShiftFromScrubbed !== null && (
            <span
              className="stat-badge mono"
              title={t.chart.deltaLatestTitle(primaryLoc.label)}
            >
              {isMultiMetric ? `${primaryLoc.shortLabel} ` : ""}
              {t.chart.deltaLatest}{" "}
              <strong>
                {formatMetricDelta(
                  primaryMetric,
                  driftStats.avgShiftFromScrubbed,
                  units
                )}
              </strong>
            </span>
          )}
          {driftStats.maeVsActual !== null && (
            <span
              className="stat-badge mono"
              title={t.chart.maeTitle(primaryLoc.label)}
            >
              {t.chart.mae}{" "}
              <strong>
                {formatMetricValue(
                  primaryMetric,
                  driftStats.maeVsActual,
                  units
                )}
              </strong>
            </span>
          )}
          {stabilityScore !== null && (
            <span
              className="stat-badge mono"
              title={t.chart.stabilityTitle(primaryLoc.label)}
            >
              {t.chart.stability} <strong>{stabilityScore}%</strong>
            </span>
          )}
        </div>
      </div>

      {!hasAnyData ? (
        <div className="empty-state">
          {t.chart.noDataPrefix} <strong>{groupTitle}</strong>{" "}
          {t.chart.noDataSuffix}
        </div>
      ) : (
        <div className="chart-body">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={rows}
              syncId="weather-drift-sync"
              margin={{ top: 10, right: 14, left: -8, bottom: 2 }}
            >
              <CartesianGrid
                stroke="var(--grid-stroke)"
                strokeDasharray="3 3"
                vertical={false}
              />

              {firstLabel &&
                cursorReferenceLabel &&
                firstLabel !== cursorReferenceLabel && (
                  <ReferenceArea
                    x1={firstLabel}
                    x2={cursorReferenceLabel}
                    fill="var(--bg-past-zone)"
                    ifOverflow="extendDomain"
                  />
                )}

              <XAxis
                dataKey="time"
                tickFormatter={(val: string) =>
                  formatAxisTick(val, granularity, t.bcp47, t.timeline.hourShort)
                }
                tick={{ fontSize: 11, fill: "var(--text-muted)" }}
                axisLine={{ stroke: "var(--border-hairline)" }}
                tickLine={false}
                minTickGap={granularity === "hourly" ? 28 : 18}
              />

              <YAxis
                domain={yDomain}
                tick={{ fontSize: 11, fill: "var(--text-muted)" }}
                axisLine={false}
                tickLine={false}
                width={48}
                tickFormatter={(val: number) =>
                  Number.isFinite(val)
                    ? val.toFixed(group.decimals === 0 ? 0 : 1)
                    : ""
                }
              />

              <Tooltip
                isAnimationActive={false}
                content={({ active, payload }) => {
                  if (!active || !payload || payload.length === 0) return null;
                  const row = payload[0]?.payload as ChartRow | undefined;
                  if (!row) return null;

                  const badgeText =
                    rulerMode === "fixed_now"
                      ? row.isRealPast
                        ? t.chart.badgeObserved
                        : t.chart.badgeForecast
                      : row.isBeforeCursor
                        ? t.chart.badgeBeforeRun
                        : row.isRealPast
                          ? t.chart.badgePastForecast
                          : t.chart.badgeForecast;

                  const badgeColor =
                    rulerMode === "fixed_now"
                      ? row.isRealPast
                        ? "var(--text-muted)"
                        : "var(--accent-primary)"
                      : row.isBeforeCursor
                        ? "var(--text-muted)"
                        : row.isRealPast
                          ? "var(--pinned-line)"
                          : "var(--accent-primary)";

                  return (
                    <div className="drift-tooltip">
                      <div className="drift-tooltip-time">
                        <span>
                          {formatTooltipHeader(row.time, granularity, t.bcp47)}
                        </span>
                        <span
                          className="mono"
                          style={{ fontSize: "0.66rem", color: badgeColor }}
                        >
                          {badgeText}
                        </span>
                      </div>

                      {group.metrics.map((mKey, mIdx) => {
                        const mDef = METRIC_DEFINITIONS[mKey];
                        const mLoc = t.metrics[mKey];
                        const rawActual = row[`raw_actual__${mKey}`] as
                          | number
                          | null
                          | undefined;
                        const metricSeries = seriesMeta.filter(
                          (s) => s.metricKey === mKey
                        );

                        if (
                          isMultiMetric &&
                          !isMultiProvider &&
                          metricSeries.length === 1
                        ) {
                          const series = metricSeries[0];
                          const rawScrub = row[series.rawScrubKey] as
                            | number
                            | null
                            | undefined;
                          const rawLatest = row[series.rawLatestKey] as
                            | number
                            | null
                            | undefined;
                          const deltaLatest =
                            typeof rawScrub === "number" &&
                            typeof rawLatest === "number"
                              ? rawLatest - rawScrub
                              : null;

                          return (
                            <div
                              key={mKey}
                              className={
                                mIdx > 0
                                  ? "drift-tooltip-compact-item"
                                  : undefined
                              }
                            >
                              <div className="drift-tooltip-row">
                                <span className="drift-tooltip-name">
                                  <span
                                    className="color-dot"
                                    style={{
                                      backgroundColor: mDef.seriesColor,
                                    }}
                                  />
                                  {mLoc.shortLabel}
                                </span>
                                <span className="mono">
                                  <strong>
                                    {formatMetricValue(mKey, rawScrub, units)}
                                  </strong>
                                  {showLatestOverlay &&
                                    series.hasDistinctLatest &&
                                    deltaLatest !== null && (
                                      <span
                                        style={{
                                          marginLeft: 5,
                                          fontSize: "0.72rem",
                                        }}
                                        className={
                                          deltaLatest > 0.05
                                            ? "delta-pos"
                                            : deltaLatest < -0.05
                                              ? "delta-neg"
                                              : ""
                                        }
                                      >
                                        (
                                        {formatMetricDelta(
                                          mKey,
                                          deltaLatest,
                                          units,
                                          false
                                        )}
                                        )
                                      </span>
                                    )}
                                  {showActualOverlay &&
                                    rawActual !== null &&
                                    rawActual !== undefined && (
                                      <span
                                        style={{
                                          marginLeft: 6,
                                          fontSize: "0.7rem",
                                          color: "var(--text-muted)",
                                        }}
                                      >
                                        {t.chart.actualShort}{" "}
                                        {formatMetricValue(
                                          mKey,
                                          rawActual,
                                          units,
                                          false
                                        )}
                                      </span>
                                    )}
                                </span>
                              </div>
                            </div>
                          );
                        }

                        return (
                          <div
                            key={mKey}
                            className={
                              isMultiMetric && mIdx > 0
                                ? "drift-tooltip-section"
                                : undefined
                            }
                          >
                            {isMultiMetric && (
                              <div className="drift-tooltip-metric-head">
                                {!isMultiProvider && (
                                  <span
                                    className="color-dot"
                                    style={{
                                      backgroundColor: mDef.seriesColor,
                                    }}
                                  />
                                )}
                                <span>{mLoc.shortLabel}</span>
                              </div>
                            )}

                            {showActualOverlay &&
                              rawActual !== null &&
                              rawActual !== undefined && (
                                <div className="drift-tooltip-row">
                                  <span className="drift-tooltip-name">
                                    <span
                                      className="color-dot"
                                      style={{
                                        backgroundColor: "var(--actual-line)",
                                      }}
                                    />
                                    {t.chart.observedActual}
                                  </span>
                                  <strong className="mono">
                                    {formatMetricValue(mKey, rawActual, units)}
                                  </strong>
                                </div>
                              )}

                            {metricSeries.map((series) => {
                              const rawScrub = row[series.rawScrubKey] as
                                | number
                                | null
                                | undefined;
                              const rawLatest = row[series.rawLatestKey] as
                                | number
                                | null
                                | undefined;
                              const rawPinned = row[series.rawPinnedKey] as
                                | number
                                | null
                                | undefined;

                              const deltaLatest =
                                typeof rawScrub === "number" &&
                                typeof rawLatest === "number"
                                  ? rawLatest - rawScrub
                                  : null;

                              return (
                                <div key={series.id} style={{ marginTop: 2 }}>
                                  <div className="drift-tooltip-row">
                                    <span className="drift-tooltip-name">
                                      <span
                                        className="color-dot"
                                        style={{
                                          backgroundColor: series.color,
                                        }}
                                      />
                                      {series.providerShortName} (
                                      {t.chart.scrubbedTag})
                                    </span>
                                    <strong className="mono">
                                      {formatMetricValue(
                                        mKey,
                                        rawScrub,
                                        units
                                      )}
                                    </strong>
                                  </div>

                                  {showLatestOverlay &&
                                    series.hasDistinctLatest &&
                                    rawLatest !== null &&
                                    rawLatest !== undefined && (
                                      <div
                                        className="drift-tooltip-row"
                                        style={{
                                          paddingLeft: 14,
                                          opacity: 0.85,
                                        }}
                                      >
                                        <span className="drift-tooltip-name">
                                          {t.chart.latestRef}
                                        </span>
                                        <span className="mono">
                                          {formatMetricValue(
                                            mKey,
                                            rawLatest,
                                            units
                                          )}
                                          {deltaLatest !== null && (
                                            <span
                                              style={{
                                                marginLeft: 6,
                                                fontWeight: 600,
                                              }}
                                              className={
                                                deltaLatest > 0.05
                                                  ? "delta-pos"
                                                  : deltaLatest < -0.05
                                                    ? "delta-neg"
                                                    : ""
                                              }
                                            >
                                              (
                                              {formatMetricDelta(
                                                mKey,
                                                deltaLatest,
                                                units,
                                                false
                                              )}
                                              )
                                            </span>
                                          )}
                                        </span>
                                      </div>
                                    )}

                                  {pinnedLeadDays !== null &&
                                    rawPinned !== null &&
                                    rawPinned !== undefined &&
                                    series.providerId ===
                                      primaryBundle?.providerId && (
                                      <div
                                        className="drift-tooltip-row"
                                        style={{
                                          paddingLeft: 14,
                                          opacity: 0.85,
                                        }}
                                      >
                                        <span className="drift-tooltip-name">
                                          {t.chart.pinnedRun}
                                        </span>
                                        <span className="mono">
                                          {formatMetricValue(
                                            mKey,
                                            rawPinned,
                                            units
                                          )}
                                        </span>
                                      </div>
                                    )}
                                </div>
                              );
                            })}
                          </div>
                        );
                      })}
                    </div>
                  );
                }}
              />

              {realNowReferenceLabel && (
                <ReferenceLine
                  x={realNowReferenceLabel}
                  stroke="var(--text-muted)"
                  strokeDasharray="2 4"
                  strokeWidth={1.2}
                  strokeOpacity={0.75}
                  label={{
                    value: t.chart.realNow,
                    position: "insideTopLeft",
                    fill: "var(--text-muted)",
                    fontSize: 9.5,
                    fontWeight: 600,
                  }}
                />
              )}

              {cursorReferenceLabel && (
                <ReferenceLine
                  x={cursorReferenceLabel}
                  stroke="var(--now-line)"
                  strokeDasharray="4 3"
                  strokeWidth={1.6}
                  label={{
                    value: cursorLabelText,
                    position: "insideTopRight",
                    fill: "var(--now-line)",
                    fontSize: 10,
                    fontWeight: 700,
                  }}
                />
              )}

              {fanSeriesMeta.map((fan) => (
                <Line
                  key={fan.key}
                  type="monotone"
                  dataKey={fan.key}
                  stroke={fan.color}
                  strokeOpacity={isMultiMetric ? 0.13 : 0.18}
                  strokeWidth={1.1}
                  dot={false}
                  activeDot={false}
                  connectNulls
                  isAnimationActive={false}
                />
              ))}

              {showLatestOverlay &&
                seriesMeta.map((series) =>
                  series.hasDistinctLatest ? (
                    <Line
                      key={`latest-${series.id}`}
                      type="monotone"
                      dataKey={series.latestKey}
                      stroke={
                        !isMultiMetric && !isMultiProvider
                          ? "var(--latest-line)"
                          : series.color
                      }
                      strokeOpacity={
                        !isMultiMetric && !isMultiProvider ? 0.9 : 0.5
                      }
                      strokeWidth={1.7}
                      strokeDasharray="5 4"
                      dot={false}
                      connectNulls
                      isAnimationActive={false}
                    />
                  ) : null
                )}

              {pinnedLeadDays !== null &&
                primaryBundle &&
                seriesMeta
                  .filter((s) => s.providerId === primaryBundle.providerId)
                  .map((series) => (
                    <Line
                      key={`pinned-${series.id}`}
                      type="monotone"
                      dataKey={series.pinnedKey}
                      stroke={
                        isMultiMetric ? series.color : "var(--pinned-line)"
                      }
                      strokeOpacity={0.82}
                      strokeWidth={1.9}
                      strokeDasharray="2 3"
                      dot={false}
                      connectNulls
                      isAnimationActive={false}
                    />
                  ))}

              {seriesMeta.map((series) => {
                if (isBarGroup && !isMultiProvider) {
                  return (
                    <Bar
                      key={series.scrubKey}
                      dataKey={series.scrubKey}
                      fill={series.color}
                      fillOpacity={0.78}
                      radius={[3, 3, 0, 0]}
                      maxBarSize={isMultiMetric ? 16 : 24}
                      isAnimationActive={false}
                    />
                  );
                }
                if (isAreaGroup && !isMultiProvider) {
                  return (
                    <Area
                      key={series.scrubKey}
                      type="monotone"
                      dataKey={series.scrubKey}
                      stroke={series.color}
                      strokeWidth={2.2}
                      fill={series.color}
                      fillOpacity={isMultiMetric ? 0.08 : 0.14}
                      dot={granularity === "daily" ? { r: 2.3 } : false}
                      connectNulls
                      isAnimationActive={false}
                    />
                  );
                }
                return (
                  <Line
                    key={series.scrubKey}
                    type="monotone"
                    dataKey={series.scrubKey}
                    stroke={series.color}
                    strokeWidth={2.4}
                    strokeDasharray={series.dashPattern}
                    dot={
                      granularity === "daily"
                        ? { r: 2.6, strokeWidth: 1 }
                        : false
                    }
                    activeDot={{ r: 5 }}
                    connectNulls
                    isAnimationActive={false}
                  />
                );
              })}

              {showActualOverlay &&
                group.metrics.map((mKey) => {
                  const mColor = METRIC_DEFINITIONS[mKey].seriesColor;
                  const actualKey = `actual__${mKey}`;
                  if (!isMultiMetric) {
                    return (
                      <Line
                        key={actualKey}
                        type="monotone"
                        dataKey={actualKey}
                        stroke="var(--actual-line)"
                        strokeWidth={2.2}
                        dot={
                          granularity === "daily"
                            ? { r: 3.2, fill: "var(--actual-line)" }
                            : false
                        }
                        activeDot={{ r: 5 }}
                        connectNulls
                        isAnimationActive={false}
                      />
                    );
                  }
                  return (
                    <Fragment key={actualKey}>
                      <Line
                        type="monotone"
                        dataKey={actualKey}
                        stroke={mColor}
                        strokeOpacity={0.32}
                        strokeWidth={5.2}
                        dot={false}
                        activeDot={false}
                        connectNulls
                        isAnimationActive={false}
                      />
                      <Line
                        type="monotone"
                        dataKey={actualKey}
                        stroke="var(--actual-line)"
                        strokeWidth={1.6}
                        dot={
                          granularity === "daily"
                            ? {
                                r: 3,
                                fill: mColor,
                                stroke: "var(--actual-line)",
                                strokeWidth: 1.4,
                              }
                            : false
                        }
                        activeDot={{ r: 5 }}
                        connectNulls
                        isAnimationActive={false}
                      />
                    </Fragment>
                  );
                })}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}

      <div className="chart-legend">
        {seriesMeta.map((s) => (
          <span key={s.id} className="legend-item">
            <span
              className="legend-swatch"
              style={{
                backgroundColor: s.dashPattern ? "transparent" : s.color,
                borderTop: s.dashPattern
                  ? `2px dashed ${s.color}`
                  : undefined,
                height: s.dashPattern ? 0 : 3,
              }}
            />
            {isMultiMetric
              ? isMultiProvider
                ? `${s.providerShortName} · ${s.metricShortLabel}`
                : `${s.metricShortLabel} (${s.scrubLabel})`
              : `${s.providerShortName} (${s.scrubLabel})`}
          </span>
        ))}
        {showLatestOverlay && (
          <span className="legend-item">
            <span className="legend-swatch dashed" />
            {t.chart.latestRef}
          </span>
        )}
        {showActualOverlay && (
          <span className="legend-item">
            <span className="legend-swatch actual" />
            {t.chart.observedActual}
          </span>
        )}
        {pinnedLeadDays !== null && (
          <span className="legend-item">
            <span className="legend-swatch pinned" />
            {t.chart.pinnedBaseline}
          </span>
        )}
      </div>
    </article>
  );
}
