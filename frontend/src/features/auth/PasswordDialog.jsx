import React from "react";
import { PasswordField } from "./AccountFields.jsx";
import { Form } from "../../shared/Form.jsx";
import { Modal } from "../../shared/components.jsx";
import { api } from "../../services/api.js";
import { useLocale } from "../../shared/locale.js";

export function PasswordDialog({ close, done }) {
  const { t } = useLocale();
  async function submit(form) {
    const currentPassword = form.get("currentPassword"),
      newPassword = form.get("newPassword");
    if (currentPassword === newPassword)
      throw Error("Use a different password.");
    if (newPassword !== form.get("confirm"))
      throw Error("Passwords do not match.");
    await api("/auth/password", "POST", { currentPassword, newPassword });
    done();
  }
  return (
    <Modal title="Change password" close={close}>
      <Form label="Change password" submit={submit}>
        <PasswordField label="Current password" name="currentPassword" />
        <PasswordField label="New password" name="newPassword" create />
        <PasswordField label="Confirm new password" name="confirm" create />
        <p className="hint">
          {t("Use at least 12 characters.")}{" "}
          {t("You will be signed out on all devices.")}
        </p>
      </Form>
    </Modal>
  );
}
