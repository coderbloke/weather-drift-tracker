import { NextResponse } from "next/server";
import { DEFAULT_LOCATION, makeLocationKey } from "@/lib/domain/locations";
import { isValidRulerStep } from "@/lib/domain/timeline";
import type {
  Granularity,
  LocationPoint,
  ProviderId,
  RulerStep,
} from "@/lib/domain/types";
import {
  fetchUnifiedForecast,
  isValidProviderId,
} from "@/lib/providers/registry";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);

  const rawLat = searchParams.get("lat");
  const rawLon = searchParams.get("lon");
  const lat = rawLat !== null ? Number(rawLat) : DEFAULT_LOCATION.latitude;
  const lon = rawLon !== null ? Number(rawLon) : DEFAULT_LOCATION.longitude;

  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lon) ||
    lat < -90 ||
    lat > 90 ||
    lon < -180 ||
    lon > 180
  ) {
    return NextResponse.json(
      { error: "Invalid latitude or longitude coordinates." },
      { status: 400 }
    );
  }

  const granularityParam = searchParams.get("granularity");
  const granularity: Granularity =
    granularityParam === "hourly" ? "hourly" : "daily";

  const rawSources = (searchParams.get("sources") ?? "open_meteo_best")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const providerIds: ProviderId[] = rawSources.filter(isValidProviderId);
  if (providerIds.length === 0) {
    providerIds.push("open_meteo_best");
  }

  const rawDayOffset = Number(searchParams.get("dayOffset") ?? "0");
  const hourlyDayOffset = Number.isFinite(rawDayOffset)
    ? Math.trunc(rawDayOffset)
    : 0;

  const rawPastDays = searchParams.get("pastDays");
  const parsedPastDays = rawPastDays !== null ? Number(rawPastDays) : NaN;
  const pastDays = Number.isFinite(parsedPastDays)
    ? Math.max(0, Math.min(45, Math.trunc(parsedPastDays)))
    : undefined;

  const rawForecastDays = searchParams.get("forecastDays");
  const parsedForecastDays =
    rawForecastDays !== null ? Number(rawForecastDays) : NaN;
  const forecastDays = Number.isFinite(parsedForecastDays)
    ? Math.max(1, Math.min(16, Math.trunc(parsedForecastDays)))
    : undefined;

  const rawRulerSpanHours = searchParams.get("rulerSpanHours");
  const parsedRulerSpanHours =
    rawRulerSpanHours !== null ? Number(rawRulerSpanHours) : NaN;
  const rulerSpanHours = Number.isFinite(parsedRulerSpanHours)
    ? Math.max(6, Math.min(720, Math.trunc(parsedRulerSpanHours)))
    : undefined;

  const rawRulerStep = searchParams.get("rulerStep");
  const rulerStep: RulerStep | undefined = isValidRulerStep(rawRulerStep)
    ? rawRulerStep
    : undefined;

  const location: LocationPoint = {
    id: makeLocationKey(lat, lon),
    name:
      searchParams.get("name")?.trim() ||
      (rawLat === null ? DEFAULT_LOCATION.name : `${lat.toFixed(2)}, ${lon.toFixed(2)}`),
    country: searchParams.get("country")?.trim() || undefined,
    admin1: searchParams.get("admin1")?.trim() || undefined,
    latitude: lat,
    longitude: lon,
    timezone: searchParams.get("tz")?.trim() || undefined,
  };

  try {
    const forecast = await fetchUnifiedForecast({
      location,
      granularity,
      providerIds,
      hourlyDayOffset,
      pastDays,
      forecastDays,
      rulerSpanHours,
      rulerStep,
    });

    return NextResponse.json(forecast, {
      headers: {
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to build unified forecast timeline.",
      },
      { status: 500 }
    );
  }
}
