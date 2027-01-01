import React, { useState } from "react";
import { FileSpreadsheet } from "lucide-react";
import { api } from "../../services/api.js";
import { Empty } from "../../shared/components.jsx";
import {
  displayDate,
  farmerCode,
  money,
  number,
  receiptCode,
} from "../../shared/format.js";
import { useLocale } from "../../shared/locale.js";

export function CollectionExport({ admin, online }) {
  const { t } = useLocale();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  async function download() {
    setBusy(true);
    setError(false);
    try {
      const { exportCollections } = await import("./collectionExport.js");
      const { entries } = await api("/dairy/workspace");
      await exportCollections(entries.filter((r) => r.kind === "Collection"));
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="collection-export">
      <button className="primary" onClick={download} disabled={busy || !online}>
        <FileSpreadsheet size={17} />
        {busy
          ? "…"
          : t(admin ? "Export all to Excel" : "Export today to Excel")}
      </button>
      {error && <small role="alert">{t("Export failed. Please retry.")}</small>}
    </div>
  );
}

function MilkSummary({ type, totals }) {
  const { t, lang } = useLocale();
  const {
    litres,
    fat_volume: fat,
    snf_volume: snf,
    amount,
  } = totals.find((r) => r.milk_type === type) ?? {};
  if (!litres) return null;
  return (
    <div className={"milk-summary " + type.toLowerCase()}>
      <b>{t(type)}</b>
      <span>{number(litres, lang)} L</span>
      <span>
        {t("Weighted fat")} {(fat / litres).toFixed(2)}%
      </span>
      <span>
        {t("Weighted SNF")} {(snf / litres).toFixed(2)}%
      </span>
      <b>{money(amount, lang)}</b>
    </div>
  );
}

export function CollectionLog({ rows, totals, receipt, profile, receipts }) {
  const { t, lang } = useLocale();
  if (!rows.length) return <Empty />;
  return (
    <>
      <div className="milk-summaries">
        <MilkSummary type="Cow" totals={totals} />
        <MilkSummary type="Buffalo" totals={totals} />
      </div>
      <div
        className={
          profile
            ? "scroll-table profile-history"
            : "scroll-table collection-log"
        }
      >
        <table>
          <thead>
            <tr>
              {[
                "Date and time",
                "Farmer",
                "Shift",
                "Milk type",
                "Quantity",
                "Fat %",
                "SNF %",
                "Rate / L",
                "Amount",
                "Receipt",
                ...(receipts
                  ? ["Channel", "Status"]
                  : profile
                    ? ["Status", "Payment status"]
                    : []),
              ].map((label) => (
                <th key={label}>{t(label)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>
                  {displayDate(r.occurred_at)}
                  <small>{r.occurred_at.slice(11, 19)}</small>
                </td>
                <td>
                  <b>{r.name}</b>
                  <small>{farmerCode(r)}</small>
                </td>
                <td>{t(r.shift_name)}</td>
                <td>{t(r.milk_type)}</td>
                <td>{number(r.litres, lang)} L</td>
                <td data-label={t("Fat %")}>{Number(r.fat).toFixed(2)}</td>
                <td data-label={t("SNF %")}>{Number(r.snf).toFixed(2)}</td>

                <td data-label={t("Rate / L")}>{money(r.price, lang)}</td>
                <td>
                  <b>{money(r.amount, lang)}</b>
                  {r.reversed_by && <small>{t("Reversed")}</small>}
                </td>
                <td>
                  <button className="link" onClick={() => receipt(r)}>
                    {receiptCode(r.id)}
                  </button>
                </td>
                {receipts ? (
                  <>
                    <td>{r.channel}</td>
                    <td>{t(r.status)}</td>
                  </>
                ) : (
                  profile && (
                    <>
                      <td>{t(r.reversed_by ? "Reversed" : "Completed")}</td>
                      <td>{r.reversed_by ? "—" : t("Farmer account")}</td>
                    </>
                  )
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
