import { displayTime } from "../../shared/format.js";
import React, { useEffect, useState } from "react";
import { api } from "../../services/api.js";
import { Grid, SearchBox } from "../../shared/components.jsx";
import { useLocale } from "../../shared/locale.js";
export function Audit() {
  const { t } = useLocale(),
    [rows, setRows] = useState(null),
    [search, setSearch] = useState(""),
    [error, setError] = useState("");
  useEffect(() => {
    api("/dairy/admin/audit")
      .then(setRows)
      .catch((e) => setError(e.message));
  }, []);
  return (
    <section className="panel">
      <header>
        <h2>{t("Recent activity")}</h2>
        <SearchBox
          label="Search activity"
          placeholder="Search operator, action or reference"
          value={search}
          onChange={setSearch}
        />
      </header>
      {error ? (
        <p className="error">{t(error)}</p>
      ) : !rows ? (
        <p>…</p>
      ) : (
        <Grid
          head={["Date", "Operator", "Action", "Reference"]}
          rows={rows
            .filter((r) =>
              (r.actor + " " + r.operation + " " + r.reference_id)
                .toLowerCase()
                .includes(search.toLowerCase()),
            )
            .map((r) => [
              r.id,
              displayTime(r.recorded_at),
              r.actor,
              t(r.operation),
              r.reference_id,
            ])}
        />
      )}
    </section>
  );
}
