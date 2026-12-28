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
  METRIC_PRESETS,
} from "@/lib/domain/metrics";
import type {
  Granularity,
  MetricCategory,
  MetricKey,
  ProviderBundle,
  UnitSystem,
} from "@/lib/domain/types";
import { useI18n } from "@/lib/i18n/I18nProvider";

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
  const { t } = useI18n();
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
    return availableDefs.filter((def) => {
      const loc = t.metrics[def.key];
      const catLabel = t.metricsPanel.categories[def.category];
      return (
        loc.label.toLowerCase().includes(q) ||
        loc.shortLabel.toLowerCase().includes(q) ||
        catLabel.toLowerCase().includes(q) ||
        def.label.toLowerCase().includes(q)
      );
    });
  }, [availableDefs, filterText, t]);

  const grouped = useMemo(() => {
    return CATEGORY_ORDER.map((cat) => ({
      category: cat,
      label: t.metricsPanel.categories[cat],
      items: filteredDefs.filter((d) => d.category === cat),
    })).filter((g) => g.items.length > 0);
  }, [filteredDefs, t]);

  return (
    <section
      className="control-panel"
      id="metrics-settings-panel"
      aria-label={t.metricsPanel.aria}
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
            {t.metricsPanel.title(activeMetrics.length, availableDefs.length)}
          </span>
          <span className="panel-summary-pill mono">
            {t.metricsPanel.summary(chartCount, combineSameMeasurement)}
          </span>
          {open ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
        </button>

        <div className="metric-filter-controls">
          <button
            id="toggle-combine-units"
            type="button"
            className={`btn btn-sm ${combineSameMeasurement ? "btn-active" : ""}`}
            onClick={onToggleCombineSameMeasurement}
            title={t.metricsPanel.combineTitle}
          >
            {combineSameMeasurement ? (
              <Combine size={13} />
            ) : (
              <SplitSquareVertical size={13} />
            )}
            {combineSameMeasurement
              ? t.metricsPanel.sameUnitsCombined
              : t.metricsPanel.splitCharts}
          </button>

          <button
            id="toggle-chart-layout"
            type="button"
            className="btn btn-sm"
            onClick={onToggleLayout}
            title={t.metricsPanel.layoutTitle}
          >
            {twoColumnLayout
              ? t.metricsPanel.oneColWide
              : t.metricsPanel.twoColGrid}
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
                  {t.metricsPanel.presets[preset.id] ?? preset.label}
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
                {t.metricsPanel.allSupported}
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
              {showGroupedPicker
                ? t.metricsPanel.compactChips
                : t.metricsPanel.groupByCategory}
            </button>
          </div>

          {!showGroupedPicker && (
            <div className="chip-row">
              {availableDefs.map((def) => {
                const loc = t.metrics[def.key];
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
                        ? `${loc.description} (${t.metricsPanel.unsupportedHint})`
                        : loc.description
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
                    <span>{loc.shortLabel}</span>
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
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  flexWrap: "wrap",
                }}
              >
                <input
                  id="metric-search-input"
                  type="text"
                  className="metric-search"
                  placeholder={t.metricsPanel.filterPlaceholder}
                  value={filterText}
                  onChange={(e) => setFilterText(e.target.value)}
                />
                <span className="search-option-sub">
                  {t.metricsPanel.pickerHint}
                </span>
              </div>

              <div className="metric-groups">
                {grouped.map((group) => (
                  <div key={group.category} className="metric-group">
                    <div className="metric-group-title">{group.label}</div>
                    <div className="chip-row">
                      {group.items.map((def) => {
                        const loc = t.metrics[def.key];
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
                            title={loc.description}
                            aria-pressed={selected}
                          >
                            <span
                              className="color-dot"
                              style={{
                                backgroundColor: def.seriesColor,
                                opacity: selected ? 1 : 0.35,
                              }}
                            />
                            <span>{loc.label}</span>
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
