import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { currentRates, localTime, receiptCode } from "../src/shared/format.js";

// Run on an isolated demo centre with DAIRY_MOCK_FAIL=true and an approved cow chart.
// Restart without the failure flag and use "verify" to check automatic recovery.
const baseURL = process.env.DAIRY_TEST_URL;
assert.ok(baseURL && process.env.DAIRY_TEST_PASSWORD);
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ||
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
});
try {
  const page = await browser.newPage({ baseURL });
  page.setDefaultTimeout(12000);
  const get = async (path) =>
    (await page.request.get("/api/v1/" + path)).json();
  const workspace = () => get("dairy/workspace");
  const post = async (path, data) => {
    const csrf = await get("auth/csrf");
    const res = await page.request.post("/api/v1/" + path, {
      data,
      headers: { [csrf.headerName]: csrf.token },
    });
    assert.ok(res.ok(), path + " " + res.status());
    return res.status() === 204 ? null : res.json();
  };
  async function login(email, password) {
    await page.goto("/");
    await page.getByLabel("Email", { exact: true }).fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await page.getByRole("link", { name: "Overview", exact: true }).waitFor();
    assert.equal((await workspace()).settings.receiptMode, "demo");
  }
  await login(process.env.DAIRY_TEST_EMAIL, process.env.DAIRY_TEST_PASSWORD);
  if (process.argv[2] === "verify") {
    let rows;
    for (let i = 0; i < 60; i++) {
      rows = (await workspace()).entries.filter(
        (row) => row.name === "Synthetic Outbox" && row.kind === "Collection",
      );
      if (rows.length && rows.every((row) => row.status === "Simulated")) break;
      await page.waitForTimeout(1000);
    }
    assert.ok(
      rows.length >= 2 &&
        rows.every((row) => row.status === "Simulated" && row.attempts > 1),
    );
    console.log("PASS automatic recovery without recording new collections");
  } else {
    const suffix = String(Date.now()).slice(-8);
    const email = "outbox-" + suffix + "@example.test";
    const password = crypto.randomUUID();
    await post("admin/users", {
      name: "Synthetic Operator",
      email,
      password,
      mobile: "09" + suffix,
    });
    await post("auth/logout");
    await login(email, password);
    assert.equal(
      (await page.request.get("/api/v1/dairy/admin/sms")).status(),
      403,
    );
    const { id } = await post("dairy/farmers", {
      name: "Synthetic Outbox",
      farmerNumber: suffix,
      mobile: "05" + suffix,
      village: "Demo",
      milkType: "Cow",
      language: "en-IN",
      active: true,
      receiptConsent: true,
    });
    const occurredAt = localTime(new Date(), true);
    const rate = currentRates((await workspace()).rates, "Cow", occurredAt)[0];
    const ids = [];
    for (const shift of ["Morning", "Evening"]) {
      const data = {
        key: crypto.randomUUID(),
        farmerId: id,
        occurredAt,
        shift,
        milkType: "Cow",
        litres: 5,
        chartId: rate.id,
        fat: rate.fat,
        snf: rate.snf,
        channel: "SMS",
        note: "",
      };
      const entry = await post("dairy/collections", data);
      ids.push(entry.id);
      assert.equal((await post("dairy/collections", data)).id, entry.id);
    }
    const rows = async () =>
      (await workspace()).entries.filter((r) => ids.includes(r.id));
    for (let i = 0; i < 30; i++) {
      if ((await rows()).every((r) => r.status === "Failed")) break;
      await page.waitForTimeout(1000);
    }
    assert.equal((await rows()).length, 2);
    assert.ok((await rows()).every((r) => r.status === "Failed"));
    await page.reload();
    await page.getByRole("link", { name: "Receipts", exact: true }).click();
    const row = page.getByRole("row").filter({ hasText: receiptCode(ids[0]) });
    await row.getByRole("button", { name: "History", exact: true }).click();
    await page
      .getByRole("dialog")
      .getByText(/Attempt 3/)
      .first()
      .waitFor();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Close" })
      .click();
    const retried = page.waitForResponse((res) =>
      res.url().endsWith("/" + ids[0] + "/retry"),
    );
    await row.getByRole("button", { name: "Retry", exact: true }).click();
    assert.equal((await retried).status(), 204);
    page.once("dialog", (d) => d.accept());
    const all = page.waitForResponse((res) =>
      res.url().endsWith("/notifications/retry-all"),
    );
    await page.getByRole("button", { name: /Retry All/ }).click();
    assert.ok((await (await all).json()).count >= 1);
    for (const entryId of ids) {
      const events = await get("dairy/notifications/" + entryId + "/history");
      assert.ok(events.some((e) => e.status === "Queued" && e.attempt >= 3));
    }
    assert.equal((await rows()).length, 2);
    assert.equal(
      (await workspace()).farmers.find((f) => f.id === id).balance,
      10 * rate.price,
    );
    console.log(
      "PASS operator access, history, Retry, Retry All, idempotency and balances during simulated outage",
    );
  }
} finally {
  await browser.close();
}
