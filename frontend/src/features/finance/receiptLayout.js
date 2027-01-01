import { pageRows } from "./paymentReceipt.js";

const labels = {
  "en-IN": {
    title: "Milk payment receipt",
    farmer: "Farmer",
    account: "Account no.",
    period: "Period",
    date: "Date",
    morning: "Morning",
    evening: "Evening",
    total: "Daily total",
    columns: ["Litres", "FAT %", "SNF %", "Rate/L", "Amount"],
    summary: "Total",
    totalLitres: "Total litres",
    opening: "Opening balance",
    gross: "Gross earnings",
    paid: "Paid / advances",
    deductions: "Deductions",
    credits: "Other credits",
    net: "Net payable",
    carry: "Advance carried forward",
    signature: "Farmer signature",
    continued: "Continued on next page",
    units: "Amounts in INR",
    page: "Page",
  },
  "mr-IN": {
    title: "दूध देयक पावती",
    farmer: "शेतकऱ्याचे नाव",
    account: "खाते क्र.",
    period: "कालावधी",
    date: "दिनांक",
    morning: "सकाळ",
    evening: "संध्याकाळ",
    total: "दैनिक एकूण",
    columns: ["लिटर", "फॅट %", "एसएनएफ %", "दर/लि.", "रक्कम"],
    summary: "एकूण",
    totalLitres: "एकूण लिटर",
    opening: "मागील शिल्लक",
    gross: "एकूण कमाई",
    paid: "दिलेले पैसे / आगाऊ",
    deductions: "कपात",
    credits: "इतर जमा",
    net: "निव्वळ देय",
    carry: "पुढील आगाऊ शिल्लक",
    signature: "शेतकऱ्याची सही",
    continued: "पुढील पानावर सुरू",
    units: "रक्कम रुपयांत",
    page: "पान",
  },
  "kn-IN": {
    title: "ಹಾಲಿನ ಪಾವತಿ ರಸೀದಿ",
    farmer: "ರೈತರ ಹೆಸರು",
    account: "ಖಾತೆ ಸಂಖ್ಯೆ",
    period: "ಅವಧಿ",
    date: "ದಿನಾಂಕ",
    morning: "ಬೆಳಿಗ್ಗೆ",
    evening: "ಸಂಜೆ",
    total: "ದಿನದ ಒಟ್ಟು",
    columns: ["ಲೀಟರ್", "ಕೊಬ್ಬು %", "ಎಸ್‌ಎನ್‌ಎಫ್ %", "ದರ/ಲೀ.", "ಮೊತ್ತ"],
    summary: "ಒಟ್ಟು",
    totalLitres: "ಒಟ್ಟು ಲೀಟರ್",
    opening: "ಹಿಂದಿನ ಬಾಕಿ",
    gross: "ಒಟ್ಟು ಗಳಿಕೆ",
    paid: "ಪಾವತಿ / ಮುಂಗಡ",
    deductions: "ಕಡಿತ",
    credits: "ಇತರ ಜಮಾ",
    net: "ನಿವ್ವಳ ಪಾವತಿ",
    carry: "ಮುಂದಿನ ಮುಂಗಡ ಶಿಲ್ಕು",
    signature: "ರೈತರ ಸಹಿ",
    continued: "ಮುಂದಿನ ಪುಟದಲ್ಲಿ ಮುಂದುವರಿಯುತ್ತದೆ",
    units: "ಮೊತ್ತ ರೂಪಾಯಿಗಳಲ್ಲಿ",
    page: "ಪುಟ",
  },
};

const decimal = new Intl.NumberFormat("en-IN", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const volume = new Intl.NumberFormat("en-IN", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 3,
});
const cash = (n) => decimal.format(n / 100);
const litres = (ml) => volume.format(ml / 1000);
const ink = "#152e2b",
  green = "#095846",
  rule = "#b3c6bf",
  pale = "#e8f2ed";
const shiftWidths = [55, 45, 55, 53, 81];
const widths = [75, ...shiftWidths, ...shiftWidths, 60, 81];

function values(s) {
  if (!s?.ml) return ["-", "-", "-", "-", "-"];
  return [
    litres(s.ml),
    ...["fat", "snf", "price"].map((key) => cash(s[key] / s.ml)),
    cash(s.amount),
  ];
}

// One A4 landscape layout for the live preview, browser print and PDF.
export function layout(page, centre, language) {
  const { receipt: r, index, pages } = page;
  const l = labels[language];
  const ops = [];
  const box = (x, y, w, h, fill) => ops.push({ x, y, w, h, fill });
  const text = (
    value,
    x,
    y,
    w,
    size = 10,
    bold = false,
    align = "left",
    color = ink,
  ) => ops.push({ value: String(value), x, y, w, size, bold, align, color });
  const line = (x, y, w) => box(x, y, w, 0.65, rule);
  const date = new Intl.DateTimeFormat(language, {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
    numberingSystem: "latn",
  });
  const period =
    date.format(new Date(r.from)) + " – " + date.format(new Date(r.to));
  box(24, 23, 4, 23, green);
  text(centre, 36, 40, 555, 17, true, "left", green);
  text(l.title, 598, 39, 220, 13, true, "right");
  line(24, 55, 794);
  const identity = (label, value, x, w) => {
    text(label, x, 70, w, 9, true, "left", green);
    text(value, x, 86, w, 12, true);
  };
  identity(l.farmer, r.farmer.name, 24, 330);
  identity(l.account, r.farmer.farmer_code, 365, 181);
  identity(l.period, period, 558, 260);
  const rows = pageRows(page);
  const top = 97,
    body = 137,
    height = 17;
  const bottom = body + rows.length * height;
  const last = index === pages - 1;
  const tableEnd = bottom + (last ? 21 : 0);
  box(24, top, 794, 40, pale);
  text(l.date, 28, 121, 67, 10, true, "center");
  for (const [label, x, w] of [
    [l.morning, 99, 289],
    [l.evening, 388, 289],
    [l.total, 677, 141],
  ]) {
    text(label, x, 111, w, 10, true, "center", green);
  }
  line(99, 117, 719);
  const cells = (items, y, header = false, bold = false) => {
    let x = 24;
    items.forEach((value, i) => {
      text(
        value,
        x + 4,
        y,
        widths[i] - 8,
        header ? 8.6 : 9.5,
        header || bold || i >= 11,
        header || i === 0 ? "center" : "right",
      );
      x += widths[i];
    });
  };
  cells(
    ["", ...l.columns, ...l.columns, l.columns[0], l.columns[4]],
    131,
    true,
  );
  rows.forEach(({ date, Morning: m, Evening: e }, i) => {
    const y = body + height * i;
    if (i % 2) box(24, y, 794, height, "#f5f8f7");
    const ml = (m?.ml || 0) + (e?.ml || 0);
    cells(
      [
        date.split("-").reverse().join("/"),
        ...values(m),
        ...values(e),
        ml ? litres(ml) : "-",
        ml ? cash(m.amount + e.amount) : "-",
      ],
      y + 12,
    );
    line(24, y + height, 794);
  });
  if (last) {
    box(24, bottom, 794, 21, pale);
    const subtotal = (s) => [litres(s.ml), "", "", "", cash(s.amount)];
    cells(
      [
        l.summary,
        ...subtotal(r.shifts.Morning),
        ...subtotal(r.shifts.Evening),
        litres(r.ml),
        cash(r.gross),
      ],
      bottom + 14,
      false,
      true,
    );
  }
  for (const y of [top, body, bottom, tableEnd]) line(24, y, 794);
  let x = 24;
  widths.forEach((width, i) => {
    const major = [0, 1, 6, 11].includes(i);
    const start = major ? top : 117;
    box(
      x,
      start,
      major ? 0.95 : 0.4,
      tableEnd - start,
      major ? "#809c91" : rule,
    );
    x += width;
  });
  box(818, top, 0.75, tableEnd - top, rule);

  if (last) {
    const y = tableEnd + 20;
    const pair = (label, n, x, y) => {
      text(label, x, y, 117, 9.5);
      text(cash(n), x + 120, y, 103, 10, true, "right");
    };
    text(l.totalLitres, 24, y, 117, 9.5);
    text(litres(r.ml), 144, y, 103, 10, true, "right");
    pair(l.gross, r.gross, 24, y + 18);
    pair(l.opening, r.opening, 24, y + 36);
    pair(l.credits, r.credits, 24, y + 54);
    pair(l.paid, r.paid, 269, y);
    pair(l.deductions, r.deductions, 269, y + 18);
    if (r.closing < 0) pair(l.carry, -r.closing, 269, y + 36);
    box(515, y - 10, 303, 50, pale);
    box(515, y - 10, 4, 50, green);
    text(l.net, 529, y + 19, 110, 12, true, "left", green);
    text(
      "₹ " + cash(Math.max(0, r.closing)),
      645,
      y + 21,
      161,
      17,
      true,
      "right",
      green,
    );
    line(610, y + 76, 208);
    text(l.signature, 610, y + 89, 208, 9, false, "center");
  } else {
    text(l.continued, 24, tableEnd + 21, 400, 10, true);
  }
  const footer = tableEnd + (last ? 109 : 50);
  text(l.units, 24, footer, 210, 9);
  text(
    l.page + " " + (index + 1) + " / " + pages,
    658,
    footer,
    160,
    9,
    true,
    "right",
  );
  return { ops, height: footer + 9 };
}
