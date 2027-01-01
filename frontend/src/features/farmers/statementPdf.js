import { jsPDF } from "jspdf";
import { autoTable } from "jspdf-autotable";
import { displayDate } from "../../shared/format.js";

const green = "#14624C",
  ink = "#153731",
  muted = "#46695F";
function format(value, type) {
  if (type === "date")
    return displayDate(value.slice(0, 10)) + " " + value.slice(11, 19);
  if (!type || type === "count") return String(value ?? "");
  const digits = type === "litres" ? 3 : 2;
  return (
    Number(value).toLocaleString("en-IN", {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    }) + (type === "percent" ? "%" : "")
  );
}

// Built-in PDF fonts lack Indic glyphs. Let the browser shape these cells,
// keeping Latin text, amounts and transaction references selectable.
function localTextHooks() {
  const images = new WeakMap();
  return {
    didParseCell({ cell }) {
      const text = cell.text.join(" ");
      if (!/[^\x20-\x7E]/.test(text)) return;
      const width = cell.styles.cellWidth - cell.padding("horizontal");
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d");
      const font = cell.styles.fontSize;
      const style = font + "px system-ui, sans-serif";
      ctx.font = style;
      const lines = [];
      let line = "";
      for (const { segment } of new Intl.Segmenter().segment(text)) {
        if (line && ctx.measureText(line + segment).width > width) {
          lines.push(line);
          line = "";
        }
        line += segment;
      }
      lines.push(line);
      const height = font * 1.6 * lines.length;
      canvas.width = Math.ceil(width * 3);
      canvas.height = Math.ceil(height * 3);
      ctx.scale(3, 3);
      ctx.font = style;
      ctx.fillStyle = ink;
      lines.forEach((line, i) =>
        ctx.fillText(line, 0, (i * 1.6 + 1.15) * font),
      );
      images.set(cell, { canvas, width, height });
      cell.styles.minCellHeight = height + cell.padding("vertical");
      cell.text = [""];
    },
    didDrawCell({ cell, doc }) {
      const image = images.get(cell);
      if (image)
        doc.addImage(
          image.canvas,
          "PNG",
          cell.x + cell.padding("left"),
          cell.y + cell.padding("top"),
          image.width,
          image.height,
        );
    },
  };
}

export function download(report) {
  const doc = new jsPDF({
    orientation: "landscape",
    format: "a4",
    unit: "pt",
    putOnlyUsedFonts: true,
  });
  doc.setProperties({ title: "DairyFlow farmer statement - " + report.code });
  const width = doc.internal.pageSize.getWidth(),
    height = doc.internal.pageSize.getHeight();
  const edge = 32,
    available = width - edge * 2;
  const settings = {
    theme: "plain",
    margin: { left: edge, right: edge, top: 72, bottom: 42 },
    styles: {
      fontSize: 9,
      cellPadding: 5,
      textColor: ink,
      overflow: "linebreak",
    },
    headStyles: { fillColor: green, textColor: "#FFFFFF", fontStyle: "bold" },
    alternateRowStyles: { fillColor: "#F0F7F4" },
    rowPageBreak: "avoid",
    ...localTextHooks(),
  };
  const leftWidth = available * 0.5;
  autoTable(doc, {
    ...settings,
    startY: 76,
    tableWidth: leftWidth,
    head: [["Farmer details", ""]],
    body: report.profile,
    columnStyles: {
      0: { cellWidth: 116, fontStyle: "bold" },
      1: { cellWidth: leftWidth - 116 },
    },
  });
  const profileBottom = doc.lastAutoTable.finalY;
  const right = edge + leftWidth + 16;
  autoTable(doc, {
    ...settings,
    startY: 76,
    tableWidth: available - leftWidth - 16,
    margin: { ...settings.margin, left: right },
    head: [["Account summary", "INR unless specified"]],
    body: report.summary.map(([label, value, type]) => [
      label,
      format(value, type),
    ]),
    columnStyles: {
      0: { cellWidth: 180 },
      1: {
        cellWidth: available - leftWidth - 196,
        halign: "right",
        fontStyle: "bold",
      },
    },
  });
  doc.setFont("helvetica", "normal").setTextColor(muted).setFontSize(9);
  const note = doc.splitTextToSize(report.explanation, width - edge - right);
  doc.text(note, right, doc.lastAutoTable.finalY + 16);
  let y =
    Math.max(profileBottom, doc.lastAutoTable.finalY + 20 + note.length * 11) +
    18;
  for (const { name, columns, rows } of report.tables) {
    if (y > height - 126) {
      doc.addPage();
      y = 76;
    }
    doc.setFont("helvetica", "bold").setFontSize(12).setTextColor(ink);
    doc.text(name + "  (" + rows.length + ")", edge, y + 9);
    if (!rows.length) {
      doc.setFont("helvetica", "normal").setFontSize(9).setTextColor(muted);
      doc.text("No entries in this period", edge, y + 26);
      y += 46;
      continue;
    }
    const weights = columns.reduce((sum, [, w]) => sum + w, 0);
    const columnStyles = columns.map(([, w, type]) => ({
      cellWidth: (w / weights) * available,
      halign: type && type !== "date" ? "right" : "left",
    }));
    autoTable(doc, {
      ...settings,
      startY: y + 18,
      styles: { ...settings.styles, fontSize: 8, cellPadding: 4 },
      head: [
        columns.map(([title], i) => ({
          content: title,
          styles: { halign: columnStyles[i].halign },
        })),
      ],
      body: rows.map((row) =>
        row.map((value, i) => format(value, columns[i][2])),
      ),
      columnStyles,
    });
    y = doc.lastAutoTable.finalY + 20;
  }
  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    doc.setPage(page);
    doc.setFont("helvetica", "bold").setFontSize(16).setTextColor(green);
    doc.text("DairyFlow", edge, 34);
    doc
      .setTextColor(ink)
      .setFontSize(14)
      .text("Farmer statement", edge + 90, 34);
    doc.text(report.code, width - edge, 34, { align: "right" });
    doc.setFont("helvetica", "normal").setTextColor(muted).setFontSize(9);
    doc.text(report.period, edge, 51);
    doc.text("Amounts in INR   /   Times in IST", width - edge, 51, {
      align: "right",
    });
    doc
      .setDrawColor("#C8DED6")
      .line(edge, 60, width - edge, 60)
      .line(edge, height - 34, width - edge, height - 34);
    doc.text(
      "Generated " + format(report.generated, "date") + " IST",
      edge,
      height - 19,
    );
    doc.text("Page " + page + " of " + pages, width - edge, height - 19, {
      align: "right",
    });
  }
  doc.save(report.filename + ".pdf");
}
