import { describe, expect, it } from "vitest";
import {
  computeRunDriftStats,
  computeRunVolatility,
  computeStabilityScore,
  selectClosestRun,
} from "./analytics";
import {
  convertMetricDelta,
  convertMetricValue,
  formatMetricDelta,
} from "./metrics";
import { aggregateHourlyToDaily } from "@/lib/providers/aggregate";
import type { ForecastRun, WeatherDataPoint } from "./types";

describe("metrics & unit conversions", () => {
  it("converts absolute temperatures and temperature deltas differently", () => {
    expect(convertMetricValue("temperature_2m", 0, "imperial")).toBe(32);
    expect(convertMetricValue("temperature_2m", 20, "imperial")).toBe(68);
    // A +5°C drift equals +9°F drift (NOT +41°F)
    expect(convertMetricDelta("temperature_2m", 5, "imperial")).toBe(9);
    expect(formatMetricDelta("temperature_2m", 5, "imperial")).toBe("+9.0 °F");
  });

  it("converts precipitation, wind, and pressure to imperial", () => {
    expect(convertMetricValue("precipitation", 25.4, "imperial")).toBeCloseTo(1, 3);
    expect(convertMetricValue("wind_speed_10m", 100, "imperial")).toBeCloseTo(62.137, 2);
    expect(convertMetricValue("surface_pressure", 1013.25, "imperial")).toBeCloseTo(29.92, 2);
  });
});

describe("analytics & drift stats", () => {
  const scrubbed: ForecastRun = {
    runId: "lead-3",
    label: "3 days ago (D-3)",
    providerId: "open_meteo_best",
    leadDays: 3,
    issuedAt: "2026-12-19T12:00:00Z",
    sourceKind: "previous_runs",
    points: [
      { time: "2026-12-20", values: { temperature_2m_max: 4 } },
      { time: "2026-12-21", values: { temperature_2m_max: 6 } },
      { time: "2026-12-22", values: { temperature_2m_max: 10 } },
    ],
  };

  const latest: ForecastRun = {
    runId: "lead-0",
    label: "Latest (D-0)",
    providerId: "open_meteo_best",
    leadDays: 0,
    issuedAt: "2026-12-22T12:00:00Z",
    sourceKind: "live",
    points: [
      { time: "2026-12-20", values: { temperature_2m_max: 6 } }, // +2
      { time: "2026-12-21", values: { temperature_2m_max: 10 } }, // +4
      { time: "2026-12-22", values: { temperature_2m_max: 10 } }, // 0
    ],
  };

  const observed: WeatherDataPoint[] = [
    { time: "2026-12-20", values: { temperature_2m_max: 5 } }, // err = 4 - 5 = -1
    { time: "2026-12-21", values: { temperature_2m_max: 9 } }, // err = 6 - 9 = -3
  ];

  it("computes average shift, biggest flip, and MAE vs actuals", () => {
    const stats = computeRunDriftStats(
      scrubbed,
      latest,
      observed,
      "temperature_2m_max"
    );
    expect(stats.avgShiftFromScrubbed).toBeCloseTo(2, 4);
    expect(stats.biggestFlip?.time).toBe("2026-12-21");
    expect(stats.biggestFlip?.shift).toBe(4);
    expect(stats.maeVsActual).toBeCloseTo(2, 4);
    expect(stats.biasVsActual).toBeCloseTo(-2, 4);
    expect(stats.actualCount).toBe(2);
  });

  it("computes volatility spread and stability score", () => {
    const vol = computeRunVolatility(
      [scrubbed, latest],
      ["2026-12-20", "2026-12-21", "2026-12-22"],
      "temperature_2m_max"
    );
    expect(vol[0].spread).toBe(2);
    expect(vol[1].spread).toBe(4);
    expect(vol[2].spread).toBe(0);
    const stability = computeStabilityScore(vol, "temperature_2m_max");
    expect(stability).toBe(75); // avgSpread = 2, scale = 8 => 1 - 0.25 = 75%
  });

  it("selects closest run by leadDays", () => {
    expect(selectClosestRun([scrubbed, latest], 2.2)?.runId).toBe("lead-3");
    expect(selectClosestRun([scrubbed, latest], 0.4)?.runId).toBe("lead-0");
  });
});

describe("hourly-to-daily aggregation", () => {
  it("computes daily min/max/mean, sum precip, max wind, and circular wind direction", () => {
    const hourly: WeatherDataPoint[] = [
      {
        time: "2026-12-22T00:00",
        values: {
          temperature_2m: 2,
          precipitation: 1.5,
          wind_speed_10m: 12,
          wind_direction_10m: 350,
        },
      },
      {
        time: "2026-12-22T12:00",
        values: {
          temperature_2m: 10,
          precipitation: 2.5,
          wind_speed_10m: 28,
          wind_direction_10m: 10,
        },
      },
    ];

    const daily = aggregateHourlyToDaily(hourly);
    expect(daily).toHaveLength(1);
    expect(daily[0].time).toBe("2026-12-22");
    expect(daily[0].values.temperature_2m).toBe(6);
    expect(daily[0].values.temperature_2m_min).toBe(2);
    expect(daily[0].values.temperature_2m_max).toBe(10);
    expect(daily[0].values.precipitation).toBe(4);
    expect(daily[0].values.wind_speed_10m).toBe(28);
    // Circular mean of 350° and 10° should be 0° (North), NOT 180° (South)!
    expect(daily[0].values.wind_direction_10m).toBe(0);
  });
});
