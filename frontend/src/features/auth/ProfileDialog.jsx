import React from "react";
import { api } from "../../services/api.js";
import { Field, Modal } from "../../shared/components.jsx";
import { Form } from "../../shared/Form.jsx";
import { useLocale } from "../../shared/locale.js";
import { SenderField } from "./AccountFields.jsx";

export function ProfileDialog({ user, close, done }) {
  const { t } = useLocale();
  return (
    <Modal title="My profile" close={close}>
      <Form
        submit={async (form) => {
          const profile = await api(
            "/auth/profile",
            "PUT",
            Object.fromEntries(form),
          );
          done(profile);
        }}
      >
        <p className="hint">{user.email}</p>
        <Field label="Name">
          <input
            name="name"
            data-format="person"
            required
            maxLength={255}
            defaultValue={user.name}
          />
        </Field>
        <SenderField mobile={user.mobile} />
        <p className="hint">
          {t("Receipt SMS uses the centre’s Android SIM.")}
        </p>
      </Form>
    </Modal>
  );
}
