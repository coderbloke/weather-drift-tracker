"use client";

import { useMemo } from "react";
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
  selectClosestRun,
  selectLatestRun,
} from "@/lib/domain/analytics";
import {
  convertMetricValue,
  formatMetricDelta,
  formatMetricValue,
  getMetricUnit,
  METRIC_DEFINITIONS,
} from "@/lib/domain/metrics";
import type {
  Granularity,
  MetricKey,
  ProviderBundle,
  UnitSystem,
  WeatherDataPoint,
} from "@/lib/domain/types";

interface MetricChartCardProps {
  metricKey: MetricKey;
  granularity: Granularity;
  units: UnitSystem;
  timelineTimes: string[];
  nowIso: string;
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
  isPast: boolean;
  actual: number | null;
  [seriesKey: string]: string | number | boolean | null | undefined;
};

function formatAxisTick(timeIso: string, granularity: Granularity): string {
  if (granularity === "daily") {
    const dt = new Date(`${timeIso}T12:00:00Z`);
    if (Number.isNaN(dt.getTime())) return timeIso.slice(5);
    return dt.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    });
  }
  // Hourly: show "Dec 22 06h" at midnight/noon, or "15h" otherwise
  const hr = timeIso.slice(11, 13);
  if (hr === "00" || hr === "12") {
    const dt = new Date(`${timeIso.slice(0, 10)}T12:00:00Z`);
    const dayStr = Number.isNaN(dt.getTime())
      ? timeIso.slice(5, 10)
      : dt.toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
          timeZone: "UTC",
        });
    return `${dayStr} ${hr}h`;
  }
  return `${hr}:00`;
}

function formatTooltipHeader(timeIso: string, granularity: Granularity): string {
  if (granularity === "daily") {
    const dt = new Date(`${timeIso}T12:00:00Z`);
    if (Number.isNaN(dt.getTime())) return timeIso;
    return dt.toLocaleDateString("en-US", {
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
    : dt.toLocaleDateString("en-US", {
        weekday: "short",
        month: "short",
        day: "numeric",
        timeZone: "UTC",
      });
  return `${dayStr} · ${timeIso.slice(11, 16)}`;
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

export function MetricChartCard({
  metricKey,
  granularity,
  units,
  timelineTimes,
  nowIso,
  observed,
  bundles,
  scrubLeadDays,
  pinnedLeadDays,
  showLatestOverlay,
  showActualOverlay,
  showRunFan,
}: MetricChartCardProps) {
  const def = METRIC_DEFINITIONS[metricKey];
  const unitLabel = getMetricUnit(metricKey, units);
  const primaryBundle = bundles[0] ?? null;

  const {
    rows,
    nowReferenceLabel,
    firstLabel,
    hasAnyData,
    driftStats,
    stabilityScore,
    fanSeriesKeys,
    activeSeriesMeta,
  } = useMemo(() => {
    const observedMap = indexMetric(observed, metricKey);

    const providerRuns = bundles.map((bundle) => {
      const scrubbed = selectClosestRun(bundle.runs, scrubLeadDays);
      const latest = selectLatestRun(bundle.runs);
      const pinned =
        pinnedLeadDays !== null
          ? selectClosestRun(bundle.runs, pinnedLeadDays)
          : null;
      return {
        bundle,
        scrubbed,
        latest,
        pinned,
        scrubbedMap: indexMetric(scrubbed?.points, metricKey),
        latestMap: indexMetric(latest?.points, metricKey),
        pinnedMap: indexMetric(pinned?.points, metricKey),
      };
    });

    // Optional faint spaghetti fan from primary provider's runs
    const fanRuns =
      showRunFan && primaryBundle ? primaryBundle.runs : [];
    const fanMaps = fanRuns.map((run) => ({
      key: `fan_${run.runId}`,
      map: indexMetric(run.points, metricKey),
    }));

    const nowRef = timelineTimes.reduce<string | null>(
      (acc, t) => (t <= nowIso ? t : acc),
      null
    );

    const builtRows: ChartRow[] = timelineTimes.map((time) => {
      const isPast = time <= nowIso;

      const rawActual = observedMap.get(time) ?? null;
      const convertedActual = convertMetricValue(metricKey, rawActual, units);

      const row: ChartRow = {
        time,
        label: formatAxisTick(time, granularity),
        isPast,
        actual: convertedActual,
        raw_actual: rawActual,
      };

      for (const pr of providerRuns) {
        const pid = pr.bundle.providerId;
        const rawScrub = pr.scrubbedMap.get(time) ?? null;
        const rawLatest = pr.latestMap.get(time) ?? null;
        const rawPinned = pr.pinnedMap.get(time) ?? null;

        row[`scrub_${pid}`] = convertMetricValue(metricKey, rawScrub, units);
        row[`latest_${pid}`] = convertMetricValue(metricKey, rawLatest, units);
        row[`pinned_${pid}`] = convertMetricValue(metricKey, rawPinned, units);
        row[`raw_scrub_${pid}`] = rawScrub;
        row[`raw_latest_${pid}`] = rawLatest;
        row[`raw_pinned_${pid}`] = rawPinned;
      }

      for (const fm of fanMaps) {
        row[fm.key] = convertMetricValue(metricKey, fm.map.get(time) ?? null, units);
      }

      return row;
    });

    const foundData = builtRows.some((row) => {
      if (row.actual !== null) return true;
      return providerRuns.some(
        (pr) =>
          row[`scrub_${pr.bundle.providerId}`] !== null ||
          row[`latest_${pr.bundle.providerId}`] !== null
      );
    });

    const primaryScrubbed = primaryBundle
      ? selectClosestRun(primaryBundle.runs, scrubLeadDays)
      : null;
    const primaryLatest = primaryBundle
      ? selectLatestRun(primaryBundle.runs)
      : null;

    const stats = computeRunDriftStats(
      primaryScrubbed,
      primaryLatest,
      observed,
      metricKey
    );

    const volatility = primaryBundle
      ? computeRunVolatility(primaryBundle.runs, timelineTimes, metricKey)
      : [];
    const stability = computeStabilityScore(volatility, metricKey);

    return {
      rows: builtRows,
      nowReferenceLabel: nowRef,
      firstLabel: timelineTimes[0] ?? null,
      hasAnyData: foundData,
      driftStats: stats,
      stabilityScore: stability,
      fanSeriesKeys: fanMaps.map((f) => f.key),
      activeSeriesMeta: providerRuns.map((pr) => ({
        providerId: pr.bundle.providerId,
        shortName: pr.bundle.shortName,
        color: pr.bundle.color,
        scrubLabel: pr.scrubbed?.label ?? "No run",
        hasDistinctLatest:
          pr.scrubbed && pr.latest && pr.scrubbed.runId !== pr.latest.runId,
      })),
    };
  }, [
    bundles,
    granularity,
    metricKey,
    nowIso,
    observed,
    pinnedLeadDays,
    primaryBundle,
    scrubLeadDays,
    showRunFan,
    timelineTimes,
    units,
  ]);

  const yDomain: [number | string, number | string] = def.domain
    ? def.domain
    : def.nonNegative
      ? [0, "auto"]
      : ["auto", "auto"];

  const isBarMetric = def.chartStyle === "bar";
  const isAreaMetric = def.chartStyle === "area";

  return (
    <article className="chart-card" id={`chart-card-${metricKey}`}>
      <div className="chart-card-head">
        <div>
          <h2 className="chart-title">
            {def.label}
            <span className="chart-unit mono">{unitLabel}</span>
          </h2>
          <p className="chart-desc">{def.description}</p>
        </div>

        <div className="chart-badges">
          {driftStats.avgShiftFromScrubbed !== null && (
            <span
              className="stat-badge mono"
              title="Mean shift from scrubbed run to latest forecast (Latest − Scrubbed)"
            >
              Δ Latest:{" "}
              <strong>
                {formatMetricDelta(metricKey, driftStats.avgShiftFromScrubbed, units)}
              </strong>
            </span>
          )}
          {driftStats.maeVsActual !== null && (
            <span
              className="stat-badge mono"
              title="Mean Absolute Error of scrubbed run against observed past actuals"
            >
              MAE:{" "}
              <strong>
                {formatMetricValue(metricKey, driftStats.maeVsActual, units)}
              </strong>
            </span>
          )}
          {stabilityScore !== null && (
            <span
              className="stat-badge mono"
              title="Consistency score across historical runs (0–100%)"
            >
              Stability: <strong>{stabilityScore}%</strong>
            </span>
          )}
        </div>
      </div>

      {!hasAnyData ? (
        <div className="empty-state">
          No data for <strong>{def.label}</strong> from the currently selected
          weather source(s). Try enabling <strong>Best Match</strong> or{" "}
          <strong>GFS</strong>.
        </div>
      ) : (
        <div className="chart-body">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={rows}
              syncId="weather-drift-sync"
              margin={{ top: 8, right: 14, left: -8, bottom: 2 }}
            >
              <CartesianGrid
                stroke="var(--grid-stroke)"
                strokeDasharray="3 3"
                vertical={false}
              />

              {firstLabel && nowReferenceLabel && (
                <ReferenceArea
                  x1={firstLabel}
                  x2={nowReferenceLabel}
                  fill="var(--bg-past-zone)"
                  ifOverflow="extendDomain"
                />
              )}

              <XAxis
                dataKey="time"
                tickFormatter={(val: string) => formatAxisTick(val, granularity)}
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
                    ? val.toFixed(def.decimals === 0 ? 0 : 1)
                    : ""
                }
              />

              <Tooltip
                isAnimationActive={false}
                content={({ active, payload }) => {
                  if (!active || !payload || payload.length === 0) return null;
                  const row = payload[0]?.payload as ChartRow | undefined;
                  if (!row) return null;

                  const rawActual = row.raw_actual as number | null | undefined;

                  return (
                    <div className="drift-tooltip">
                      <div className="drift-tooltip-time">
                        <span>{formatTooltipHeader(row.time, granularity)}</span>
                        <span
                          className="mono"
                          style={{
                            fontSize: "0.68rem",
                            color: row.isPast
                              ? "var(--text-muted)"
                              : "var(--accent-primary)",
                          }}
                        >
                          {row.isPast ? "OBSERVED" : "FORECAST"}
                        </span>
                      </div>

                      {showActualOverlay &&
                        rawActual !== null &&
                        rawActual !== undefined && (
                          <div className="drift-tooltip-row">
                            <span className="drift-tooltip-name">
                              <span
                                className="color-dot"
                                style={{ backgroundColor: "var(--actual-line)" }}
                              />
                              Observed Actual
                            </span>
                            <strong className="mono">
                              {formatMetricValue(metricKey, rawActual, units)}
                            </strong>
                          </div>
                        )}

                      {activeSeriesMeta.map((series) => {
                        const rawScrub = row[
                          `raw_scrub_${series.providerId}`
                        ] as number | null | undefined;
                        const rawLatest = row[
                          `raw_latest_${series.providerId}`
                        ] as number | null | undefined;
                        const rawPinned = row[
                          `raw_pinned_${series.providerId}`
                        ] as number | null | undefined;

                        const deltaLatest =
                          typeof rawScrub === "number" &&
                          typeof rawLatest === "number"
                            ? rawLatest - rawScrub
                            : null;

                        return (
                          <div key={series.providerId} style={{ marginTop: 4 }}>
                            <div className="drift-tooltip-row">
                              <span className="drift-tooltip-name">
                                <span
                                  className="color-dot"
                                  style={{ backgroundColor: series.color }}
                                />
                                {series.shortName} (Scrubbed)
                              </span>
                              <strong className="mono">
                                {formatMetricValue(metricKey, rawScrub, units)}
                              </strong>
                            </div>

                            {showLatestOverlay &&
                              series.hasDistinctLatest &&
                              rawLatest !== null &&
                              rawLatest !== undefined && (
                                <div
                                  className="drift-tooltip-row"
                                  style={{ paddingLeft: 14, opacity: 0.85 }}
                                >
                                  <span className="drift-tooltip-name">
                                    Latest Ref
                                  </span>
                                  <span className="mono">
                                    {formatMetricValue(metricKey, rawLatest, units)}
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
                                        ({formatMetricDelta(metricKey, deltaLatest, units, false)})
                                      </span>
                                    )}
                                  </span>
                                </div>
                              )}

                            {pinnedLeadDays !== null &&
                              rawPinned !== null &&
                              rawPinned !== undefined &&
                              series.providerId === primaryBundle?.providerId && (
                                <div
                                  className="drift-tooltip-row"
                                  style={{ paddingLeft: 14, opacity: 0.85 }}
                                >
                                  <span className="drift-tooltip-name">
                                    Pinned Run
                                  </span>
                                  <span className="mono">
                                    {formatMetricValue(metricKey, rawPinned, units)}
                                  </span>
                                </div>
                              )}
                          </div>
                        );
                      })}
                    </div>
                  );
                }}
              />

              {nowReferenceLabel && (
                <ReferenceLine
                  x={nowReferenceLabel}
                  stroke="var(--now-line)"
                  strokeDasharray="4 3"
                  strokeWidth={1.5}
                  label={{
                    value: "Now",
                    position: "insideTopRight",
                    fill: "var(--now-line)",
                    fontSize: 10,
                    fontWeight: 700,
                  }}
                />
              )}

              {/* Faint spaghetti fan of all runs for primary provider */}
              {fanSeriesKeys.map((fanKey) => (
                <Line
                  key={fanKey}
                  type="monotone"
                  dataKey={fanKey}
                  stroke={primaryBundle?.color ?? "#64748b"}
                  strokeOpacity={0.18}
                  strokeWidth={1.2}
                  dot={false}
                  activeDot={false}
                  connectNulls
                  isAnimationActive={false}
                />
              ))}

              {/* Latest reference overlay (dashed) */}
              {showLatestOverlay &&
                activeSeriesMeta.map((series) =>
                  series.hasDistinctLatest ? (
                    <Line
                      key={`latest-${series.providerId}`}
                      type="monotone"
                      dataKey={`latest_${series.providerId}`}
                      stroke={
                        activeSeriesMeta.length === 1
                          ? "var(--latest-line)"
                          : series.color
                      }
                      strokeOpacity={activeSeriesMeta.length === 1 ? 0.9 : 0.45}
                      strokeWidth={1.8}
                      strokeDasharray="5 4"
                      dot={false}
                      connectNulls
                      isAnimationActive={false}
                    />
                  ) : null
                )}

              {/* Pinned comparison run (dotted amber) */}
              {pinnedLeadDays !== null && primaryBundle && (
                <Line
                  type="monotone"
                  dataKey={`pinned_${primaryBundle.providerId}`}
                  stroke="var(--pinned-line)"
                  strokeWidth={2}
                  strokeDasharray="2 3"
                  dot={false}
                  connectNulls
                  isAnimationActive={false}
                />
              )}

              {/* Active scrubbed forecast series per source */}
              {activeSeriesMeta.map((series) => {
                const dataKey = `scrub_${series.providerId}`;
                if (isBarMetric && activeSeriesMeta.length === 1) {
                  return (
                    <Bar
                      key={dataKey}
                      dataKey={dataKey}
                      fill={series.color}
                      fillOpacity={0.78}
                      radius={[3, 3, 0, 0]}
                      maxBarSize={24}
                      isAnimationActive={false}
                    />
                  );
                }
                if (isAreaMetric && activeSeriesMeta.length === 1) {
                  return (
                    <Area
                      key={dataKey}
                      type="monotone"
                      dataKey={dataKey}
                      stroke={series.color}
                      strokeWidth={2.4}
                      fill={series.color}
                      fillOpacity={0.14}
                      dot={granularity === "daily" ? { r: 2.5 } : false}
                      connectNulls
                      isAnimationActive={false}
                    />
                  );
                }
                return (
                  <Line
                    key={dataKey}
                    type="monotone"
                    dataKey={dataKey}
                    stroke={series.color}
                    strokeWidth={2.5}
                    dot={granularity === "daily" ? { r: 2.8, strokeWidth: 1 } : false}
                    activeDot={{ r: 5 }}
                    connectNulls
                    isAnimationActive={false}
                  />
                );
              })}

              {/* Observed actuals overlay (solid high-contrast line in past zone) */}
              {showActualOverlay && (
                <Line
                  type="monotone"
                  dataKey="actual"
                  stroke="var(--actual-line)"
                  strokeWidth={2.2}
                  dot={granularity === "daily" ? { r: 3.2, fill: "var(--actual-line)" } : false}
                  activeDot={{ r: 5 }}
                  connectNulls
                  isAnimationActive={false}
                />
              )}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}

      <div className="chart-legend">
        {activeSeriesMeta.map((s) => (
          <span key={s.providerId} className="legend-item">
            <span
              className="legend-swatch"
              style={{ backgroundColor: s.color }}
            />
            {s.shortName} ({s.scrubLabel})
          </span>
        ))}
        {showLatestOverlay && (
          <span className="legend-item">
            <span className="legend-swatch dashed" />
            Latest Ref
          </span>
        )}
        {showActualOverlay && (
          <span className="legend-item">
            <span className="legend-swatch actual" />
            Observed Actual
          </span>
        )}
        {pinnedLeadDays !== null && (
          <span className="legend-item">
            <span className="legend-swatch pinned" />
            Pinned Baseline
          </span>
        )}
      </div>
    </article>
  );
}
