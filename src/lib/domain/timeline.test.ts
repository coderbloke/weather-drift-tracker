import { describe, expect, it } from "vitest";
import { groupMetricsForCharts } from "./metrics";
import {
  buildVisibleTimeline,
  computeFetchDays,
  resolveCursorIso,
  shiftIsoTimestamp,
} from "./timeline";

describe("timeline window & ruler modes", () => {
  it("shifts daily and hourly ISO timestamps cleanly without timezone drift", () => {
    expect(shiftIsoTimestamp("2026-12-24", -3, "daily")).toBe("2026-12-21");
    expect(shiftIsoTimestamp("2026-12-24", 10, "daily")).toBe("2027-01-03");
    expect(shiftIsoTimestamp("2026-12-24T10:00", -24, "hourly")).toBe(
      "2026-12-23T10:00"
    );
    expect(shiftIsoTimestamp("2026-12-24T10:00", 48, "hourly")).toBe(
      "2026-12-26T10:00"
    );
  });

  it("keeps cursor on today in fixed_now mode and shifts cursor by leadDays in as_of_cursor mode", () => {
    expect(resolveCursorIso("2026-12-24", "daily", "fixed_now", 3)).toBe(
      "2026-12-24"
    );
    expect(resolveCursorIso("2026-12-24", "daily", "as_of_cursor", 3)).toBe(
      "2026-12-21"
    );
    expect(
      resolveCursorIso("2026-12-24T10:00", "hourly", "as_of_cursor", 2)
    ).toBe("2026-12-22T10:00");
  });

  it("preserves exact visual cursor index across scrubbing in as_of_cursor mode", () => {
    const d0 = buildVisibleTimeline({
      nowIso: "2026-12-24",
      granularity: "daily",
      beforeCursor: 4,
      afterCursor: 10,
      rulerMode: "as_of_cursor",
      scrubLeadDays: 0,
    });
    const d3 = buildVisibleTimeline({
      nowIso: "2026-12-24",
      granularity: "daily",
      beforeCursor: 4,
      afterCursor: 10,
      rulerMode: "as_of_cursor",
      scrubLeadDays: 3,
    });

    expect(d0.times).toHaveLength(15);
    expect(d3.times).toHaveLength(15);
    // Cursor stays at the exact same index (4) on the X-axis!
    expect(d0.times.indexOf(d0.cursorIso)).toBe(4);
    expect(d3.times.indexOf(d3.cursorIso)).toBe(4);
    expect(d3.cursorIso).toBe("2026-12-21");
    expect(d3.times[0]).toBe("2026-12-17");
    expect(d3.times[14]).toBe("2026-12-31");
    expect(d3.showRealNowMarker).toBe(true);
    expect(d0.showRealNowMarker).toBe(false);
  });

  it("supports 0 duration before cursor (forecast-app style starting at cursor)", () => {
    const res = buildVisibleTimeline({
      nowIso: "2026-12-24",
      granularity: "daily",
      beforeCursor: 0,
      afterCursor: 7,
      rulerMode: "as_of_cursor",
      scrubLeadDays: 2,
    });
    expect(res.times).toHaveLength(8);
    expect(res.times[0]).toBe("2026-12-22");
    expect(res.cursorIso).toBe("2026-12-22");
    expect(res.times[7]).toBe("2026-12-29");
  });

  it("computes sufficient fetch days for both daily and hourly ranges including D-7 buffer", () => {
    expect(computeFetchDays("daily", 4, 10)).toEqual({
      pastDays: 12,
      forecastDays: 11,
    });
    expect(computeFetchDays("hourly", 48, 72)).toEqual({
      pastDays: 10,
      forecastDays: 5,
    });
  });
});

describe("measurement-based metric grouping", () => {
  it("combines all temperature metrics onto one shared chart", () => {
    const groups = groupMetricsForCharts(
      [
        "temperature_2m_max",
        "temperature_2m",
        "temperature_2m_min",
        "apparent_temperature",
        "dew_point_2m",
        "precipitation",
        "rain",
        "snowfall",
        "wind_speed_10m",
        "wind_gusts_10m",
      ],
      true
    );

    expect(groups).toHaveLength(4);
    expect(groups[0].title).toBe("Temperature");
    expect(groups[0].metrics).toEqual([
      "temperature_2m_max",
      "temperature_2m",
      "temperature_2m_min",
      "apparent_temperature",
      "dew_point_2m",
    ]);
    expect(groups[1].title).toBe("Precipitation (Liquid)");
    expect(groups[1].metrics).toEqual(["precipitation", "rain"]);
    expect(groups[2].title).toBe("Snowfall");
    expect(groups[2].metrics).toEqual(["snowfall"]);
    expect(groups[3].title).toBe("Wind Speed & Gusts");
    expect(groups[3].metrics).toEqual(["wind_speed_10m", "wind_gusts_10m"]);
  });

  it("titles cloud-only percentage groups as Cloud Cover and splits when disabled", () => {
    const cloudGroup = groupMetricsForCharts(
      ["cloud_cover", "cloud_cover_low", "cloud_cover_high"],
      true
    );
    expect(cloudGroup).toHaveLength(1);
    expect(cloudGroup[0].title).toBe("Cloud Cover");

    const split = groupMetricsForCharts(
      ["temperature_2m_max", "temperature_2m_min"],
      false
    );
    expect(split).toHaveLength(2);
    expect(split[0].title).toBe("Daily High Temperature");
    expect(split[1].title).toBe("Daily Low Temperature");
  });
});
