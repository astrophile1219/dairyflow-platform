import React, { useEffect, useState } from "react";
import { api } from "../services/api.js";
import { Chip, Grid, Modal } from "../shared/components.jsx";
import { deliveryStatus, receiptCode, displayDate } from "../shared/format.js";
import { useLocale } from "../shared/locale.js";

const issues = ["Failed", "Retrying", "Unknown"];

function History({ row, close }) {
  const { t, lang } = useLocale();
  const [events, setEvents] = useState([]);
  const [error, setError] = useState("");
  const [before, setBefore] = useState("");
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(true);
  const clock = new Intl.DateTimeFormat(lang, {
    dateStyle: "medium",
    timeStyle: "medium",
    timeZone: "Asia/Kolkata",
  });

  useEffect(() => {
    let active = true;
    setBusy(true);
    setError("");
    api(
      "/dairy/notifications/" +
        row.id +
        "/history" +
        (before ? "?before=" + before : ""),
    )
      .then((batch) => {
        if (!active) return;
        setEvents((old) => (before ? [...old, ...batch] : batch));
        setMore(batch.length === 50);
      })
      .catch((e) => {
        if (active) setError(e.message);
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, [row.id, before]);

  return (
    <Modal title="SMS history" close={close}>
      <section className="sms-history">
        <h3>
          {receiptCode(row.id)} · {row.name}
        </h3>
        {events.map((event) => (
          <article key={event.id}>
            <div>
              <strong>
                {t("Attempt")} {event.attempt} · {t(event.status)}
              </strong>
              <small>{clock.format(new Date(event.epoch_ms))}</small>
            </div>
            <small>
              {t(event.gateway)} {event.sim && " · SIM " + event.sim}
            </small>
            {event.detail && <p>{t(event.detail)}</p>}
          </article>
        ))}
        {error && <p role="alert">{t(error)}</p>}
        {busy && <p role="status">{t("Loading")}</p>}
        {!error && !busy && !events.length && <p>{t("No records")}</p>}
        {!busy && more && (
          <button onClick={() => setBefore(events.at(-1).id)}>
            {t("Older attempts")}
          </button>
        )}
      </section>
    </Modal>
  );
}

export function SmsOutbox({
  data,
  source,
  rows,
  online,
  receipt,
  action,
  checkReceipt,
}) {
  const { t } = useLocale();
  const [selected, setSelected] = useState(null);
  const [busy, setBusy] = useState(false);
  const settings = data.settings;
  const matches = (row) =>
    data.dispatchAvailable &&
    (settings.receiptMode === "demo"
      ? !row.live_sms && !row.android_sim
      : row.live_sms &&
        row.android_sim === settings.androidSim &&
        row.sms_route === settings.smsRoute);
  const retryable = (row) =>
    matches(row) &&
    row.channel === "SMS" &&
    ["Failed", "Retrying"].includes(row.status) &&
    row.can_retry;
  const count = source.filter(retryable).length;
  const paused = !settings.notifications_enabled;
  const disabled = !online || busy;

  async function run(fn) {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <header className="sms-outbox-head">
        <div>
          <h2>{t("Receipt outbox")}</h2>
          <small>
            {settings.androidSim && (
              <>
                {t(
                  settings.receiptMode === "cloud"
                    ? "Cloud Server"
                    : "Local Server",
                )}{" "}
                · SIM {settings.androidSim} ·{" "}
              </>
            )}
            {t(
              paused || settings.receiptMode === "setup"
                ? "SMS dispatch paused"
                : !data.dispatchAvailable
                  ? "Receipt delivery is not configured"
                  : settings.receiptMode === "demo"
                    ? "Simulation only"
                    : "Accepted means queued. Delivered confirms receipt.",
            )}
          </small>
        </div>
        <button
          className="primary"
          disabled={disabled || paused || !count}
          onClick={() => {
            if (
              window.confirm(
                t(
                  "Retry all eligible failed SMS, including those outside the current filters?",
                ),
              )
            )
              run(() => action("retry-all"));
          }}
        >
          {t("Retry All")} ({count})
        </button>
      </header>
      <Grid
        head={["Receipt", "Farmer", "Channel", "Status", "Attempts", ""]}
        rows={rows.map((row) => [
          row.id,
          <div>
            {receiptCode(row.id)}
            <small>{displayDate(row.occurred_at)}</small>
          </div>,
          row.name,
          <div>
            {row.channel}
            {row.android_sim && (
              <small>
                {t(
                  row.sms_route === "local" || row.sms_route?.startsWith("L-")
                    ? "Local Server"
                    : "Cloud Server",
                )}{" "}
                · SIM {row.android_sim}
              </small>
            )}
          </div>,
          <div className="sms-state" data-status={deliveryStatus(row.status)}>
            <Chip value={deliveryStatus(row.status)} />
            {deliveryStatus(row.status) === "Pending" && (
              <small>{t(row.status)}</small>
            )}
            {row.failure_reason && <small>{t(row.failure_reason)}</small>}
            {!!row.auto_retry && retryable(row) && !paused && (
              <small>{t("Automatic retry scheduled")}</small>
            )}
            {!!row.live_sms &&
              !matches(row) &&
              [...issues, "Accepted", "Sent", "Queued"].includes(
                row.status,
              ) && <small>{t("Check original gateway and SIM")}</small>}
          </div>,
          row.attempts,
          <div className="sms-actions">
            {!row.earlier && (
              <button onClick={() => receipt(row)}>{t("View")}</button>
            )}
            {row.channel === "SMS" && (
              <button disabled={!online} onClick={() => setSelected(row)}>
                {t("History")}
              </button>
            )}
            {["Unknown", "Sent", "Accepted"].includes(row.status) &&
              matches(row) &&
              !row.earlier && (
                <button
                  disabled={disabled}
                  onClick={() => run(() => checkReceipt(row.id))}
                >
                  {t("Check status")}
                </button>
              )}
            {retryable(row) && (
              <button
                disabled={disabled || paused}
                onClick={() => run(() => action("retry", row.id))}
              >
                {t("Retry")}
              </button>
            )}
            {issues.includes(row.status) && row.channel === "SMS" && (
              <button
                disabled={disabled}
                onClick={() => {
                  if (
                    window.confirm(
                      receiptCode(row.id) +
                        " · " +
                        t(
                          "Mark resolved and stop retries? This cannot cancel an SMS already at the gateway.",
                        ),
                    )
                  )
                    run(() => action("resolve", row.id));
                }}
              >
                {t("Resolve")}
              </button>
            )}
          </div>,
        ])}
      />
      {selected && <History row={selected} close={() => setSelected(null)} />}
    </>
  );
}
