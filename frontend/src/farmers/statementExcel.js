import writeExcelFile from "write-excel-file/browser";

const bold = {
  fontWeight: "bold",
  backgroundColor: "#E4F4EC",
  textColor: "#104934",
};
const header = (value) => ({
  value,
  fontWeight: "bold",
  backgroundColor: "#14624C",
  textColor: "#FFFFFF",
  align: "left",
});
const formats = {
  money: '"₹"#,##0.00;[Red]-"₹"#,##0.00',
  litres: "#,##0.000",
  percent: "0.00%",
  count: "#,##0",
};
function cell(value, type) {
  if (type === "date")
    return {
      type: Date,
      value: new Date(value + "Z"),
      format: "dd mmmm yyyy hh:mm:ss",
    };
  if (formats[type])
    return {
      type: Number,
      value: type === "percent" ? value / 100 : value,
      format: formats[type],
      align: "right",
    };
  return { type: String, value: String(value ?? ""), wrap: true };
}
export async function download(report) {
  const overview = {
    sheet: "Summary",
    columns: [{ width: 32 }, { width: 63 }],
    showGridLines: false,
    data: [
      [header("DairyFlow"), header("Farmer statement")],
      ["Period", cell(report.period)],
      ["Generated (IST)", cell(report.generated, "date")],
      ...report.profile.map(([label, value]) => [
        { value: label, ...bold },
        cell(value),
      ]),
      [header("Account summary"), header("INR unless specified")],
      ...report.summary.map(([label, value, type]) => [
        { value: label, ...bold },
        {
          ...cell(value, type),
          ...(label === "Outstanding balance" ? bold : {}),
        },
      ]),
      ["How to read the totals", cell(report.explanation)],
    ],
  };
  const sheets = report.tables.map(({ name, columns, rows }) => ({
    sheet: name,
    columns: columns.map(([, width]) => ({ width })),
    stickyRowsCount: 1,
    stickyColumnsCount: 2,
    orientation: "landscape",
    showGridLines: false,
    data: [
      columns.map(([title]) => header(title)),
      ...rows.map((row, i) =>
        row.map((value, j) => ({
          ...cell(value, columns[j][2]),
          ...(i % 2 ? { backgroundColor: "#F0F7F4" } : {}),
        })),
      ),
      ...(!rows.length ? [["No entries in this period"]] : []),
    ],
  }));
  await writeExcelFile([overview, ...sheets], {
    fontFamily: "Calibri",
    fontSize: 11,
  }).toFile(report.filename + ".xlsx");
}
