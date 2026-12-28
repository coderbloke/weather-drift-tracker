import type {
  Granularity,
  LocationPoint,
  ProviderBundle,
  ProviderMetadata,
  RulerStep,
} from "@/lib/domain/types";
import type { SnapshotStore } from "@/lib/storage/types";

export interface ProviderFetchParams {
  location: LocationPoint;
  granularity: Granularity;
  /** Number of past days to include in daily window (default 4). */
  pastDays: number;
  /** Number of future days to include in daily window (default 10). */
  forecastDays: number;
  /** Hourly 3-day slice offset from today (-2..+5, default 0 = yesterday..tomorrow+1). */
  hourlyDayOffset: number;
  /** Canonical local current hour ("YYYY-MM-DDTHH:00") shared across all providers for aligned slicing. */
  nowLocalIso: string;
  /** Desired ruler lookback span in hours (e.g. 24..720). */
  rulerSpanHours?: number;
  /** Desired ruler step increment ("1h" | "3h" | "6h" | "12h" | "1d"). */
  rulerStep?: RulerStep;
  snapshotStore: SnapshotStore;
}

export interface WeatherProvider {
  readonly metadata: ProviderMetadata;
  fetchTimeline(params: ProviderFetchParams): Promise<ProviderBundle>;
}
