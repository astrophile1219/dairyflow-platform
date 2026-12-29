import React, { useEffect, useRef } from "react";
import { useLocale } from "../shared/locale.js";

export function NavigationToggle({ menu, setMenu }) {
  const toggle = useRef(null);
  const { t } = useLocale();
  useEffect(() => {
    if (!menu) return;
    const button = toggle.current;
    const wide = matchMedia("(min-width: 761px)");
    const close = () => setMenu(false);
    const handleKey = (event) => {
      if (event.key === "Escape") close();
      if (event.key !== "Tab") return;
      const last = document.querySelector("#navigation .account button");
      if (event.shiftKey && document.activeElement === button) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        button.focus();
      }
    };
    button.focus();
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    wide.addEventListener("change", close);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener("keydown", handleKey);
      wide.removeEventListener("change", close);
      if (!wide.matches) button.focus({ preventScroll: true });
    };
  }, [menu, setMenu]);
  return (
    <>
      <button
        ref={toggle}
        className="hamburger icon"
        aria-label={t(menu ? "Close navigation" : "Open navigation")}
        aria-controls="navigation"
        aria-expanded={menu}
        onClick={() => setMenu(!menu)}
      >
        <span />
        <span />
        <span />
      </button>
      <div
        aria-hidden="true"
        className={"scrim" + (menu ? " shown" : "")}
        onClick={() => setMenu(false)}
      />
    </>
  );
}
