import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { localTime, currentRates } from "../src/shared/format.js";
const baseURL = process.env.DAIRY_TEST_URL;
assert.ok(baseURL, "Use a disposable centre only.");
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ||
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
});
const page = await browser.newPage({ baseURL, reducedMotion: "reduce" });
page.setDefaultTimeout(6500);
const button = (name) => page.getByRole("button", { name, exact: true });
const field = (name) => page.getByLabel(name, { exact: true });
async function request(path, body, method = "POST", expected = 200) {
  const csrf = await (await page.request.get("/api/v1/auth/csrf")).json();
  const res = await page.request.fetch("/api/v1/dairy/" + path, {
    method,
    data: body,
    headers: { [csrf.headerName]: csrf.token },
  });
  assert.equal(res.status(), expected, path);
  return res.json();
}
async function overview() {
  await page.reload();
  await button("Morning Pending").waitFor();
  return Number(await button("Morning Pending").locator("b").innerText());
}
try {
  await page.goto("/");
  await field("Email").fill(process.env.DAIRY_TEST_EMAIL);
  await field("Password").fill(process.env.DAIRY_TEST_PASSWORD);
  await button("Sign in").click();
  await button("Morning Pending").waitFor();
  const initial = Number(
    await button("Morning Pending").locator("b").innerText(),
  );
  const farmer = {
    // Roster search also matches substrings of other farmers' mobiles and dates.
    farmerNumber: "ATT-41",
    name: "Synthetic Kulkarni",
    mobile: "0000000041",
    village: "Demo",
    milkType: "Both",
    language: "en-IN",
    active: true,
  };
  const { id } = await request("farmers", farmer);
  await request("farmers", farmer, "POST", 409);
  await request("farmers", { ...farmer, name: "123" }, "POST", 400);
  assert.equal(await overview(), initial + 2);
  await button("Morning Pending").click();
  await field("Search farmers").fill(farmer.farmerNumber);
  const list = page.locator(".roster li");
  assert.equal(
    await list.count(),
    1,
    "Expected one pending row for the farmer ID",
  );
  assert.equal(await list.locator("strong").innerText(), farmer.name);
  assert.ok((await list.innerText()).includes(farmer.mobile));
  await page.keyboard.press("Escape");
  const workspace = async () =>
    (await page.request.get("/api/v1/dairy/workspace")).json();
  const at = localTime(new Date(), true);
  const rate = currentRates((await workspace()).rates, "Cow", at)[0];
  const milk = {
    key: crypto.randomUUID(),
    farmerId: id,
    milkType: "Cow",
    occurredAt: at,
    shift: "Morning",
    chartId: rate.id,
    fat: rate.fat,
    snf: rate.snf,
    litres: 2,
    channel: "SMS",
    note: "Synthetic",
  };
  const one = await request("collections", milk);
  assert.equal((await request("collections", milk)).id, one.id);
  assert.equal(await overview(), initial + 1);
  const two = await request("collections", {
    ...milk,
    key: crypto.randomUUID(),
  });
  assert.equal(await overview(), initial + 1);
  for (const entry of [one, two]) {
    await request("admin/adjustments", {
      key: crypto.randomUUID(),
      farmerId: id,
      kind: "Reversal",
      reason: "Synthetic correction",
      reversesId: entry.id,
    });
    assert.equal(await overview(), initial + (entry === two ? 2 : 1));
  }
  await request("admin/farmers/" + id, { ...farmer, active: false }, "PUT");
  assert.equal(await overview(), initial);
  await request("admin/farmers/" + id, farmer, "PUT");
  assert.equal(await overview(), initial + 2);
  const restored = (await workspace()).farmers.find((f) => f.id === id);
  assert.equal(restored.balance, 0);
  console.log(
    "PASS: duplicate mobile, invalid name, pending search, retries, two deliveries, reversals, balance and farmer activation",
  );
  const email = "qa-" + farmer.mobile + "@example.test";
  const password = crypto.randomUUID(),
    next = crypto.randomUUID();
  const csrf = await (await page.request.get("/api/v1/auth/csrf")).json();
  const create = await page.request.post("/api/v1/admin/users", {
    data: { name: "Synthetic Operator", email, password },
    headers: { [csrf.headerName]: csrf.token },
  });
  assert.equal(create.status(), 201);
  await button("Sign out").click();
  async function login(secret) {
    await field("Email").fill(email);
    await field("Password").fill(secret);
    await button("Sign in").click();
    await button("Change password").waitFor();
    // The account menu renders before the operator's workspace finishes loading.
    await button("Morning Pending").waitFor();
  }
  await login(password);
  assert.equal(await button("Morning Pending").count(), 1);
  await button("Change password").click();
  await field("Current password").fill(password);
  await field("New password").fill(next);
  await field("Confirm new password").fill(next);
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Change password" })
    .click();
  await login(next);
  await button("Last 7 days").click();
  await page.locator(".bar").first().waitFor();
  assert.equal(await page.locator(".bar").count(), 7);
  await button("Sign out").click();
  await field("Email").waitFor();
  console.log("PASS: password rotation and operator dashboard scope");
} finally {
  await browser.close();
}
