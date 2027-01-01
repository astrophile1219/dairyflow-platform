import { useState, useEffect } from "react";
import { api } from "../services/api.js";

export function useHistory(url, data, online) {
  const [state, set] = useState({});
  const [attempt, retry] = useState(0);
  useEffect(() => {
    if (!online) return;
    let live = true;
    const timer = setTimeout(
      () =>
        api(url)
          .then((result) => {
            if (live) set({ url, result });
          })
          .catch((error) => {
            if (live) set({ url, error: error.message });
          }),
      180,
    );
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [url, data, attempt, online]);
  return {
    ...(state.url === url ? state : {}),
    retry: () => {
      set({});
      retry((n) => n + 1);
    },
  };
}
