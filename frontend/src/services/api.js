export async function api(path, method = "GET", body) {
  const headers = {};
  if (method !== "GET") {
    const csrf = await api("/auth/csrf");
    headers[csrf.headerName] = csrf.token;
    headers["Content-Type"] = "application/json";
  }
  const res = await fetch("/api/v1" + path, {
    method,
    signal: AbortSignal.timeout(25000),
    headers,
    credentials: "same-origin",
    cache: "no-store",
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (res.ok && res.status !== 204 && data === null)
    throw Error("Unexpected server response. Refresh and try again.");
  if (!res.ok) {
    if (res.status === 401 && !["/auth/login", "/auth/me"].includes(path))
      window.dispatchEvent(new Event("session-expired"));
    throw Object.assign(
      new Error(
        data?.message ||
          {
            INVALID_CREDENTIALS: "Check your email, password and optional staff mobile.",
            CURRENT_PASSWORD_INCORRECT: "Current password is incorrect.",
            LOGIN_RATE_LIMITED:
              "Too many attempts. Please wait a minute and try again.",
            EMAIL_IN_USE: "An account already exists for this email.",
          }[data?.code] ||
          data?.code?.replaceAll("_", " ").toLowerCase() ||
          res.statusText,
      ),
      { status: res.status },
    );
  }
  return data;
}

export const retryable = (error) =>
  !error.status ||
  error.status >= 500 ||
  [408, 425, 429].includes(error.status);
