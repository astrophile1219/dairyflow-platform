import test from "node:test";
import assert from "node:assert/strict";
import {
  displayDate,
  displayTime,
  farmerCode,
  deliveryStatus,
  receiptStatuses,
} from "../src/shared/format.js";

test("receipt filters distinguish safe failures, pending work and uncertain submissions", () => {
  for (const status of ["Queued", "Sending", "Accepted"])
    assert.equal(deliveryStatus(status), "Pending");
  assert.equal(deliveryStatus("Retrying"), "Failed");
  for (const status of ["Unknown", "Resolved", "Failed", "Sent", "Delivered"]) {
    assert.equal(deliveryStatus(status), status);
    assert.ok(receiptStatuses([{ status }]).includes(status));
  }
});

test("Farmer codes retain the supplied digits across the directory and journal", () => {
  for (const farmer_code of ["1", "01", "001", "125", "Ab-09", "F023"]) {
    assert.equal(farmerCode({ id: 34, farmer_code }), farmer_code);
    assert.equal(farmerCode({ id: 102, farmer_id: 34, farmer_code }), farmer_code);
  }
  assert.equal(farmerCode({ farmer_id: 34 }), "34");
});

test("Indian centre dates retain the original day and time at midnight", () => {
  assert.equal(displayDate("2026-12-19"), "19 December 2026");
  assert.equal(displayTime("2026-12-19T00:05:20"), "19 December 2026 · 00:05");
});
