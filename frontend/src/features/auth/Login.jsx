import React from "react";
import { ShieldCheck } from "lucide-react";
import { api } from "../../services/api.js";
import { Brand, Field } from "../../shared/components.jsx";
import { Form } from "../../shared/Form.jsx";
import { Language, Theme } from "../../shared/Preferences.jsx";
import { PasswordField, SenderField } from "./AccountFields.jsx";
import { useLocale } from "../../shared/locale.js";

export function Login({ onLogin }) {
  const { t } = useLocale();
  return (
    <main className="login">
      <section className="login-art">
        <Brand />
        <div className="art-title">
          <span className="kicker">{t("Dairy operations")}</span>
          <h1>
            {t("Milk collection")}
            <br />
            <em>{t("and farmer accounts")}</em>
          </h1>
        </div>
        <div className="hills" aria-hidden="true">
          <i />
          <i />
          <i />
        </div>
        <footer>DairyFlow &nbsp; / &nbsp; {t("Collection centre")}</footer>
      </section>
      <section className="login-form">
        <div>
          <div className="login-preferences">
            <Theme />
            <Language />
          </div>
          <span className="logo-square">
            <ShieldCheck />
          </span>
          <p className="kicker">{t("Staff workspace")}</p>
          <h1>{t("Sign in")}</h1>
          <p>{t("Access your collection centre.")}</p>
          <Form
            label="Sign in"
            submit={async (f) => {
              if (!f.get("mobile")) f.delete("mobile");
              onLogin(await api("/auth/login", "POST", Object.fromEntries(f)));
            }}
          >
            <Field label="Email">
              <input
                autoFocus
                type="email"
                maxLength="254"
                name="email"
                autoComplete="username"
                required
              />
            </Field>
            <PasswordField label="Password" name="password" />
            <SenderField optional />
          </Form>
        </div>
      </section>
    </main>
  );
}
