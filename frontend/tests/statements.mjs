import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { currentRates, localTime, dayKey } from "../src/shared/format.js";
const baseURL = process.env.DAIRY_TEST_URL;
assert.ok(baseURL, "Use a disposable centre only");
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ||
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
});
const page = await browser.newPage({ baseURL, reducedMotion: "reduce" });
page.setDefaultTimeout(12000);
const button = (name) => page.getByRole("button", { name, exact: true });
const field = (name) => page.getByLabel(name, { exact: true });
const link = (name) => page.getByRole("link", { name, exact: true });
const get = (path) => page.request.get("/api/v1/dairy/" + path);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
async function write(path, data) {
  const csrf = await (await page.request.get("/api/v1/auth/csrf")).json();
  const res = await page.request.post("/api/v1/" + path, {
    data,
    headers: { [csrf.headerName]: csrf.token },
  });
  assert.ok(
    res.ok(),
    path + " " + res.status() + " " + (await res.text()).slice(0, 90),
  );
  return res.json();
}
async function signIn(email, password) {
  await field("Email").fill(email);
  await field("Password").fill(password);
  await button("Sign in").click();
  await link("Overview").click();
  await button("Morning Pending").waitFor();
}
async function exportBoth(prefix) {
  for (const [label, ext] of [
    ["Excel", "xlsx"],
    ["PDF", "pdf"],
  ]) {
    const download = page.waitForEvent("download");
    await button("Export " + label).click();
    const file = await download;
    assert.ok(file.suggestedFilename().includes(code + "-"));
    assert.ok(file.suggestedFilename().endsWith("." + ext));
    if (process.env.DAIRY_TEST_ARTIFACTS)
      await file.saveAs(
        process.env.DAIRY_TEST_ARTIFACTS + "/" + prefix + "." + ext,
      );
    const stream = await file.createReadStream();
    const chunks = [];
    for await (const chunk of stream) chunks.push(chunk);
    const bytes = Buffer.concat(chunks);
    assert.ok(bytes.length > 1000);
    assert.equal(bytes.toString("ascii", 0, 2), ext === "pdf" ? "%P" : "PK");
  }
}
const code = String(Date.now()).slice(-8);
async function viewFarmer() {
  await field("Search farmers").fill(code);
  // Partial search can also match other codes and mobile numbers.
  await page.locator("tbody tr")
    .filter({ has: page.getByText(code, { exact: true }) })
    .getByRole("button", { name: "View", exact: true })
    .click();
}
const email = "statement-" + code + "@example.test",
  password = crypto.randomUUID();
const today = dayKey(),
  yesterday = dayKey(-1);
try {
  assert.equal((await get("farmers/1/statement")).status(), 401);
  await page.goto("/");
  await signIn(process.env.DAIRY_TEST_EMAIL, process.env.DAIRY_TEST_PASSWORD);
  const farmer = {
    name: "Statement Test",
    farmerNumber: code,
    mobile: "04" + code,
    village: "Test Village",
    address: "Test Lane",
    milkType: "Both",
    language: "mr-IN",
    active: true,
    receiptConsent: false,
  };
  const { id } = await write("dairy/farmers", farmer);
  const other = await write("dairy/farmers", {
    ...farmer,
    name: "Excluded Farmer",
    mobile: "05" + code,
    farmerNumber: "7" + code,
  });
  await write("admin/users", { name: "Statement Operator", email, password });
  const state = await (await get("workspace")).json();
  const at = localTime(new Date(), true);
  const current = currentRates(state.rates, "Cow", at)[0],
    prior = currentRates(state.rates, "Cow", yesterday + "T09:00:00")[0];
  const record = (farmerId, when, rate, note) =>
    write("dairy/collections", {
      key: crypto.randomUUID(),
      farmerId,
      occurredAt: when,
      milkType: "Cow",
      shift: "Morning",
      chartId: rate.id,
      litres: 2,
      fat: rate.fat,
      snf: rate.snf,
      channel: "SMS",
      note,
    });
  const old = await record(
    id,
    yesterday + "T09:00:00",
    prior,
    "Earlier delivery",
  );
  await record(other.id, at, current, "Excluded note");
  for (let i = 1; i <= 24; i++) await record(id, at, current, "Delivery " + i);
  await write("dairy/payments", {
    farmerId: id,
    key: crypto.randomUUID(),
    amount: 10.25,
    note: "Cash payment",
  });
  await write("dairy/admin/adjustments", {
    farmerId: id,
    kind: "Reversal",
    reversesId: old.id,
    key: crypto.randomUUID(),
    reason: "Duplicate corrected",
  });
  await write("dairy/admin/adjustments", {
    farmerId: id,
    kind: "Adjustment",
    amount: -1,
    key: crypto.randomUUID(),
    reason: "Handling",
  });
  const path = "farmers/" + id + "/statement";
  assert.equal(
    (await get(path + "?from=" + today + "&to=" + yesterday)).status(),
    400,
  );
  assert.equal((await get("farmers/0/statement")).status(), 404);
  const before = await (await get(path + "?to=" + yesterday)).json();
  assert.equal(before.entries.length, 1);
  assert.equal(before.totals.closing, 2 * prior.price);
  const empty = await (await get(path + "?to=" + dayKey(-2))).json();
  assert.equal(empty.entries.length, 0);
  const all = await (await get(path)).json();
  assert.equal(all.entries.length, 28);
  assert.ok(
    all.entries.every((e) => e.farmer_id === id && !("operator_email" in e)),
  );
  assert.equal(all.totals.collections, 24);
  assert.equal(all.totals.litres, 48);
  assert.equal(all.totals.payments, 10.25);
  assert.equal(
    all.totals.closing,
    Number((48 * current.price - 11.25).toFixed(2)),
  );
  await page.reload();
  await link("Farmers").click();
  await button("Add farmer").click();
  assert.equal(await page.locator('input[name="address"]').count(), 0);
  await page.keyboard.press("Escape");
  await viewFarmer();
  await button("Edit").click();
  assert.equal(await page.locator('input[name="address"]').count(), 0);
  await button("Save").click();
  await page.locator("dialog").waitFor({ state: "hidden" });
  assert.equal((await (await get(path)).json()).farmer.address, "Test Lane");
  await button("Export report").click();
  await exportBoth("full");
  await page.keyboard.press("Escape");
  await button("Sign out").click();
  await field("Email").waitFor();
  assert.equal((await get(path)).status(), 401);
  await signIn(email, password);
  const filtered = await (
    await get(path + "?from=" + today + "&to=" + today)
  ).json();
  assert.equal(filtered.totals.opening, 2 * prior.price);
  assert.equal(filtered.entries.length, 27);
  assert.equal(filtered.totals.closing, all.totals.closing);
  assert.ok(
    filtered.entries.every(
      (e) => e.farmer_id === id && e.occurred_at.startsWith(today),
    ),
  );
  await link("Farmers").click();
  await viewFarmer();
  await button("Export report").click();
  await field("From Date").fill(today);
  await field("To Date").fill(yesterday);
  assert.ok(await button("Export PDF").isDisabled());
  await field("To Date").fill(today);
  await page.setViewportSize({ width: 320, height: 730 });
  assert.ok(
    await page
      .locator("dialog")
      .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
  );
  if (process.env.DAIRY_TEST_ARTIFACTS)
    await page.screenshot({
      path: process.env.DAIRY_TEST_ARTIFACTS + "/statement-mobile.png",
    });
  await exportBoth("filtered");
  assert.deepEqual(errors, []);
  console.log(
    "PASS Admin and Operator statements, form edits, 25 collections, inclusive dates, reversals, restricted API and downloads",
    all.totals,
  );
} finally {
  await browser.close();
}
