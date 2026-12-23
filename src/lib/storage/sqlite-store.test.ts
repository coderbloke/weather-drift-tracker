import { describe, expect, it } from "vitest";
import { SqliteSnapshotStore } from "./sqlite-store";

describe("SqliteSnapshotStore", () => {
  it("saves, deduplicates by issuedAt, and orders runs oldest -> newest", () => {
    const store = new SqliteSnapshotStore(":memory:");
    const locKey = "47.498,19.040";

    const olderIssued = new Date(Date.now() - 48 * 3600 * 1000).toISOString();
    const newerIssued = new Date(Date.now() - 2 * 3600 * 1000).toISOString();

    store.saveSnapshot({
      locationKey: locKey,
      providerId: "met_norway",
      granularity: "daily",
      issuedAt: olderIssued,
      points: [{ time: "2026-12-23", values: { temperature_2m_max: 5 } }],
    });

    // Upsert same issuedAt with updated payload should not create duplicate row
    store.saveSnapshot({
      locationKey: locKey,
      providerId: "met_norway",
      granularity: "daily",
      issuedAt: olderIssued,
      points: [{ time: "2026-12-23", values: { temperature_2m_max: 5.5 } }],
    });

    store.saveSnapshot({
      locationKey: locKey,
      providerId: "met_norway",
      granularity: "daily",
      issuedAt: newerIssued,
      points: [{ time: "2026-12-23", values: { temperature_2m_max: 7 } }],
    });

    expect(store.countSnapshots(locKey, "met_norway")).toBe(2);

    const runs = store.listRuns(locKey, "met_norway", "daily");
    expect(runs).toHaveLength(2);
    // Oldest (highest leadDays) first
    expect(runs[0].leadDays).toBeGreaterThan(runs[1].leadDays);
    expect(runs[0].points[0].values.temperature_2m_max).toBe(5.5);
    expect(runs[1].points[0].values.temperature_2m_max).toBe(7);

    store.close();
  });

  it("tracks and untracks locations with snapshot counts", () => {
    const store = new SqliteSnapshotStore(":memory:");
    const record = store.trackLocation({
      id: "47.498,19.040",
      name: "Budapest",
      country: "Hungary",
      latitude: 47.4979,
      longitude: 19.0402,
      timezone: "Europe/Budapest",
    });

    expect(store.isTracked(record.locationKey)).toBe(true);
    expect(store.listTrackedLocations()).toHaveLength(1);

    store.markLocationPolled(record.locationKey, "2026-12-22T20:00:00Z");
    expect(store.listTrackedLocations()[0].lastPolledAt).toBe(
      "2026-12-22T20:00:00Z"
    );

    store.untrackLocation(record.locationKey);
    expect(store.isTracked(record.locationKey)).toBe(false);
    expect(store.listTrackedLocations()).toHaveLength(0);

    store.close();
  });
});
