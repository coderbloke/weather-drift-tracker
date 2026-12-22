import { NextResponse } from "next/server";
import type { LocationPoint } from "@/lib/domain/types";
import {
  pollAllTrackedLocations,
  pollLocationSnapshots,
} from "@/lib/storage/poller";
import { getSqliteSnapshotStore } from "@/lib/storage/sqlite-store";

interface PollBody {
  location?: LocationPoint;
}

export async function POST(request: Request) {
  let body: PollBody = {};
  try {
    const text = await request.text();
    if (text.trim()) {
      body = JSON.parse(text) as PollBody;
    }
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const store = getSqliteSnapshotStore();

  if (
    body.location &&
    typeof body.location.latitude === "number" &&
    typeof body.location.longitude === "number"
  ) {
    const result = await pollLocationSnapshots(body.location, store);
    return NextResponse.json({
      polledAt: new Date().toISOString(),
      results: [result],
      trackedLocations: store.listTrackedLocations(),
    });
  }

  const results = await pollAllTrackedLocations(store);
  return NextResponse.json({
    polledAt: new Date().toISOString(),
    results,
    trackedLocations: store.listTrackedLocations(),
  });
}
