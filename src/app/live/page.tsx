import { Suspense } from "react";
import { LiveForecastInspector } from "@/components/LiveForecastInspector";
import { PROVIDER_METADATA_LIST } from "@/lib/providers/registry";

export default function LivePage() {
  return (
    <Suspense
      fallback={
        <main className="app-shell">
          <div className="top-header">
            <div className="brand-title">Loading Live Forecast Inspector...</div>
            <div className="loading-bar">
              <div className="loading-bar-inner" />
            </div>
          </div>
        </main>
      }
    >
      <LiveForecastInspector availableProviders={PROVIDER_METADATA_LIST} />
    </Suspense>
  );
}
