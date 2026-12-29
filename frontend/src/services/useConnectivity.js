import { useEffect, useState } from "react";

// The API may be on localhost even when the router has lost its upstream link.
// An internet probe must never carry a session, referrer or business data.
const internetProbe =
  import.meta.env.VITE_INTERNET_PROBE_URL ||
  "https://www.gstatic.com/generate_204";
async function probe(url, external, signal) {
  try {
    const response = await fetch(url, {
      method: external ? "HEAD" : "GET",
      mode: external ? "no-cors" : "same-origin",
      credentials: "omit",
      referrerPolicy: "no-referrer",
      redirect: external ? "follow" : "error",
      cache: "no-store",
      signal,
    });
    return external
      ? response.type === "opaque" || response.ok
      : response.ok && (await response.text()).startsWith("Backend is healthy");
  } catch {
    return false;
  }
}

export function useConnectivity(enabled) {
  const [network, setNetwork] = useState(navigator.onLine);
  const [server, setServer] = useState(null);
  const [internet, setInternet] = useState(null);
  useEffect(() => {
    if (!enabled) {
      setServer(null);
      setInternet(null);
      return;
    }
    let controller;
    const check = () => {
      controller?.abort();
      setNetwork(navigator.onLine);
      if (!navigator.onLine) {
        setServer(false);
        setInternet(false);
        return;
      }
      if (document.hidden) return;
      controller = new AbortController();
      const { signal } = controller;
      const timeout = AbortSignal.any([signal, AbortSignal.timeout(3500)]);
      probe("/api/v1/health", false, timeout).then((ok) => {
        if (!signal.aborted) setServer(ok);
      });
      probe(internetProbe, true, timeout).then((ok) => {
        if (!signal.aborted) setInternet(ok);
      });
    };
    check();
    const timer = setInterval(check, 10000);
    const events = ["online", "offline", "focus", "pageshow"];
    events.forEach((name) => window.addEventListener(name, check));
    document.addEventListener("visibilitychange", check);
    return () => {
      controller?.abort();
      clearInterval(timer);
      events.forEach((name) => window.removeEventListener(name, check));
      document.removeEventListener("visibilitychange", check);
    };
  }, [enabled]);
  return { network, server, internet };
}
