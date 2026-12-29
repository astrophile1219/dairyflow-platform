import React, { useState } from "react";
import { SmsSettings } from "./SmsSettings.jsx";
import { Form } from "../shared/Form.jsx";
import { Field } from "../shared/components.jsx";
import { api } from "../services/api.js";
import { useLocale } from "../shared/locale.js";
export function Settings({ data, refresh }) {
  const { t } = useLocale(),
    [saved, setSaved] = useState(false);
  return (
    <>
      <section className="panel settings">
        <h2>{t("Collection centre")}</h2>
        <Form
          submit={async (f) => {
            await api("/dairy/admin/settings", "PUT", {
              name: f.get("name"),
              defaultChannel: data.settings.default_channel,
              notificationsEnabled: data.dispatchAvailable
                ? f.get("enabled") === "on"
                : !!data.settings.notifications_enabled,
            });
            await refresh();
            setSaved(true);
          }}
        >
          <Field label="Centre name">
            <input
              required
              name="name"
              data-format="place"
              maxLength="80"
              defaultValue={data.settings.centre_name}
            />
          </Field>
          {data.settings.androidSim && (
            <p className="hint">
              {data.settings.receiptMode === "cloud"
                ? "SMSGate Cloud"
                : "Android"}{" "}
              SIM {data.settings.androidSim} ·{" "}
              {t("Only farmers with receipt consent receive SMS.")}
            </p>
          )}
          {data.settings.receiptMode === "demo" && (
            <p>{t("Simulation only")}</p>
          )}
          {data.dispatchAvailable && (
            <label className="check">
              <input
                type="checkbox"
                name="enabled"
                defaultChecked={!!data.settings.notifications_enabled}
              />
              {t("Enable receipt dispatch")}
            </label>
          )}
          <p className="hint">
            {data.settings.receiptMode === "setup" &&
              t("SMS setup only. Sending is paused.") + " · "}
            {!data.dispatchAvailable &&
              data.settings.receiptMode !== "setup" &&
              t("Receipt delivery is not configured") + " · "}
            Asia/Kolkata · INR
          </p>
        </Form>
        {saved && <p role="status">{t("Changes saved")}</p>}
      </section>
      {data.settings.receiptMode !== "demo" && (
        <SmsSettings refresh={refresh} />
      )}
    </>
  );
}
