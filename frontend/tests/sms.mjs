import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { currentRates, displayDate, localTime } from "../src/shared/format.js";

const baseURL = process.env.DAIRY_TEST_URL;
assert.ok(baseURL, "Use a disposable demo centre only.");
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ||
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
});
const page = await browser.newPage({ baseURL, reducedMotion: "reduce" });
page.setDefaultTimeout(10000);
const field = (name) => page.getByLabel(name, { exact: true });
const button = (name) => page.getByRole("button", { name, exact: true });
const link = (name) => page.getByRole("link", { name, exact: true });
const dialog = page.getByRole("dialog");
const get = async (path) => (await page.request.get("/api/v1/" + path)).json();
const state = () => get("dairy/workspace");
const suffix = String(Date.now()).slice(-8);
const email = "sms-" + suffix + "@example.test";
const password = crypto.randomUUID();
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));

async function post(path, data) {
  const csrf = await get("auth/csrf");
  const response = await page.request.post("/api/v1/" + path, {
    data,
    headers: { [csrf.headerName]: csrf.token },
  });
  assert.ok(response.ok(), path + " " + response.status());
  return response.json();
}

async function toggle(name) {
  const input = field(name);
  const control = input.locator("..").getByRole("button");
  assert.equal(await input.getAttribute("type"), "password");
  await control.click();
  assert.equal(await input.getAttribute("type"), "text");
  await control.click();
  assert.equal(await input.getAttribute("type"), "password");
}

async function login(account, secret, mobile) {
  await field("Email").fill(account);
  await field("Password").fill(secret);
  await toggle("Password");
  if (mobile) await field("Staff mobile (optional)").fill(mobile);
  await button("Sign in").click();
  await link("Overview").click();
  assert.equal((await state()).settings.receiptMode, "demo");
}

async function profile(mobile, name) {
  await button("My profile").click();
  await dialog.getByLabel("Name", { exact: true }).fill(name);
  await field("Staff mobile").fill("abc123");
  await button("Save").click();
  await dialog.getByRole("alert").waitFor();
  await field("Staff mobile").fill(mobile);
  await button("Save").click();
  await dialog.waitFor({ state: "hidden" });
  assert.equal((await get("auth/me")).mobile, "+91" + mobile);
}

async function collect(farmerId) {
  const occurredAt = localTime(new Date(), true);
  const rate = currentRates((await state()).rates, "Cow", occurredAt)[0];
  const data = {
    key: crypto.randomUUID(),
    farmerId,
    occurredAt,
    milkType: "Cow",
    shift: "Morning",
    litres: 5,
    fat: rate.fat,
    snf: rate.snf,
    chartId: rate.id,
    channel: "WhatsApp",
    note: "",
  };
  const { id } = await post("dairy/collections", data);
  assert.equal((await post("dairy/collections", data)).id, id);
  for (let i = 0; i < 20; i++) {
    const rows = (await state()).entries.filter((row) => row.id === id);
    assert.equal(rows.length, 1);
    const row = rows[0];
    assert.equal(row.channel, "SMS");
    if (row.status === "Queued") {
      await page.waitForTimeout(500);
      continue;
    }
    assert.equal(row.status, "Simulated");
    assert.equal(row.attempts, 1);
    assert.equal(row.provider_reference, "demo-SMS-" + id);
    assert.equal(row.weight_kg, null);
    const lines = row.message.split("\n");
    assert.equal(lines[0], "Test Valley Dairy");
    assert.equal(lines[2], "Date           : " + displayDate(occurredAt));
    assert.equal(lines[3], "Shift          : Morning");
    const [, hours, minutes] = occurredAt.match(/T(\d\d):(\d\d)/);
    assert.equal(lines[4], "Time           : " + (+hours % 12 || 12) + ":" + minutes + (+hours < 12 ? " AM" : " PM"));
    assert.equal(lines[5], "Milk Type      : Cow");
    assert.equal(lines[6], "Quantity       : 5 L");
    const quality = (value) => Number(value).toFixed(2).replace(/0$/, "");
    assert.equal(lines[7], "Fat / SNF      : " + quality(row.fat) + "% / " + quality(row.snf) + "%");
    assert.equal(lines[8], "Rate / Litre   : ₹" + row.price.toFixed(2));
    assert.equal(lines[10], "Amount Earned  : ₹" + row.amount.toFixed(2));
    assert.equal(lines[11], "Total Balance  : ₹" + row.balance_after.toFixed(2));
    assert.deepEqual(lines.slice(13), ["Regards,", "Test Administrator"]);
    assert.doesNotMatch(row.message, /DF-|kg|weight|Synthetic Receipt|Test Operator/i);
    assert.equal(row.sender_mobile, undefined);
    return;
  }
  assert.fail("Automatic dispatch did not finish");
}

try {
  await page.goto("/");
  await login(process.env.DAIRY_TEST_EMAIL, process.env.DAIRY_TEST_PASSWORD);
  await profile("0100000001", "Test Administrator");
  await link("Settings").click();
  await field("Centre name").fill("Test Valley Dairy");
  assert.equal(await page.locator('.settings input[name="enabled"]').count(), 0);
  const saved = page.waitForResponse((res) =>
    res.url().endsWith("/dairy/admin/settings") && res.request().method() === "PUT",
  );
  await button("Save").click();
  assert.ok((await saved).ok());
  const { settings } = await state();
  assert.equal(settings.centre_name, "Test Valley Dairy");
  assert.equal("notifications_enabled" in settings, false);
  await button("Change password").click();
  for (const label of [
    "Current password",
    "New password",
    "Confirm new password",
  ])
    await toggle(label);
  await dialog.getByRole("button", { name: "Close", exact: true }).click();
  await link("Staff").click();
  await field("Name").fill("Synthetic Operator");
  await field("Email").fill(email);
  await field("Staff mobile").fill("0100000002");
  await toggle("Password");
  await button("Show password").click();
  await field("Password").fill("short");
  await button("Create operator").click();
  await page.getByRole("alert").filter({ hasText: "12 characters" }).waitFor();
  await field("Password").fill(password);
  const created = page.waitForResponse((response) =>
    response.url().endsWith("/admin/users"),
  );
  await button("Create operator").click();
  assert.equal((await created).status(), 201);
  const farmer = {
    name: "Synthetic Receipt",
    farmerNumber: suffix,
    mobile: "03" + suffix,
    village: "Demo",
    milkType: "Cow",
    language: "en-IN",
    active: true,
  };
  const { id } = await post("dairy/farmers", farmer);
  await collect(id);
  const secondFarmer = await post("dairy/farmers", {
    ...farmer,
    farmerNumber: "1" + suffix,
    mobile: "04" + suffix,
  });
  await collect(secondFarmer.id);
  await postLogout();
  await login(email, password, "0100000002");
  await profile("0100000003", "Test Operator");
  await collect(id);
  assert.deepEqual(errors, []);
  console.log(
    "PASS: sender profiles, password toggles, automatic SMS and replay for both roles.",
  );
} finally {
  await browser.close();
}

async function postLogout() {
  const csrf = await get("auth/csrf");
  const response = await page.request.post("/api/v1/auth/logout", {
    headers: { [csrf.headerName]: csrf.token },
  });
  assert.equal(response.status(), 204);
  await page.goto("/#Overview");
  await page.reload();
}
