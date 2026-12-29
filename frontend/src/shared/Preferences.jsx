import React, { createContext, useContext, useEffect, useState } from "react";
import { Globe, Sun, Moon } from "lucide-react";
import { languages, useLocale } from "./locale.js";
export const LangChange = createContext(null);
export function Language() {
  const { lang } = useLocale(),
    change = useContext(LangChange);
  return (
    <label className="language">
      <Globe size={15} />
      <select
        aria-label="Language"
        value={lang}
        onChange={(e) => change(e.target.value)}
      >
        {Object.entries(languages).map(([k, v]) => (
          <option key={k} value={k}>
            {v}
          </option>
        ))}
      </select>
    </label>
  );
}
export function Theme() {
  const [dark, setDark] = useState(
    () => localStorage.getItem("theme") === "dark",
  );
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    localStorage.setItem("theme", dark ? "dark" : "light");
  }, [dark]);
  return (
    <button
      className="icon"
      aria-label="Toggle dark theme"
      aria-pressed={dark}
      onClick={() => setDark(!dark)}
    >
      {dark ? <Sun size={16} /> : <Moon size={16} />}
    </button>
  );
}
