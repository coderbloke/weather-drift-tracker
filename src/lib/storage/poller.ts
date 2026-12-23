import { makeLocationKey } from "@/lib/domain/locations";
import type { LocationPoint } from "@/lib/domain/types";
import { fetchAndRecordMetNorwaySnapshot } from "@/lib/providers/met-norway";
import { getSqliteSnapshotStore } from "./sqlite-store";
import type { SnapshotStore } from "./types";

export interface PollLocationResult {
  locationKey: string;
  name: string;
  ok: boolean;
  issuedAt?: string;
  error?: string;
}

export async function pollLocationSnapshots(
  location: LocationPoint,
  snapshotStore: SnapshotStore = getSqliteSnapshotStore()
): Promise<PollLocationResult> {
  const locationKey = makeLocationKey(location.latitude, location.longitude);
  try {
    const entry = await fetchAndRecordMetNorwaySnapshot(
      location,
      snapshotStore,
      location.timezone || "UTC"
    );
    snapshotStore.markLocationPolled(locationKey, new Date().toISOString());
    return {
      locationKey,
      name: location.name,
      ok: true,
      issuedAt: entry.issuedAt,
    };
  } catch (err) {
    return {
      locationKey,
      name: location.name,
      ok: false,
      error: err instanceof Error ? err.message : "Snapshot poll failed",
    };
  }
}

export async function pollAllTrackedLocations(
  snapshotStore: SnapshotStore = getSqliteSnapshotStore()
): Promise<PollLocationResult[]> {
  const tracked = snapshotStore.listTrackedLocations();
  const results: PollLocationResult[] = [];
  for (const loc of tracked) {
    const res = await pollLocationSnapshots(
      {
        id: loc.locationKey,
        name: loc.name,
        country: loc.country,
        admin1: loc.admin1,
        latitude: loc.latitude,
        longitude: loc.longitude,
        timezone: loc.timezone,
      },
      snapshotStore
    );
    results.push(res);
  }
  return results;
}

const globalForPoller = globalThis as unknown as {
  __weatherDriftPollerTimer?: ReturnType<typeof setInterval>;
};

/**
 * Starts a lightweight in-process background poller for tracked locations.
 * Interval defaults to 180 minutes (configurable via SNAPSHOT_POLL_INTERVAL_MINUTES).
 * Disabled automatically during test runs.
 */
export function ensureBackgroundPollerStarted(): void {
  if (process.env.VITEST || process.env.NODE_ENV === "test") return;
  if (globalForPoller.__weatherDriftPollerTimer) return;

  const minutes = Number(process.env.SNAPSHOT_POLL_INTERVAL_MINUTES ?? "180");
  if (!Number.isFinite(minutes) || minutes <= 0) return;

  const intervalMs = Math.max(5, minutes) * 60 * 1000;
  const timer = setInterval(() => {
    void pollAllTrackedLocations().catch(() => {
      // Background polling errors are non-fatal
    });
  }, intervalMs);

  // Do not prevent Node from exiting cleanly
  if (typeof timer.unref === "function") {
    timer.unref();
  }
  globalForPoller.__weatherDriftPollerTimer = timer;
}
