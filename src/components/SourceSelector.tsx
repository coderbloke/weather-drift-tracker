"use client";

import { AlertCircle, Layers, CheckSquare, CircleDot } from "lucide-react";
import type {
  ProviderBundle,
  ProviderId,
  ProviderMetadata,
} from "@/lib/domain/types";

interface SourceSelectorProps {
  availableProviders: ProviderMetadata[];
  selectedProviders: ProviderId[];
  compareMode: boolean;
  bundles: ProviderBundle[];
  onToggleCompareMode: (compare: boolean) => void;
  onSelectProvider: (id: ProviderId) => void;
}

export function SourceSelector({
  availableProviders,
  selectedProviders,
  compareMode,
  bundles,
  onToggleCompareMode,
  onSelectProvider,
}: SourceSelectorProps) {
  const bundleById = new Map(bundles.map((b) => [b.providerId, b]));
  const warnings = bundles
    .filter((b) => b.warning)
    .map((b) => ({ id: b.providerId, name: b.shortName, text: b.warning! }));

  return (
    <section className="control-panel" aria-label="Forecast sources and models">
      <div className="panel-header">
        <span className="panel-label">
          <Layers size={14} />
          Weather Models &amp; Sources
        </span>

        <div className="segmented" role="group" aria-label="Source selection mode">
          <button
            id="source-mode-single"
            type="button"
            className={`segmented-btn ${!compareMode ? "active" : ""}`}
            onClick={() => onToggleCompareMode(false)}
          >
            <CircleDot size={13} />
            Single View
          </button>
          <button
            id="source-mode-compare"
            type="button"
            className={`segmented-btn ${compareMode ? "active" : ""}`}
            onClick={() => onToggleCompareMode(true)}
          >
            <CheckSquare size={13} />
            Compare Multiple
          </button>
        </div>
      </div>

      <div className="chip-row">
        {availableProviders.map((provider) => {
          const isSelected = selectedProviders.includes(provider.providerId);
          const bundle = bundleById.get(provider.providerId);

          let tag = provider.supportsInstantHistory ? "Instant D-7" : "SQLite Poller";
          if (provider.isSkeleton) {
            tag = "Skeleton Demo";
          } else if (bundle && bundle.runs.length > 0) {
            tag =
              provider.providerId === "met_norway"
                ? `${bundle.runs.length} snap${bundle.runs.length === 1 ? "" : "s"}`
                : `${bundle.runs.length} runs`;
          }

          return (
            <button
              key={provider.providerId}
              id={`source-chip-${provider.providerId}`}
              type="button"
              className={`source-chip ${isSelected ? "selected" : ""}`}
              onClick={() => onSelectProvider(provider.providerId)}
              title={provider.description}
              aria-pressed={isSelected}
            >
              <span
                className="color-dot"
                style={{
                  backgroundColor: provider.color,
                  opacity: isSelected ? 1 : 0.45,
                }}
              />
              <span>{provider.shortName}</span>
              <span className="source-tag mono">{tag}</span>
            </button>
          );
        })}
      </div>

      {warnings.length > 0 && (
        <div className="notice-bar" role="status">
          <AlertCircle size={15} style={{ flexShrink: 0, marginTop: 1 }} />
          <div>
            {warnings.map((w) => (
              <div key={w.id}>
                <strong>{w.name}:</strong> {w.text}
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
