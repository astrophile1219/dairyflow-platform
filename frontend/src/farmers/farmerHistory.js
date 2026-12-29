import {
  attendance,
  periodDates,
  shifts,
} from "../overview/attendanceRules.js";
import { sum, litres } from "../collections/collectionFilters.js";

export function farmerHistory(farmer, history, today) {
  const { deliveries, ledger, months, pauses, types } = history;
  const days =
    Math.floor(
      (Date.parse(today) - Date.parse(farmer.registered_on)) / 86400000,
    ) + 1;
  const dates = periodDates(today, Math.max(0, days));
  const book = attendance([farmer], deliveries, dates, pauses, types);
  let missed = 0,
    completed = 0,
    eligible = 0;
  const calendar = [];
  for (const date of dates) {
    const entries = shifts.map((shift) =>
      book.requirement(farmer, date, shift),
    );
    if (!entries[0]) continue;
    eligible++;
    for (const item of entries) {
      completed += item.completed.length;
      if (date < today) missed += item.pending.length;
    }
    calendar.push({ date, entries });
  }
  const payments = ledger.filter((r) => r.kind === "Payment" && !r.reversed_by);
  const daily = new Map();
  const series = new Map();
  let balance = 0;
  for (const m of months) {
    balance += Math.round(m.change_amount * 100);
    series.set(m.period, {
      date: m.period,
      litres: 0,
      earnings: 0,
      paid: 0,
      balance: balance / 100,
    });
  }
  for (const row of deliveries) {
    const date = row.occurred_at;
    daily.set(date, (daily.get(date) || 0) + Math.round(row.litres * 1000));
    const month = series.get(date.slice(0, 7));
    month.litres += Math.round(row.litres * 1000);
    month.earnings += Math.round(row.amount * 100);
  }
  for (const row of payments)
    series.get(row.occurred_at.slice(0, 7)).paid -= Math.round(
      row.amount * 100,
    );
  const volume = litres(deliveries);
  const quality = (field) =>
    volume ? (sum(deliveries, field, 100000) / volume).toFixed(2) + "%" : "—";
  return {
    calendar,
    eligible,
    completed,
    missed,
    payments,
    paid: -sum(payments, "amount"),
    earnings: sum(deliveries, "amount"),
    volume,
    entries: sum(deliveries, "deliveries", 1),
    fat: quality("fat_volume"),
    snf: quality("snf_volume"),
    cow: litres(deliveries.filter((r) => r.milk_type === "Cow")),
    buffalo: litres(deliveries.filter((r) => r.milk_type === "Buffalo")),
    daily: [...daily].map(([date, ml]) => ({ date, litres: ml / 1000 })),
    monthly: [...series.values()].reverse().map((m) => ({
      ...m,
      litres: m.litres / 1000,
      earnings: m.earnings / 100,
      paid: m.paid / 100,
    })),
  };
}
