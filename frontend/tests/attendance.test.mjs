import { test } from "node:test";
import assert from "node:assert/strict";
import {
  attendance,
  periodDates,
  periodCollections,
} from "../src/features/overview/attendanceRules.js";
import { localTime } from "../src/shared/format.js";

test("Indian midnight, leap day and calendar periods", () => {
  assert.equal(localTime(new Date("2024-02-29T18:30:00Z")), "2024-03-01T00:00");
  assert.deepEqual(periodDates("2024-03-01", 2), ["2024-03-01", "2024-02-29"]);
  assert.equal(periodDates("2027-01-01", 30).at(-1), "2026-12-03");
});
test("eligible farmer-days, multiple deliveries, reversals, inactivity and pending roster", () => {
  const farmers = [
    { id: 1, milk_type: "Cow", active: true, registered_on: "2026-01-01" },
    { id: 2, milk_type: "Cow", active: true, registered_on: "2026-01-07" },
    { id: 3, active: false, registered_on: "2026-01-01" },
  ];
  const dates = periodDates("2026-01-07", 7);
  const milk = {
    kind: "Collection",
    milk_type: "Cow",
    farmer_id: 1,
    occurred_at: "2026-01-07T06:00",
    shift_name: "Morning",
  };
  const rows = periodCollections(
    [
      milk,
      milk,
      { ...milk, farmer_id: 2, reversed_by: 10 },
      { ...milk, occurred_at: "2026-01-02T07:00" },
      { ...milk, kind: "Payment" },
      { ...milk, occurred_at: "2025-12-31T23:59" },
    ],
    dates,
  );
  assert.equal(rows.length, 3);
  const book = attendance(farmers, rows, dates, [
    { farmer_id: 1, start_day: "2026-01-03", end_day: "2026-01-05" },
  ]);
  assert.deepEqual(book.counts, {
    Morning: { Collected: 2, Pending: 4 },
    Evening: { Collected: 0, Pending: 6 },
  });
  assert.deepEqual(
    book.list("Morning", "Pending").map((r) => [r.farmer.id, r.date]),
    [
      [2, "2026-01-07"],
      [1, "2026-01-06"],
      [1, "2026-01-05"],
      [1, "2026-01-01"],
    ],
  );
  assert.deepEqual(attendance([], [], dates).counts.Evening, {
    Collected: 0,
    Pending: 0,
  });
});
test("dual supply tracks unique requirements across type changes, pauses and reversals", () => {
  const farmer = {
    id: 1,
    milk_type: "Both",
    registered_on: "2026-12-15",
    active: true,
  };
  const dates = periodDates("2026-12-19", 6);
  const cow = {
    farmer_id: 1,
    shift_name: "Morning",
    occurred_at: dates[0],
    milk_type: "Cow",
  };
  const buffalo = { ...cow, milk_type: "Buffalo" };
  for (const [rows, done, status] of [
    [[], 0, "Pending"],
    [[cow, cow], 1, "Partially completed"],
    [[buffalo], 1, "Partially completed"],
    [[cow, buffalo], 2, "Completed"],
    [[cow, { ...buffalo, reversed_by: 9 }], 1, "Partially completed"],
  ]) {
    const book = attendance(
      [farmer],
      rows,
      dates,
      [{ farmer_id: 1, start_day: dates[2], end_day: dates[1] }],
      [{ farmer_id: 1, until_day: dates[3], milk_type: "Cow" }],
    );
    assert.equal(book.registered, 1);
    assert.equal(book.requirement(farmer, dates[0], "Morning").status, status);
    assert.deepEqual(book.counts.Morning, {
      Collected: done,
      Pending: 7 - done,
    });
    assert.deepEqual(book.counts.Evening, { Collected: 0, Pending: 7 });
  }
});
