import React, { useState } from "react";
import { Grid, Empty, Field } from "../../shared/components.jsx";
import { Pages } from "../../shared/Pages.jsx";
import { Completion } from "../overview/Attendance.jsx";
import { displayDate, displayTime, number, money } from "../../shared/format.js";
import { useLocale } from "../../shared/locale.js";
import { pageSize } from "../collections/collectionFilters.js";

export function PagedTable({ head, items, render }) {
  const [page, setPage] = useState(1);
  const pages = Math.ceil(items.length / pageSize),
    current = Math.max(1, Math.min(page, pages));
  return (
    <section className="panel table-panel">
      <Grid
        head={head}
        rows={items
          .slice((current - 1) * pageSize, current * pageSize)
          .map(render)}
      />
      <Pages page={current} pages={pages} change={setPage} />
    </section>
  );
}
export function FarmerAttendance({ stats }) {
  const { t } = useLocale();
  return (
    <>
      <p className="hint">
        {t(
          "Missed collections exclude today, inactive days and dates before registration.",
        )}
      </p>
      <PagedTable
        head={["Date", "Morning", "Evening"]}
        items={stats.calendar}
        render={({ date, entries }) => [
          date,
          displayDate(date),
          ...entries.map((entry) => <Completion entry={entry} />),
        ]}
      />
    </>
  );
}
export function Transactions({ ledger, payments }) {
  const { lang, t } = useLocale();
  return (
    <PagedTable
      head={["Date and time", "Entry", "Amount", "Balance", "Notes", "Status"]}
      items={ledger.filter((r) =>
        payments ? r.kind === "Payment" : r.kind !== "Payment",
      )}
      render={(r) => [
        r.id,
        displayTime(r.occurred_at),
        t(r.kind),
        money(payments ? -r.amount : r.amount, lang),
        money(r.balance_after, lang),
        r.note,
        t(r.reversed_by ? "Reversed" : "Posted"),
      ]}
    />
  );
}
function Trends({ stats }) {
  const { lang, t } = useLocale();
  const [metric, select] = useState("Daily milk");
  const options = {
    "Daily milk": "litres",
    "Monthly milk": "litres",
    "Monthly earnings": "earnings",
    "Monthly payments": "paid",
    "Closing balance": "balance",
  };
  const field = options[metric],
    daily = metric === "Daily milk",
    rows = daily ? stats.daily : stats.monthly;
  const peak = rows.reduce((n, r) => Math.max(n, Math.abs(r[field])), 1);
  return (
    <section className="panel farmer-trend">
      <Field label="Trend">
        <select value={metric} onChange={(e) => select(e.target.value)}>
          {Object.keys(options).map((label) => (
            <option key={label} value={label}>
              {t(label)}
            </option>
          ))}
        </select>
      </Field>
      {rows.length ? (
        <div className="day-bars" tabIndex={0}>
          {rows.map((r) => (
            <div key={r.date}>
              <small>
                {daily
                  ? displayDate(r.date)
                  : displayDate(r.date + "-01").slice(3)}
              </small>
              <span>
                <i
                  className={r[field] < 0 ? "negative" : ""}
                  style={{ width: Math.abs((100 * r[field]) / peak) + "%" }}
                />
              </span>
              <b>
                {field === "litres"
                  ? number(r[field], lang) + " L"
                  : money(r[field], lang)}
              </b>
            </div>
          ))}
        </div>
      ) : (
        <Empty />
      )}
    </section>
  );
}
export function FarmerSummary({ stats, row }) {
  const { t, lang } = useLocale();
  const l = (v) => number(v, lang) + " L",
    cash = (v) => money(v, lang);
  const cards = (values) => (
    <div className="report-stats">
      {values.map(([label, value]) => (
        <div key={label}>
          <small>{t(label)}</small>
          <strong>{value}</strong>
        </div>
      ))}
    </div>
  );
  return (
    <>
      {cards([
        ["Milk collected", l(stats.volume)],
        ["Cow", l(stats.cow)],
        ["Buffalo", l(stats.buffalo)],
        [
          "Daily average",
          stats.eligible ? l(stats.volume / stats.eligible) : "—",
        ],
        ["Entries", stats.entries],
        ["Completed", stats.completed],
        ["Missed", stats.missed],
        ["FAT / SNF", stats.fat + " / " + stats.snf],
      ])}
      <p className="hint">
        {t(
          "Daily average uses eligible days. Quality is weighted by litres. Missed collections exclude today.",
        )}
      </p>
      {cards([
        ["Milk earnings", cash(stats.earnings)],
        ["Paid", cash(stats.paid)],
        ["Outstanding balance", cash(row.balance)],
        ["Last payment", displayDate(stats.payments[0]?.occurred_at)],
      ])}
      <div className="report-graphs">
        <Trends stats={stats} />
        <section className="panel">
          <h2>{t("Milk breakdown")}</h2>
          {stats.volume ? (
            <div className="report-mix">
              <div
                className="report-pie"
                style={{ "--cow": (100 * stats.cow) / stats.volume + "%" }}
              />
              <div>
                {["Cow", "Buffalo"].map((kind) => (
                  <p key={kind}>
                    {t(kind)}
                    <b>{l(stats[kind.toLowerCase()])}</b>
                  </p>
                ))}
              </div>
            </div>
          ) : (
            <Empty />
          )}
        </section>
      </div>
    </>
  );
}
