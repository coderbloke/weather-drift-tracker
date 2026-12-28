"use client";

import { Database, RefreshCw, Trash2, X } from "lucide-react";
import type {
  LocationPoint,
  SnapshotSummary,
  TrackedLocationRecord,
} from "@/lib/domain/types";
import { useI18n } from "@/lib/i18n/I18nProvider";

interface SnapshotDrawerProps {
  open: boolean;
  trackedLocations: TrackedLocationRecord[];
  recentSnapshots: SnapshotSummary[];
  pollingAll: boolean;
  onClose: () => void;
  onPollAll: () => void;
  onSelectLocation: (loc: LocationPoint) => void;
  onUntrackLocation: (locationKey: string) => void;
}

export function SnapshotDrawer({
  open,
  trackedLocations,
  recentSnapshots,
  pollingAll,
  onClose,
  onPollAll,
  onSelectLocation,
  onUntrackLocation,
}: SnapshotDrawerProps) {
  const { t } = useI18n();

  if (!open) return null;

  return (
    <section
      className="control-panel"
      id="sqlite-snapshot-drawer"
      aria-label={t.snapshotDrawer.aria}
    >
      <div className="panel-header">
        <span className="panel-label">
          <Database size={14} />
          {t.snapshotDrawer.title}
        </span>

        <div className="header-actions">
          <button
            id="poll-all-tracked-btn"
            type="button"
            className="btn btn-sm btn-primary"
            onClick={onPollAll}
            disabled={pollingAll || trackedLocations.length === 0}
          >
            <RefreshCw size={13} />
            {pollingAll
              ? t.snapshotDrawer.pollingAll
              : t.snapshotDrawer.pollAllTracked}
          </button>
          <button
            id="close-snapshot-drawer"
            type="button"
            className="btn btn-sm"
            onClick={onClose}
          >
            <X size={13} />
            {t.snapshotDrawer.close}
          </button>
        </div>
      </div>

      <p className="chart-desc" style={{ margin: 0 }}>
        {t.snapshotDrawer.intro}
      </p>

      <div>
        <div className="metric-group-title" style={{ marginBottom: 6 }}>
          {t.snapshotDrawer.trackedLocationsTitle(trackedLocations.length)}
        </div>
        {trackedLocations.length === 0 ? (
          <div className="search-option-sub">{t.snapshotDrawer.noTracked}</div>
        ) : (
          <div className="snapshot-table-wrap">
            <table className="snapshot-table">
              <thead>
                <tr>
                  <th>{t.snapshotDrawer.colCity}</th>
                  <th>{t.snapshotDrawer.colCoords}</th>
                  <th>{t.snapshotDrawer.colSnapshots}</th>
                  <th>{t.snapshotDrawer.colLastPolled}</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {trackedLocations.map((loc) => (
                  <tr key={loc.locationKey}>
                    <td>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() =>
                          onSelectLocation({
                            id: loc.locationKey,
                            name: loc.name,
                            country: loc.country,
                            admin1: loc.admin1,
                            latitude: loc.latitude,
                            longitude: loc.longitude,
                            timezone: loc.timezone,
                          })
                        }
                      >
                        {loc.name}
                        {loc.country ? `, ${loc.country}` : ""}
                      </button>
                    </td>
                    <td className="mono">
                      {loc.latitude.toFixed(3)}, {loc.longitude.toFixed(3)}
                    </td>
                    <td className="mono">{loc.snapshotCount}</td>
                    <td className="mono">
                      {loc.lastPolledAt
                        ? loc.lastPolledAt.slice(0, 19).replace("T", " ")
                        : t.snapshotDrawer.never}
                    </td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => onUntrackLocation(loc.locationKey)}
                        title={t.snapshotDrawer.untrackTitle}
                      >
                        <Trash2 size={12} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div>
        <div className="metric-group-title" style={{ marginBottom: 6 }}>
          {t.snapshotDrawer.recentSnapshotsTitle(recentSnapshots.length)}
        </div>
        {recentSnapshots.length === 0 ? (
          <div className="search-option-sub">
            {t.snapshotDrawer.noSnapshots}
          </div>
        ) : (
          <div className="snapshot-table-wrap">
            <table className="snapshot-table">
              <thead>
                <tr>
                  <th>{t.snapshotDrawer.colLocationKey}</th>
                  <th>{t.snapshotDrawer.colProvider}</th>
                  <th>{t.snapshotDrawer.colGranularity}</th>
                  <th>{t.snapshotDrawer.colIssuedAt}</th>
                  <th>{t.snapshotDrawer.colCapturedAt}</th>
                  <th>{t.snapshotDrawer.colPoints}</th>
                </tr>
              </thead>
              <tbody>
                {recentSnapshots.slice(0, 12).map((snap) => (
                  <tr key={snap.id}>
                    <td className="mono">{snap.locationKey}</td>
                    <td className="mono">{snap.providerId}</td>
                    <td>
                      {snap.granularity === "daily"
                        ? t.timeline.days
                        : t.timeline.hours}
                    </td>
                    <td className="mono">
                      {snap.issuedAt.slice(0, 16).replace("T", " ")}
                    </td>
                    <td className="mono">
                      {snap.capturedAt.slice(0, 16).replace("T", " ")}
                    </td>
                    <td className="mono">{snap.pointCount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
