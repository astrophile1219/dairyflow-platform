import { dayKey } from "../../shared/format.js";
export const periods = [
  "Today",
  "Yesterday",
  "This week",
  "This month",
  "Custom date range",
  "All entries",
];
export function range(period, today = dayKey()) {
  const date = new Date(today + "T00:00:00Z");
  const back = (n) => new Date(+date - n * 86400000).toISOString().slice(0, 10);
  switch (period) {
    case "Today":
      return [today, today];
    case "Yesterday":
      return [back(1), back(1)];
    case "This week":
      return [back((date.getUTCDay() + 6) % 7), today];
    case "This month":
      return [today.slice(0, 8) + "01", today];
    default:
      return ["", ""];
  }
}
export const sum = (rows, key, scale = 100) =>
  rows.reduce((v, r) => v + Math.round(Number(r[key]) * scale), 0) / scale;
export const litres = (rows) => sum(rows, "litres", 1000);
export const pageSize = 20;
