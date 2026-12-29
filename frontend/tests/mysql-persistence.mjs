import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { localTime } from "../src/shared/format.js";

// Run once with "save", restart only the API, then run with "verify".
const phase = process.argv[2];
const marathi = process.env.DAIRY_TEST_MARATHI === "true";
const baseURL = process.env.DAIRY_TEST_URL;
assert.ok(["save", "verify"].includes(phase));
assert.ok(baseURL && process.env.DAIRY_TEST_PASSWORD && process.env.DAIRY_TEST_EMAIL);
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe",
});
try {
  const page = await browser.newPage({ baseURL });
  page.setDefaultTimeout(15000);
  const field = (name) => page.getByLabel(name, { exact: true });
  const button = (name) => page.getByRole("button", { name, exact: true });
  const get = async (path) => {
    const response = await page.request.get("/api/v1/" + path);
    assert.ok(response.ok(), path);
    return response.json();
  };
  const state = () => get("dairy/workspace");
  const write = async (path, data, method = "POST") => {
    const csrf = await get("auth/csrf");
    const response = await page.request.fetch("/api/v1/dairy/" + path, {
      method, data, headers: { [csrf.headerName]: csrf.token },
    });
    assert.ok(response.ok(), path + " HTTP " + response.status());
  };
  await page.goto("/");
  await field("Email").fill(process.env.DAIRY_TEST_EMAIL);
  await field("Password").fill(process.env.DAIRY_TEST_PASSWORD);
  await button("Sign in").click();
  await page.getByRole("link", { name: "Settings", exact: true }).waitFor();
  const initial = await state();
  assert.equal(initial.settings.receiptMode, "demo", "Use an isolated simulated centre only");
  assert.ok(initial.settings.storage_id);
  const name = "Persistence Test Dairy";
  if (phase === "save") {
    for (const key of ["farmers", "rates", "entries"]) assert.equal(initial[key].length, 0);
    console.log("PASS first administrator login and empty centre");
    await write("admin/settings", { name, defaultChannel: "SMS", notificationsEnabled: true }, "PUT");
    await write("admin/charts", {
      milkType: "Cow",
      effectiveAt: localTime(new Date(Date.now() - 3600000), true),
      rates: [{ fat: 4.5, snf: 8.5, price: 38 }],
    });
    await write("farmers", {
      name: "Synthetic Farmer", farmerNumber: "01", mobile: "0100000001", village: "Test",
      milkType: "Cow", language: marathi ? "mr-IN" : "en-IN", active: true, receiptConsent: true,
    });
    await page.reload();
    await button("Record milk").first().click();
    await field("Farmer").fill("01");
    await field("Quantity").fill("10");
    await field("Fat %").fill("4.5");
    await field("SNF %").fill("8.5");
    await button("Save collection").click();
    await page.getByRole("heading", { name: "Collection receipt" }).waitFor();
    await write("payments", {
      key: crypto.randomUUID(), farmerId: (await state()).farmers[0].id,
      amount: 150, note: "Persistence check",
    });
    for (let i = 0; i < 30; i++) {
      if ((await state()).entries.some((entry) => entry.status === "Simulated")) break;
      await page.waitForTimeout(500);
    }
  }
  const saved = await state();
  assert.equal(saved.settings.centre_name, name);
  assert.equal(saved.farmers.length, 1);
  assert.equal(saved.farmers[0].farmer_code, "01");
  assert.equal(Boolean(saved.farmers[0].receipt_consent), true);
  assert.equal(saved.farmers[0].balance, 230);
  assert.equal(saved.rates.length, 1);
  assert.equal(saved.rates[0].price, 38);
  assert.equal(saved.entries.length, 2);
  assert.equal(saved.entries.find((row) => row.kind === "Payment").amount, -150);
  const milk = saved.entries.find((row) => row.kind === "Collection");
  assert.equal(milk.litres, 10);
  assert.equal(milk.amount, 380);
  assert.equal(milk.status, "Simulated");
  assert.equal(milk.attempts, 1);
  assert.equal(milk.provider_reference, "demo-SMS-" + milk.id);
  assert.ok(milk.message.startsWith(name + "\n"));
  if (marathi) {
    for (const part of ["पाळी", "गाय", "प्रमाण", "10 L", "फॅट", "4.5% / 8.5%", "दर / लिटर",
      "₹38.00", "मिळालेली रक्कम", "एकूण बाकी", "₹380.00"]) {
      assert.ok(milk.message.includes(part), part);
    }
    console.log("PASS Marathi receipt snapshot and pre-payment balance");
  }
  console.log("PASS", phase, "admin, settings, consent, rate, 10 L, credit 380, payment 150, balance 230, one simulated SMS");
} finally {
  await browser.close();
}
