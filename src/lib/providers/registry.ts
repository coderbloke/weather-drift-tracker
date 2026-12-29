import { makeLocationKey } from "@/lib/domain/locations";
import type {
  ForecastResponse,
  Granularity,
  LocationPoint,
  ProviderId,
  ProviderMetadata,
  RulerStep,
} from "@/lib/domain/types";
import { getSqliteSnapshotStore } from "@/lib/storage/sqlite-store";
import { ensureBackgroundPollerStarted } from "@/lib/storage/poller";
import type { SnapshotStore } from "@/lib/storage/types";
import { customDbSkeletonProvider } from "./custom-db-skeleton";
import { hungarometProvider } from "./hungaromet";
import { hungarometOdpProvider } from "./hungaromet-odp";
import { metNorwayProvider } from "./met-norway";
import {
  createOpenMeteoProvider,
  fetchOpenMeteoObserved,
  OPEN_METEO_MODELS,
} from "./open-meteo";
import type { WeatherProvider } from "./types";

const openMeteoProviders = OPEN_METEO_MODELS.map((cfg) =>
  createOpenMeteoProvider(cfg)
);

const ALL_PROVIDERS: WeatherProvider[] = [
  ...openMeteoProviders,
  metNorwayProvider,
  hungarometProvider,
  hungarometOdpProvider,
  customDbSkeletonProvider,
];

export const PROVIDER_REGISTRY: Record<ProviderId, WeatherProvider> =
  Object.fromEntries(
    ALL_PROVIDERS.map((provider) => [provider.metadata.providerId, provider])
  ) as Record<ProviderId, WeatherProvider>;

export const PROVIDER_METADATA_LIST: ProviderMetadata[] = ALL_PROVIDERS.map(
  (provider) => provider.metadata
);

export const ALL_PROVIDER_IDS: ProviderId[] = ALL_PROVIDERS.map(
  (provider) => provider.metadata.providerId
);

export function isValidProviderId(value: string): value is ProviderId {
  return value in PROVIDER_REGISTRY;
}

export function getProvider(id: ProviderId): WeatherProvider {
  return PROVIDER_REGISTRY[id];
}

export interface UnifiedForecastRequest {
  location: LocationPoint;
  granularity: Granularity;
  providerIds: ProviderId[];
  hourlyDayOffset?: number;
  pastDays?: number;
  forecastDays?: number;
  rulerSpanHours?: number;
  rulerStep?: RulerStep;
  snapshotStore?: SnapshotStore;
}

export async function fetchUnifiedForecast(
  req: UnifiedForecastRequest
): Promise<ForecastResponse> {
  ensureBackgroundPollerStarted();

  const snapshotStore = req.snapshotStore ?? getSqliteSnapshotStore();
  const pastDays = Math.max(0, Math.min(45, Math.trunc(req.pastDays ?? 12)));
  const forecastDays = Math.max(1, Math.min(16, Math.trunc(req.forecastDays ?? 11)));
  const hourlyDayOffset = Math.max(-7, Math.min(10, req.hourlyDayOffset ?? 0));

  const uniqueProviderIds: ProviderId[] =
    req.providerIds.length > 0
      ? Array.from(new Set(req.providerIds))
      : ["open_meteo_best"];

  // First resolve observed actuals & canonical local timezone for the coordinates
  let timezone = req.location.timezone || "UTC";
  let nowLocalIso = new Date().toISOString().slice(0, 13) + ":00";
  let observed: ForecastResponse["observed"] = [];

  try {
    const obsResult = await fetchOpenMeteoObserved(
      req.location,
      req.granularity,
      pastDays,
      forecastDays,
      hourlyDayOffset
    );
    timezone = obsResult.timezone;
    nowLocalIso = obsResult.nowLocalIso;
    observed = obsResult.observed;
  } catch {
    // Graceful degradation if observed actuals cannot be fetched
  }

  const enrichedLocation: LocationPoint = {
    ...req.location,
    id: makeLocationKey(req.location.latitude, req.location.longitude),
    timezone,
  };

  const bundles = await Promise.all(
    uniqueProviderIds.map((providerId) =>
      getProvider(providerId).fetchTimeline({
        location: enrichedLocation,
        granularity: req.granularity,
        pastDays,
        forecastDays,
        hourlyDayOffset,
        nowLocalIso,
        rulerSpanHours: req.rulerSpanHours,
        rulerStep: req.rulerStep,
        snapshotStore,
      })
    )
  );

  // Build canonical sorted timeline axis across all runs & observed points
  const timeSet = new Set<string>();
  for (const pt of observed) {
    timeSet.add(pt.time);
  }
  for (const bundle of bundles) {
    for (const run of bundle.runs) {
      for (const pt of run.points) {
        timeSet.add(pt.time);
      }
    }
  }

  const timelineTimes = Array.from(timeSet).sort((a, b) => a.localeCompare(b));

  const tracked = snapshotStore.isTracked(enrichedLocation.id);

  return {
    location: enrichedLocation,
    granularity: req.granularity,
    generatedAt: new Date().toISOString(),
    nowIso: req.granularity === "daily" ? nowLocalIso.slice(0, 10) : nowLocalIso,
    nowLocalHourIso: nowLocalIso,
    timezone,
    timelineTimes,
    observed,
    providers: bundles,
    tracked,
    hourlyDayOffset,
    pastDays,
    forecastDays,
  };
}
