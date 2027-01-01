import React, { useState } from "react";
import { Download, FileSpreadsheet, FileText } from "lucide-react";
import { api } from "../../services/api.js";
import { CalendarInput, Modal } from "../../shared/components.jsx";
import { farmerCode } from "../../shared/format.js";
import { useLocale } from "../../shared/locale.js";
import { buildStatement } from "./statement.js";

export function FarmerExport({ row, online, queued }) {
  const { t } = useLocale();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="primary" onClick={() => setOpen(true)}>
        <Download size={16} />
        {t("Export report")}
      </button>
      {open && (
        <ExportDialog
          row={row}
          online={online}
          queued={queued}
          close={() => setOpen(false)}
        />
      )}
    </>
  );
}

function ExportDialog({ row, online, queued, close }) {
  const { t } = useLocale();
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const invalid = from && to && from > to;
  const change = (setter, value) => {
    setter(value);
    setMessage("");
  };
  async function download(event) {
    event.preventDefault();
    if (busy || !online || invalid) return;
    const format = event.nativeEvent.submitter?.value || "Excel";
    setBusy(true);
    setMessage("");
    try {
      const params = new URLSearchParams();
      if (from) params.set("from", from);
      if (to) params.set("to", to);
      const result = await api(
        "/dairy/farmers/" + row.id + "/statement?" + params,
      );
      const report = buildStatement(result, row.id, from, to);
      const module =
        format === "PDF"
          ? await import("./statementPdf.js")
          : await import("./statementExcel.js");
      await module.download(report);
      setMessage("Download started.");
    } catch (error) {
      if (error.status !== 401) setMessage("Export failed. Please retry.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal
      title="Export report"
      close={() => {
        if (!busy) close();
      }}
    >
      <form onSubmit={download} className="statement-export" aria-busy={busy}>
        <strong>
          {row.name} · {farmerCode(row)}
        </strong>
        <p className="hint">
          {t("Leave both dates blank for the complete history.")}
        </p>
        <div className="form-grid">
          <CalendarInput
            label="From Date"
            min="1000-01-01"
            max="9998-12-31"
            disabled={busy}
            value={from}
            onChange={(e) => change(setFrom, e.target.value)}
          />
          <CalendarInput
            label="To Date"
            min="1000-01-01"
            max="9998-12-31"
            disabled={busy}
            value={to}
            onChange={(e) => change(setTo, e.target.value)}
          />
        </div>
        {(from || to) && (
          <button
            type="button"
            className="link"
            disabled={busy}
            onClick={() => {
              setFrom("");
              change(setTo, "");
            }}
          >
            {t("Clear")}
          </button>
        )}
        {queued && (
          <p className="hint">{t("Unsynced collections are excluded.")}</p>
        )}
        {!online || invalid ? (
          <p className="error" role="alert">
            {t(
              !online
                ? "Reconnect to export the report."
                : "The end date must be on or after the start date.",
            )}
          </p>
        ) : (
          (busy || message) && (
            <p role="status">{t(busy ? "Preparing report…" : message)}</p>
          )
        )}
        <div className="statement-actions">
          <button
            className="primary"
            value="Excel"
            disabled={busy || !online || !!invalid}
          >
            <FileSpreadsheet size={17} /> {t("Export Excel")}
          </button>
          <button value="PDF" disabled={busy || !online || !!invalid}>
            <FileText size={17} /> {t("Export PDF")}
          </button>
        </div>
      </form>
    </Modal>
  );
}
