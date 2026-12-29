import React from "react";

import { Field, Modal } from "../shared/components.jsx";
import { farmerCode } from "../shared/format.js";
import { api } from "../services/api.js";

import { languages, useLocale } from "../shared/locale.js";

import { Form } from "../shared/Form.jsx";
import { mobileError, validMobile } from "../shared/validation.js";
export function FarmerForm({ row, close, done }) {
  const { t } = useLocale();
  return (
    <Modal title={row ? "Edit farmer" : "Add farmer"} close={close}>
      <Form
        submit={async (f) => {
          const name = f.get("name").trim();
          const village = f.get("village").trim();
          const mobile = f.get("mobile");
          if (!name || !village) throw Error("Enter a name and village.");
          if (!validMobile(mobile)) throw Error(mobileError);
          if (!navigator.onLine)
            throw Error("Connect to the network to save this farmer.");
          try {
            await api(
              row ? "/dairy/admin/farmers/" + row.id : "/dairy/farmers",
              row ? "PUT" : "POST",
              {
                name,
                ...(!row ? { farmerNumber: f.get("farmerNumber") } : {}),
                village,
                mobile,
                milkType: f.get("milkType"),
                language: f.get("language"),
                active: f.get("active") === "Active",
                receiptConsent: f.get("receiptConsent") === "on",
              },
            );
          } catch (err) {
            if (err.status === 409 && !err.message.includes("ID"))
              throw Error("A farmer with this mobile number already exists.");
            if (!err.status || err.status >= 500)
              throw Error(
                "Could not confirm the save. Reconnect and search the directory before retrying.",
              );
            throw err;
          }
          await done(row ? farmerCode(row) : f.get("farmerNumber"));
        }}
      >
        <Field label="Name">
          <input
            name="name"
            data-format="person"
            maxLength="100"
            defaultValue={row?.name}
            required
            autoFocus
          />
        </Field>
        {row ? (
          <p className="hint">
            {t("Farmer ID")} · {farmerCode(row)}
          </p>
        ) : (
          <Field label="Farmer ID">
            <input
              name="farmerNumber"
              required
              maxLength={24}
              placeholder="01"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
            />
          </Field>
        )}
        <div className="form-grid">
          <Field label="Mobile">
            <input
              type="tel"
              name="mobile"
              autoComplete="tel-national"
              inputMode="numeric"
              pattern="[0-9]{10}"
              minLength={10}
              maxLength={10}
              placeholder="0000000000"
              aria-describedby="farmer-mobile-format"
              defaultValue={row?.mobile}
              required
            />
          </Field>
          <Field label="Village">
            <input
              name="village"
              data-format="place"
              maxLength="100"
              defaultValue={row?.village}
              required
            />
          </Field>
        </div>
        <p id="farmer-mobile-format" className="hint">
          {t("Use exactly 10 digits without +91 or spaces.")}
        </p>
        <div className="form-grid">
          <Field label="Milk type">
            <select name="milkType" defaultValue={row?.milk_type || "Both"}>
              {["Both", "Cow", "Buffalo"].map((v) => (
                <option key={v} value={v}>
                  {t(v)}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Language">
            <select name="language" defaultValue={row?.language || "en-IN"}>
              {Object.entries(languages).map(([k, v]) => (
                <option value={k} key={k}>
                  {v}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <label className="check">
          <input
            type="checkbox"
            name="receiptConsent"
            defaultChecked={!!row?.receipt_consent}
          />
          {t("Receipt consent")}
        </label>
        <Field label="Status">
          <select
            name="active"
            required
            defaultValue={row && !row.active ? "Inactive" : "Active"}
          >
            <option value="Active">{t("Active")}</option>
            <option value="Inactive">{t("Inactive")}</option>
          </select>
        </Field>
      </Form>
    </Modal>
  );
}
