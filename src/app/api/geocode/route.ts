import { NextResponse } from "next/server";
import { makeLocationKey, PRESET_LOCATIONS } from "@/lib/domain/locations";
import type { LocationPoint } from "@/lib/domain/types";

interface OpenMeteoGeocodeResult {
  results?: Array<{
    id: number;
    name: string;
    latitude: number;
    longitude: number;
    country?: string;
    admin1?: string;
    timezone?: string;
  }>;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const query = (searchParams.get("q") ?? "").trim();

  if (query.length < 2) {
    return NextResponse.json({ results: PRESET_LOCATIONS });
  }

  try {
    const url = new URL("https://geocoding-api.open-meteo.com/v1/search");
    url.searchParams.set("name", query);
    url.searchParams.set("count", "8");
    url.searchParams.set("language", "en");
    url.searchParams.set("format", "json");

    const res = await fetch(url.toString(), {
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });

    if (!res.ok) {
      throw new Error(`Geocoding HTTP ${res.status}`);
    }

    const data = (await res.json()) as OpenMeteoGeocodeResult;
    const results: LocationPoint[] = (data.results ?? []).map((item) => ({
      id: makeLocationKey(item.latitude, item.longitude),
      name: item.name,
      country: item.country,
      admin1: item.admin1,
      latitude: item.latitude,
      longitude: item.longitude,
      timezone: item.timezone,
    }));

    return NextResponse.json({ results });
  } catch (err) {
    return NextResponse.json(
      {
        results: [],
        error: err instanceof Error ? err.message : "Geocoding lookup failed",
      },
      { status: 502 }
    );
  }
}
