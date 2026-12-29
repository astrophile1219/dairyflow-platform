import React, { useEffect, useState } from "react";
import { Eye, EyeOff, Radio } from "lucide-react";
import { api } from "../services/api.js";
import { Field } from "../shared/components.jsx";
import { useLocale } from "../shared/locale.js";

const path = "/dairy/admin/sms";

export function SmsSettings({ refresh }) {
  const { t } = useLocale();
  const [saved, setSaved] = useState(null);
  const [form, setForm] = useState({});
  const [devices, setDevices] = useState([]);
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  function selectMode(value, mode) {
    setForm({ ...value[mode], revision: value.revision, mode, password: "" });
    setVisible(false);
    setDevices([]);
    setMessage("");
    setError("");
  }

  function reset(value) {
    setSaved(value);
    if (value.enabled)
      selectMode(
        value,
        value.local?.device || value.localAvailable ? value.mode : "cloud",
      );
  }

  useEffect(() => {
    let active = true;
    api(path)
      .then((value) => {
        if (active) reset(value);
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, []);

  function change(values, credentials = false) {
    setForm({ ...form, ...values });
    setMessage("");
    setError("");
    if (credentials) setDevices([]);
  }

  async function perform(test) {
    if (busy) return;
    setBusy(true);
    setMessage("");
    setError("");
    const { device } = form;
    const body = form;
    try {
      if (test) {
        const result = await api(path + "/test", "POST", body);
        setDevices(result.devices);
        setForm({
          ...form,
          device: result.devices.includes(device) ? device : result.devices[0],
        });
        setMessage("Account verified. Check your device and SIM. No SMS sent.");
      } else {
        reset(await api(path, "PUT", body));
        setMessage("Gateway saved. Check receipt dispatch above.");
        await refresh();
      }
    } catch (e) {
      setError(e.message);
      if (test) setDevices([]);
    } finally {
      setBusy(false);
    }
  }

  const cloud = form.mode === "cloud";
  const previous = saved?.[form.mode];
  const needsPassword =
    !previous?.device ||
    form.username !== previous.username ||
    form.url !== previous.url;
  return (
    <section className="panel settings sms-settings">
      <h2>
        <Radio size={20} aria-hidden="true" /> SMSGate
      </h2>
      {error && <p role="alert">{t(error)}</p>}
      {!saved && !error && <p role="status">{t("Loading")}</p>}
      {saved && !saved.enabled && (
        <p>
          {t(
            "Start with -ConfigureSmsGate or -EnableSmsGate to manage both gateway profiles.",
          )}
        </p>
      )}
      {saved?.enabled && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            perform(!devices.length);
          }}
        >
          <fieldset disabled={busy}>
            <Field label="Gateway mode">
              <select
                value={form.mode}
                onChange={(e) => selectMode(saved, e.target.value)}
              >
                <option value="cloud">{t("Cloud Server")}</option>
                <option value="local">{t("Local Server")}</option>
              </select>
            </Field>
            {!cloud && (
              <>
                <Field label="Local Server URL">
                  <input
                    type="url"
                    required
                    autoComplete="off"
                    placeholder="http://192.168.1.45:8080"
                    value={form.url}
                    onChange={(e) =>
                      change({ url: e.target.value.trim(), password: "" }, true)
                    }
                  />
                </Field>
                <p className="hint">
                  {t(
                    "Use the phone’s private IP and port on a trusted network reachable from the backend.",
                  )}
                </p>
              </>
            )}
            <Field label={cloud ? "Cloud username" : "Local username"}>
              <input
                autoComplete="off"
                required
                maxLength={128}
                value={form.username}
                onChange={(e) =>
                  change({ username: e.target.value, password: "" }, true)
                }
              />
            </Field>
            <Field label={cloud ? "Cloud password" : "Local password"}>
              <span className="sms-secret">
                <input
                  type={visible ? "text" : "password"}
                  autoComplete="new-password"
                  required={needsPassword}
                  maxLength={512}
                  value={form.password}
                  placeholder={
                    needsPassword ? "" : t("Leave blank to keep saved password")
                  }
                  onChange={(e) => change({ password: e.target.value }, true)}
                />
                <button
                  type="button"
                  className="icon"
                  aria-label={t(visible ? "Hide password" : "Show password")}
                  onClick={() => setVisible(!visible)}
                >
                  {visible ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </span>
            </Field>
            <Field label="Device ID">
              <select
                disabled={!devices.length}
                value={form.device}
                onChange={(e) => change({ device: e.target.value })}
              >
                {devices.length ? (
                  devices.map((id) => <option key={id}>{id}</option>)
                ) : (
                  <option value={form.device}>
                    {form.device || t("Test connection to find devices")}
                  </option>
                )}
              </select>
            </Field>
            <Field label="SIM slot">
              <select
                value={form.sim}
                onChange={(e) => change({ sim: Number(e.target.value) }, true)}
              >
                {[1, 2, 3].map((n) => (
                  <option value={n} key={n}>
                    SIM {n}
                  </option>
                ))}
              </select>
            </Field>
            {cloud && (
              <p className="hint">
                {t(
                  "Cloud receipts share the farmer’s number and receipt with SMSGate. Verify consent before enabling.",
                )}
              </p>
            )}
            <p className="hint">
              {t(
                "Saving switches the gateway for new and unsent receipts. Pending confirmations stay with the original gateway.",
              )}
            </p>
            {message && <p role="status">{t(message)}</p>}
            <div className="sms-actions">
              <button
                type="button"
                disabled={
                  (!cloud && !form.url) ||
                  !form.username ||
                  (needsPassword && !form.password)
                }
                onClick={() => perform(true)}
              >
                {t("Test connection")}
              </button>
              <button
                className="primary"
                type="submit"
                disabled={!devices.length}
              >
                {t(busy ? "Please wait" : "Save gateway")}
              </button>
            </div>
          </fieldset>
        </form>
      )}
    </section>
  );
}
