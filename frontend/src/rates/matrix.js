import { parseRateRows } from "./rateChart.js";

export const cowFat = [3, 3.2, 3.4, 3.5, 3.6, 3.7, 3.8, 3.9, 4, 4.2, 4.5, 5];
export const cowSnf = [8, 8.2, 8.4, 8.5, 8.6, 8.8, 9];
export const MAX_TEXT = 100000;
export const MAX_GRID = 10000;
export const pair = (fat, snf) => fat + "," + snf;
export const rowsText = (rows) =>
  rows.map(({ fat, snf, price }) => [fat, snf, price].join(",")).join("\n");
const numberOrder = (a, b) => a - b;
export const axis = (values) => [...new Set(values)].sort(numberOrder);
export const validPoint = (value) =>
  /^\d{1,2}(\.\d{1,2})?$/.test(value) && +value > 0;
export const validPrice = (value) =>
  /^\d{1,6}(\.\d{1,2})?$/.test(value) && +value > 0;

export function readChart(text) {
  if (text.length > MAX_TEXT) throw Error("Chart exceeds 100,000 characters.");
  const lines = text.split(/\r?\n/).filter((line) => line.trim());
  const cells = (line) =>
    line.split(/[,\t]/).map((value) =>
      value
        .trim()
        .replace(/^"(.*)"$/, "$1")
        .trim(),
    );
  const [corner, ...columns] = cells(lines[0] ?? "");
  if (
    !/^(?:fat\s*[\\/×x]\s*snf|fat|)$/i.test(corner) ||
    /^snf$/i.test(columns[0])
  ) {
    return parseRateRows(text.replaceAll("\t", ","));
  }
  const snfs = columns.map((label) => label.replace(/%$/, ""));
  if (
    !snfs.length ||
    !snfs.every(validPoint) ||
    new Set(snfs.map(Number)).size !== snfs.length
  )
    throw Error("Use unique numeric SNF column headings.");
  const fats = new Set(),
    flat = [];
  for (const line of lines.slice(1)) {
    const [header, ...prices] = cells(line);
    const fat = header.replace(/%$/, "");
    if (!validPoint(fat) || fats.has(+fat) || prices.length !== snfs.length)
      throw Error("Check the FAT headings and number of columns.");
    fats.add(+fat);
    prices.forEach((price, index) => {
      if (price)
        flat.push([fat, snfs[index], price.replace(/^₹\s*/, "")].join(","));
    });
  }
  return parseRateRows(flat.join("\n"));
}

export function gridFromRows(rows, type) {
  const blank = rows.length === 0;
  return {
    fats: blank
      ? type === "Cow"
        ? cowFat
        : [5.5, 6, 6.5, 7, 7.5, 8]
      : axis(rows.map((r) => +r.fat)),
    snfs: blank
      ? type === "Cow"
        ? cowSnf
        : [8.5, 9, 9.2, 9.5, 10]
      : axis(rows.map((r) => +r.snf)),
    prices: new Map(
      rows.map((r) => [pair(r.fat, r.snf), Number(r.price).toFixed(2)]),
    ),
  };
}

export function gridText(grid) {
  return [...grid.prices]
    .filter(([, value]) => value !== "")
    .map(([key, value]) => {
      if (!validPrice(value))
        throw Error("Use positive prices with up to two decimals.");
      return key + "," + value;
    })
    .join("\n");
}

export const validPercent = (percent) =>
  /^[+-]?\d{1,5}(\.\d{1,2})?$/.test(percent) &&
  +percent > -100 &&
  +percent !== 0;

export function adjustGrid(grid, percent) {
  if (!validPercent(percent))
    throw Error("Enter a non-zero percentage above −100.");
  // Basis points and paise keep every intermediate value exact.
  const factor = BigInt(10000 + Math.round(Number(percent) * 100));
  const prices = new Map();
  for (const r of readChart(gridText(grid))) {
    const cents = (BigInt(Math.round(r.price * 100)) * factor + 5000n) / 10000n;
    if (cents < 1n || cents > 99999999n)
      throw Error("Adjustment would put a price outside the allowed range.");
    prices.set(pair(r.fat, r.snf), (Number(cents) / 100).toFixed(2));
  }
  return { ...grid, prices };
}

export async function exportMatrix(rows, name) {
  const { default: writeExcelFile } = await import("write-excel-file/browser");
  const { fats, snfs, prices } = gridFromRows(rows);
  const header = (value) => ({
    value,
    fontWeight: "bold",
    backgroundColor: "#186344",
    textColor: "#FFFFFF",
  });
  // Very sparse data can contain thousands of unique coordinates.
  const data =
    fats.length * snfs.length > MAX_GRID
      ? [
          ["Fat", "SNF", "Price"].map(header),
          ...rows.map((r) => [r.fat, r.snf, r.price]),
        ]
      : [
          [header("FAT / SNF"), ...snfs.map((s) => header(s + "%"))],
          ...fats.map((f) => [
            header(f + "%"),
            ...snfs.map((s) => {
              const price = prices.get(pair(f, s));
              return price
                ? { type: Number, value: Number(price), format: '"₹"0.00' }
                : null;
            }),
          ]),
        ];
  await writeExcelFile(data, {
    sheet: "Rates",
    columns: data[0].map(() => ({ width: 14 })),
    stickyRowsCount: 1,
    stickyColumnsCount: 1,
  }).toFile(name + ".xlsx");
}
