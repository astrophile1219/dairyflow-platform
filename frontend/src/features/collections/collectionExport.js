import writeExcelFile from "write-excel-file/browser";
import { dayKey, farmerCode, receiptCode } from "../../shared/format.js";

const columns = [
  ["Date", 25],
  ["Time (IST)", 13],
  ["Farmer code", 15],
  ["Farmer name", 32],
  ["Shift", 14],
  ["Milk type", 14],
  ["Litres", 14],
  ["Fat", 11],
  ["SNF", 11],
  ["Rate / L", 17],
  ["Amount", 23],
  ["Receipt", 16],
  ["Status", 14],
  ["Chart version", 17],
  ["Notes", 42],
];
const currency = '"₹"#,##0.00';
const numeric = (value, format) => ({
  type: Number,
  value: Number(value),
  format,
});

function collectionRow(row) {
  // Centre timestamps are local wall times. Keep the date and time independent of the browser zone.
  const [date, time] = row.occurred_at.split("T");
  const [hours, minutes, seconds = 0] = time.split(":").map(Number);
  return [
    {
      type: Date,
      value: new Date(date + "T00:00:00Z"),
      format: "dd mmmm yyyy",
    },
    numeric((hours * 3600 + minutes * 60 + seconds) / 86400, "hh:mm:ss"),
    farmerCode(row),
    { type: String, value: row.name, wrap: true },
    row.shift_name,
    row.milk_type,
    numeric(row.litres, "#,##0.000"),
    numeric(row.fat / 100, "0.00%"),
    numeric(row.snf / 100, "0.00%"),
    numeric(row.price, currency),
    numeric(row.amount, currency),
    receiptCode(row.id),
    row.reversed_by ? "Reversed" : "Posted",
    String(row.chart_id),
    { type: String, value: row.note || "", wrap: true },
  ];
}

export async function exportCollections(rows) {
  const header = columns.map(([value]) => ({
    value,
    fontWeight: "bold",
    backgroundColor: "#186344",
    textColor: "#FFFFFF",
    align: "center",
  }));
  await writeExcelFile(
    [header, ...rows.map(collectionRow)],
    {
      sheet: "Collections",
      columns: columns.map(([, width]) => ({ width })),
      stickyRowsCount: 1,
      stickyColumnsCount: 4,
      orientation: "landscape",
      showGridLines: false,
    },
    { fontFamily: "Helvetica Neue", fontSize: 10 },
  ).toFile("DairyFlow-collections-" + dayKey() + ".xlsx");
}
