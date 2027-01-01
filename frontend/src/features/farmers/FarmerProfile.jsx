import React, { useMemo, useState } from "react";
import { useHistory } from "../../hooks/useHistory.js";
import { api } from "../../services/api.js";
import { Chip } from "../../shared/components.jsx";
import { CollectionHistory } from "../collections/CollectionHistory.jsx";
import {
  displayDate,
  dayKey,
  farmerCode,
  money,
  displayTime,
} from "../../shared/format.js";
import { useLocale, languages } from "../../shared/locale.js";
import { FarmerExport } from "./FarmerExport.jsx";
import { PaymentReceipts } from "../finance/PaymentReceipts.jsx";
import { farmerHistory } from "./farmerHistory.js";
import {
  FarmerAttendance,
  FarmerSummary,
  Transactions,
  PagedTable,
} from "./FarmerSummary.jsx";
export function FarmerProfile({
  row,
  admin,
  data,
  open,
  close,
  done,
  queue,
  online,
}) {
  const { lang, t } = useLocale();
  const [tab, setTab] = useState("Overview");
  const {
    result,
    error: loadError,
    retry,
  } = useHistory("/dairy/farmers/" + row.id + "/history", data, online);
  const today = dayKey();
  const stats = useMemo(
    () => result && farmerHistory(row, result, today),
    [row, result, today],
  );
  const [removing, setRemoving] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");

  return (
    <article className="farmer-detail">
      <section className="panel farmer-head">
        <header>
          <h2>
            {row.name} · {farmerCode(row)}
          </h2>
          <Chip value={row.active ? "Active" : "Inactive"} />
        </header>
        <dl>
          {[
            ["Mobile", row.mobile],
            ["Address", [row.address, row.village].filter(Boolean).join(", ")],
            [
              "Milk type",
              row.milk_type === "Both"
                ? t("Cow") + " + " + t("Buffalo")
                : t(row.milk_type),
            ],
            ["Registration date", displayDate(row.registered_on)],
            ["Language", languages[row.language]],
            ["Outstanding balance", money(row.balance, lang)],
          ].map(([k, v]) => (
            <div key={k}>
              <dt>{t(k)}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
        <div className="toolbar">
          <button
            disabled={!row.active}
            onClick={() =>
              open({
                name: "collect",
                initial: {
                  farmerId: row.id,
                  milkType:
                    row.milk_type === "Both" ? undefined : row.milk_type,
                },
              })
            }
          >
            {t("New collection")}
          </button>
          <button
            disabled={row.balance <= 0}
            onClick={() => open({ name: "payment", row })}
          >
            {t("Record payment")}
          </button>
          <PaymentReceipts
            farmer={row}
            data={data}
            queue={queue}
            online={online}
          />
          <FarmerExport
            key={row.id}
            row={row}
            online={online}
            queued={queue.some((item) => item.body.farmerId === row.id)}
          />
          {admin && (
            <>
              <button onClick={() => open({ name: "farmer", row })}>
                {t("Edit")}
              </button>
              <button
                className="delete-farmer"
                onClick={() => setRemoving(true)}
              >
                {t("Delete farmer")}
              </button>
            </>
          )}
        </div>
        {removing && (
          <section className="removal">
            <strong>
              {t("Delete farmer")} · {farmerCode(row)}
            </strong>
            <p>
              {t(
                "Financial history and the farmer ID are retained. The mobile number can be reused.",
              )}
            </p>
            {Number(row.balance) !== 0 ? (
              <p role="alert">
                {t("Settle the farmer balance before deletion.")}
              </p>
            ) : queue.some((q) => q.body.farmerId === row.id) ? (
              <p role="alert">{t("Synchronize pending collections first.")}</p>
            ) : (
              <button
                className="delete-farmer"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await api("/dairy/admin/farmers/" + row.id, "DELETE");
                    await done();
                    close();
                  } catch (e) {
                    setError(e.message);
                    setBusy(false);
                  }
                }}
              >
                {t("Confirm deletion")}
              </button>
            )}
            <button disabled={busy} onClick={() => setRemoving(false)}>
              {t("Cancel")}
            </button>
            {error && <p role="alert">{t(error)}</p>}
          </section>
        )}
      </section>
      <div className="profile-tabs">
        {[
          "Overview",
          "Collections",
          "Attendance",
          "Payments",
          "Adjustments",
          ...(admin ? ["Ledger"] : []),
          "Receipts",
        ].map((k) => (
          <button
            key={k}
            className={k === tab ? "selected" : ""}
            aria-pressed={k === tab}
            onClick={() => setTab(k)}
          >
            {t(k)}
          </button>
        ))}
      </div>
      {!online ? (
        <p>
          {t("Reconnect to view history. You can still record milk offline.")}
        </p>
      ) : loadError ? (
        <p role="alert" className="error">
          {loadError}
          <button onClick={retry}>{t("Retry")}</button>
        </p>
      ) : !stats ? (
        <p role="status">{t("Loading centre records…")}</p>
      ) : tab === "Overview" ? (
        <FarmerSummary stats={stats} row={row} />
      ) : tab === "Attendance" ? (
        <FarmerAttendance stats={stats} />
      ) : tab === "Payments" || tab === "Adjustments" ? (
        <Transactions
          key={tab}
          ledger={result.ledger}
          payments={tab === "Payments"}
        />
      ) : tab === "Ledger" && admin ? (
        <PagedTable
          head={["Date", "Entry", "Amount", "Balance"]}
          items={data.entries.filter((r) => r.farmer_id === row.id)}
          render={(r) => [
            r.id,
            displayTime(r.occurred_at),
            t(r.kind),
            money(r.amount, lang),
            money(r.balance_after, lang),
          ]}
        />
      ) : (
        <>
          <p className="hint">
            {t(
              "Payments settle the farmer account. Individual deliveries have no separate payment allocation.",
            )}
          </p>
          <CollectionHistory
            key={tab}
            farmer={row.id}
            online={online}
            data={data}
            receipt={(row) => open({ name: "receipt", row })}
            receipts={tab === "Receipts"}
          />
        </>
      )}
    </article>
  );
}
