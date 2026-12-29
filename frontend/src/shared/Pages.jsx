import React from "react";
import { useLocale } from "./locale.js";
export function Pages({ page, pages, change }) {
  const { t } = useLocale();
  if (pages < 2) return null;
  return (
    <div className="pagination">
      <button disabled={page <= 1} onClick={() => change(page - 1)}>
        {t("Previous")}
      </button>
      <span>
        {page} / {pages}
      </span>
      <button disabled={page >= pages} onClick={() => change(page + 1)}>
        {t("Next")}
      </button>
    </div>
  );
}
