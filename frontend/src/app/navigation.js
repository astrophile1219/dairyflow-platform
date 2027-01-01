import {
  BarChart3,
  BookOpen,
  ClipboardList,
  CloudOff,
  LayoutDashboard,
  Wallet,
  Milk,
  ReceiptText,
  ShieldCheck,
  SlidersHorizontal,
  Users,
} from "lucide-react";

export const nav = [
  [
    "Operations",
    [
      ["Overview", LayoutDashboard],
      ["Collections", Milk],
      ["Farmers", Users],
      ["Rate charts", SlidersHorizontal],
    ],
  ],
  [
    "Administration",
    [
      ["Payments", Wallet],
      ["Ledger", BookOpen],
      ["Receipts", ReceiptText],
      ["Reports", BarChart3],
      ["Offline queue", CloudOff],
      ["Staff", ShieldCheck],
      ["Audit log", ClipboardList],
      ["Settings", SlidersHorizontal],
    ],
  ],
];
export const protectedPages = [
  "Ledger",
  "Reports",
  "Staff",
  "Audit log",
  "Settings",
];
export function readRoute() {
  try {
    return (
      nav
        .flatMap(([, items]) => items)
        .find(
          ([name]) =>
            name === decodeURIComponent(location.hash.slice(1).split("?")[0]),
        )?.[0] || "Overview"
    );
  } catch {
    return "Overview";
  }
}
export const go = (page, filters = {}) => {
  const query = new URLSearchParams(filters).toString();
  location.hash = encodeURIComponent(page) + (query ? "?" + query : "");
};
