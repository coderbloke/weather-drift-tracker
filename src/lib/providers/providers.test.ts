import { describe, expect, it } from "vitest";
import { DEFAULT_LOCATION } from "@/lib/domain/locations";
import { SqliteSnapshotStore } from "@/lib/storage/sqlite-store";
import { customDbSkeletonProvider } from "./custom-db-skeleton";
import { normalizeMetNorwayResponse } from "./met-norway";
import { normalizeOpenMeteoHourlyRuns } from "./open-meteo";

describe("Open-Meteo normalization", () => {
  it("normalizes previous runs, converts visibility meters to km, and skips empty leads", () => {
    const batchA = {
      latitude: 47.5,
      longitude: 19.04,
      utc_offset_seconds: 3600,
      timezone: "Europe/Budapest",
      hourly: {
        time: ["2026-12-22T00:00", "2026-12-22T01:00"],
        temperature_2m: [4.2, 4.0],
        temperature_2m_previous_day1: [3.1, 3.0],
        temperature_2m_previous_day7: [null, null],
      },
    };
    const batchB = {
      latitude: 47.5,
      longitude: 19.04,
      utc_offset_seconds: 3600,
      timezone: "Europe/Budapest",
      hourly: {
        time: ["2026-12-22T00:00", "2026-12-22T01:00"],
        visibility: [12500, 8000],
        visibility_previous_day1: [10000, 9500],
        visibility_previous_day7: [null, null],
      },
    };

    const result = normalizeOpenMeteoHourlyRuns(
      "open_meteo_icon",
      batchA,
      batchB
    );
    expect(result.timezone).toBe("Europe/Budapest");
    // Only D-1 and D-0 have non-null values; empty D-7 is skipped
    expect(result.hourlyRuns.map((r) => r.leadDays)).toEqual([1, 0]);
    expect(result.hourlyRuns[1].points[0].values.visibility).toBe(12.5);
    expect(result.hourlyRuns[0].points[0].values.temperature_2m).toBe(3.1);
  });
});

describe("MET Norway normalization", () => {
  it("converts m/s wind speeds to km/h and aligns timestamps to local timezone", () => {
    const result = normalizeMetNorwayResponse(
      {
        properties: {
          meta: { updated_at: "2026-12-22T18:00:00Z" },
          timeseries: [
            {
              time: "2026-12-22T18:00:00Z",
              data: {
                instant: {
                  details: {
                    air_temperature: 5.2,
                    wind_speed: 10, // 36 km/h
                    air_pressure_at_sea_level: 1018.4,
                    relative_humidity: 76,
                  },
                },
                next_1_hours: {
                  details: {
                    precipitation_amount: 1.2,
                    probability_of_precipitation: 65,
                  },
                },
              },
            },
          ],
        },
      },
      "Europe/Budapest"
    );

    expect(result.issuedAt).toBe("2026-12-22T18:00:00Z");
    expect(result.hourlyPoints).toHaveLength(1);
    // 18:00 UTC in Europe/Budapest (CET, UTC+1 in December) = 19:00
    expect(result.hourlyPoints[0].time).toBe("2026-12-22T19:00");
    expect(result.hourlyPoints[0].values.wind_speed_10m).toBe(36);
    expect(result.hourlyPoints[0].values.precipitation).toBe(1.2);
    expect(result.dailyPoints).toHaveLength(1);
  });
});

describe("CustomDatabaseConnector skeleton", () => {
  it("provides deterministic synthetic evolution runs when no external DB is configured", async () => {
    const store = new SqliteSnapshotStore(":memory:");
    const bundle = await customDbSkeletonProvider.fetchTimeline({
      location: DEFAULT_LOCATION,
      granularity: "daily",
      pastDays: 4,
      forecastDays: 10,
      hourlyDayOffset: 0,
      nowLocalIso: "2026-12-22T23:00",
      snapshotStore: store,
    });

    expect(bundle.status).toBe("ok");
    expect(bundle.isSkeleton).toBe(true);
    expect(bundle.runs.length).toBeGreaterThanOrEqual(4);
    expect(bundle.runs[0].points.length).toBe(14);
    store.close();
  });
});
