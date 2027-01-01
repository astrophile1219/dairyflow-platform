import { Attendance } from "./Attendance.jsx";
import { periodCollections, periodDates } from "./attendanceRules.js";
import React, { useState, useEffect, useMemo } from "react";
import {
  Milk,
  IndianRupee,
  Users,
  Wallet,
  ArrowRight,
  CalendarDays,
  Sunrise,
  Sunset,
} from "lucide-react";
import {
  displayDate,
  dayKey,
  money,
  number,
  receiptStatuses,
  deliveryStatus,
} from "../../shared/format.js";
import { EntryTable } from "../../shared/components.jsx";
import { useLocale } from "../../shared/locale.js";
const total = (rows, k) => rows.reduce((v, r) => v + Number(r[k]), 0);
function Quality({ rows, volume }) {
  const { t, lang } = useLocale();
  const average = (key) =>
    volume
      ? number(
          (
            rows.reduce((sum, r) => sum + r[key] * r.litres, 0) / volume
          ).toFixed(2),
          lang,
        ) + "%"
      : "—";
  return (
    <span className="quality-values">
      <small>
        {t("Weighted fat")} <b>{average("fat")}</b>
      </small>
      <small>
        {t("Weighted SNF")} <b>{average("snf")}</b>
      </small>
    </span>
  );
}

export function Dashboard({ data, go, receipt, queued, admin, open }) {
  const { lang, t } = useLocale();
  const [days, setDays] = useState(1);
  const [anchor, setAnchor] = useState(() => dayKey());
  useEffect(() => {
    const timer = setInterval(() => setAnchor(dayKey()), 15000);
    return () => clearInterval(timer);
  }, []);
  const dates = useMemo(() => periodDates(anchor, days), [anchor, days]);
  const period = { from: dates.at(-1), to: dates[0] };
  const aggregatesOnly = !admin && days > 1;
  const rows = useMemo(
    () =>
      aggregatesOnly
        ? data.intake
            .filter((r) => dates.includes(r.day))
            .map((r) => ({ ...r, occurred_at: r.day }))
        : periodCollections(data.entries, dates),
    [aggregatesOnly, data, dates],
  );
  const volume = total(rows, "litres");
  const cow = total(
    rows.filter((r) => r.milk_type === "Cow"),
    "litres",
  );
  const share = volume ? cow / volume : 0;
  const chart = (
    days === 1 ? ["Morning", "Evening"] : [...dates].reverse()
  ).map((date) => ({ date, cow: 0, buffalo: 0 }));
  const bins = new Map(chart.map((bin) => [bin.date, bin]));
  for (const row of rows) {
    const bin = bins.get(
      days === 1 ? row.shift_name : row.occurred_at.slice(0, 10),
    );
    if (bin) bin[row.milk_type.toLowerCase()] += Number(row.litres);
  }
  const max = Math.max(1, ...chart.map((d) => d.cow + d.buffalo));
  const label =
    days === 1 ? "Today" : days === 7 ? "Last 7 days" : "Last 30 days";
  const attendanceRows = useMemo(
    () =>
      admin
        ? rows
        : (data.attendance || []).filter((r) => dates.includes(r.occurred_at)),
    [admin, rows, data, dates],
  );
  const tiles = [
    [
      Milk,
      days === 1 ? "Today’s collection" : "Milk collected",
      number(volume, lang),
      "L",
      "Collections",
    ],
    [
      IndianRupee,
      "Procurement value",
      money(total(rows, "amount"), lang),
      "",
      "Reports",
    ],
    [
      Users,
      days === 1 ? "Active farmers" : "Active now",
      data.farmers.filter((f) => f.active).length,
      "",
      "Farmers",
    ],
    [
      Wallet,
      days === 1 ? "Outstanding balance" : "Current balance",
      money(total(data.farmers, "balance"), lang),
      "",
      admin ? "Ledger" : "Payments",
    ],
  ];
  return (
    <>
      <div className="period-line">
        <span>
          <CalendarDays size={16} />
          {days === 1
            ? displayDate(anchor)
            : displayDate(period.from) + " – " + displayDate(anchor)}
        </span>
        <div className="seg" role="group" aria-label={t("Dashboard period")}>
          {[1, 7, 30].map((n) => (
            <button
              key={n}
              className={days === n ? "selected" : ""}
              aria-pressed={days === n}
              onClick={() => setDays(n)}
            >
              {t(n === 1 ? "Today" : n === 7 ? "Last 7 days" : "Last 30 days")}
            </button>
          ))}
        </div>
      </div>
      {admin && data.entries.length === 0 && (
        <section className="panel first-collection">
          <h2>{t("Your first milk collection")}</h2>

          <ol>
            <li>
              <button className="link" onClick={() => go("Rate charts")}>
                {t("Configure a rate matrix or formula.")}
              </button>
            </li>
            <li>
              <button className="link" onClick={() => open({ name: "farmer" })}>
                {t("Add farmer")}
              </button>
            </li>
            <li>
              <button
                className="link"
                disabled={
                  !data.rates.length || !data.farmers.some((f) => f.active)
                }
                onClick={() => open({ name: "collect" })}
              >
                {t("Record milk")}
              </button>
            </li>
          </ol>
        </section>
      )}
      <section className="metrics overview-metrics">
        {tiles.map(([Icon, label, value, unit, target]) => (
          <button
            key={label}
            onClick={() =>
              go(
                target,
                target === "Farmers"
                  ? { status: "Active" }
                  : ["Collections", "Reports"].includes(target)
                    ? period
                    : {},
              )
            }
            className="metric"
            disabled={
              aggregatesOnly && ["Reports", "Collections"].includes(target)
            }
          >
            <span className="metric-icon">
              <Icon size={20} />
            </span>
            <span>{t(label)}</span>
            <strong>
              {value} <em>{unit}</em>
            </strong>
          </button>
        ))}
      </section>
      <Attendance rows={attendanceRows} data={data} dates={dates} />
      <section className="shift-overview" aria-label={t("Shift and quality")}>
        {["Morning", "Evening"].map((shift) => {
          const deliveries = rows.filter((r) => r.shift_name === shift);
          const litres = total(deliveries, "litres");
          const Icon = shift === "Morning" ? Sunrise : Sunset;
          return (
            <button
              key={shift}
              disabled={aggregatesOnly}
              onClick={() => go("Collections", { ...period, shift })}
            >
              <span className="shift-title">
                <Icon size={18} />
                {t(shift + " intake")} <ArrowRight size={16} />
              </span>
              <span className="shift-totals">
                <strong>{number(litres, lang)} L</strong>
                <small>
                  {t("Collections")} ·{" "}
                  {aggregatesOnly
                    ? total(deliveries, "deliveries")
                    : deliveries.length}
                </small>
                <strong>{money(total(deliveries, "amount"), lang)}</strong>
              </span>
              <Quality rows={deliveries} volume={litres} />
            </button>
          );
        })}
      </section>
      <div className="charts overview-charts">
        <section className="panel">
          <header>
            <div>
              <h2>{t("Collection trend")}</h2>
              <small>
                {t(
                  days === 1
                    ? "Shift intake in litres"
                    : "Daily intake in litres",
                )}
              </small>
            </div>
            <small>{t(label)}</small>
          </header>
          <div className="bar-area">
            <aside>
              {[1, 0.75, 0.5, 0.25, 0].map((v) => (
                <span key={v}>{Math.round(max * v)}</span>
              ))}
            </aside>
            <div className="plot">
              {chart.map((d, i) => (
                <div
                  className="column"
                  tabIndex="0"
                  key={d.date}
                  aria-label={
                    (days === 1 ? t(d.date) : displayDate(d.date)) +
                    ": " +
                    (d.cow + d.buffalo) +
                    " litres"
                  }
                >
                  <div
                    className="bar"
                    style={{ height: ((d.cow + d.buffalo) / max) * 100 + "%" }}
                  >
                    <i style={{ flex: d.buffalo }} />
                    <i style={{ flex: d.cow }} />
                  </div>
                  <small>
                    {days === 1
                      ? t(d.date)
                      : days === 7 || i % 5 === 0
                        ? new Date(d.date + "T12:00").toLocaleDateString(
                            lang,
                            days === 7
                              ? { weekday: "short" }
                              : { day: "numeric" },
                          )
                        : ""}
                  </small>
                  <span className="tip">
                    {days === 1 ? t(d.date) : displayDate(d.date)} ·{" "}
                    {number(d.cow + d.buffalo)} L
                  </span>
                </div>
              ))}
            </div>
          </div>
          <div className="legend">
            <i />
            {t("Cow")}
            <i />
            {t("Buffalo")}
          </div>
        </section>
        <section className="panel">
          <header>
            <div>
              <h2>{t("Milk breakdown")}</h2>
              <small>{t(label)}</small>
            </div>
            <Milk size={20} />
          </header>
          <div
            className="ring"
            style={{
              background: volume
                ? "conic-gradient(#148260 0 " + share * 100 + "%,#a9dec9 0)"
                : "#e3ebe7",
            }}
          >
            <div>
              <strong>{number(volume, lang)}</strong>
              <small>{t("litres")}</small>
            </div>
          </div>
          <div className="split">
            <span>
              {t("Cow")} {volume > 0 && Math.round(share * 100) + "%"}{" "}
              <b>{number(cow, lang)} L</b>
            </span>
            <span>
              {t("Buffalo")} {volume > 0 && 100 - Math.round(share * 100) + "%"}{" "}
              <b>{number(volume - cow, lang)} L</b>
            </span>
          </div>
          <Quality rows={rows} volume={volume} />
        </section>
      </div>
      {!aggregatesOnly && (
        <>
          <section className="panel table-panel">
            <header>
              <div>
                <h2>{t("Recent collections")}</h2>
              </div>
              <button
                className="link"
                onClick={() => go("Collections", period)}
              >
                {t("View all")} <ArrowRight size={15} />
              </button>
            </header>
            <EntryTable rows={rows.slice(0, 5)} onRow={receipt} />
          </section>
          <section className="panel shift-panel">
            <header>
              <h2>{t("Delivery status")}</h2>
            </header>
            <div className="quality-grid">
              {receiptStatuses(rows).map((status) => (
                <button
                  key={status}
                  onClick={() => go("Receipts", { ...period, status })}
                >
                  {t(status)} · {rows.filter((r) => deliveryStatus(r.status) === status).length}
                </button>
              ))}
              <button onClick={() => go("Offline queue")}>
                {t("Offline queue")} · {queued}
              </button>
            </div>
          </section>
        </>
      )}
    </>
  );
}
