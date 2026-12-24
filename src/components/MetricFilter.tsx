"use client";

import { useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  Combine,
  SlidersHorizontal,
  SplitSquareVertical,
} from "lucide-react";
import {
  getMetricsForGranularity,
  getMetricUnit,
  METRIC_CATEGORY_LABELS,
  METRIC_PRESETS,
} from "@/lib/domain/metrics";
import type {
  Granularity,
  MetricCategory,
  MetricKey,
  ProviderBundle,
  UnitSystem,
} from "@/lib/domain/types";

interface MetricFilterProps {
  granularity: Granularity;
  units: UnitSystem;
  activeMetrics: MetricKey[];
  chartCount: number;
  bundles: ProviderBundle[];
  twoColumnLayout: boolean;
  combineSameMeasurement: boolean;
  open: boolean;
  onToggleOpen: () => void;
  onToggleMetric: (key: MetricKey) => void;
  onSelectMetrics: (keys: MetricKey[]) => void;
  onToggleLayout: () => void;
  onToggleCombineSameMeasurement: () => void;
}

const CATEGORY_ORDER: MetricCategory[] = [
  "thermal",
  "precipitation",
  "wind",
  "atmosphere",
  "radiation",
];

export function MetricFilter({
  granularity,
  units,
  activeMetrics,
  chartCount,
  bundles,
  twoColumnLayout,
  combineSameMeasurement,
  open,
  onToggleOpen,
  onToggleMetric,
  onSelectMetrics,
  onToggleLayout,
  onToggleCombineSameMeasurement,
}: MetricFilterProps) {
  const [showGroupedPicker, setShowGroupedPicker] = useState(false);
  const [filterText, setFilterText] = useState("");

  const availableDefs = useMemo(
    () => getMetricsForGranularity(granularity),
    [granularity]
  );

  const supportedSet = useMemo(() => {
    const set = new Set<MetricKey>();
    for (const bundle of bundles) {
      for (const m of bundle.supportedMetrics) {
        set.add(m);
      }
    }
    return set;
  }, [bundles]);

  const filteredDefs = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return availableDefs;
    return availableDefs.filter(
      (def) =>
        def.label.toLowerCase().includes(q) ||
        def.shortLabel.toLowerCase().includes(q) ||
        def.category.toLowerCase().includes(q)
    );
  }, [availableDefs, filterText]);

  const grouped = useMemo(() => {
    return CATEGORY_ORDER.map((cat) => ({
      category: cat,
      label: METRIC_CATEGORY_LABELS[cat],
      items: filteredDefs.filter((d) => d.category === cat),
    })).filter((g) => g.items.length > 0);
  }, [filteredDefs]);

  return (
    <section
      className="control-panel"
      id="metrics-settings-panel"
      aria-label="Quantitative metric filters"
    >
      <div className="panel-header">
        <button
          id="toggle-metrics-section"
          type="button"
          className="panel-collapse-trigger"
          onClick={onToggleOpen}
          aria-expanded={open}
        >
          <span className="panel-label">
            <SlidersHorizontal size={14} />
            Quantitative Metrics ({activeMetrics.length}/{availableDefs.length})
          </span>
          <span className="panel-summary-pill mono">
            {chartCount} chart{chartCount === 1 ? "" : "s"} ·{" "}
            {combineSameMeasurement ? "Shared units combined" : "Separate charts"}
          </span>
          {open ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
        </button>

        <div className="metric-filter-controls">
          <button
            id="toggle-combine-units"
            type="button"
            className={`btn btn-sm ${combineSameMeasurement ? "btn-active" : ""}`}
            onClick={onToggleCombineSameMeasurement}
            title="Combine metrics with the same measurement unit (e.g. High/Low/Feels-Like Temp) onto one chart"
          >
            {combineSameMeasurement ? (
              <Combine size={13} />
            ) : (
              <SplitSquareVertical size={13} />
            )}
            {combineSameMeasurement ? "Same Units Combined" : "Split Charts"}
          </button>

          <button
            id="toggle-chart-layout"
            type="button"
            className="btn btn-sm"
            onClick={onToggleLayout}
            title="Switch between 1-column wide charts and 2-column grid"
          >
            {twoColumnLayout ? "1-Col Wide" : "2-Col Grid"}
          </button>
        </div>
      </div>

      {open && (
        <>
          <div className="metric-presets-row">
            <div className="metric-filter-controls">
              {METRIC_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  id={`metric-preset-${preset.id}`}
                  type="button"
                  className="btn btn-sm"
                  onClick={() => onSelectMetrics(preset.metrics[granularity])}
                >
                  {preset.label}
                </button>
              ))}
              <button
                id="metric-preset-all"
                type="button"
                className="btn btn-sm"
                onClick={() =>
                  onSelectMetrics(
                    availableDefs
                      .filter(
                        (d) => supportedSet.size === 0 || supportedSet.has(d.key)
                      )
                      .map((d) => d.key)
                  )
                }
              >
                All Supported
              </button>
            </div>

            <button
              id="toggle-all-metrics-panel"
              type="button"
              className={`btn btn-sm ${showGroupedPicker ? "btn-active" : ""}`}
              onClick={() => setShowGroupedPicker((prev) => !prev)}
            >
              {showGroupedPicker ? (
                <ChevronUp size={14} />
              ) : (
                <ChevronDown size={14} />
              )}
              {showGroupedPicker ? "Compact Chips" : "Group by Category"}
            </button>
          </div>

          {!showGroupedPicker && (
            <div className="chip-row">
              {availableDefs.map((def) => {
                const selected = activeMetrics.includes(def.key);
                const unsupported =
                  supportedSet.size > 0 && !supportedSet.has(def.key);
                return (
                  <button
                    key={def.key}
                    id={`metric-chip-${def.key}`}
                    type="button"
                    className={`metric-chip ${selected ? "selected" : ""} ${
                      unsupported ? "unsupported" : ""
                    }`}
                    onClick={() => onToggleMetric(def.key)}
                    title={
                      unsupported
                        ? `${def.description} (Not provided by currently active sources)`
                        : def.description
                    }
                    aria-pressed={selected}
                  >
                    <span
                      className="color-dot"
                      style={{
                        backgroundColor: def.seriesColor,
                        opacity: selected ? 1 : 0.35,
                      }}
                    />
                    <span>{def.shortLabel}</span>
                    <span
                      className="mono"
                      style={{ opacity: 0.72, fontSize: "0.7rem" }}
                    >
                      {getMetricUnit(def.key, units)}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {showGroupedPicker && (
            <>
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <input
                  id="metric-search-input"
                  type="text"
                  className="metric-search"
                  placeholder="Filter metrics..."
                  value={filterText}
                  onChange={(e) => setFilterText(e.target.value)}
                />
                <span className="search-option-sub">
                  Metrics with matching units automatically share one chart when &ldquo;Same Units Combined&rdquo; is active.
                </span>
              </div>

              <div className="metric-groups">
                {grouped.map((group) => (
                  <div key={group.category} className="metric-group">
                    <div className="metric-group-title">{group.label}</div>
                    <div className="chip-row">
                      {group.items.map((def) => {
                        const selected = activeMetrics.includes(def.key);
                        const unsupported =
                          supportedSet.size > 0 && !supportedSet.has(def.key);
                        return (
                          <button
                            key={def.key}
                            id={`metric-chip-expanded-${def.key}`}
                            type="button"
                            className={`metric-chip ${selected ? "selected" : ""} ${
                              unsupported ? "unsupported" : ""
                            }`}
                            onClick={() => onToggleMetric(def.key)}
                            title={def.description}
                            aria-pressed={selected}
                          >
                            <span
                              className="color-dot"
                              style={{
                                backgroundColor: def.seriesColor,
                                opacity: selected ? 1 : 0.35,
                              }}
                            />
                            <span>{def.label}</span>
                            <span
                              className="mono"
                              style={{ opacity: 0.72, fontSize: "0.7rem" }}
                            >
                              {getMetricUnit(def.key, units)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </>
      )}
    </section>
  );
}
