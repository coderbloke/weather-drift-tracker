import { NextResponse } from "next/server";
import { makeLocationKey } from "@/lib/domain/locations";
import type { LocationPoint } from "@/lib/domain/types";
import { pollLocationSnapshots } from "@/lib/storage/poller";
import { getSqliteSnapshotStore } from "@/lib/storage/sqlite-store";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const locationKey = searchParams.get("locationKey") ?? undefined;
  const store = getSqliteSnapshotStore();

  return NextResponse.json({
    trackedLocations: store.listTrackedLocations(),
    recentSnapshots: store.listSnapshotSummaries(locationKey, 40),
  });
}

interface SnapshotActionBody {
  action?: "track" | "untrack";
  location?: LocationPoint;
  locationKey?: string;
}

export async function POST(request: Request) {
  let body: SnapshotActionBody;
  try {
    body = (await request.json()) as SnapshotActionBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const store = getSqliteSnapshotStore();

  if (body.action === "untrack") {
    const key =
      body.locationKey ??
      (body.location
        ? makeLocationKey(body.location.latitude, body.location.longitude)
        : null);
    if (!key) {
      return NextResponse.json(
        { error: "locationKey or location is required" },
        { status: 400 }
      );
    }
    store.untrackLocation(key);
    return NextResponse.json({
      tracked: false,
      trackedLocations: store.listTrackedLocations(),
    });
  }

  if (body.action === "track") {
    const loc = body.location;
    if (
      !loc ||
      typeof loc.latitude !== "number" ||
      typeof loc.longitude !== "number" ||
      !loc.name
    ) {
      return NextResponse.json(
        { error: "Valid location object is required" },
        { status: 400 }
      );
    }

    const record = store.trackLocation(loc);
    // Capture an initial MET Norway snapshot immediately so history starts right away
    const pollResult = await pollLocationSnapshots(loc, store);

    return NextResponse.json({
      tracked: true,
      record,
      initialPoll: pollResult,
      trackedLocations: store.listTrackedLocations(),
      recentSnapshots: store.listSnapshotSummaries(record.locationKey, 20),
    });
  }

  return NextResponse.json(
    { error: 'Unsupported action. Expected "track" or "untrack".' },
    { status: 400 }
  );
}
