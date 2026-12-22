"use client";

import { Database, RefreshCw, Trash2, X } from "lucide-react";
import type {
  LocationPoint,
  SnapshotSummary,
  TrackedLocationRecord,
} from "@/lib/domain/types";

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
  if (!open) return null;

  return (
    <section
      className="control-panel"
      id="sqlite-snapshot-drawer"
      aria-label="SQLite Snapshot Store and Custom DB Connector"
    >
      <div className="panel-header">
        <span className="panel-label">
          <Database size={14} />
          SQLite Snapshot Store &amp; Custom DB Extension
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
            {pollingAll ? "Polling All..." : "Poll All Tracked"}
          </button>
          <button
            id="close-snapshot-drawer"
            type="button"
            className="btn btn-sm"
            onClick={onClose}
          >
            <X size={13} />
            Close
          </button>
        </div>
      </div>

      <p className="chart-desc" style={{ margin: 0 }}>
        Live MET Norway runs are automatically persisted into{" "}
        <span className="code-inline">data/snapshots.db</span> (Node 22{" "}
        <span className="code-inline">node:sqlite</span>) and deduplicated by
        upstream forecast issue timestamp. Tracked cities are also polled on a
        background schedule (default every 180 min via{" "}
        <span className="code-inline">SNAPSHOT_POLL_INTERVAL_MINUTES</span>). To
        connect your own external polling/database service later, implement{" "}
        <span className="code-inline">CustomDatabaseConnector</span> in{" "}
        <span className="code-inline">
          src/lib/providers/custom-db-skeleton.ts
        </span>
        .
      </p>

      <div>
        <div className="metric-group-title" style={{ marginBottom: 6 }}>
          Tracked Locations ({trackedLocations.length})
        </div>
        {trackedLocations.length === 0 ? (
          <div className="search-option-sub">
            No cities tracked yet. Click <strong>Track Snapshots</strong> in the
            top bar to start scheduled SQLite capture for the current city.
          </div>
        ) : (
          <div className="snapshot-table-wrap">
            <table className="snapshot-table">
              <thead>
                <tr>
                  <th>City</th>
                  <th>Coordinates</th>
                  <th>Snapshots</th>
                  <th>Last Polled (UTC)</th>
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
                        : "Never"}
                    </td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => onUntrackLocation(loc.locationKey)}
                        title="Stop tracking this location"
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
          Recent Recorded Snapshots ({recentSnapshots.length})
        </div>
        {recentSnapshots.length === 0 ? (
          <div className="search-option-sub">
            No snapshots stored yet. Enable <strong>MET Norway</strong> or click{" "}
            <strong>Capture Now</strong> to record your first snapshot.
          </div>
        ) : (
          <div className="snapshot-table-wrap">
            <table className="snapshot-table">
              <thead>
                <tr>
                  <th>Location Key</th>
                  <th>Provider</th>
                  <th>Granularity</th>
                  <th>Issued At (UTC)</th>
                  <th>Captured At (UTC)</th>
                  <th>Points</th>
                </tr>
              </thead>
              <tbody>
                {recentSnapshots.slice(0, 12).map((snap) => (
                  <tr key={snap.id}>
                    <td className="mono">{snap.locationKey}</td>
                    <td className="mono">{snap.providerId}</td>
                    <td>{snap.granularity}</td>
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
