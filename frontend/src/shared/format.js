export function deliveryStatus(status) {
  if (["Sending", "Queued", "Accepted"].includes(status)) return "Pending";
  if (status === "Retrying") return "Failed";
  return status;
}

export function receiptStatuses(rows) {
  return [
    "Pending", "Failed", "Sent", "Delivered", "Suppressed",
    ...["Unknown", "Resolved", "Simulated"].filter((status) =>
      rows.some((row) => row.status === status),
    ),
  ];
}

export const farmerCode = (farmer) =>
  farmer?.farmer_code ??
  String(farmer?.farmer_id ?? farmer?.id ?? farmer);

const longDate = new Intl.DateTimeFormat("en-IN", {
  day: "2-digit",
  month: "long",
  year: "numeric",
  timeZone: "Asia/Kolkata",
});
export function displayDate(value) {
  if (!value) return "—";
  const day = String(value).slice(0, 10);
  const date = new Date(day + "T12:00:00+05:30");
  return Number.isNaN(+date) ? "—" : longDate.format(date);
}
export const displayTime = (value) =>
  value ? displayDate(value) + " · " + value.slice(11, 16) : "—";
export const receiptCode = (id) => "DF-" + String(id).padStart(5, "0");
export const number = (value, lang = "en-IN") =>
  Number(value).toLocaleString(lang, { maximumFractionDigits: 3 });
export const money = (value, lang = "en-IN") =>
  new Intl.NumberFormat(lang, {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number(value));
export function localTime(date = new Date(), includeSeconds = false) {
  const pieces = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      ...(includeSeconds && { second: "2-digit" }),
      hourCycle: "h23",
    })
      .formatToParts(date)
      .map((p) => [p.type, p.value]),
  );
  return (
    pieces.year +
    "-" +
    pieces.month +
    "-" +
    pieces.day +
    "T" +
    pieces.hour +
    ":" +
    pieces.minute +
    (includeSeconds ? ":" + pieces.second : "")
  );
}
export const dayKey = (offset = 0) =>
  localTime(new Date(Date.now() + offset * 86400000)).slice(0, 10);
export function currentRates(rates, type, at) {
  const effectiveAt = at.length === 16 ? at + ":00" : at;
  const rows = rates.filter(
    (r) => r.milk_type === type && r.effective_at.slice(0, 19) <= effectiveAt,
  );
  return rows.filter((r) => r.id === rows[0]?.id);
}
export function csv(name, rows) {
  const escape = (value) => {
    let text = String(value ?? "");
    if (
      /^(?:[\t\r\n]|[\s\u0000-\u001f]*[=+@-])/.test(text) &&
      !/^-?\d+(\.\d+)?$/.test(text)
    )
      text = "'" + text;
    return '"' + text.replaceAll('"', '""') + '"';
  };
  const blob = new Blob(
    ["\uFEFF" + rows.map((r) => r.map(escape).join(",")).join("\r\n")],
    { type: "text/csv;charset=utf-8" },
  );
  const url = URL.createObjectURL(blob);
  const link = Object.assign(document.createElement("a"), {
    href: url,
    download: name,
  });
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 500);
}
