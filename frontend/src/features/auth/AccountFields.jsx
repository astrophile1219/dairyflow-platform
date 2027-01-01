import React, { useId, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { useLocale } from "../../shared/locale.js";
import { Field } from "../../shared/components.jsx";

export function PasswordField({ label, name, create = false }) {
  const { t } = useLocale();
  const [visible, setVisible] = useState(false);
  const id = useId();
  const Icon = visible ? EyeOff : Eye;
  return (
    <div className="field">
      <span>
        <label htmlFor={id}>{t(label)}</label>
      </span>
      <div className="password-control">
        <input
          id={id}
          name={name}
          type={visible ? "text" : "password"}
          data-format="password"
          autoComplete={create ? "new-password" : "current-password"}
          spellCheck={false}
          autoCapitalize="none"
          minLength={create ? 12 : undefined}
          maxLength={72}
          required
        />
        <button
          type="button"
          aria-controls={id}
          aria-label={t(visible ? "Hide password" : "Show password")}
          onClick={() => setVisible((value) => !value)}
        >
          <Icon size={18} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

export function SenderField({ mobile, optional = false }) {
  const { t } = useLocale();
  const hint = useId();
  return (
    <Field label={optional ? "Staff mobile (optional)" : "Staff mobile"}>
      <input
        name="mobile"
        type="tel"
        data-format="sender"
        autoComplete="tel"
        defaultValue={
          mobile?.match(/^\+91\d{10}$/) ? mobile.slice(3) : (mobile ?? "")
        }
        required={!optional}
        aria-describedby={optional ? hint : undefined}
        placeholder={t("10 digits or +country code and number")}
      />
      {optional && (
        <small id={hint}>
          {t("Change your contact number in My profile.")}
        </small>
      )}
    </Field>
  );
}
