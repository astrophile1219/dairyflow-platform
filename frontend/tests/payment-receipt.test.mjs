import test from "node:test";
import assert from "node:assert/strict";
import {
  paymentReceipt,
  pageRows,
  receiptPages,
} from "../src/features/finance/paymentReceipt.js";
import { layout } from "../src/features/finance/receiptLayout.js";

const farmer = { id: 1, farmer_code: "001", name: "Test" };
const row = {
  farmer_id: 1,
  occurred_at: "2026-07-11T06:10:00",
  kind: "Collection",
  litres: 1,
  fat: 4,
  snf: 8,
  price: 40,
  amount: 40,
  shift_name: "Morning",
};
const entries = [
  { ...row, id: 1 },
  { ...row, id: 2, litres: 3, fat: 6, snf: 9, price: 60, amount: 180 },
  { ...row, id: 3, shift_name: "Evening", litres: 0.125, amount: 5 },
  { ...row, id: 4 },
  { ...row, id: 5, kind: "Reversal", reverses_id: 4, amount: -40 },
  { ...row, id: 6, kind: "Payment", amount: -100 },
  { ...row, id: 7, kind: "Adjustment", amount: -1.01 },
  { ...row, id: 8, kind: "Reversal", reverses_id: 100, amount: 20 },
  { ...row, id: 9, kind: "Payment", amount: -25 },
  { ...row, id: 10, kind: "Reversal", amount: 25, reverses_id: 9 },
];
const totals = {
  opening: 80,
  litres: 4.125,
  earnings: 225,
  payments: 100,
  adjustments: 18.99,
  closing: 223.99,
};
const build = (extra = {}) =>
  paymentReceipt(
    { farmer, entries, totals, ...extra },
    1,
    "2026-07-11",
    "2026-07-12",
  );

test("combines shifts, uses volume weighted values and reconciles cash to the ledger", () => {
  const receipt = build();
  assert.equal(receipt.credits, 2000);
  assert.equal(receipt.deductions, 101);
  assert.equal(receipt.paid, 10000);
  assert.equal(receipt.closing, 22399);
  const [page] = receiptPages([receipt]);
  const [first, second] = pageRows(page);
  assert.equal(first.Morning.ml, 4000);
  assert.equal(first.Evening.ml, 125);
  assert.equal(second.Morning, undefined);
  const text = layout(page, "Centre", "en-IN").ops.map((op) => op.value);
  for (const value of [
    "5.50",
    "8.75",
    "55.00",
    "4.125",
    "225.00",
    "₹ 223.99",
    "001",
  ])
    assert.ok(text.includes(value), value);
});

test("rejects mixed profiles, out-of-period journal rows and inconsistent totals", () => {
  assert.throws(() => build({ farmer: { ...farmer, id: 2 } }));
  assert.throws(() => build({ entries: [{ ...row, farmer_id: 2 }] }));
  assert.throws(() =>
    build({ entries: [{ ...row, occurred_at: "2026-07-13" }] }),
  );
  assert.throws(() => build({ totals: { ...totals, closing: 0 } }));
});
test("inclusive periods start fresh pages per farmer with one summary and no negative cash", () => {
  const receipt = build();
  const pages = receiptPages([
    { ...receipt, to: "2026-08-10" },
    { ...receipt, closing: -2500 },
  ]);
  assert.equal(pages.length, 3);
  assert.equal(pageRows(pages[1]).at(-1).date, "2026-08-10");
  assert.equal(pages[2].index, 0);
  const text = pages.map((p) =>
    layout(p, "Centre", "en-IN").ops.map((op) => op.value),
  );
  assert.ok(!text[0].includes("Net payable"));
  assert.ok(text[1].includes("Net payable"));
  assert.ok(text[2].includes("₹ 0.00"));
  assert.ok(text[2].includes("Advance carried forward"));
});
