import React, { useState } from "react";

import { Field, Modal } from "../../shared/components.jsx";
import { farmerCode, money, receiptCode } from "../../shared/format.js";
import { api } from "../../services/api.js";

import { useLocale } from "../../shared/locale.js";

import { Form } from "../../shared/Form.jsx";
export function LedgerForm({ label, prepare, farmers, children, done }) {
  const [review, setReview] = useState(null);
  const { t, lang } = useLocale();
  return (
    <Form
      label={review ? "Confirm entry" : label}
      secondaryLabel={review ? "Edit" : null}
      submit={async (fields, action) => {
        if (action === "secondary") return setReview(null);
        if (!review) {
          const entry = prepare(fields);
          const farmer = farmers.find((f) => f.id === entry.payload.farmerId);
          if (
            !entry.payload.kind &&
            entry.payload.amount > Number(farmer.balance)
          )
            throw Error("Payment exceeds the outstanding balance.");
          return setReview({ ...entry, farmer });
        }
        await api(review.path, "POST", review.payload);
        await done();
      }}
    >
      <fieldset className="ledger-fields" hidden={!!review} disabled={!!review}>
        {children}
      </fieldset>
      {review && (
        <div className="ledger-review" role="status">
          <h3>
            {review.farmer.name} · {farmerCode(review.farmer)}
          </h3>
          <strong>
            {t(review.payload.kind || "Payment")}{" "}
            {review.payload.reversesId &&
              receiptCode(review.payload.reversesId)}
            {" · "}
            {money(review.change, lang)}
          </strong>
          <span>
            {t("Balance")} {money(review.farmer.balance, lang)} →{" "}
            {money(Number(review.farmer.balance) + review.change, lang)}{" "}
            {t("(estimate)")}
          </span>
          <span>
            {t("Notes")} · {review.payload.note ?? review.payload.reason}
          </span>
        </div>
      )}
    </Form>
  );
}

export function PaymentForm({ data, close, done, farmerId }) {
  const [key] = useState(() => crypto.randomUUID());
  const { t } = useLocale();
  return (
    <Modal title="Record payment" close={close}>
      <LedgerForm
        label="Record payment"
        done={done}
        farmers={data.farmers}
        prepare={(f) => {
          const payload = {
            farmerId: +f.get("farmerId"),
            amount: +f.get("amount"),
            note: f.get("note"),
            key,
          };
          return {
            path: "/dairy/payments",
            payload,
            change: -payload.amount,
          };
        }}
      >
        <Field label="Farmer">
          <select name="farmerId" required defaultValue={farmerId || ""}>
            <option value="">—</option>
            {data.farmers
              .filter((f) => f.balance > 0)
              .map((f) => (
                <option key={f.id} value={f.id}>
                  {farmerCode(f)} · {f.name} · {money(f.balance)}
                </option>
              ))}
          </select>
        </Field>
        <Field label="Amount">
          <input
            name="amount"
            type="number"
            max="9999999999.99"
            min=".01"
            step=".01"
            required
          />
        </Field>
        <Field label="Notes">
          <input
            name="note"
            maxLength="250"
            required
            placeholder={t("Payment reference")}
          />
        </Field>
      </LedgerForm>
    </Modal>
  );
}
