import { jsPDF } from "jspdf";
import { layout } from "./receiptLayout.js";

// Browser text shaping preserves conjuncts in Marathi and Kannada. Cache
// repeated labels, keeping numbers and Latin text selectable in the PDF.
function localText(doc, op, cache) {
  const { value, size, bold, color, x, y, w, align } = op;
  const key = JSON.stringify([value, size, bold, color]);
  let img = cache.get(key);
  if (!img) {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    const font = (bold ? "bold " : "") + size + "px Arial, sans-serif";
    ctx.font = font;
    const width = Math.ceil(ctx.measureText(value).width) + 4;
    canvas.width = width * 4;
    canvas.height = Math.ceil(size * 2 * 4);
    ctx.scale(4, 4);
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.fillText(value, 2, size * 1.35);
    img = { alias: "text" + cache.size, width, canvas };
    cache.set(key, img);
  }
  const scale = Math.min(1, w / img.width);
  const width = img.width * scale;
  const shift =
    align === "right" ? w - width : align === "center" ? (w - width) / 2 : 0;
  doc.addImage(
    img.canvas,
    "PNG",
    x + shift,
    y - size * 1.35 * scale,
    width,
    size * 2 * scale,
    img.alias,
    "FAST",
  );
}

export async function downloadReceipts(batch) {
  const { pages, centre, language } = batch;
  const doc = new jsPDF({
    orientation: "landscape",
    unit: "pt",
    format: "a4",
    compress: true,
    putOnlyUsedFonts: true,
  });
  const cache = new Map();
  const first = pages[0].receipt;
  for (const [i, page] of pages.entries()) {
    if (i) doc.addPage();
    if (i && i % 10 === 0)
      await new Promise((resolve) => setTimeout(resolve, 0));
    for (const op of layout(page, centre, language).ops) {
      const { x, y, w, value, size, bold, align } = op;
      if (op.fill) {
        doc.setFillColor(op.fill).rect(x, y, w, op.h, "F");
      } else if (/[^ -~]/.test(value)) {
        localText(doc, op, cache);
      } else if (value) {
        doc
          .setFont("helvetica", bold ? "bold" : "normal")
          .setTextColor(op.color)
          .setFontSize(size);
        const width = doc.getTextWidth(value);
        if (width > w) doc.setFontSize((size * w) / width);
        doc.text(
          value,
          x + (align === "right" ? w : align === "center" ? w / 2 : 0),
          y,
          { align },
        );
      }
    }
  }
  const who = batch.count === 1 ? first.farmer.farmer_code : "all";
  doc.save(
    ["DairyFlow", "payments", who, first.from, first.to].join("-") + ".pdf",
  );
}
