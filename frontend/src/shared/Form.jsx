import React, { useState } from "react";
import { ChevronRight, Printer } from "lucide-react";

import { useLocale } from "./locale.js";
import {
  mobileError,
  rejectInvalidCharacters,
  validateField,
} from "./validation.js";

export function Form({
  submit,
  children,
  label = "Save",
  disabled = false,
  secondaryLabel,
  offerPrint = false,
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const { t } = useLocale();
  function checkCharacters(event, text) {
    if (!rejectInvalidCharacters(event.target, text)) return;
    event.preventDefault();
    setError(
      event.target.type === "tel" ? mobileError : "Enter a valid number.",
    );
  }
  async function handle(e) {
    e.preventDefault();
    if (busy) return;
    if (!e.nativeEvent.submitter?.formNoValidate) {
      for (const input of e.currentTarget.elements) {
        if (!input.willValidate || input.tagName === "BUTTON") continue;
        const message = validateField(input, t);
        if (message) {
          input.focus();
          input.reportValidity();
          setError(message);
          return;
        }
      }
    }
    setBusy(true);
    setError("");
    try {
      await submit(
        new FormData(e.currentTarget),
        e.nativeEvent.submitter?.value,
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      noValidate
      onBeforeInput={(event) => checkCharacters(event, event.data)}
      onPaste={(event) =>
        checkCharacters(event, event.clipboardData.getData("text"))
      }
      onSubmit={handle}
      onChange={(event) => {
        const input = event.target;
        setError(input.willValidate ? validateField(input, t) : "");
      }}
    >
      {children}
      {error && (
        <p className="error" role="alert">
          {t(error)}
        </p>
      )}
      <div className="form-actions">
        <button className="primary" disabled={busy || disabled}>
          {busy ? "…" : t(label)}
          <ChevronRight size={16} />
        </button>
        {offerPrint && (
          <button type="submit" value="print" disabled={busy || disabled}>
            <Printer size={16} />
            {t("Save & print")}
          </button>
        )}
        {secondaryLabel && (
          <button
            type="submit"
            value="secondary"
            formNoValidate={secondaryLabel !== "Save draft"}
            disabled={busy}
          >
            {t(secondaryLabel)}
          </button>
        )}
      </div>
    </form>
  );
}
