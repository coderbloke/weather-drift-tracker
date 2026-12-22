import { Suspense } from "react";
import { WeatherDriftApp } from "@/components/WeatherDriftApp";
import { PROVIDER_METADATA_LIST } from "@/lib/providers/registry";

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <main className="app-shell">
          <div className="top-header">
            <div className="brand-title">Loading Weather Drift Tracker...</div>
            <div className="loading-bar">
              <div className="loading-bar-inner" />
            </div>
          </div>
        </main>
      }
    >
      <WeatherDriftApp availableProviders={PROVIDER_METADATA_LIST} />
    </Suspense>
  );
}
