import test from "node:test";
import assert from "node:assert/strict";
import {
  adjustGrid,
  gridFromRows,
  gridText,
  readChart,
  MAX_TEXT,
} from "../src/features/rates/matrix.js";

test("CSV rows and Excel paste agree on prices, preserving gaps", () => {
  const expected = [
    { fat: 3.5, snf: 8.5, price: 38 },
    { fat: 4, snf: 8.6, price: 42.17 },
  ];
  for (const csv of [
    '"fat","snf","price"\r\n"3.5","8.5","38"\r\n4,8.6,42.17',
    "FAT / SNF\t8.5%\t8.6%\r\n3.5%\t38\t\r\n4%\t\t42.17\r\n",
    ",8.5,8.6\n3.5,38,\n4,,42.17",
    "FAT / SNF\t8.5%\t8.6%\n3.5%\t₹38.00\t\n4%\t\t₹42.17",
  ])
    assert.deepEqual(readChart(csv), expected);
  assert.deepEqual(readChart(gridText(gridFromRows(expected))), expected);
  assert.equal(gridFromRows([], "Cow").prices.size, 0);
});
test("duplicate coordinates, partial rows, formulas and out-of-range data are rejected", () => {
  for (const value of [
    "fat,8.5,8.50\n3.5,38,45",
    "fat,8.5\n3.5,38\n3.50,39",
    "fat,8.5,8.6\n3.5,38",
    "3.5,8.5,=38+1",
    "3.5,8.5,38.456",
    "3.5,8.5,0",
    "100,8.5,38",
    "3.5,8.5,38\n".repeat(5001),
    " ".repeat(MAX_TEXT + 1),
  ])
    assert.throws(() => readChart(value));
  const grid = gridFromRows([], "Cow");
  grid.prices.set("4,8.5", "5,6");
  assert.throws(() => gridText(grid));
});
test("percentage adjustments round to paise independently and leave the original intact", () => {
  const grid = gridFromRows(readChart("3,8,1.50\n4,8.5,38"));
  assert.equal(adjustGrid(grid, "1").prices.get("3,8"), "1.52");
  assert.equal(adjustGrid(grid, "-1").prices.get("3,8"), "1.49");
  assert.equal(adjustGrid(grid, "+2.0").prices.get("4,8.5"), "38.76");
  assert.equal(grid.prices.get("4,8.5"), "38.00");
  assert.throws(() => adjustGrid(grid, "-100"));
  assert.throws(() => adjustGrid(grid, "-99.99"));
  assert.throws(() => adjustGrid(grid, "1.333"));
  assert.throws(() =>
    adjustGrid(gridFromRows(readChart("3,8,999999.99")), "1"),
  );
});
