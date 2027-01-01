import test from "node:test";
import assert from "node:assert/strict";
import { buildStatement } from "../src/features/farmers/statement.js";

const farmer = {
  id: 7,
  farmer_code: "07",
  name: "Test Farmer",
  mobile: "0123456789",
};
const delivery = {
  id: 101,
  kind: "Collection",
  farmer_id: 7,
  occurred_at: "2026-10-01T23:59:59",
  price: 40.25,
  litres: 2,
  amount: 80.5,
};
const result = { farmer, totals: {}, entries: [delivery] };
const day = "2026-10-01";

test("rejects a different farmer, a mixed journal or an out-of-period row", () => {
  assert.throws(() => buildStatement(result, 8, "", ""), /scope/);
  const mixed = [...result.entries, { ...delivery, farmer_id: 8 }];
  assert.throws(
    () => buildStatement({ ...result, entries: mixed }, 7, "", ""),
    /scope/,
  );
  assert.throws(() => buildStatement(result, 7, "2026-10-02", ""), /scope/);
  assert.throws(() => buildStatement(result, 7, "", "2026-09-30"), /scope/);
});

test("keeps the recorded price, reversal links and positive payout display", () => {
  const entries = [
    delivery,
    { ...delivery, id: 102, kind: "Payment", amount: -10.25 },
    { ...delivery, id: 103, kind: "Reversal", reverses_id: 101, amount: -80.5 },
  ];
  const report = buildStatement({ ...result, entries }, 7, day, day);
  const [milk, paid, changes] = report.tables;
  assert.equal(milk.rows[0][7], 40.25);
  assert.equal(milk.rows[0][9], "Reversed");
  assert.equal(paid.rows[0][2], 10.25);
  assert.equal(changes.rows[0][3], "101");
  assert.equal(changes.rows[0][4], -80.5);
});
