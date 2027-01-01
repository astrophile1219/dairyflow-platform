import { checkStatement } from "../farmers/statement.js";

const dayMs = 86400000;
const scaled = (n, scale = 100) => {
  const result = Math.round(n * scale);
  if (!Number.isSafeInteger(result)) throw Error("Invalid receipt quantity");
  return result;
};

function emptyShift() {
  return { ml: 0, amount: 0, fat: 0, snf: 0, price: 0 };
}

// Store cash in paise and volume in ml. Never reprice a rounded collection.
function add(shift, e) {
  const ml = scaled(e.litres, 1000);
  shift.ml += ml;
  shift.amount += scaled(e.amount);
  for (const key of ["fat", "snf", "price"]) shift[key] += scaled(e[key]) * ml;
}

export function paymentReceipt(statement, id, from, to) {
  const reversed = checkStatement(statement, id, from, to);
  const { entries, farmer, totals } = statement;
  const ids = new Set(entries.map((e) => e.id));
  const shifts = { Morning: emptyShift(), Evening: emptyShift() };
  const days = new Map();
  let credits = 0,
    deductions = 0;
  for (const e of entries) {
    // Cancel pairs in this period. A correction to an older transaction
    // still affects the current balance, just as in the farmer statement.
    if (reversed.has(e.id) || (e.reverses_id && ids.has(e.reverses_id)))
      continue;
    if (e.kind === "Collection") {
      const date = e.occurred_at.slice(0, 10);
      if (!days.has(date))
        days.set(date, { Morning: emptyShift(), Evening: emptyShift() });
      add(days.get(date)[e.shift_name], e);
      add(shifts[e.shift_name], e);
    } else if (e.kind !== "Payment") {
      if (e.amount < 0) deductions -= scaled(e.amount);
      else credits += scaled(e.amount);
    }
  }
  const opening = scaled(totals.opening),
    paid = scaled(totals.payments);
  const gross = shifts.Morning.amount + shifts.Evening.amount;
  const ml = shifts.Morning.ml + shifts.Evening.ml;
  const closing = opening + gross + credits - deductions - paid;
  if (
    gross !== scaled(totals.earnings) ||
    ml !== scaled(totals.litres, 1000) ||
    credits - deductions !== scaled(totals.adjustments) ||
    closing !== scaled(totals.closing)
  )
    throw Error("Receipt does not reconcile with the statement");
  return {
    farmer,
    from,
    to,
    days,
    shifts,
    opening,
    gross,
    ml,
    credits,
    deductions,
    paid,
    closing,
  };
}

export function receiptPages(receipts) {
  return receipts.flatMap((receipt) => {
    const start = Date.parse(receipt.from);
    const count = (Date.parse(receipt.to) - start) / dayMs + 1;
    if (!Number.isInteger(count) || count < 1)
      throw Error("Invalid date range");
    const pages = Math.ceil(count / 18);
    // Distribute dates evenly to avoid a last page with a single line.
    return Array.from({ length: pages }, (_, index) => ({
      receipt,
      index,
      pages,
      start,
      first: Math.floor((index * count) / pages),
      end: Math.floor(((index + 1) * count) / pages),
    }));
  });
}

export function pageRows({ receipt, first, end, start }) {
  return Array.from({ length: end - first }, (_, i) => {
    const date = new Date(start + (first + i) * dayMs)
      .toISOString()
      .slice(0, 10);
    return { date, ...receipt.days.get(date) };
  });
}

// Use the same role-authorized, full-history snapshot as the farmer statement.
// Preserve directory order and never return a partial batch on failure.
export async function loadReceipts(
  farmers,
  from,
  to,
  request,
  signal,
  progress,
) {
  const result = new Array(farmers.length);
  let next = 0,
    done = 0;
  async function worker() {
    while (next < farmers.length) {
      signal.throwIfAborted();
      const index = next++,
        id = farmers[index].id;
      const snapshot = await request(
        "/dairy/farmers/" +
          id +
          "/statement?" +
          new URLSearchParams({ from, to }),
      );
      signal.throwIfAborted();
      result[index] = paymentReceipt(snapshot, id, from, to);
      progress(++done);
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(4, farmers.length) }, worker),
  );
  return result;
}
