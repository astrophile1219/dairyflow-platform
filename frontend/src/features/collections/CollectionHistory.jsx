import React, { useState } from "react";
import { useHistory } from "../../hooks/useHistory.js";
import { Pages } from "../../shared/Pages.jsx";
import { CalendarInput, Field, SearchBox } from "../../shared/components.jsx";
import { CollectionLog } from "./CollectionLog.jsx";
import { useLocale } from "../../shared/locale.js";
import { number, money, dayKey } from "../../shared/format.js";
import { range, periods, litres, sum } from "./collectionFilters.js";

export function CollectionHistory({
  data,
  online,
  receipt,
  farmer,
  receipts = false,
  initial = {},
}) {
  const { t, lang } = useLocale();
  const empty = {
    search: "",
    milk: "Both",
    shift: "",
    sort: "Newest",
    period: "All entries",
    from: "",
    to: "",
    page: 1,
  };
  const [filters, set] = useState({
    ...empty,
    ...initial,
    period: initial.from || initial.to ? "Custom date range" : "All entries",
  });
  const update = (patch) => set((prev) => ({ ...prev, page: 1, ...patch }));
  const { period, from, to, ...query } = filters;
  const [start, end] =
    period === "Custom date range" ? [from, to] : range(period, dayKey());
  const invalid = start && end && start > end;
  const params = new URLSearchParams(query);
  if (start) params.set("from", start);
  if (end) params.set("to", end);
  if (farmer) params.set("farmer", farmer);
  const { result, error, retry } = useHistory(
    "/dairy/collections?" + params,
    data,
    online && !invalid,
  );
  const select = (key, label, values) => (
    <Field label={label}>
      <select
        value={filters[key]}
        onChange={(e) => {
          const value = e.target.value;
          update(
            key === "period"
              ? { period: value, from: start, to: end }
              : { [key]: value },
          );
        }}
      >
        {values.map((value) => (
          <option key={value} value={value}>
            {t(
              value === "Quantity"
                ? "Most litres"
                : value === "Amount"
                  ? "Highest amount"
                  : value || "All shifts",
            )}
          </option>
        ))}
      </select>
    </Field>
  );
  return (
    <section className="history">
      <h2 className="log-title">
        {t(receipts ? "Receipts" : "Collection log")}
      </h2>
      <div className="toolbar filters">
        {!farmer && (
          <SearchBox
            label="Search collections"
            placeholder="Search farmer, ID or receipt number"
            value={filters.search}
            onChange={(search) => update({ search: search.slice(0, 120) })}
          />
        )}
        {select("period", "Period", periods)}
        <CalendarInput
          label="From Date"
          value={start}
          max={end || undefined}
          onChange={(e) =>
            update({
              period: "Custom date range",
              from: e.target.value,
              to: end,
            })
          }
        />
        <CalendarInput
          label="To Date"
          value={end}
          min={start || undefined}
          onChange={(e) =>
            update({
              period: "Custom date range",
              to: e.target.value,
              from: start,
            })
          }
        />
        {select("milk", "Milk type", ["Both", "Cow", "Buffalo"])}
        {select("shift", "Shift", ["", "Morning", "Evening"])}
        {select("sort", "Sort", [
          "Newest",
          "Oldest",
          "Farmer",
          "Quantity",
          "Amount",
        ])}
        <button onClick={() => set(empty)}>{t("Reset filters")}</button>
      </div>
      {invalid ? (
        <p role="alert" className="error">
          {t("The end date must be on or after the start date.")}
        </p>
      ) : !online && !result ? (
        <p className="hint">
          {t("Reconnect to view history. You can still record milk offline.")}
        </p>
      ) : error ? (
        <p role="alert" className="error">
          {error} <button onClick={retry}>{t("Retry")}</button>
        </p>
      ) : !result ? (
        <p role="status">{t("Loading centre records…")}</p>
      ) : (
        <section className="panel table-panel">
          {!online && <p className="hint">{t("Last synchronized results")}</p>}
          <div className="log-totals" aria-live="polite">
            <span>
              {t("Entries")} <b>{number(result.count, lang)}</b>
            </span>
            <span>
              {t("Milk collected")}{" "}
              <b>{number(litres(result.totals), lang)} L</b>
            </span>
            <span>
              {t("Amount")} <b>{money(sum(result.totals, "amount"), lang)}</b>
            </span>
          </div>
          {result.totals.some((r) => r.reversed > 0) && (
            <p className="hint">
              {t(
                "Reversed entries are listed but excluded from quantity and amount.",
              )}
            </p>
          )}
          <CollectionLog
            rows={result.rows}
            totals={result.totals}
            receipt={receipt}
            profile={!!farmer}
            receipts={receipts}
          />
          <Pages
            page={result.page}
            pages={Math.ceil(result.count / result.size)}
            change={(page) => update({ page })}
          />
        </section>
      )}
    </section>
  );
}
