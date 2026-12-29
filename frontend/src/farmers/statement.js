import { displayDate, localTime, receiptCode } from "../shared/format.js";

const date = ["Date and time (IST)", 31, "date"];
const status = ["Status", 16];
const notes = ["Notes", 38];
const amount = ["Amount (INR)", 19, "money"];

export function checkStatement({ farmer, entries }, id, from, to) {
  if (
    farmer.id !== id ||
    entries.some(
      (e) =>
        e.farmer_id !== id ||
        (from && e.occurred_at.slice(0, 10) < from) ||
        (to && e.occurred_at.slice(0, 10) > to),
    )
  ) {
    throw Error("Unexpected statement scope");
  }
  return new Set(
    entries.filter((e) => e.reverses_id).map((e) => e.reverses_id),
  );
}

export function buildStatement(result, id, from, to) {
  const { farmer, totals, entries } = result;
  const reversed = checkStatement(result, id, from, to);
  const period =
    from && to
      ? displayDate(from) + " to " + displayDate(to)
      : from
        ? "From " + displayDate(from)
        : to
          ? "Through " + displayDate(to)
          : "All history";
  const collections = [],
    payments = [],
    adjustments = [];
  for (const e of entries) {
    const state = reversed.has(e.id) ? "Reversed" : "Posted";
    if (e.kind === "Collection") {
      collections.push([
        e.occurred_at,
        receiptCode(e.id),
        e.shift_name,
        e.milk_type,
        e.litres,
        e.fat,
        e.snf,
        e.price,
        e.amount,
        state,
        e.note,
      ]);
    } else if (e.kind === "Payment") {
      payments.push([e.occurred_at, String(e.id), -e.amount, state, e.note]);
    } else {
      adjustments.push([
        e.occurred_at,
        String(e.id),
        e.kind,
        e.reverses_id ? String(e.reverses_id) : "",
        e.amount,
        state,
        e.note,
      ]);
    }
  }
  return {
    filename: [
      "DairyFlow",
      farmer.farmer_code,
      from || "start",
      to || "latest",
    ].join("-"),
    code: farmer.farmer_code,
    period,
    generated: localTime(new Date(), true),
    profile: [
      ["Farmer ID", farmer.farmer_code],
      ["Full name", farmer.name],
      ["Mobile", farmer.mobile],
      ["Village", farmer.village],
      ...(farmer.address ? [["Address", farmer.address]] : []),
      [
        "Milk type",
        farmer.milk_type === "Both" ? "Cow and Buffalo" : farmer.milk_type,
      ],
      ["Registered", displayDate(farmer.registered_on)],
      ["Account", farmer.active ? "Active" : "Inactive"],
      [
        "Preferred language",
        { "kn-IN": "Kannada", "mr-IN": "Marathi", "en-IN": "English" }[
          farmer.language
        ] || farmer.language,
      ],
      ["Receipt consent", farmer.receipt_consent ? "Yes" : "No"],
    ],
    summary: [
      ["Total collections", totals.collections, "count"],
      ["Milk supplied (L)", totals.litres, "litres"],
      ["Opening balance", totals.opening, "money"],
      ["Milk earnings", totals.earnings, "money"],
      ["Total payments", totals.payments, "money"],
      ["Net adjustments", totals.adjustments, "money"],
      ["Outstanding balance", totals.closing, "money"],
    ],
    explanation:
      "Totals exclude reversed collections and payments. Net adjustments include opening entries and corrections to earlier periods. Outstanding balance is calculated at the end of the selected period.",
    tables: [
      {
        name: "Collections",
        columns: [
          date,
          ["Receipt", 16],
          ["Shift", 13],
          ["Milk", 13],
          ["Litres", 12, "litres"],
          ["FAT %", 11, "percent"],
          ["SNF %", 11, "percent"],
          ["Rate / L", 15, "money"],
          amount,
          status,
          notes,
        ],
        rows: collections,
      },
      {
        name: "Payments",
        columns: [date, ["Entry ID", 14], amount, status, notes],
        rows: payments,
      },
      {
        name: "Adjustments",
        columns: [
          date,
          ["Entry ID", 14],
          ["Type", 18],
          ["Reverses ID", 16],
          amount,
          status,
          notes,
        ],
        rows: adjustments,
      },
    ],
  };
}
