import { validPrice, validPoint, validPercent } from "../features/rates/matrix.js";

export const mobileError = "Enter exactly 10 digits for the mobile number.";
export const validMobile = (value) => /^[0-9]{10}$/.test(value);

const person = /^(?=.*\p{L})[\p{L}\p{M}\p{Zs}\u200C\u200D.'’\-]+$/u;
const place = /^(?=.*\p{L})[\p{L}\p{M}\p{N}\p{Zs}\u200C\u200D.'’(),/&\-]+$/u;

export function fieldError(input) {
  const { value, type, required, name, validity } = input;
  const password = type === "password" || input.dataset.format === "password";
  if (validity.badInput)
    return type === "number"
      ? "Enter a valid number."
      : "Enter a valid date and time.";
  if (!value.trim()) return required ? "This field is required." : "";
  if (name === "farmerNumber" && !/^[A-Za-z0-9][A-Za-z0-9_-]{0,23}$/.test(value))
    return "Start the farmer ID with a letter or digit. Use up to 24 letters, digits, hyphens or underscores.";
  if (input.dataset.decimal === "price" && !validPrice(value))
    return "Use positive prices with up to two decimals.";
  if (input.dataset.decimal === "point" && !validPoint(value))
    return "Enter a new reading from 0.01 to 99.99.";
  if (input.dataset.decimal === "percent" && !validPercent(value))
    return "Enter a non-zero percentage above −100.";
  if (input.dataset.format === "person" && !person.test(value))
    return "Use letters, spaces, apostrophes, periods or hyphens for names.";
  if (input.dataset.format === "place" && !place.test(value))
    return "Enter a valid place or centre name containing letters.";
  if (input.dataset.format === "sender")
    return /^(?:[0-9]{10}|\+[1-9][0-9]{7,14})$/.test(value)
      ? ""
      : "Enter 10 digits or an international number starting with +.";
  if (type === "tel" && !validMobile(value)) return mobileError;
  if (
    type === "email" &&
    (validity.typeMismatch || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value))
  )
    return "Enter a valid email address.";
  if (password && input.minLength > 0 && value.length < input.minLength)
    return "Use at least 12 characters.";
  if (password && new TextEncoder().encode(value).length > 72)
    return "Password must fit within 72 bytes.";
  if (["note", "reason"].includes(name) && /[\p{Cc}\p{Zl}\p{Zp}]/u.test(value))
    return "Enter a single line of text.";
  if (type === "number") {
    if (!/^-?(?:\d+\.?\d*|\.\d+)$/.test(value)) return "Enter a valid number.";
    if (name === "amount" && Number(value) === 0)
      return "Amount must be non-zero.";
    if (validity.rangeUnderflow || validity.rangeOverflow)
      return input.validationMessage;
    const fraction = value.split(".")[1] ?? "";
    const precision = input.step === "0.001" ? 3 : 2;
    if (fraction.length > precision || validity.stepMismatch)
      return precision === 3
        ? "Use up to three decimal places."
        : "Use up to two decimal places.";
  }
  if (
    (type === "date" || type === "datetime-local") &&
    (value.slice(0, 4) < "1000" || value.indexOf("-") !== 4)
  )
    return "Enter a valid date and time.";
  return input.validationMessage;
}

export function validateField(input, t) {
  input.setCustomValidity("");
  const error = fieldError(input);
  input.setCustomValidity(t(error));
  input.setAttribute("aria-invalid", String(!!error));
  return t(error);
}

// Numeric controls accept a decimal point and only the signs supported by the field.
export function rejectInvalidCharacters(input, text) {
  if (!text || input.tagName !== "INPUT") return false;
  if (input.dataset?.format === "sender") return false;
  if (input.type === "tel") {
    const selected = input.selectionEnd - input.selectionStart;
    return /\D/.test(text) || input.value.length - selected + text.length > 10;
  }
  if (input.type !== "number" && !input.hasAttribute("data-decimal"))
    return false;
  if (input.dataset.decimal === "percent") return /[^\d.+-]/.test(text);
  return Number(input.min) < 0 ? /[^\d.-]/.test(text) : /[^\d.]/.test(text);
}
