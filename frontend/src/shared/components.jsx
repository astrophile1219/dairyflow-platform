import React, { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { Droplets, X, ArrowUpRight, Milk, Search, Printer } from "lucide-react";
import { useLocale } from "./locale.js";
import { Language } from "./Preferences.jsx";
import {
  receiptCode,
  farmerCode,
  money,
  number,
  displayDate,
  displayTime,
} from "./format.js";
export function Brand() {
  return (
    <div className="brand">
      <span className="brand-icon">
        <Droplets size={24} />
      </span>
      Dairy<span>Flow</span>
    </div>
  );
}
export function Field({ label, unit, children }) {
  const { t } = useLocale();
  return (
    <label className="field">
      <span>
        {t(label)}
        {unit && " (" + unit + ")"}
      </span>
      {React.Children.map(children, (child) =>
        React.isValidElement(child) &&
        ["input", "select", "textarea"].includes(child.type)
          ? React.cloneElement(child, { "aria-label": t(label) })
          : child,
      )}
    </label>
  );
}
export function SearchBox({
  value,
  onChange,
  label = "Search farmers",
  placeholder = "Search by farmer name or ID",
}) {
  const { t } = useLocale();
  return (
    <label className="filter-field search-field">
      <span>{t(label)}</span>
      <span className="search">
        <Search size={16} />
        <input
          aria-label={t(label)}
          placeholder={t(placeholder)}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      </span>
    </label>
  );
}
export function CalendarInput({ label, type = "date", value, ...input }) {
  const { t } = useLocale();
  return (
    <label className="field calendar-field">
      <span>{t(label)}</span>
      <div className="calendar-input">
        <input aria-label={t(label)} type={type} value={value} {...input} />
        <span aria-hidden="true">
          {value
            ? type === "date"
              ? displayDate(value)
              : displayTime(value)
            : t("Select date")}
        </span>
      </div>
    </label>
  );
}
export function Modal({ title, close, children }) {
  const ref = useRef();
  const { t } = useLocale();
  useEffect(() => {
    const el = ref.current;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <div className="modal-head">
        <h2>{t(title)}</h2>
        <Language />
        <button className="icon" aria-label="Close" onClick={close}>
          <X size={19} />
        </button>
      </div>
      {children}
    </dialog>
  );
}
export function Chip({ value }) {
  const { t } = useLocale();
  return (
    <span
      className={
        "chip " +
        (value === "Buffalo" || value === "Payment"
          ? "violet"
          : ["Inactive", "Failed", "Suppressed", "Unknown"].includes(value)
            ? "muted"
            : "")
      }
    >
      <i />
      {t(value)}
    </span>
  );
}
export function Empty() {
  const { t } = useLocale();
  return (
    <div className="empty">
      <Milk size={26} />
      <p>{t("No records")}</p>
    </div>
  );
}
export function Grid({ head, rows }) {
  const { t } = useLocale();
  return rows.length ? (
    <div className="scroll-table">
      <table>
        <thead>
          <tr>
            {head.map((v, i) => (
              <th key={i}>{t(v)}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(([key, ...cells]) => (
            <tr key={key}>
              {cells.map((v, i) => (
                <td key={i}>{v}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    <Empty />
  );
}
export function EntryTable({ rows, onRow }) {
  const { t, lang } = useLocale();
  return rows.length ? (
    <div className="scroll-table entry-table">
      <table>
        <thead>
          <tr>
            {["Farmer", "Milk type", "Shift", "Quantity", "Amount", ""].map(
              (k) => (
                <th key={k}>{t(k)}</th>
              ),
            )}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td>
                <b>{r.name}</b>
                <small>
                  {farmerCode(r)} · {displayDate(r.occurred_at)}
                </small>
              </td>
              <td>
                <Chip value={r.milk_type} />
              </td>
              <td>{t(r.shift_name)}</td>
              <td>{number(r.litres, lang)} L</td>
              <td className="num">{money(r.amount, lang)}</td>
              <td>
                <button
                  className="icon"
                  aria-label={"Open receipt " + r.id}
                  onClick={() => onRow(r)}
                >
                  <ArrowUpRight size={17} />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    <Empty />
  );
}
export function Receipt({ row, close, next, autoPrint }) {
  const { t, lang } = useLocale();
  useEffect(() => {
    if (!autoPrint || !row.message) return;
    const frame = requestAnimationFrame(() => window.print());
    return () => cancelAnimationFrame(frame);
  }, [autoPrint, row.id, row.message]);
  const slip = (
    <>
      <header>
        <b>{receiptCode(row.id)}</b>
        <small>{displayTime(row.occurred_at)}</small>
      </header>
      {row.reversed_by && <b className="error">{t("Reversed")}</b>}
      <strong>
        {row.name} · {farmerCode(row)}
      </strong>
      <div>
        {t(row.milk_type)} · {t(row.shift_name)} · {t("Fat %")}{" "}
        {number(row.fat, lang)} · {t("SNF %")} {number(row.snf, lang)}
      </div>
      {row.weight_kg != null && (
        <div>
          {t("Weight")} · {number(row.weight_kg, lang)} kg
        </div>
      )}
      <section>
        <span>
          {number(row.litres, lang)} L × {money(row.price, lang)}
        </span>
        <strong>{money(row.amount, lang)}</strong>
      </section>
      <footer>
        {t("Balance")} <b>{money(row.balance_after, lang)}</b>
      </footer>
      {row.note && <small>{row.note}</small>}
    </>
  );
  return (
    <Modal title="Collection receipt" close={close}>
      <div className="receipt compact-receipt">
        {slip}
        {row.failure_reason && <small role="alert">{row.failure_reason}</small>}
        {createPortal(
          <div className="milk-slip">
            <b>{row.message?.split("\n")[0] || "DairyFlow"}</b>
            {slip}
          </div>,
          document.body,
        )}
        <div className="form-actions">
          <button onClick={() => window.print()}>
            <Printer size={16} />
            {t("Print receipt")}
          </button>
          <button className="primary" onClick={next}>
            {t("New collection")}
          </button>
        </div>
      </div>
    </Modal>
  );
}
