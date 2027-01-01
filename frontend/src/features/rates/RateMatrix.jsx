import React, { useEffect, useRef, useState } from "react";
import { FileSpreadsheet, Undo2, Plus } from "lucide-react";
import { Field } from "../../shared/components.jsx";
import { useLocale } from "../../shared/locale.js";
import { money } from "../../shared/format.js";
import {
  adjustGrid,
  axis,
  exportMatrix,
  gridFromRows,
  gridText,
  MAX_GRID,
  MAX_TEXT,
  pair,
  readChart,
  validPoint,
  validPrice,
} from "./matrix.js";

export function MatrixTable({ grid, change, match }) {
  const { lang } = useLocale();
  const { fats, snfs, prices } = grid;
  if (!fats.length || !snfs.length) return <p>—</p>;
  return (
    <div className="scroll-table rate-grid">
      <table>
        <thead>
          <tr>
            <th scope="col">FAT / SNF</th>
            {snfs.map((s) => (
              <th scope="col" key={s}>
                {s}%
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {fats.map((f) => (
            <tr key={f}>
              <th scope="row">{f}%</th>
              {snfs.map((s) => {
                const key = pair(f, s),
                  value = prices.get(key);
                return (
                  <td
                    key={s}
                    className={
                      match && match.fat === f && match.snf === s
                        ? "matched-rate"
                        : undefined
                    }
                  >
                    {change ? (
                      <input
                        aria-label={"FAT " + f + " SNF " + s}
                        data-decimal="price"
                        aria-invalid={!!value && !validPrice(value)}
                        inputMode="decimal"
                        value={value ?? ""}
                        placeholder="—"
                        onFocus={(e) => e.target.select()}
                        onChange={(e) =>
                          change({
                            ...grid,
                            prices: new Map(prices).set(key, e.target.value),
                          })
                        }
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            const td = e.currentTarget.parentElement;
                            (
                              td.nextElementSibling ??
                              td.parentElement.nextElementSibling
                            )
                              ?.querySelector("input")
                              ?.focus();
                          }
                        }}
                      />
                    ) : value ? (
                      money(value, lang)
                    ) : (
                      "—"
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function MatrixDownload({ rows, name }) {
  const { t } = useLocale();
  const [failed, setFailed] = useState(false);
  return (
    <>
      <button
        type="button"
        disabled={!rows.length}
        onClick={async () => {
          setFailed(false);
          try {
            await exportMatrix(rows, name);
          } catch {
            setFailed(true);
          }
        }}
      >
        <FileSpreadsheet size={16} />
        {t("Export Excel")}
      </button>
      {failed && <span role="alert">{t("Export failed. Please retry.")}</span>}
    </>
  );
}

export function startMatrix(csv, type) {
  const grid = gridFromRows(csv.trim() ? readChart(csv) : [], type);
  if (grid.fats.length * grid.snfs.length > MAX_GRID)
    throw Error("Large sparse chart. Use CSV mode.");
  return { grid, csv };
}

export function editorText(draft) {
  if (draft.blocked) throw Error("Review the import before continuing.");
  return draft.csv ?? gridText(draft.grid);
}

export function MatrixEditor({ draft, update, type }) {
  const { t } = useLocale();
  const { grid } = draft;
  const [error, setError] = useState("");
  const [percent, setPercent] = useState("");
  const [point, setPoint] = useState("");
  const [dimension, setDimension] = useState("fats");
  const [undo, setUndo] = useState(null);
  const reading = useRef(0);
  useEffect(
    () => () => {
      reading.current++;
    },
    [],
  );
  function change(next) {
    update({ grid: next });
    setError("");
    setUndo(null);
  }
  function attempt(action) {
    setError("");
    try {
      action();
    } catch (e) {
      setError(e.message);
    }
  }
  function addPoint() {
    if (!validPoint(point) || grid[dimension].includes(+point))
      throw Error("Enter a new reading from 0.01 to 99.99.");
    const next = { ...grid, [dimension]: axis([...grid[dimension], +point]) };
    if (next.fats.length * next.snfs.length > MAX_GRID)
      throw Error("Large sparse chart. Use CSV mode.");
    change(next);
    setPoint("");
  }
  function apply() {
    const next = adjustGrid(grid, percent);
    change(next);
    setUndo(grid);
    setPercent("");
  }
  return (
    <div className="matrix-editor">
      <div className="matrix-tools">
        <div className="seg">
          <button
            type="button"
            disabled={draft.blocked}
            className={grid ? "selected" : ""}
            onClick={() =>
              attempt(() => {
                if (!grid) update(startMatrix(draft.csv, type));
              })
            }
          >
            {t("Matrix")}
          </button>
          <button
            type="button"
            className={!grid ? "selected" : ""}
            onClick={() =>
              attempt(() => {
                if (grid) update({ csv: editorText(draft) });
              })
            }
          >
            CSV
          </button>
        </div>
        {grid && (
          <>
            <div className="matrix-tool">
              <select
                aria-label={t("Reading")}
                value={dimension}
                onChange={(e) => setDimension(e.target.value)}
              >
                <option value="fats">{t("Fat %")}</option>
                <option value="snfs">{t("SNF %")}</option>
              </select>
              <input
                aria-label={t("New reading")}
                data-decimal="point"
                inputMode="decimal"
                placeholder="0.00"
                value={point}
                onChange={(e) => setPoint(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    attempt(addPoint);
                  }
                }}
              />
              <button type="button" onClick={() => attempt(addPoint)}>
                <Plus size={14} />
                {t("Add")}
              </button>
            </div>
            <div className="matrix-tool">
              <input
                aria-label={t("Adjust prices (%)")}
                data-decimal="percent"
                inputMode="text"
                placeholder="± %"
                value={percent}
                onChange={(e) => setPercent(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    attempt(apply);
                  }
                }}
              />
              <button type="button" onClick={() => attempt(apply)}>
                {t("Apply %")}
              </button>
              {undo && (
                <button type="button" onClick={() => change(undo)}>
                  <Undo2 size={14} />
                  {t("Undo")}
                </button>
              )}
            </div>
          </>
        )}
      </div>
      {error && (
        <p className="error" role="alert">
          {t(error)}
        </p>
      )}
      {grid ? (
        <>
          <p className="hint">
            {t(
              "Enter ₹ per litre. Blank cells have no rate. Apply % changes all filled cells.",
            )}
          </p>
          <MatrixTable grid={grid} change={change} />
        </>
      ) : (
        <>
          <Field label="Import CSV">
            <input
              type="file"
              accept=".csv,.tsv,text/csv,text/tab-separated-values"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                e.target.value = "";
                const request = ++reading.current;
                update({ ...draft, blocked: true });
                setUndo(null);
                try {
                  if (file.size > MAX_TEXT + 3)
                    throw Error("Chart exceeds 100,000 characters.");
                  const csv = await file.text();
                  if (request !== reading.current) return;
                  readChart(csv);
                  update({ csv });
                  setError("");
                } catch (err) {
                  if (request === reading.current) setError(err.message);
                }
              }}
            />
          </Field>
          {draft.blocked && (
            <button
              type="button"
              onClick={() => {
                reading.current++;
                update({ csv: draft.csv });
                setError("");
              }}
            >
              {t("Keep previous rates")}
            </button>
          )}
          <Field label="Fat, SNF, price per litre">
            <textarea
              rows="8"
              placeholder="4.50,8.50,38.00"
              value={draft.csv}
              onChange={(e) => {
                reading.current++;
                setUndo(null);
                update({ csv: e.target.value });
                setError("");
              }}
            />
          </Field>
          <p className="hint">
            {t(
              "Paste a table from Excel with FAT rows and SNF columns, or use fat,snf,price rows.",
            )}
          </p>
        </>
      )}
    </div>
  );
}
