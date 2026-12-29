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
const modal = page.getByRole("dialog");
const input = (name) => modal.getByLabel(name, { exact: true });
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
const code = suffix;
const farmer = {
  name: "Synthetic More",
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
async function payment(id, amount, note) {
  await link("Payments").click();
  await button("Record payment").click();
  await input("Farmer").selectOption(String(id));
  await input("Amount").fill(String(amount));
  await input("Notes").fill(note);
  await modal.getByRole("button", { name: "Record payment" }).click();
  await button("Confirm entry").click();
  await modal.waitFor({ state: "hidden" });
  await page
    .locator("tbody tr")
    .filter({ hasText: code })
    .getByText(note, { exact: true })
    .waitFor();
}
try {
  await page.goto("/");
  await signIn(process.env.DAIRY_TEST_EMAIL, process.env.DAIRY_TEST_PASSWORD);
  assert.equal(
    (
      await write("admin/users", {
        name: "Synthetic Operator",
        email,
        password,
      })
    ).status(),
    201,
  );
  const id = (await (await write("dairy/farmers", farmer)).json()).id;
  assert.equal(
    (
      await write("dairy/farmers", { ...farmer, mobile: "02" + suffix })
    ).status(),
    409,
  );
  await page.reload();
  await button("Morning Pending").waitFor();
  await link("Farmers").click();
  await field("Search farmers").fill(code);
  for (const status of ["Inactive", "Active"]) {
    await button("View").click();
    await button("Edit").click();
    await input("Status").selectOption(status);
    await button("Save").click();
    await page
      .locator(".farmer-head .chip")
      .filter({ hasText: new RegExp("^" + status + "$") })
      .waitFor();
    await page.locator(".back-to-directory").click();
    await page.locator("tbody").getByText(status, { exact: true }).waitFor();
  }
  const rate = currentRates(
    (await state()).rates,
    "Cow",
    localTime(new Date(), true),
  )[0];
  const route = "**/api/v1/dairy/collections";
  let attempts = 0,
    key;
  await page.route(route, async (request) => {
    const body = request.request().postDataJSON();
    if (!attempts++) {
      key = body.key;
      const first = await request.fetch();
      assert.equal(first.status(), 200);
      return request.abort("failed");
    }
    assert.equal(body.key, key);
    return request.fulfill({
      status: 503,
      json: { message: "Temporary outage" },
    });
  });
  await button("Record milk").click();
  await input("Farmer").fill(code);
  await button("Morning").click();
  await input("Fat %").fill(String(rate.fat));
  await input("SNF %").fill(String(rate.snf));
  await input("Quantity").fill("5");
  await button("Save collection").click();
  await modal.waitFor({ state: "hidden" });
  await page.locator("nav a").filter({ hasText: "Offline queue" }).click();
  await page.locator("tbody").getByText("Pending sync").waitFor();
  assert.ok(attempts >= 2);
  await page.unroute(route);
  await button("Synchronize").click();
  await page.getByText("All collections synchronized.").waitFor();
  const rows = (await state()).entries.filter((e) => e.farmer_id === id);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].request_key, key);
  assert.equal(
    (await write("dairy/admin/farmers/" + id, undefined, "DELETE")).status(),
    409,
  );
  await link("Reports").click();
  await field("Search collections").fill(code);
  await button("Today").click();
  assert.equal(await field("From Date").inputValue(), dayKey());
  assert.equal(await field("To Date").inputValue(), dayKey());
  assert.equal(
    await page.locator(".calendar-input span").first().innerText(),
    displayDate(dayKey()),
  );
  await page.locator(".report-pie").waitFor();
  await button("Amount").click();
  await button("By farmer").click();
  await page
    .locator(".report tbody")
    .getByText(code, { exact: false })
    .waitFor();
  await button("Individual entries").click();
  await page.locator(".report tbody button").click();
  await modal.locator(".compact-receipt").waitFor();
  assert.ok((await modal.innerText()).includes(code));
  await button("Close").click();
  await payment(id, 1, "Admin settlement");
  await button("Sign out").click();
  await field("Email").waitFor();
  assert.equal((await write("dairy/payments", {})).status(), 401);
  await signIn(email, password);
  assert.equal(await link("Ledger").count(), 0);
  await button("Morning Collected").click();
  await field("Search farmers").fill(code);
  await modal.getByText(farmer.name).waitFor();
  await button("Close").click();
  assert.equal(
    (await write("dairy/admin/farmers/" + id, undefined, "DELETE")).status(),
    403,
  );
  assert.equal((await write("dairy/admin/payments", {})).status(), 403);
  await payment(
    id,
    Number((rows[0].amount - 1).toFixed(2)),
    "Operator settlement",
  );
  const operator = await state();
  assert.ok(
    operator.entries
      .filter((r) => r.kind === "Payment")
      .every((r) => r.note === "Operator settlement"),
  );
  assert.equal(operator.farmers.find((f) => f.id === id).balance, 0);
  await link("Overview").click();
  await button("Record milk").click();
  await input("Farmer").fill(code);
  await input("Fat %").fill(String(rate.fat));
  await input("SNF %").fill(String(rate.snf));
  await input("Quantity").fill("1");
  await page.context().setOffline(true);
  await button("Save collection").click();
  await page.locator("nav a").filter({ hasText: "Offline queue" }).click();
  await page.locator("tbody").getByText("Pending sync").waitFor();
  await page.context().setOffline(false);
  await page.getByText("All collections synchronized.").waitFor();
  const posted = (await state()).entries.find(
    (e) =>
      e.kind === "Collection" &&
      e.farmer_id === id &&
      e.operator_email === email,
  );
  assert.ok(posted);
  await payment(id, posted.amount, "Second operator payment");
  await button("Sign out").click();
  await field("Email").waitFor();
  await page.goto("/");
  await signIn(process.env.DAIRY_TEST_EMAIL, process.env.DAIRY_TEST_PASSWORD);
  await link("Farmers").click();
  await field("Search farmers").fill(code);
  await button("View").click();
  await button("Delete farmer").click();
  await button("Confirm deletion").click();
  await field("Search farmers").waitFor();
  await modal.waitFor({ state: "hidden" });
  const after = await state();
  assert.ok(!after.farmers.some((f) => f.id === id));
  assert.equal(after.entries.filter((e) => e.farmer_id === id).length, 5);
  const replacement = { ...farmer, farmerNumber: "8" + suffix, active: false };
  const registration = await write("dairy/farmers", replacement);
  assert.ok(registration.ok(), "A deleted farmer's mobile must be reusable");
  const newId = (await registration.json()).id;
  assert.notEqual(newId, id);
  assert.equal((await state()).farmers.find((f) => f.id === newId).balance, 0);
  const duplicate = { ...farmer, farmerNumber: "7" + suffix };
  assert.equal((await write("dairy/farmers", duplicate)).status(), 409);
  const activate = await write("dairy/admin/farmers/" + newId, { ...replacement, active: true }, "PUT");
  assert.ok(activate.ok());
  assert.equal((await write("dairy/farmers", duplicate)).status(), 409);
  assert.equal((await state()).entries.filter((e) => e.farmer_id === id).length, 5);
  assert.deepEqual(errors, []);
  console.log(
    "PASS lost acknowledgement, server outage, one journal event, date filters, report views, duplicate ID, status, role boundaries, both payments, attendance and deletion with history.",
  );
} finally {
  await browser.close();
}
