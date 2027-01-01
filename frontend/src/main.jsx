import React from "react";
import { createRoot } from "react-dom/client";
import { App } from "./app/App.jsx";
import "./styles/style.css";

createRoot(document.querySelector("#root")).render(<App />);
if ("serviceWorker" in navigator && import.meta.env.PROD)
  navigator.serviceWorker.register("/sw.js").catch(() => {});
