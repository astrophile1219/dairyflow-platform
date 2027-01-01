import React, { useMemo, useState } from "react";
import { ArrowUpRight, Sunrise, Sunset } from "lucide-react";
import { Modal, SearchBox, Empty } from "../../shared/components.jsx";
import { displayDate, farmerCode, number } from "../../shared/format.js";
import { useLocale } from "../../shared/locale.js";
import { attendance, shifts } from "./attendanceRules.js";

function Roster({ book, shift, status, close }) {
  const { lang, t } = useLocale();
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const rows = useMemo(() => book.list(shift, status), [book, shift, status]);
  const filtered = rows.filter(({ farmer: f, date }) =>
    [farmerCode(f), f.name, f.mobile, displayDate(date), date]
      .join(" ")
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  const pages = Math.max(1, Math.ceil(filtered.length / 15));
  const current = Math.min(page, pages);
  return (
    <Modal title={t(shift) + " · " + t(status)} close={close}>
      <section className="roster">
        <small role="status">
          {t(status)} ·{" "}
          {number(
            filtered.reduce(
              (n, item) =>
                n +
                (status === "Collected" ? item.completed : item.pending).length,
              0,
            ),
            lang,
          )}
        </small>
        <SearchBox
          value={query}
          onChange={(value) => {
            setQuery(value);
            setPage(1);
          }}
          label="Search farmers"
          placeholder="Search name, ID, mobile or date"
        />
        {filtered.length ? (
          <ul>
            {filtered.slice((current - 1) * 15, current * 15).map((entry) => {
              const { farmer: f, date } = entry;
              return (
                <li key={f.id + "-" + date}>
                  <div>
                    <strong>{f.name}</strong>
                    <small>
                      {farmerCode(f)} · {f.mobile || "—"}
                    </small>
                  </div>
                  <div>
                    <Completion entry={entry} />
                    <small>
                      {displayDate(date)} · {t(shift)}
                    </small>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <Empty />
        )}
        {pages > 1 && (
          <div className="pagination">
            <button
              disabled={current === 1}
              onClick={() => setPage(current - 1)}
            >
              {t("Previous")}
            </button>
            <span>
              {current} / {pages}
            </span>
            <button
              disabled={current === pages}
              onClick={() => setPage(current + 1)}
            >
              {t("Next")}
            </button>
          </div>
        )}
      </section>
    </Modal>
  );
}

export function Completion({ entry, shift = false }) {
  const { t } = useLocale();
  if (!entry) return <small>—</small>;
  return (
    <div className="completion">
      <b
        className={
          entry.pending.length
            ? entry.completed.length
              ? "partial"
              : "waiting"
            : "complete"
        }
      >
        {t(entry.status)} ({entry.completed.length}/{entry.expected.length})
      </b>
      <small>
        {shift && t(entry.shift) + " · "}
        {entry.expected
          .map(
            (type) =>
              t(type) +
              " " +
              (entry.completed.includes(type) ? "✓" : t("Pending")),
          )
          .join(" · ")}
      </small>
    </div>
  );
}
export function Attendance({ data, dates, rows }) {
  const { t, lang } = useLocale();
  const [detail, setDetail] = useState(null);
  const book = useMemo(
    () => attendance(data.farmers, rows, dates, data.pauses, data.types),
    [data, rows, dates],
  );
  const { counts } = book;
  return (
    <section className="attendance">
      <header>
        <h2>{t("Farmer attendance")}</h2>
        <div className="attendance-total">
          {["Collected", "Pending"].map((status) => (
            <span key={status}>
              {t(status)}{" "}
              <b>
                {number(counts.Morning[status] + counts.Evening[status], lang)}
              </b>
            </span>
          ))}
        </div>
      </header>
      <p>
        {t("Eligible farmers")} <b>{number(book.registered, lang)}</b> ·{" "}
        {t("Expected collections")}{" "}
        <b>
          {number(
            shifts.reduce(
              (n, k) => n + counts[k].Collected + counts[k].Pending,
              0,
            ),
            lang,
          )}
        </b>{" "}
        · {t("Each milk type counts once per shift.")}
      </p>
      <div className="attendance-grid">
        {shifts.map((shift) => {
          const { Collected, Pending } = counts[shift];
          const percentage =
            Collected + Pending
              ? Number(((100 * Collected) / (Collected + Pending)).toFixed(1))
              : 0;
          const Icon = shift === "Morning" ? Sunrise : Sunset;
          return (
            <article className="panel" key={shift}>
              <header>
                <Icon size={20} />
                <h3>{t(shift)}</h3>
                <strong>{number(percentage, lang)}%</strong>
              </header>
              <progress aria-label={t(shift)} value={percentage} max="100" />
              <div>
                {["Collected", "Pending"].map((status) => (
                  <button
                    key={status}
                    className={status}
                    aria-label={t(shift) + " " + t(status)}
                    onClick={() => setDetail({ shift, status })}
                  >
                    <span>{t(status)}</span>
                    <b>{number(counts[shift][status], lang)}</b>
                    <ArrowUpRight size={16} />
                  </button>
                ))}
              </div>
            </article>
          );
        })}
      </div>
      {detail && (
        <Roster book={book} {...detail} close={() => setDetail(null)} />
      )}
    </section>
  );
}
