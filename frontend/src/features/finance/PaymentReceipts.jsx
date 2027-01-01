import React, { useEffect, useRef, useState } from "react";
import { createPortal, flushSync } from "react-dom";
import { ArrowLeft, ArrowRight, Download, Printer } from "lucide-react";
import { CalendarInput, Field, Modal } from "../../shared/components.jsx";
import { dayKey, farmerCode } from "../../shared/format.js";
import { languages, useLocale } from "../../shared/locale.js";
import { api } from "../../services/api.js";
import { loadReceipts, receiptPages } from "./paymentReceipt.js";
import { layout } from "./receiptLayout.js";
import "./paymentReceipts.css";

function Sheet({ page, batch, print = false }) {
  const { ops, height } = layout(page, batch.centre, batch.language);
  const { farmer } = page.receipt;
  const measure = document.createElement("canvas").getContext("2d");
  return (
    <svg
      className="payment-sheet"
      role="img"
      lang={batch.language}
      aria-label={farmer.name + " · " + farmerCode(farmer)}
      viewBox={"0 0 842 " + (print ? 595 : height + 12)}
      xmlns="http://www.w3.org/2000/svg"
    >
      {ops.map(({ x, y, w, h, fill, value, size, bold, align, color }, i) => {
        if (fill)
          return <rect key={i} x={x} y={y} width={w} height={h} fill={fill} />;
        if (!value) return null;
        measure.font = (bold ? "bold " : "") + size + "px Arial, sans-serif";
        const width = measure.measureText(value).width;
        return (
          <text
            key={i}
            x={x + (align === "right" ? w : align === "center" ? w / 2 : 0)}
            y={y}
            textAnchor={
              align === "right"
                ? "end"
                : align === "center"
                  ? "middle"
                  : "start"
            }
            fill={color}
            fontFamily="Arial, sans-serif"
            fontSize={width > w ? (size * w) / width : size}
            fontWeight={bold ? 700 : 400}
          >
            {value}
          </text>
        );
      })}
    </svg>
  );
}

export function PaymentReceipts({
  data,
  online,
  queue,
  farmer,
  initialFrom,
  initialTo,
}) {
  const { t } = useLocale();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        <Printer size={16} />
        {t(farmer ? "Payment receipt" : "Payment receipts")}
      </button>
      {open && (
        <ReceiptDialog
          {...{ data, online, queue, farmer, initialFrom, initialTo }}
          close={() => setOpen(false)}
        />
      )}
    </>
  );
}

function ReceiptDialog({
  data,
  online,
  queue,
  farmer,
  initialFrom,
  initialTo,
  close,
}) {
  const { lang, t } = useLocale();
  const [selected, setSelected] = useState(String(farmer?.id ?? ""));
  const [language, setLanguage] = useState(farmer?.language || lang);
  const [from, setFrom] = useState(initialFrom || dayKey().slice(0, 8) + "01");
  const [to, setTo] = useState(initialTo || dayKey());
  const [batch, setBatch] = useState(null);
  const [index, setIndex] = useState(0);
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState(false);
  const [printing, setPrinting] = useState(false);
  const job = useRef(null);
  useEffect(() => {
    const finish = () => setPrinting(false);
    window.addEventListener("afterprint", finish);
    return () => {
      job.current?.abort();
      window.removeEventListener("afterprint", finish);
    };
  }, []);
  const farmers = selected
    ? data.farmers.filter((f) => String(f.id) === selected)
    : data.farmers;
  const queued = queue.some(
    (item) => !selected || String(item.body.farmerId) === selected,
  );
  const problem = !online
    ? "Reconnect to export the report."
    : !farmers.length
      ? "No records"
      : !from || !to
        ? "Select both dates."
        : from > to
          ? "The end date must be on or after the start date."
          : "";
  const busy = progress !== null;
  const page = batch?.pages[index];
  const change = (setter, value) => {
    setter(value);
    setError(false);
    setBatch(null);
  };
  async function generate(event) {
    event.preventDefault();
    if (problem || busy) return;
    const controller = new AbortController();
    job.current = controller;
    setBatch(null);
    setError(false);
    setProgress("0 / " + farmers.length);
    try {
      const receipts = await loadReceipts(
        farmers,
        from,
        to,
        api,
        controller.signal,
        (n) => setProgress(n + " / " + farmers.length),
      );
      setIndex(0);
      setBatch({
        pages: receiptPages(receipts),
        centre: data.settings.centre_name,
        language,
        count: receipts.length,
      });
    } catch (err) {
      if (!controller.signal.aborted && err.status !== 401) setError(true);
      controller.abort();
    } finally {
      setProgress(null);
    }
  }
  async function download() {
    setProgress("");
    setError(false);
    try {
      const { downloadReceipts } = await import("./receiptPdf.js");
      await downloadReceipts(batch);
    } catch {
      setError(true);
    } finally {
      setProgress(null);
    }
  }
  function print() {
    flushSync(() => setPrinting(true));
    window.print();
  }
  return (
    <Modal title="Payment receipts" close={close}>
      <form className="payment-receipts" onSubmit={generate} aria-busy={busy}>
        <div className="receipt-options">
          <Field label="Farmer">
            <select
              value={selected}
              disabled={busy}
              onChange={(e) => change(setSelected, e.target.value)}
            >
              <option value="">
                {t("All farmers")} ({data.farmers.length})
              </option>
              {data.farmers.map((f) => (
                <option key={f.id} value={f.id}>
                  {farmerCode(f)} · {f.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Receipt language">
            <select
              value={language}
              disabled={busy}
              onChange={(e) => change(setLanguage, e.target.value)}
            >
              {Object.entries(languages).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </Field>
          <CalendarInput
            label="From Date"
            min="1000-01-01"
            max="9998-12-31"
            required
            disabled={busy}
            value={from}
            onChange={(e) => change(setFrom, e.target.value)}
          />
          <CalendarInput
            label="To Date"
            min="1000-01-01"
            max="9998-12-31"
            required
            disabled={busy}
            value={to}
            onChange={(e) => change(setTo, e.target.value)}
          />
        </div>
        {queued && (
          <p className="error">{t("Unsynced collections are excluded.")}</p>
        )}
        {(problem || error) && (
          <p role="alert" className="error">
            {t(problem || "Export failed. Please retry.")}
          </p>
        )}
        <div className="receipt-controls">
          <p className="hint">
            {t(
              "Net payable includes the opening balance and transactions through the end date.",
            )}{" "}
            {t("Printing does not record a payment.")}
          </p>
          <button
            type="submit"
            className={batch ? "" : "primary"}
            disabled={busy || !!problem}
          >
            {batch ? t("Refresh") : t("Preview receipts")}
          </button>
        </div>
        {busy && (
          <p role="status">
            {t("Preparing report…")} {progress}
          </p>
        )}
        {batch && (
          <>
            <div className="receipt-pager">
              <strong>
                {farmerCode(page.receipt.farmer)} · {page.receipt.farmer.name}
              </strong>
              <button
                type="button"
                className="icon"
                aria-label={t("Previous")}
                disabled={index === 0}
                onClick={() => setIndex(index - 1)}
              >
                <ArrowLeft size={17} />
              </button>
              <span>
                {index + 1} / {batch.pages.length}
              </span>
              <button
                type="button"
                className="icon"
                aria-label={t("Next")}
                disabled={index === batch.pages.length - 1}
                onClick={() => setIndex(index + 1)}
              >
                <ArrowRight size={17} />
              </button>
            </div>
            <div className="receipt-preview" tabIndex={0}>
              <Sheet page={page} batch={batch} />
            </div>
            <div className="statement-actions">
              <button
                type="button"
                disabled={busy || !!problem}
                onClick={download}
              >
                <Download size={16} />
                {t("Download PDF")}
              </button>
              <button
                type="button"
                disabled={busy || !!problem}
                className="primary"
                onClick={print}
              >
                <Printer size={16} />
                {t("Print")} ({batch.count})
              </button>
            </div>
            {printing &&
              createPortal(
                <div className="receipt-printout">
                  {batch.pages.map((p, i) => (
                    <Sheet key={i} page={p} batch={batch} print />
                  ))}
                </div>,
                document.body,
              )}
          </>
        )}
      </form>
    </Modal>
  );
}
