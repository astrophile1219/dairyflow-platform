import test from "node:test";
import assert from "node:assert/strict";
import { range } from "../src/features/collections/collectionFilters.js";
import { farmerHistory } from "../src/features/farmers/farmerHistory.js";
test("week starts on Monday in the centre calendar and crosses years", () => {
  assert.deepEqual(range("This week", "2027-01-03"), [
    "2026-12-28",
    "2027-01-03",
  ]);
  assert.deepEqual(range("Yesterday", "2024-03-01"), [
    "2024-02-29",
    "2024-02-29",
  ]);
  assert.deepEqual(range("This month", "2026-12-20"), [
    "2026-12-01",
    "2026-12-20",
  ]);
});
test("misses exclude today and pauses, money excludes reversals and respects ledger totals", () => {
  const result = farmerHistory(
    { id: 1, registered_on: "2026-12-17", milk_type: "Both", active: true },
    {
      deliveries: [
        {
          farmer_id: 1,
          occurred_at: "2026-12-17",
          milk_type: "Cow",
          shift_name: "Morning",
          litres: 3,
          fat_volume: 12,
          snf_volume: 25.5,
          deliveries: 2,
          amount: 115.25,
        },
      ],
      pauses: [
        { farmer_id: 1, start_day: "2026-12-18", end_day: "2026-12-19" },
      ],
      types: [],
      ledger: [
        { kind: "Payment", amount: -20, occurred_at: "2026-12-17" },
        { kind: "Payment", amount: -5, reversed_by: 3 },
      ],
      months: [{ period: "2026-12", change_amount: 95.25 }],
    },
    "2026-12-19",
  );
  assert.deepEqual(
    [
      result.completed,
      result.missed,
      result.eligible,
      result.entries,
      result.paid,
      result.fat,
      result.monthly[0].balance,
    ],
    [1, 3, 2, 2, 20, "4.00%", 95.25],
  );
});
