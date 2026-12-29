import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import {
  localTime,
  currentRates,
  displayDate,
  dayKey,
} from "../src/shared/format.js";
const baseURL = process.env.DAIRY_TEST_URL;
assert.ok(baseURL, "Use a disposable centre only.");
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ||
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
});
const page = await browser.newPage({ baseURL, reducedMotion: "reduce" });
page.setDefaultTimeout(9000);
const button = (name) => page.getByRole("button", { name, exact: true });
const field = (name) => page.getByLabel(name, { exact: true });

const link = (name) => page.getByRole("link", { name, exact: true });

const state = async () =>
  (await page.request.get("/api/v1/dairy/workspace")).json();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
async function write(path, data, method = "POST") {
  const csrf = await (await page.request.get("/api/v1/auth/csrf")).json();
  return page.request.fetch("/api/v1/" + path, {
    method,
    data,
    headers: { [csrf.headerName]: csrf.token },
  });
}
async function signIn(email, password) {
  await field("Email").fill(email);
  await field("Password").fill(password);
  await button("Sign in").click();
  await link("Overview").click();
  await button("Morning Pending").waitFor();
}
const suffix = String(Date.now()).slice(-8);

const farmer = {
  name: "History Test",
  address: "Test Lane",
  farmerNumber: suffix,
  mobile: "01" + suffix,
  village: "Demo",
  milkType: "Both",
  language: "en-IN",
  active: true,
  receiptConsent: false,
};
const email = "test-" + suffix + "@example.test",
  password = crypto.randomUUID();

const get = (path) => page.request.get("/api/v1/dairy/" + path);
const capture = async (name) => {
  if (process.env.DAIRY_TEST_ARTIFACTS)
    await page.screenshot({
      path: process.env.DAIRY_TEST_ARTIFACTS + "/" + name + ".png",
      fullPage: true,
    });
};
const layout = async () =>
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
try {
  await page.goto("/");
  assert.equal((await get("collections")).status(), 401);
  await signIn(process.env.DAIRY_TEST_EMAIL, process.env.DAIRY_TEST_PASSWORD);
  const created = await write("dairy/farmers", farmer);
  assert.ok(created.ok());
  const { id } = await created.json();
  const initial = await state();
  const code = initial.farmers.find((f) => f.id === id).farmer_code;
  const at = localTime(new Date(), true);
  const rate = currentRates(initial.rates, "Cow", at)[0];
  const delivery = {
    farmerId: id,
    milkType: "Cow",
    occurredAt: at,
    shift: "Morning",
    chartId: rate.id,
    fat: rate.fat,
    snf: rate.snf,
    litres: 3,
    channel: "SMS",
    note: "History test",
  };
  for (let i = 0; i < 2; i++)
    assert.ok(
      (
        await write("dairy/collections", {
          ...delivery,
          key: crypto.randomUUID(),
        })
      ).ok(),
    );
  assert.ok(
    (
      await write("dairy/payments", {
        farmerId: id,
        amount: 2,
        note: "Paid at counter",
        key: crypto.randomUUID(),
      })
    ).ok(),
  );
  assert.ok(
    (
      await write("dairy/admin/adjustments", {
        farmerId: id,
        amount: -1,
        kind: "Adjustment",
        reason: "Quality deduction",
        key: crypto.randomUUID(),
      })
    ).ok(),
  );
  const all = (await state()).entries.filter((r) => r.kind === "Collection");
  const yesterday = all.filter((r) => r.occurred_at.startsWith(dayKey(-1)));
  assert.ok(yesterday.length > 0);
  assert.equal(
    (
      await write("admin/users", { name: "History Operator", email, password })
    ).status(),
    201,
  );
  await button("Sign out").click();
  await signIn(email, password);
  for (const query of [
    "page=0",
    "from=2026-01-02&to=2026-01-01",
    "milk=Goat",
    "shift=Late",
    "sort=Unknown",
  ]) {
    assert.equal((await get("collections?" + query)).status(), 400);
  }
  const full = await (await get("collections")).json();
  assert.equal(full.count, all.length);
  assert.equal(full.rows.length, 20);
  assert.ok(
    !full.rows.some((r) => "operator_email" in r || "request_key" in r),
  );
  const match = yesterday[0];
  const earlier = await (
    await get(
      "collections?from=" +
        dayKey(-1) +
        "&to=" +
        dayKey(-1) +
        "&milk=" +
        match.milk_type +
        "&shift=" +
        match.shift_name +
        "&search=" +
        match.farmer_code,
    )
  ).json();
  assert.ok(earlier.rows.some((r) => r.id === match.id));
  await link("Collections").click();
  const table = page.locator(".collection-log tbody tr");
  const totals = page.locator(".log-totals b");
  await totals.first().waitFor();
  assert.equal(await totals.first().innerText(), String(all.length));
  await button("Next").click();
  await button("Previous").waitFor();
  await page
    .locator(".pagination")
    .getByText(/^2\s*\//)
    .waitFor();
  const filters = page.locator(".history");
  const choose = (label, v) =>
    filters.getByLabel(label, { exact: true }).selectOption(v);
  for (const period of ["Today", "This week", "This month", "Yesterday"]) {
    await choose("Period", period);
    await totals.first().waitFor();
  }
  assert.equal(await totals.first().innerText(), String(yesterday.length));
  await choose("Period", "Custom date range");
  await choose("Milk type", match.milk_type);
  await choose("Shift", match.shift_name);
  await choose("Sort", "Oldest");
  await field("Search collections").fill(match.farmer_code);
  await totals.first().waitFor();
  assert.equal(await table.count(), earlier.count);
  await button("Reset filters").click();
  await field("Search collections").fill(code);
  await totals.first().waitFor();
  assert.equal(await totals.first().innerText(), "2");
  assert.equal(await totals.nth(1).innerText(), "6 L");
  assert.equal(
    await totals.nth(2).innerText(),
    "₹" + (6 * rate.price).toFixed(2),
  );
  await capture("history");
  await link("Farmers").click();
  await field("Search farmers").fill(code);
  await button("View").click();
  const profile = page.locator(".farmer-detail");
  await profile.getByText("Test Lane", { exact: false }).waitFor();
  await profile.locator(".report-pie").waitFor();
  for (const label of [
    "Monthly milk",
    "Monthly earnings",
    "Monthly payments",
    "Closing balance",
  ]) {
    await field("Trend").selectOption(label);
    await profile.locator(".day-bars b").first().waitFor();
  }
  assert.equal(
    await profile.locator(".day-bars b").first().innerText(),
    "₹" + (6 * rate.price - 3).toFixed(2),
  );
  await capture("farmer");
  await button("Attendance").click();
  await profile
    .getByText("Partially completed (1/2)", { exact: true })
    .waitFor();
  assert.equal(await profile.locator("tbody tr").count(), 1);
  await button("Payments").click();
  await profile.getByText("Paid at counter").waitFor();
  await button("Adjustments").click();
  await profile.getByText("Quality deduction").waitFor();
  await button("Collections").click();
  await profile.locator(".profile-history").waitFor();
  assert.equal(await profile.locator("tbody tr").count(), 2);
  await button("Receipts").click();
  await profile.getByText("SMS").first().waitFor();
  await button("Toggle dark theme").click();
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 850 });
    await layout();
    await button("Overview").click();
    await layout();
    if (width === 390) await capture("farmer-mobile");
    await button("Attendance").click();
    await layout();
    await button("Collections").click();
    await profile.locator(".profile-history").waitFor();
    await layout();
  }
  await page.locator(".back-to-directory").click();
  assert.equal(await field("Search farmers").inputValue(), code);
  // Stop the first send before the response, reload offline and verify a single replay.
  let firstKey, resolve;
  const sending = new Promise((r) => {
    resolve = r;
  });
  const path = "**/api/v1/dairy/collections";
  await page.route(path, async (route) => {
    firstKey = route.request().postDataJSON().key;
    resolve();
  });
  await button("Record milk").click();
  await field("Farmer").fill(code);
  await field("Fat %").fill(String(rate.fat));
  await field("SNF %").fill(String(rate.snf));
  await field("Quantity").fill("1");
  await button("Save collection").click();
  await Promise.race([
    sending,
    page.waitForTimeout(5000).then(() => {
      throw Error("No save attempt");
    }),
  ]);
  await page.context().setOffline(true);
  await page.reload();
  await page.unroute(path);
  await page.locator("nav a").filter({ hasText: "Offline queue" }).click();
  await page.locator("tbody").getByText("Pending sync").waitFor();
  await page.context().setOffline(false);
  await page.getByText("All collections synchronized.").waitFor();
  assert.equal(
    (await state()).entries.filter((e) => e.request_key === firstKey).length,
    1,
  );
  assert.deepEqual(errors, []);
  console.log(
    "PASS operator history, filters, totals, paging, farmer finance, dual attendance, responsive profiles and interrupted save recovery",
  );
} finally {
  await browser.close();
}
