import React, { useState } from "react";
import { Grid, Empty } from "../../shared/components.jsx";
import { useLocale } from "../../shared/locale.js";
import {
  displayDate,
  displayTime,
  farmerCode,
  money,
  number,
  receiptCode,
} from "../../shared/format.js";

function summarize(rows, group) {
  const groups = new Map();
  for (const r of rows) {
    const key = group(r);
    const item = groups.get(key) ?? {
      key,
      row: r,
      count: 0,
      litres: 0,
      amount: 0,
      fat: 0,
      snf: 0,
      Cow: 0,
      Buffalo: 0,
    };
    item.count++;
    item.litres += Number(r.litres);
    item.amount += Number(r.amount);
    item.fat += r.fat * r.litres;
    item.snf += r.snf * r.litres;
    item[r.milk_type] += Number(r.litres);
    groups.set(key, item);
  }
  return [...groups.values()];
}

export function Report({ rows, receipt }) {
  const { t, lang } = useLocale();
  const [mode, setMode] = useState("Daily procurement");
  const [page, setPage] = useState(1);
  const [metric, setMetric] = useState("Litres");
  const n = (value) => number(value, lang);
  const cash = (value) => money(value, lang);
  if (!rows.length) return <Empty />;
  const [total] = summarize(rows, () => "total");
  const day = (r) => r.occurred_at.slice(0, 10);
  const days = summarize(rows, day).sort((a, b) => a.key.localeCompare(b.key));
  const peak = days.reduce(
    (max, r) => Math.max(max, metric === "Litres" ? r.litres : r.amount),
    0,
  );
  const pct = (total.Cow / total.litres) * 100;
  const details = mode === "Individual entries",
    byFarmer = mode === "By farmer";
  const groups = details
    ? rows
    : summarize(rows, (r) =>
        byFarmer ? r.farmer_id : [day(r), r.milk_type, r.shift_name].join("|"),
      );
  const pages = Math.ceil(groups.length / 20),
    current = Math.min(pages, page);
  const head = details
    ? [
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
      ]
    : [
        ...(byFarmer ? ["Farmer"] : ["Date", "Milk type", "Shift"]),
        "Collections",
        "Quantity",
        "Fat %",
        "SNF %",
        "Amount",
      ];
  const who = (r) => farmerCode(r) + " · " + r.name;
  const table = groups.slice((current - 1) * 20, current * 20).map((item) => {
    if (details)
      return [
        item.id,
        displayTime(item.occurred_at),
        who(item),
        t(item.shift_name),
        t(item.milk_type),
        n(item.litres) + " L",
        item.fat,
        item.snf,
        cash(item.price),
        cash(item.amount),
        <button className="link" onClick={() => receipt(item)}>
          {receiptCode(item.id)}
        </button>,
      ];
    const r = item.row;
    return [
      item.key,
      ...(byFarmer
        ? [who(r)]
        : [displayDate(day(r)), t(r.milk_type), t(r.shift_name)]),
      n(item.count),
      n(item.litres) + " L",
      (item.fat / item.litres).toFixed(2),
      (item.snf / item.litres).toFixed(2),
      cash(item.amount),
    ];
  });
  return (
    <section className="report">
      <div className="report-stats">
        {[
          ["Collections", n(total.count)],
          ["Farmers", n(new Set(rows.map((r) => r.farmer_id)).size)],
          ["Milk collected", n(total.litres) + " L"],
          ["Procurement value", cash(total.amount)],
        ].map(([label, value]) => (
          <div key={label}>
            <small>{t(label)}</small>
            <strong>{value}</strong>
          </div>
        ))}
      </div>
      <div className="report-graphs">
        <section>
          <header>
            <h2>{t("Collection trend")}</h2>
            <div className="seg">
              {["Litres", "Amount"].map((k) => (
                <button
                  key={k}
                  aria-pressed={metric === k}
                  className={metric === k ? "selected" : ""}
                  onClick={() => setMetric(k)}
                >
                  {t(k)}
                </button>
              ))}
            </div>
          </header>
          <div className="day-bars" tabIndex={0}>
            {days.map((item) => {
              const value = metric === "Litres" ? item.litres : item.amount;
              return (
                <div key={item.key}>
                  <small>{displayDate(item.key)}</small>
                  <span>
                    <i style={{ width: (100 * value) / peak + "%" }} />
                  </span>
                  <b>{metric === "Litres" ? n(value) + " L" : cash(value)}</b>
                </div>
              );
            })}
          </div>
        </section>
        <section>
          <h2>{t("Milk breakdown")}</h2>
          <div className="report-mix">
            <div
              className="report-pie"
              aria-hidden="true"
              style={{ "--cow": pct + "%" }}
            />
            <div>
              {["Cow", "Buffalo"].map((type) => (
                <p key={type}>
                  {t(type)} ·{" "}
                  {n(((100 * total[type]) / total.litres).toFixed(1))}%
                  <b>{n(total[type])} L</b>
                </p>
              ))}
            </div>
          </div>
        </section>
      </div>
      <div className="seg report-modes">
        {["Daily procurement", "By farmer", "Individual entries"].map((k) => (
          <button
            key={k}
            aria-pressed={mode === k}
            className={mode === k ? "selected" : ""}
            onClick={() => {
              setMode(k);
              setPage(1);
            }}
          >
            {t(k)}
          </button>
        ))}
      </div>
      {!details && (
        <p className="hint">
          {t("Fat and SNF averages are weighted by litres.")}
        </p>
      )}
      <Grid head={head} rows={table} />
      {pages > 1 && (
        <div className="pagination">
          <button disabled={current <= 1} onClick={() => setPage(current - 1)}>
            {t("Previous")}
          </button>
          {current} / {pages}
          <button
            disabled={current >= pages}
            onClick={() => setPage(current + 1)}
          >
            {t("Next")}
          </button>
        </div>
      )}
    </section>
  );
}
