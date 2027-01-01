import React, { useState } from "react";
import { Modal, Field } from "../../shared/components.jsx";
import { LedgerForm } from "./PaymentForm.jsx";
import { money, receiptCode } from "../../shared/format.js";
import { useLocale } from "../../shared/locale.js";

export function AdjustmentForm({ data, done, close }) {
  const { t, lang } = useLocale();
  const [key] = useState(() => crypto.randomUUID());
  const [kind, setKind] = useState("Opening"),
    [farmer, setFarmer] = useState("");
  const entries = data.entries.filter(
    (r) =>
      r.farmer_id === +farmer &&
      r.kind !== "Reversal" &&
      !data.entries.some((e) => e.reverses_id === r.id),
  );
  return (
    <Modal title="Ledger adjustment" close={close}>
      <LedgerForm
        label="Post entry"
        done={done}
        farmers={data.farmers}
        prepare={(f) => {
          const payload = {
            key,
            kind,
            farmerId: +farmer,
            reason: f.get("reason"),
            amount: kind === "Reversal" ? null : +f.get("amount"),
            reversesId: kind === "Reversal" ? +f.get("reversesId") : null,
          };
          const amount =
            payload.amount ??
            -entries.find((r) => r.id === payload.reversesId).amount;
          return { path: "/dairy/admin/adjustments", payload, change: amount };
        }}
      >
        <Field label="Farmer">
          <select
            required
            value={farmer}
            onChange={(e) => setFarmer(e.target.value)}
          >
            <option value="">—</option>
            {data.farmers.map((f) => (
              <option key={f.id} value={f.id}>
                {f.farmer_code} · {f.name} · {money(f.balance, lang)}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Entry">
          <select value={kind} onChange={(e) => setKind(e.target.value)}>
            {["Opening", "Adjustment", "Reversal"].map((k) => (
              <option key={k} value={k}>
                {t(k)}
              </option>
            ))}
          </select>
        </Field>
        {kind === "Reversal" ? (
          <Field label="Original entry">
            <select required name="reversesId">
              <option value="">—</option>
              {entries.map((r) => (
                <option key={r.id} value={r.id}>
                  {receiptCode(r.id)} · {t(r.kind)} · {money(r.amount, lang)}
                </option>
              ))}
            </select>
          </Field>
        ) : (
          <Field label="Amount">
            <input
              required
              type="number"
              name="amount"
              step=".01"
              max="9999999999.99"
              min={kind === "Opening" ? ".01" : "-9999999999.99"}
            />
          </Field>
        )}
        <Field label="Notes">
          <input name="reason" maxLength="250" required />
        </Field>
      </LedgerForm>
    </Modal>
  );
}
