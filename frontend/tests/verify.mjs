import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright-core";

const baseURL = process.env.DAIRY_TEST_URL;
assert.ok(baseURL, "Set DAIRY_TEST_URL to a disposable test centre.");
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ||
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
  headless: true,
});
const context = await browser.newContext({
  baseURL,
  reducedMotion: "reduce",
  viewport: { width: 1440, height: 1000 },
});
const page = await context.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const shot =
  process.env.DAIRY_TEST_ARTIFACTS ||
  fileURLToPath(new URL("../../.local/screenshots/", import.meta.url));
await mkdir(shot, { recursive: true });
async function api(path, method = "GET", body) {
  const response = await page.evaluate(
    async ({ path, method, body }) => {
      const url = "/api/v1";
      const headers = {};
      if (method !== "GET") {
        const csrf = await (await fetch(url + "/auth/csrf")).json();
        headers[csrf.headerName] = csrf.token;
        headers["Content-Type"] = "application/json";
      }
      const r = await fetch(url + path, {
        method,
        headers,
        body: body ? JSON.stringify(body) : undefined,
      });
      return { status: r.status, data: await r.json().catch(() => null) };
    },
    { path, method, body },
  );
  return response;
}
try {
  await page.goto("/");
  await page
    .getByLabel("Email", { exact: true })
    .fill(process.env.DAIRY_TEST_EMAIL);
  await page
    .getByLabel("Password", { exact: true })
    .fill(process.env.DAIRY_TEST_PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByRole("heading", { name: "Collection trend" }).waitFor();
  const workspace = await api("/dairy/workspace");
  assert.equal(workspace.status, 200);
  assert.ok(workspace.data.intake.length > 0);
  assert.match(workspace.data.intake[0].day, /^\d{4}-\d{2}-\d{2}$/);
  await page.getByRole("button", { name: "Last 7 days", exact: true }).click();
  assert.ok(
    await page
      .locator(".bar")
      .evaluateAll((bars) =>
        bars.some((b) => b.getBoundingClientRect().height > 0),
      ),
  );
  for (const name of [
    "Rate charts",
    "Ledger",
    "Receipts",
    "Reports",
    "Offline queue",
    "Staff",
    "Audit log",
    "Settings",
    "Overview",
  ]) {
    await page.getByRole("link", { name, exact: true }).click();
    await page
      .getByRole("heading", {
        name: name === "Overview" ? "Centre overview" : name,
        exact: true,
        level: 1,
      })
      .waitFor();
  }
  for (const width of [1440, 1024, 768, 390]) {
    await page.setViewportSize({ width, height: 900 });
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
      "Page overflow at " + width,
    );
    await page.screenshot({
      path: join(shot, "dashboard-" + width + ".png"),
      fullPage: true,
    });
  }
  await page.getByRole("button", { name: "Open navigation" }).click();
  await page.getByRole("link", { name: "Farmers", exact: true }).click();
  await page.getByRole("button", { name: "Add farmer" }).click();
  await page.getByLabel("Farmer ID").fill("20");
  const national = "0" + String(Date.now()).slice(-9);
  const mobile = national;
  const name = "QA Supplier Patil";
  await page.getByLabel("Name", { exact: true }).fill(name);
  const mobileField = page
    .getByRole("dialog")
    .getByLabel("Mobile", { exact: true });
  await mobileField.fill("123");
  await page
    .getByRole("dialog")
    .getByLabel("Village", { exact: true })
    .fill("Demo");
  assert.equal(await page.locator("dialog input[name=receiptConsent]").count(), 0);
  await page.locator("dialog select[name=language]").selectOption("mr-IN");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page
    .getByRole("alert")
    .filter({ hasText: "Enter exactly 10 digits for the mobile number." })
    .waitFor();
  await mobileField.fill(mobile);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page
    .getByRole("status")
    .filter({ hasText: /Farmer registered · \d+/ })
    .waitFor();
  await page.reload();
  await page.getByRole("textbox", { name: "Search farmers" }).fill(mobile);
  await page.getByText(name, { exact: true }).waitFor();
  const farmer = (await api("/dairy/workspace")).data.farmers.find(
    (f) => f.mobile === mobile,
  );
  assert.equal(farmer.name, name);
  assert.equal(farmer.farmer_code, "20");
  await page.getByRole("button", { name: "Add farmer" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Farmer ID").fill("21");
  await dialog.getByLabel("Name", { exact: true }).fill(name);
  await dialog.getByLabel("Mobile", { exact: true }).fill(mobile);
  await dialog.getByLabel("Village", { exact: true }).fill("Demo");
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await dialog
    .getByRole("alert")
    .filter({ hasText: "A farmer with this mobile number already exists." })
    .waitFor();
  assert.equal(
    (await api("/dairy/workspace")).data.farmers.filter(
      (f) => f.mobile === mobile,
    ).length,
    1,
  );
  await dialog.getByRole("button", { name: "Close", exact: true }).click();
  await page.getByRole("button", { name: "Record milk", exact: true }).click();
  await page.getByLabel("Farmer", { exact: true }).fill(name);
  await page.getByLabel("Quantity", { exact: true }).fill("12.500");
  assert.equal(await page.getByLabel("Weight", { exact: true }).count(), 0);
  await page.getByLabel("Fat %", { exact: true }).fill("4.5");
  await page.getByLabel("SNF %", { exact: true }).fill("8.5");
  assert.equal(await dialog.getByLabel("CLR").count(), 0);
  await page.locator("dialog .language select").selectOption("mr-IN");
  assert.equal(
    await dialog.getByLabel("प्रमाण", { exact: true }).inputValue(),
    "12.500",
  );
  await page.locator("dialog .language select").selectOption("en-IN");
  await page.getByRole("button", { name: "Save collection" }).click();
  await page.getByRole("heading", { name: "Collection receipt" }).waitFor();
  let state = (await api("/dairy/workspace")).data;
  const row = state.entries.find((r) => r.farmer_id === farmer.id);
  assert.equal(+row.amount, 475);
  assert.equal(+row.balance_after, 475);
  assert.equal(row.weight_kg, null);
  assert.match(row.message, /प्रमाण\s+: 12\.5 L/);
  assert.match(row.message, /फॅट \/ SNF\s+: 4\.5% \/ 8\.5%/);
  assert.doesNotMatch(row.message, /DF-|kg|वजन/);
  assert.equal(row.clr, undefined);
  assert.doesNotMatch(row.message, /CLR/);
  const body = {
    key: row.request_key,
    farmerId: farmer.id,
    occurredAt: row.occurred_at,
    milkType: "Cow",
    shift: "Morning",
    litres: 12.5,
    fat: 4.5,
    snf: 8.5,
    chartId: row.chart_id,
    channel: "SMS",
    note: "",
  };
  assert.equal(row.channel, "SMS");
  const replay = await api("/dairy/collections", "POST", body);
  assert.equal(replay.status, 200, JSON.stringify(replay));
  assert.equal(replay.data.id, row.id);
  for (const weightKg of [12.835, 12.83]) {
    assert.equal(
      (await api("/dairy/collections", "POST", { ...body, weightKg })).status,
      409,
    );
  }
  for (const weightKg of [0, -1, 0.0001, 1000000]) {
    assert.equal(
      (await api("/dairy/collections", "POST", { ...body, weightKg })).status,
      400,
    );
  }
  assert.equal(
    (await api("/dairy/collections", "POST", { ...body, fat: 4.6 })).status,
    409,
  );
  assert.equal(
    (await api("/dairy/collections", "POST", { ...body, litres: 13 })).status,
    409,
  );
  assert.equal(
    (
      await api("/dairy/collections", "POST", {
        ...body,
        key: crypto.randomUUID(),
        snf: 7.99,
      })
    ).status,
    409,
  );
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await page.getByRole("button", { name: "Record milk", exact: true }).click();
  await page.getByRole("button", { name: "Buffalo", exact: true }).click();
  await page.getByRole("button", { name: "Evening", exact: true }).click();
  await page.getByLabel("Farmer", { exact: true }).fill(name);
  await page.getByLabel("Quantity", { exact: true }).fill("10");
  await page.getByLabel("Fat %", { exact: true }).fill("6.5");
  await page.getByLabel("SNF %", { exact: true }).fill("8.5");
  await context.setOffline(true);
  await page.getByRole("button", { name: "Save collection" }).click();
  await page
    .getByText("Collection saved on this device for synchronization.")
    .waitFor();
  await page.reload();
  await page.getByRole("heading", { name: "Farmers", exact: true }).waitFor();
  await context.setOffline(false);
  for (let attempt = 0; attempt < 25; attempt++) {
    state = (await api("/dairy/workspace")).data;
    if (state.entries.filter((e) => e.farmer_id === farmer.id).length === 2)
      break;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  const mine = state.entries.filter((r) => r.farmer_id === farmer.id);
  assert.equal(mine.length, 2);
  assert.equal(+mine.find((e) => e.milk_type === "Buffalo").amount, 540);
  const payment = {
    key: crypto.randomUUID(),
    farmerId: farmer.id,
    amount: 200,
    note: "QA payment",
  };
  assert.equal(
    (await api("/dairy/admin/payments", "POST", payment)).status,
    200,
  );
  assert.equal(
    (await api("/dairy/admin/payments", "POST", payment)).status,
    200,
  );
  state = (await api("/dairy/workspace")).data;
  assert.equal(+state.farmers.find((f) => f.id === farmer.id).balance, 815);
  const originalPayment = state.entries.find(
    (r) => r.request_key === payment.key,
  );
  const reversal = {
    key: crypto.randomUUID(),
    farmerId: farmer.id,
    kind: "Reversal",
    reversesId: originalPayment.id,
    amount: null,
    reason: "QA reversal",
  };
  assert.equal(
    (await api("/dairy/admin/adjustments", "POST", reversal)).status,
    200,
  );
  assert.equal(
    (await api("/dairy/admin/adjustments", "POST", reversal)).status,
    200,
  );
  assert.equal(
    (
      await api("/dairy/admin/adjustments", "POST", {
        ...reversal,
        key: crypto.randomUUID(),
      })
    ).status,
    409,
  );
  assert.equal(
    (await api("/dairy/workspace")).data.farmers.find((f) => f.id === farmer.id)
      .balance,
    1015,
  );
  const later = new Date();
  later.setFullYear(later.getFullYear() + 5);
  const scheduled = await api("/dairy/admin/charts", "POST", {
    milkType: "Cow",
    effectiveAt: later.toISOString().slice(0, 19),
    rates: [{ fat: 4.5, snf: 8.5, price: 40 }],
  });
  assert.equal(scheduled.status, 200);
  assert.equal(
    (await api("/dairy/workspace")).data.entries.find((e) => e.id === row.id)
      .price,
    38,
  );
  assert.ok(
    (await api("/dairy/admin/audit")).data.some(
      (a) => a.operation === "Reversal",
    ),
  );
  assert.equal(
    (
      await api("/dairy/admin/farmers/" + farmer.id, "PUT", {
        name,
        mobile,
        village: "Demo",
        milkType: "Both",
        language: "mr-IN",
        active: false,
      })
    ).status,
    200,
  );
  await page
    .getByRole("combobox", { name: "Language", exact: true })
    .selectOption("kn-IN");
  assert.equal(await page.locator("html").getAttribute("lang"), "kn-IN");
  const operatorEmail = "operator-" + mobile + "@dairyflow.test",
    operatorPassword = crypto.randomUUID();
  assert.equal(
    (
      await api("/admin/users", "POST", {
        email: operatorEmail,
        name: "QA Operator",
        password: operatorPassword,
      })
    ).status,
    201,
  );
  await api("/auth/logout", "POST");
  assert.equal((await api("/dairy/workspace")).status, 401);
  assert.equal((await api("/dairy/admin/drafts")).status, 401);
  const formula = {
    effectiveAt: row.occurred_at,
    formulas: [
      {
        milkType: "Cow",
        baseFat: 4,
        baseSnf: 8,
        basePrice: 40,
        fatStep: 0.5,
        snfStep: 0.2,
      },
    ],
  };
  assert.equal(
    (await api("/dairy/admin/pricing", "POST", formula)).status,
    401,
  );
  assert.equal(
    (
      await api("/auth/login", "POST", {
        email: operatorEmail,
        password: operatorPassword,
      })
    ).status,
    200,
  );
  assert.equal((await api("/dairy/admin/audit")).status, 403);
  assert.equal((await api("/dairy/admin/drafts")).status, 403);
  assert.equal(
    (await api("/dairy/admin/pricing", "POST", formula)).status,
    403,
  );
  assert.equal(
    (await api("/dairy/admin/payments", "POST", payment)).status,
    403,
  );
  assert.equal((await api("/dairy/workspace")).status, 200);
  await page.reload();
  await page.locator(".hamburger").waitFor();
  await page
    .getByRole("combobox", { name: "Language", exact: true })
    .selectOption("en-IN");
  await page.getByRole("button", { name: "Add farmer" }).click();
  await dialog.getByLabel("Farmer ID").fill("125");
  const operatorFarmerName = "QA Operator Desai";
  const operatorMobile = "1" + national.slice(1);
  await dialog.getByLabel("Name", { exact: true }).fill(operatorFarmerName);
  await dialog.getByLabel("Mobile", { exact: true }).fill(operatorMobile);
  await dialog.getByLabel("Village", { exact: true }).fill("Demo");
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await page
    .getByRole("status")
    .filter({ hasText: /Farmer registered · \d+/ })
    .waitFor();
  await page.reload();
  await page
    .getByRole("textbox", { name: "Search farmers" })
    .fill(operatorMobile);
  await page.getByText(operatorFarmerName, { exact: true }).waitFor();
  await page.getByText("125", { exact: true }).waitFor();
  await context.clearCookies();
  await page.reload();
  await page.locator("input[name=password]").waitFor();
  assert.equal(
    await page.evaluate(() => sessionStorage.getItem("workspace")),
    null,
  );
  assert.deepEqual(errors, []);
  console.log(
    "PASS: desktop/mobile layout, session, registration, cow and buffalo pricing, retry safety, localized receipt, offline reload and sync, payment and balance.",
  );
} catch (error) {
  console.error((await page.locator("body").innerText()).slice(-1800));
  throw error;
} finally {
  await browser.close();
}
