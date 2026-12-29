import assert from "node:assert/strict";
import test from "node:test";
import {
  rejectInvalidCharacters,
  validMobile,
} from "../src/shared/validation.js";

test("national mobile input rejects formatting, extra digits and mixed pastes", () => {
  for (const s of [
    "",
    "123456789",
    "12345678901",
    "123456789a",
    "1234-56789",
    "0123456789 ",
    "+910123456789",
    "०१२३४५६७८९",
  ])
    assert.equal(validMobile(s), false);
  const input = {
    tagName: "INPUT",
    type: "tel",
    value: "0123456789",
    selectionStart: 1,
    selectionEnd: 1,
  };
  assert.ok(validMobile(input.value));
  assert.ok(rejectInvalidCharacters(input, "4"));
  input.selectionEnd = 3;
  assert.equal(rejectInvalidCharacters(input, "22"), false);
  assert.ok(rejectInvalidCharacters(input, "1+"));
});
