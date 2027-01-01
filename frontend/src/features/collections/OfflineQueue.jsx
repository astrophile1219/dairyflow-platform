import React from "react";
import { CloudCheck, CloudOff, RotateCw, Wifi, WifiOff } from "lucide-react";
import { useLocale } from "../../shared/locale.js";
import { displayTime, farmerCode } from "../../shared/format.js";

function Connection({ label, connected, icon: Icon }) {
  const { t } = useLocale();
  return (
    <span className="queue-connection" data-connected={connected}>
      <Icon size={17} aria-hidden="true" />
      {t(label)}
      <strong>
        {t(
          connected == null ? "Checking…" : connected ? "Connected" : "Offline",
        )}
      </strong>
    </span>
  );
}

export function OfflineQueue({
  queue,
  farmers,
  working,
  queueError,
  online,
  internet,
  refresh,
  editQueue,
}) {
  const { t } = useLocale();
  const names = new Map(
    farmers.map((f) => [f.id, farmerCode(f) + " · " + f.name]),
  );
  const needsReview = queue.some((q) => q.reason !== "Pending sync");
  const hint = queueError
    ? "Offline storage is unavailable on this device."
    : needsReview
      ? "Review rejected entries before retrying."
      : queue.length
        ? "Pending entries sync automatically when connected."
        : !online
          ? "No collections waiting on this device."
          : "All collections synchronized.";
  return (
    <section className="panel table-panel queue-panel">
      <header>
        <div>
          <h2>
            {t("Saved on this device")}{" "}
            <span>{queueError ? "—" : queue.length}</span>
          </h2>
          <p className="hint" role="status">
            {t(hint)}
          </p>
        </div>
        <button
          disabled={
            working ||
            !online ||
            (!queueError && !queue.some((q) => q.reason === "Pending sync"))
          }
          onClick={refresh}
        >
          <RotateCw size={16} aria-hidden="true" />
          {t(working ? "Synchronizing…" : "Synchronize")}
        </button>
      </header>
      <div className="queue-connections" aria-live="polite">
        <Connection
          label="Internet"
          connected={internet}
          icon={internet ? Wifi : WifiOff}
        />
        <Connection
          label="Centre server"
          connected={online}
          icon={online ? CloudCheck : CloudOff}
        />
      </div>
      {!queueError && queue.length > 0 && (
        <table>
          <thead>
            <tr>
              {[
                "Farmer",
                "Date",
                "Shift",
                "Milk type",
                "Quantity",
                "Status",
              ].map((label) => (
                <th key={label} scope="col">
                  {t(label)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {queue.map(({ key, body, reason }, i) => (
              <tr key={key}>
                <td>{names.get(body.farmerId) ?? t("Unavailable farmer")}</td>
                <td>{displayTime(body.occurredAt)}</td>
                <td>{t(body.shift)}</td>
                <td>{t(body.milkType)}</td>
                <td>{body.litres} L</td>
                <td>
                  <span>{t(reason)}</span>
                  {reason !== "Pending sync" && (
                    <button
                      disabled={working}
                      onClick={() => editQueue(queue[i])}
                    >
                      {t("Review")}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
