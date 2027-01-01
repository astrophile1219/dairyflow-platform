import { PasswordField, SenderField } from "../features/auth/AccountFields.jsx";
import { FarmerProfile } from "../features/farmers/FarmerProfile.jsx";
import React, { useState } from "react";
import { ArrowDownToLine, Plus } from "lucide-react";
import {
  CalendarInput,
  Chip,
  Grid,
  Field,
  SearchBox,
} from "../shared/components.jsx";
import { OfflineQueue } from "../features/collections/OfflineQueue.jsx";
import { CollectionForm } from "../features/collections/CollectionForm.jsx";
import { Form } from "../shared/Form.jsx";
import { CollectionHistory } from "../features/collections/CollectionHistory.jsx";
import { useLocale } from "../shared/locale.js";
import {
  csv,
  displayDate,
  displayTime,
  dayKey,
  farmerCode,
  money,
  receiptCode,
  receiptStatuses,
  deliveryStatus,
} from "../shared/format.js";
import { api } from "../services/api.js";

import { SmsOutbox } from "../features/receipts/SmsOutbox.jsx";
import { Report } from "../features/reports/Report.jsx";
import { PaymentReceipts } from "../features/finance/PaymentReceipts.jsx";
export function Records({
  routeHash,
  done,
  page,
  save,
  online,
  internet,
  data,
  admin,
  open,
  receipt,
  refresh,
  queue,
  working,
  queueError,
  checkReceipt,
  smsAction,
  editQueue,
}) {
  const { lang, t } = useLocale();
  const [delivery, setDelivery] = useState(0);
  const initialFilters = new URLSearchParams(location.hash.split("?")[1]);
  const requestedShift = initialFilters.get("shift");
  const [shift, setShift] = useState(
    ["Reports", "Receipts"].includes(page) &&
      ["Morning", "Evening"].includes(requestedShift)
      ? requestedShift
      : "",
  );
  const [search, setSearch] = useState(""),
    [from, setFrom] = useState(initialFilters.get("from") || ""),
    [to, setTo] = useState(initialFilters.get("to") || ""),
    [type, setType] = useState("");
  const [status, setStatus] = useState(
      deliveryStatus(initialFilters.get("status")) || "",
    ),
    [village, setVillage] = useState(""),
    [sort, setSort] = useState("name"),
    [pageNo, setPageNo] = useState(1);
  const matches = (s) => s.toLowerCase().includes(search.trim().toLowerCase());
  const farmers =
    page === "Farmers"
      ? data.farmers
          .filter(
            (f) =>
              matches([farmerCode(f), f.name, f.mobile, f.village].join(" ")) &&
              (!village || f.village === village) &&
              (!status || (f.active ? "Active" : "Inactive") === status) &&
              (!type || f.milk_type === type || f.milk_type === "Both"),
          )
          .sort((a, b) =>
            sort === "name"
              ? a.name.localeCompare(b.name, lang)
              : b.balance - a.balance,
          )
      : [];
  const source =
    page === "Receipts" && data.earlierIssues?.length
      ? [
          ...data.entries,
          ...data.earlierIssues.map((row) => ({ ...row, earlier: true })),
        ]
      : data.entries;
  const entries = ["Ledger", "Payments", "Receipts", "Reports"].includes(page)
    ? source.filter(
        (r) =>
          (page !== "Payments" || r.kind === "Payment") &&
          matches(
            [
              farmerCode(r),
              r.name,
              r.note,
              receiptCode(r.id),
              r.kind,
              r.shift_name,
              r.status,
            ].join(" "),
          ) &&
          (!from || r.occurred_at.slice(0, 10) >= from) &&
          (!to || r.occurred_at.slice(0, 10) <= to) &&
          (!type || r.milk_type === type) &&
          (!shift || r.shift_name === shift) &&
          (!status ||
            (page === "Receipts" ? deliveryStatus(r.status) : r.status) ===
              status),
      )
    : [];
  const milks = entries.filter((r) => r.kind === "Collection");
  const reportRows =
    page === "Reports" ? milks.filter((row) => !row.reversed_by) : [];
  const pages = Math.max(
      1,
      Math.ceil(
        (page === "Farmers"
          ? farmers.length
          : ["Ledger", "Payments"].includes(page)
            ? entries.length
            : milks.length) / 20,
      ),
    ),
    currentPage = Math.min(pageNo, pages);
  const filtered = ["Payments", "Ledger", "Reports", "Receipts"].includes(page);
  const exportRows = () =>
    csv("DairyFlow-" + page + ".csv", [
      [
        "Receipt",
        "Farmer",
        "Name",
        "Date",
        "Entry",
        "Milk type",
        "Shift",
        "Litres",
        "Fat",
        "SNF",
        "Rate",
        "Amount",
        "Balance",
      ],
      ...(page === "Reports" ? reportRows : entries).map((r) => [
        receiptCode(r.id),
        farmerCode(r),
        r.name,
        displayTime(r.occurred_at),
        r.kind,
        r.milk_type,
        r.shift_name,
        r.litres,
        r.fat,
        r.snf,
        r.price,
        r.amount,
        r.balance_after,
      ]),
    ]);
  const selected =
    page === "Farmers" &&
    new URLSearchParams(routeHash.split("?")[1]).get("id");
  if (selected) {
    const row = data.farmers.find((f) => f.id === Number(selected));
    const back = () => (location.hash = "Farmers");
    return (
      <>
        <button className="link back-to-directory" onClick={back}>
          ← {t("Back to farmers")}
        </button>
        {row ? (
          <FarmerProfile
            key={row.id}
            row={row}
            data={data}
            admin={admin}
            open={open}
            done={done}
            queue={queue}
            online={online}
            close={back}
          />
        ) : (
          <p role="alert">{t("Unavailable farmer")}</p>
        )}
      </>
    );
  }
  if (page === "Offline queue")
    return (
      <OfflineQueue
        queue={queue}
        farmers={data.farmers}
        working={working}
        queueError={queueError}
        online={online}
        internet={internet}
        refresh={refresh}
        editQueue={editQueue}
      />
    );
  if (page === "Collections")
    return (
      <>
        <section className="panel collection-desk">
          <header>
            <h2>{t("New collection")}</h2>
            {data.farmers.some((f) => f.active) ? (
              <small>{t("Press Enter to move through the readings")}</small>
            ) : (
              <button
                className="primary"
                onClick={() => open({ name: "farmer" })}
              >
                <Plus size={16} />
                {t("Add farmer")}
              </button>
            )}
          </header>
          <CollectionForm
            key={delivery}
            defaultShift={
              delivery === 0 && ["Morning", "Evening"].includes(requestedShift)
                ? requestedShift
                : undefined
            }
            data={data}
            queue={queue}
            online={online}
            reset={() => setDelivery((n) => n + 1)}
            save={async (body, print) => {
              await save(body, print);
              setDelivery((n) => n + 1);
              setPageNo(1);
            }}
          />
        </section>
        <CollectionHistory
          data={data}
          online={online}
          receipt={receipt}
          initial={{
            from: initialFilters.get("from") || "",
            to: initialFilters.get("to") || "",
            shift: requestedShift || "",
          }}
        />
      </>
    );
  return (
    <>
      <div className="toolbar filters" onChange={() => setPageNo(1)}>
        {(filtered || page === "Farmers") && (
          <SearchBox
            value={search}
            onChange={setSearch}
            label={
              page === "Receipts"
                ? "Search receipts"
                : page === "Farmers"
                  ? "Search farmers"
                  : page === "Payments"
                    ? "Search payments"
                    : page === "Ledger"
                      ? "Search ledger"
                      : "Search collections"
            }
            placeholder={
              page === "Farmers"
                ? "Search name, ID, mobile or village"
                : ["Payments", "Ledger"].includes(page)
                  ? "Search farmer, ID or notes"
                  : "Search farmer, ID or receipt number"
            }
          />
        )}
        {page === "Farmers" && (
          <>
            <Field label="Village">
              <select
                value={village}
                onChange={(e) => setVillage(e.target.value)}
              >
                <option value="">{t("Village")}</option>
                {[...new Set(data.farmers.map((f) => f.village))]
                  .sort()
                  .map((v) => (
                    <option key={v}>{v}</option>
                  ))}
              </select>
            </Field>
            <Field label="Milk type">
              <select value={type} onChange={(e) => setType(e.target.value)}>
                <option value="">{t("Milk type")}</option>
                {["Cow", "Buffalo", "Both"].map((k) => (
                  <option key={k} value={k}>
                    {t(k)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Sort">
              <select value={sort} onChange={(e) => setSort(e.target.value)}>
                <option value="name">{t("By name")}</option>
                <option value="balance">{t("By balance")}</option>
              </select>
            </Field>
            <button
              onClick={() =>
                csv("farmers.csv", [
                  ["ID", "Name", "Village", "Mobile", "Milk type", "Balance"],
                  ...farmers.map((f) => [
                    farmerCode(f),
                    f.name,
                    f.village,
                    f.mobile,
                    f.milk_type,
                    f.balance,
                  ]),
                ])
              }
            >
              {t("Export CSV")}
            </button>
          </>
        )}
        {["Farmers", "Receipts"].includes(page) && (
          <Field label="Status">
            <select value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">{t("Status")}</option>
              {(page === "Farmers"
                ? ["Active", "Inactive"]
                : receiptStatuses(source)
              ).map((k) => (
                <option key={k} value={k}>
                  {t(k)}
                </option>
              ))}
            </select>
          </Field>
        )}
        {filtered && (
          <>
            <CalendarInput
              label="From Date"
              max={to || undefined}
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
            <CalendarInput
              label="To Date"
              min={from || undefined}
              value={to}
              onChange={(e) => setTo(e.target.value)}
            />
            {page !== "Payments" && (
              <Field label="Milk type">
                <select value={type} onChange={(e) => setType(e.target.value)}>
                  <option value="">{t("Milk type")}</option>
                  {["Cow", "Buffalo"].map((v) => (
                    <option key={v} value={v}>
                      {t(v)}
                    </option>
                  ))}
                </select>
              </Field>
            )}
          </>
        )}
        {["Reports", "Receipts"].includes(page) && (
          <>
            <Field label="Shift">
              <select value={shift} onChange={(e) => setShift(e.target.value)}>
                <option value="">{t("Shift")}</option>
                {["Morning", "Evening"].map((value) => (
                  <option key={value} value={value}>
                    {t(value)}
                  </option>
                ))}
              </select>
            </Field>
          </>
        )}
        {page === "Reports" && (
          <div className="seg period-shortcuts">
            {[1, 7, 30].map((days) => (
              <button
                key={days}
                aria-pressed={from === dayKey(1 - days) && to === dayKey()}
                className={
                  from === dayKey(1 - days) && to === dayKey() ? "selected" : ""
                }
                onClick={() => {
                  setFrom(dayKey(1 - days));
                  setTo(dayKey());
                  setPageNo(1);
                }}
              >
                {t(
                  days === 1
                    ? "Today"
                    : days === 7
                      ? "Last 7 days"
                      : "Last 30 days",
                )}
              </button>
            ))}
          </div>
        )}
        {(search ||
          type ||
          shift ||
          from ||
          to ||
          status ||
          village ||
          sort !== "name") && (
          <button
            onClick={() => {
              setSearch("");
              setType("");
              setShift("");
              setFrom("");
              setTo("");
              setVillage("");
              setStatus("");
              setSort("name");
              setPageNo(1);
            }}
          >
            {t("Clear filters")}
          </button>
        )}
        {["Ledger", "Reports"].includes(page) && (
          <button onClick={exportRows} disabled={!!(from && to && from > to)}>
            <ArrowDownToLine size={15} />
            {t("Export CSV")}
          </button>
        )}
        {["Farmers", "Payments"].includes(page) && (
          <PaymentReceipts
            data={data}
            queue={queue}
            online={online}
            initialFrom={from}
            initialTo={to}
          />
        )}
        {page === "Farmers" && (
          <button className="primary" onClick={() => open({ name: "farmer" })}>
            <Plus size={16} />
            {t("Add farmer")}
          </button>
        )}
        {page === "Ledger" && admin && (
          <button onClick={() => open({ name: "adjust" })}>
            {t("Ledger adjustment")}
          </button>
        )}
        {(page === "Payments" || (page === "Ledger" && admin)) && (
          <button className="primary" onClick={() => open({ name: "payment" })}>
            <Plus size={16} />
            {t("Record payment")}
          </button>
        )}
      </div>
      {filtered && from && to && from > to && (
        <p role="alert" className="error">
          {t("The end date must be on or after the start date.")}
        </p>
      )}
      <section className="panel table-panel">
        {page === "Farmers" && (
          <Grid
            head={[
              "Farmer",
              "Village",
              "Mobile",
              "Milk type",
              "Status",
              "Balance",
              "",
            ]}
            rows={farmers
              .slice((currentPage - 1) * 20, currentPage * 20)
              .map((f) => [
                f.id,
                <>
                  <b>{f.name}</b>
                  <small>{farmerCode(f)}</small>
                </>,
                f.village,
                f.mobile,
                t(f.milk_type),
                <Chip value={f.active ? "Active" : "Inactive"} />,
                money(f.balance, lang),
                <button onClick={() => (location.hash = "Farmers?id=" + f.id)}>
                  {t("View")}
                </button>,
              ])}
          />
        )}
        {page === "Payments" && (
          <>
            <header>
              <h2>{t(admin ? "Payment history" : "My payments today")}</h2>
              <b>
                {money(
                  -entries
                    .filter((r) => !r.reversed_by)
                    .reduce((a, r) => a + Number(r.amount), 0),
                  lang,
                )}
              </b>
            </header>
            <Grid
              head={[
                "Date and time",
                "Farmer",
                "Amount",
                "Balance",
                "Notes",
                "Status",
              ]}
              rows={entries
                .slice((currentPage - 1) * 20, currentPage * 20)
                .map((r) => [
                  r.id,
                  displayTime(r.occurred_at),
                  farmerCode(r) + " · " + r.name,
                  money(-r.amount, lang),
                  money(r.balance_after, lang),
                  r.note,
                  t(r.reversed_by ? "Reversed" : "Posted"),
                ])}
            />
          </>
        )}
        {page === "Ledger" && (
          <Grid
            head={["Date", "Farmer", "Entry", "Amount", "Balance", "Notes"]}
            rows={entries
              .slice((currentPage - 1) * 20, currentPage * 20)
              .map((r) => [
                r.id,
                displayDate(r.occurred_at),
                r.name,
                <Chip value={r.kind} />,
                money(r.amount, lang),
                money(r.balance_after, lang),
                r.note,
              ])}
          />
        )}
        {page === "Receipts" && (
          <SmsOutbox
            rows={milks.slice((currentPage - 1) * 20, currentPage * 20)}
            source={source}
            data={data}
            online={online}
            receipt={receipt}
            checkReceipt={checkReceipt}
            action={smsAction}
          />
        )}
        {["Farmers", "Receipts", "Ledger", "Payments"].includes(page) &&
          pages > 1 && (
            <div className="pagination">
              <button
                disabled={currentPage === 1}
                onClick={() => setPageNo(currentPage - 1)}
              >
                {t("Previous")}
              </button>
              {currentPage} / {pages}
              <button
                disabled={currentPage === pages}
                onClick={() => setPageNo(currentPage + 1)}
              >
                {t("Next")}
              </button>
            </div>
          )}
        {page === "Reports" && <Report rows={reportRows} receipt={receipt} />}
        {page === "Staff" && (
          <div className="staff">
            <h2>{t("Register an operator")}</h2>
            <Form
              label="Create operator"
              submit={async (f) => {
                await api("/admin/users", "POST", Object.fromEntries(f));
                await refresh();
                open({ name: "success", message: "Operator account created" });
              }}
            >
              {["Name", "Email"].map((k) => (
                <Field label={k} key={k}>
                  <input
                    name={k.toLowerCase()}
                    data-format={k === "Name" ? "person" : undefined}
                    type={k === "Name" ? "text" : k.toLowerCase()}
                    required
                    maxLength={254}
                  />
                </Field>
              ))}
              <SenderField />
              <PasswordField label="Password" name="password" create />
            </Form>
          </div>
        )}
      </section>
    </>
  );
}
