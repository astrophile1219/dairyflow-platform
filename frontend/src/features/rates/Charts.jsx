import React, { useState } from "react";

import { CalendarInput, Grid, Field, Modal } from "../../shared/components.jsx";
import { Form } from "../../shared/Form.jsx";

import { useLocale } from "../../shared/locale.js";
import {
  csv,
  currentRates,
  displayTime,
  localTime,
  money,
} from "../../shared/format.js";
import { api } from "../../services/api.js";
import {
  gridFromRows,
  MAX_GRID,
  readChart,
  rowsText,
  validPoint,
} from "./matrix.js";
import {
  MatrixEditor,
  MatrixTable,
  MatrixDownload,
  startMatrix,
  editorText,
} from "./RateMatrix.jsx";

export function Charts({ data, admin, refresh }) {
  return (
    <>
      <section className="exact-charts">
        <ExactCharts data={data} admin={admin} refresh={refresh} />
      </section>
    </>
  );
}

function ChartFilter({ label, value, setValue }) {
  const { t } = useLocale();
  const [error, setError] = useState("");
  const invalid = value && !validPoint(value);
  return (
    <Field label={label}>
      <input
        inputMode="decimal"
        placeholder={t("All")}
        value={value}
        aria-invalid={!!(error || invalid)}
        onChange={(e) => {
          const next = e.target.value;
          if (!/^\d*\.?\d*$/.test(next)) {
            setError("Enter a valid number.");
            return;
          }
          setError("");
          setValue(next);
        }}
        onBlur={() => setError("")}
      />
      {(error || invalid) && (
        <small className="error" role="alert">
          {t(error || "Enter a new reading from 0.01 to 99.99.")}
        </small>
      )}
    </Field>
  );
}

function ExactCharts({ data, admin, refresh }) {
  const { t, lang } = useLocale();
  const [type, setType] = useState("Cow"),
    [version, setVersion] = useState(""),
    [draft, setDraft] = useState(null);
  const [findFat, setFindFat] = useState(""),
    [findSnf, setFindSnf] = useState("");
  const [revision, setRevision] = useState(0),
    [draftMessage, setDraftMessage] = useState("");
  const [effectiveAt, setEffectiveAt] = useState("");
  const [reviewRates, setReviewRates] = useState(null);
  const [loadingDraft, setLoadingDraft] = useState(false);
  async function editDraft() {
    setLoadingDraft(true);
    try {
      const drafts = await api("/dairy/admin/drafts");
      const d = drafts.find((d) => d.milk_type === type);
      setRevision(d?.revision || 0);
      setEffectiveAt(d?.effective_at || localTime(new Date(), true));
      setDraftMessage("");
      const csv = d?.csv_values ?? rowsText(rows);
      try {
        setDraft(startMatrix(csv, type));
      } catch (error) {
        setDraft({ csv });
        setDraftMessage(error.message);
      }
    } catch (e) {
      setDraftMessage(e.message);
    } finally {
      setLoadingDraft(false);
    }
  }
  const all = data.rates.filter(
      (r) => r.milk_type === type && r.fat_step == null,
    ),
    versions = [...new Map(all.map((r) => [r.id, r])).values()];
  const id =
      version || currentRates(all, type, localTime(new Date(), true))[0]?.id,
    rows = all.filter((r) => r.id === +id),
    grid = gridFromRows(rows, type);
  grid.fats = grid.fats.filter((f) => !findFat || +findFat === f);
  grid.snfs = grid.snfs.filter((s) => !findSnf || +findSnf === s);
  const active = currentRates(data.rates, type, localTime(new Date(), true))[0];
  return (
    <>
      <div className="toolbar">
        <div className="seg">
          {["Cow", "Buffalo"].map((milkType) => (
            <button
              key={milkType}
              disabled={loadingDraft}
              aria-pressed={type === milkType}
              className={type === milkType ? "selected" : ""}
              onClick={() => {
                setType(milkType);
                setVersion("");
                setFindFat("");
                setFindSnf("");
                setDraftMessage("");
              }}
            >
              {t(milkType)}
            </button>
          ))}
        </div>
        <Field label="Chart version">
          <select
            disabled={loadingDraft}
            value={id || ""}
            onChange={(e) => setVersion(e.target.value)}
          >
            {!id && <option value="">{t("Select an approved rate")}</option>}
            {versions.map((v) => (
              <option key={v.id} value={v.id}>
                v{v.id} · {displayTime(v.effective_at)}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <section className="panel">
        <header>
          <div>
            <h2>
              {t(type)} · {t("Rate matrix")}
            </h2>
            <small>
              {t("Rate per litre (INR)")} ·{" "}
              {+id === active?.id
                ? t("Active")
                : active?.fat_step != null
                  ? t("Formula active")
                  : active
                    ? t("Active") + " v" + active.id
                    : t("No rate")}
            </small>
          </div>
          <div className="matrix-tools">
            <MatrixDownload rows={rows} name={type + "-v" + id} />
            <button
              disabled={!rows.length}
              onClick={() =>
                csv("rates.csv", [
                  ["fat", "snf", "price"],
                  ...rows.map((r) => [r.fat, r.snf, r.price]),
                ])
              }
            >
              {t("Export CSV")}
            </button>
            {admin && (
              <button
                disabled={loadingDraft}
                className="primary"
                onClick={editDraft}
              >
                {t("New chart version")}
              </button>
            )}
          </div>
        </header>
        <p className="hint">
          {t(
            "One chart per milk type. Each collection needs an exact FAT and SNF match.",
          )}
        </p>
        {rows.length > 0 && (
          <div className="form-grid">
            <ChartFilter label="Fat %" value={findFat} setValue={setFindFat} />
            <ChartFilter label="SNF %" value={findSnf} setValue={setFindSnf} />
          </div>
        )}
        {!rows.length ? (
          <p className="matrix-placeholder">
            {t(
              admin
                ? "No exact rates here. Start a new chart version."
                : "No rate",
            )}
          </p>
        ) : grid.fats.length * grid.snfs.length > MAX_GRID ? (
          <p>{t("Filter by FAT or SNF to narrow the table.")}</p>
        ) : (
          <MatrixTable grid={grid} />
        )}
        {draft === null && draftMessage && (
          <p role="status">{t(draftMessage)}</p>
        )}
      </section>
      {draft !== null && !reviewRates && (
        <Modal title="New chart version" close={() => setDraft(null)}>
          <Form
            label="Publish version"
            disabled={draft.blocked}
            secondaryLabel="Save draft"
            submit={async (f, intent) => {
              setDraftMessage("");
              const text = editorText(draft);
              const parsed = readChart(text);
              if (intent === "secondary") {
                const result = await api("/dairy/admin/drafts", "PUT", {
                  milkType: type,
                  revision,
                  csv: text,
                  effectiveAt: effectiveAt || null,
                });
                setRevision(result.revision);
                setDraftMessage(
                  "Draft saved. Publish to use these rates for collections.",
                );
                return;
              }
              setReviewRates(parsed);
            }}
          >
            <p className="hint">{t(type)}</p>
            {draftMessage && <p role="status">{t(draftMessage)}</p>}
            <CalendarInput
              label="Effective from"
              required
              type="datetime-local"
              name="at"
              step="1"
              value={effectiveAt}
              onChange={(e) => {
                setEffectiveAt(e.target.value);
                setDraftMessage("");
              }}
            />
            <MatrixEditor
              type={type}
              draft={draft}
              update={(next) => {
                setDraft(next);
                setDraftMessage("");
              }}
            />
          </Form>
        </Modal>
      )}
      {reviewRates && (
        <Modal title="Review rates" close={() => setReviewRates(null)}>
          <Form
            label="Confirm publish"
            secondaryLabel="Edit"
            submit={async (f, intent) => {
              if (intent === "secondary") {
                setReviewRates(null);
                return;
              }
              const path =
                "/dairy/admin/charts" +
                (revision ? "?draftRevision=" + revision : "");
              const published = await api(path, "POST", {
                milkType: type,
                effectiveAt,
                rates: reviewRates,
              });
              try {
                await refresh();
                setDraftMessage(
                  effectiveAt > localTime(new Date(), true)
                    ? "Published. This chart starts at the selected time."
                    : "Rates published.",
                );
              } catch {
                setDraftMessage(
                  "Rates published. Refresh to load the new chart.",
                );
              }
              setVersion(String(published.id));
              setFindFat("");
              setFindSnf("");
              setDraft(null);
              setReviewRates(null);
            }}
          >
            <strong>{t(type)}</strong>
            <p className="hint">
              {t("Effective from")} {displayTime(effectiveAt)}
            </p>
            <p className="hint">
              {reviewRates.length} · {t("Exact readings")} ·{" "}
              {t("Blank cells have no rate.")}
            </p>
            <MatrixDownload rows={reviewRates} name={type + "-draft"} />
            <div className="rate-review">
              <Grid
                head={["Fat %", "SNF %", "Rate / L"]}
                rows={reviewRates.map(({ fat, snf, price }) => [
                  fat + "," + snf,
                  fat.toFixed(2),
                  snf.toFixed(2),
                  money(price, lang),
                ])}
              />
            </div>
          </Form>
        </Modal>
      )}
    </>
  );
}
