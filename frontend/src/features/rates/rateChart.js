// Use hundredths of a percentage point and paise. One step covers ten hundredths.
const hundredths = (value) => Math.round(Number(value) * 100);
export function quoteRate(rows, fat, snf) {
  if (![fat, snf].every((value) => /^(?:\d+|\d*\.\d{1,2})$/.test(value)))
    return null;
  if (!(fat > 0 && fat < 100 && snf > 0 && snf < 100)) return null;
  const base = rows[0];
  if (base?.fat_step == null)
    return rows.find((r) => +r.fat === +fat && +r.snf === +snf);
  const tenthsOfPaise =
    hundredths(base.price) * 10 +
    (hundredths(fat) - hundredths(base.fat)) * hundredths(base.fat_step) +
    (hundredths(snf) - hundredths(base.snf)) * hundredths(base.snf_step);
  const paise = Math.round(tenthsOfPaise / 10);
  return paise > 0 && paise <= 99999999
    ? { id: base.id, price: paise / 100 }
    : null;
}

export function estimateAmount(price, litres) {
  if (!/^(?:\d+|\d*\.\d{1,3})$/.test(litres)) return 0;
  if (!(litres > 0 && litres < 1000000)) return 0;
  const product =
    BigInt(hundredths(price)) * BigInt(Math.round(Number(litres) * 1000));
  return Number((product + 500n) / 1000n) / 100;
}

export function parseRateRows(csv) {
  const rows = csv
    .trim()
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (/^"?fat"?\s*,\s*"?snf"?\s*,\s*"?price"?$/i.test(rows[0])) rows.shift();
  if (!rows.length || rows.length > 5000)
    throw Error("Enter between 1 and 5000 rate rows.");
  const pairs = new Set();
  return rows.map((line) => {
    const cells = line.split(",").map((cell) =>
      cell
        .trim()
        .replace(/^"(.*)"$/, "$1")
        .trim(),
    );
    if (
      cells.length !== 3 ||
      !cells.every((cell) => /^\d+(\.\d{1,2})?$/.test(cell))
    ) {
      throw Error(
        "Use three numbers per row with up to two decimal places: fat, SNF, price.",
      );
    }
    const [fat, snf, price] = cells.map(Number);
    if (
      fat <= 0 ||
      fat >= 100 ||
      snf <= 0 ||
      snf >= 100 ||
      price <= 0 ||
      price >= 1000000
    ) {
      throw Error(
        "Fat and SNF must be between 0.01 and 99.99, and price between 0.01 and 999999.99.",
      );
    }
    const key = fat + "," + snf;
    if (pairs.has(key))
      throw Error("Each fat and SNF pair must appear only once.");
    pairs.add(key);
    return { fat, snf, price };
  });
}
