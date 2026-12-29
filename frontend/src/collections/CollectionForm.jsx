import React, { useState } from "react";

import { CalendarInput, Field, Modal } from "../shared/components.jsx";
import {
  currentRates,
  farmerCode,
  displayTime,
  localTime,
  money,
} from "../shared/format.js";

import { estimateAmount, quoteRate } from "../rates/rateChart.js";
import { useLocale } from "../shared/locale.js";
import { validateField } from "../shared/validation.js";
import { MatrixTable } from "../rates/RateMatrix.jsx";
import { gridFromRows, MAX_GRID } from "../rates/matrix.js";

import { Form } from "../shared/Form.jsx";
function receiptHint(settings, farmer) {
  if (!settings.notifications_enabled) return "Receipt dispatch is off";
  if (farmer && !farmer.receipt_consent) return "No receipt consent";
  if (farmer && !/^[0-9]{10}$/.test(farmer.mobile))
    return "Check farmer mobile";
  if (settings.receiptMode === "demo") return "Simulation only";
  if (["android", "cloud"].includes(settings.receiptMode)) return "Queued after save or sync";
  return "Receipt delivery is not configured";
}

export function CollectionForm({
  data,
  save,
  close,
  initial,
  defaultShift,
  reset,
  queue = [],
  online,
}) {
  const { t, lang } = useLocale();
  const [key] = useState(() => initial?.key || crypto.randomUUID());
  const [type, setType] = useState(
      initial?.milkType || localStorage.getItem("milkType") || "Cow",
    ),
    [shift, setShift] = useState(
      initial?.shift ||
        defaultShift ||
        localStorage.getItem("shift") ||
        "Morning",
    );
  const [at, setAt] = useState(
      initial?.occurredAt || localTime(new Date(), true),
    ),
    [id, setId] = useState(
      initial
        ? (data.farmers.find((f) => f.id === initial.farmerId)?.farmer_code ??
            "")
        : "",
    ),
    [qty, setQty] = useState(initial?.litres || ""),
    [fat, setFat] = useState(initial?.fat || ""),
    [snf, setSnf] = useState(initial?.snf || "");
  const [timeEdited, setTimeEdited] = useState(false);
  const active = data.farmers.filter((f) => f.active);
  const query = id.trim().toLowerCase();
  const matches = active.filter((f) => {
    const code = farmerCode(f).toLowerCase();
    const name = f.name.trim().toLowerCase();
    return (
      query === code ||
      query === code + " " + name ||
      query === name ||
      query === f.mobile
    );
  });
  const farmer = matches.length === 1 ? matches[0] : null;
  const fixedType =
    farmer && farmer.milk_type !== "Both" ? farmer.milk_type : null;
  const milkType = fixedType || type;
  const day = at.slice(0, 10);
  const repeat =
    farmer &&
    day &&
    (data.entries.some(
      (r) =>
        r.kind === "Collection" &&
        !r.reversed_by &&
        r.farmer_id === farmer.id &&
        r.milk_type === milkType &&
        r.shift_name === shift &&
        r.occurred_at.startsWith(day),
    ) ||
      queue.some(
        ({ body }) =>
          body.key !== key &&
          body.farmerId === farmer.id &&
          body.milkType === milkType &&
          body.shift === shift &&
          body.occurredAt.startsWith(day),
      ));
  function advance(event) {
    if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
    const input = event.currentTarget;
    const fields = [...input.form.querySelectorAll("[data-entry]")];
    const next = fields[fields.indexOf(input) + 1];
    if (!next || (input.list && !farmer)) return;
    event.preventDefault();
    validateField(input, t);
    if (input.reportValidity()) {
      next.focus();
      next.select();
    }
  }
  const rates = currentRates(data.rates, milkType, at),
    formula = rates[0]?.fat_step != null,
    match = quoteRate(rates, fat, snf),
    amount = match ? estimateAmount(match.price, qty) : 0;
  const [showRates, setShowRates] = useState(false);
  const grid =
    showRates && !formula && rates.length
      ? gridFromRows(rates, milkType)
      : null;
  const nextMatching =
    !match &&
    fat &&
    snf &&
    at &&
    data.rates.findLast(
      (r) =>
        r.milk_type === milkType &&
        quoteRate([r], fat, snf) &&
        r.effective_at.slice(0, 19) > (at.length === 16 ? at + ":00" : at),
    );
  const toggles = (label, options, value, set) => (
    <div className="field">
      <span>{t(label)}</span>
      <div className="seg">
        {options.map((s) => (
          <button
            type="button"
            disabled={label === "Milk type" && !!fixedType && s !== fixedType}
            key={s}
            className={s === value ? "selected" : ""}
            aria-pressed={s === value}
            onClick={() => set(s)}
          >
            {t(s)}
          </button>
        ))}
      </div>
    </div>
  );
  const form = (
    <Form
      label="Save collection"
      offerPrint={online}
      secondaryLabel={reset ? "Clear" : undefined}
      disabled={!match}
      submit={async (f, intent) => {
        if (intent === "secondary") return reset();
        if (!farmer)
          throw Error("Choose a registered farmer by name, ID or mobile.");
        if (!match) throw Error("No published price for these readings.");
        if (amount <= 0) throw Error("Amount must be non-zero.");
        localStorage.setItem("shift", shift);
        localStorage.setItem("milkType", milkType);
        await save(
          {
            key,
            farmerId: farmer.id,
            occurredAt: at,
            milkType,
            shift,
            litres: +qty,
            // Keep a measurement only when editing a queued entry from an older client.
            ...(initial?.weightKg != null ? { weightKg: initial.weightKg } : {}),
            fat: +fat,
            snf: +snf,
            chartId: match.id,
            channel: initial?.channel || "SMS",
            note: f.get("note"),
          },
          intent === "print",
        );
      }}
    >
      <div className="delivery-fields">
        <div>
          <Field label="Farmer">
            <input
              required
              autoFocus={!reset}
              data-entry
              onKeyDown={advance}
              list="farmers"
              placeholder={t("Code, name or mobile")}
              value={id}
              onChange={(e) => {
                if (!id && !initial && !timeEdited)
                  setAt(localTime(new Date(), true));
                setId(e.target.value);
              }}
            />
            <datalist id="farmers">
              {active.map((f) => (
                <option key={f.id} value={farmerCode(f) + " " + f.name}>
                  {f.mobile}
                </option>
              ))}
            </datalist>
          </Field>
          {query && (
            <small className="farmer-match" role="status">
              {farmer
                ? farmerCode(farmer) + " · " + farmer.name
                : matches.length > 1
                  ? t("Multiple matches. Select a farmer code.")
                  : t("Choose a registered farmer by name, ID or mobile.")}
            </small>
          )}
        </div>
        <div className="form-grid">
          {toggles("Milk type", ["Cow", "Buffalo"], milkType, setType)}
          {toggles("Shift", ["Morning", "Evening"], shift, setShift)}
        </div>
        <CalendarInput
          label="Date and time"
          type="datetime-local"
          required
          step="1"
          max={localTime(new Date(), true)}
          value={at}
          onChange={(e) => {
            setAt(e.target.value);
            setTimeEdited(true);
          }}
        />
      </div>
      {repeat && (
        <p className="repeat-warning" role="status">
          {t(
            "Another delivery is recorded for this farmer, milk type and shift. Check before saving again.",
          )}
        </p>
      )}
      {formula ? (
        <p className="hint">
          {t("Base rate")} {money(rates[0].price, lang)}/L · {t("Fat %")}{" "}
          {rates[0].fat} · {t("SNF %")} {rates[0].snf}
        </p>
      ) : rates.length > 0 ? (
        <Field label="Approved readings">
          <select
            value={match ? match.fat + "," + match.snf : ""}
            onChange={(e) => {
              const [nextFat, nextSnf] = e.target.value.split(",");
              setFat(nextFat);
              setSnf(nextSnf);
            }}
          >
            <option value="" disabled>
              {t("Choose a pair matching the measurement")}
            </option>
            {rates.map((r) => (
              <option key={r.fat + "," + r.snf} value={r.fat + "," + r.snf}>
                {t("Fat %")} {r.fat} · {t("SNF %")} {r.snf} ·{" "}
                {money(r.price, lang)}/L
              </option>
            ))}
          </select>
        </Field>
      ) : (
        <p className="hint" role="status">
          {t("No published chart covers this milk type and collection time.")}
        </p>
      )}
      {!formula && rates.length > 0 && (
        <details
          className="collection-matrix"
          onToggle={(event) => setShowRates(event.currentTarget.open)}
        >
          <summary>
            {t("Rate matrix")} · {t(milkType)} · v{rates[0].id}
          </summary>
          {grid &&
            (grid.fats.length * grid.snfs.length <= MAX_GRID ? (
              <MatrixTable grid={grid} match={match} />
            ) : (
              <p>{t("Filter by FAT or SNF to narrow the table.")}</p>
            ))}
        </details>
      )}
      <div className="delivery-values">
        <div className="form-grid measurements">
          {[
            ["Fat %", fat, setFat, "0.01", 99.99],
            ["SNF %", snf, setSnf, "0.01", 99.99],
            ["Quantity", qty, setQty, "0.001", 999999.999],
          ].map(([label, val, set, step, max]) => (
            <Field
              key={label}
              label={label}
              unit={label === "Quantity" ? "L" : undefined}
            >
              <input
                required
                data-entry
                onKeyDown={advance}
                type="number"
                aria-description={
                  label === "Quantity" ? t("litres") : undefined
                }
                inputMode="decimal"
                min={step}
                step={step}
                max={max}
                value={val}
                placeholder={
                  label === "Quantity"
                    ? "0.000"
                    : label === "Fat %"
                      ? rates[0]?.fat
                      : rates[0]?.snf
                }
                onChange={(e) => set(e.target.value)}
              />
            </Field>
          ))}
        </div>
        <div className="estimate" aria-live="polite">
          <span>
            {t("Rate / L")}
            <b>{match ? money(match.price, lang) : "—"}</b>
          </span>
          <span>
            {t("Total payable")}
            <strong>{match && amount > 0 ? money(amount, lang) : "—"}</strong>
          </span>
        </div>
      </div>
      {!match && rates.length > 0 && (
        <p className="hint" role="status">
          {formula && fat && snf
            ? t(
                "Calculated rate must be between ₹0.01 and ₹999999.99 per litre. Check the readings and formula.",
              )
            : fat && snf && rates.length
              ? t("No published price for these readings.")
              : formula
                ? t("Enter fat and SNF")
                : t("Select an approved rate")}
        </p>
      )}
      {nextMatching && (
        <p className="hint">
          {t("Matching rate starts")} {displayTime(nextMatching.effective_at)}.
        </p>
      )}
      {!formula && !match && fat && snf && !nextMatching && (
        <p className="hint">
          {t("Check the FAT and SNF pair in Rate charts.")}
        </p>
      )}
      {farmer && (
        <p className="hint">
          {t("Balance")} {money(farmer.balance, lang)} →{" "}
          {money(+farmer.balance + amount, lang)} {t("(estimate)")}
        </p>
      )}
      <p className="hint" aria-live="polite">
        {t("Automatic SMS receipt")} · {t(receiptHint(data.settings, farmer))}
        {data.settings.androidSim && ` · Android SIM ${data.settings.androidSim}`}
      </p>
      <div className="delivery-options">
        <Field label="Notes">
          <input name="note" maxLength="250" defaultValue={initial?.note} />
        </Field>
      </div>
    </Form>
  );
  return reset ? (
    form
  ) : (
    <Modal title="New collection" close={close}>
      {form}
    </Modal>
  );
}
