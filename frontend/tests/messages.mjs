import assert from "node:assert/strict";
import { chromium } from "playwright-core";
const baseURL = process.env.DAIRY_TEST_URL;
assert.ok(baseURL, "Use a disposable demo centre only");
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ||
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
});
const page = await browser.newPage({ baseURL, reducedMotion: "reduce" });
page.setDefaultTimeout(11000);
const button = (name) => page.getByRole("button", { name, exact: true });
const field = (name) => page.getByLabel(name, { exact: true });
const link = (name) => page.getByRole("link", { name, exact: true });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
async function write(path, data, status = 200, method = "POST") {
  const csrf = await (await page.request.get("/api/v1/auth/csrf")).json();
  const res = await page.request.fetch("/api/v1/" + path, {
    method,
    data,
    headers: { [csrf.headerName]: csrf.token },
  });
  assert.equal(res.status(), status, path);
  return res;
}
async function login(email, secret) {
  await field("Email").fill(email);
  await field("Password").fill(secret);
  await button("Sign in").click();
  await link("Farmers").click();
  await field("Search farmers").waitFor();
}
const suffix = String(Date.now()).slice(-8),
  mobile = "06" + suffix;
const email = "messages-" + suffix + "@example.test",
  password = crypto.randomUUID();
const farmer = {
  name: "Message Test",
  farmerNumber: suffix,
  mobile,
  village: "Demo",
  milkType: "Both",
  language: "en-IN",
  active: true,
};
const sample = "Milk & payment #1\nदूध संकलन";
async function checkProfile() {
  await button("New collection").waitFor();
  assert.equal(await button("Message farmer").count(), 0);
  assert.equal(await button("Open SMS app").count(), 0);
}
try {
  await page.goto("/");
  await login(process.env.DAIRY_TEST_EMAIL, process.env.DAIRY_TEST_PASSWORD);
  const { id } = await (await write("dairy/farmers", farmer)).json();
  const path = "dairy/farmers/" + id + "/messages";
  const endpoint = "/api/v1/" + path;
  const options = await (await page.request.get(endpoint)).json();
  assert.equal(options.demo, true);
  assert.equal(options.SMS, false);
  assert.equal(options.WhatsApp, false);
  for (const number of [
    "",
    "123456789",
    "12345678901",
    "123456789a",
    "01234 56789",
    "+910123456789",
    "01234-56789",
  ]) {
    await write("dairy/farmers", { ...farmer, mobile: number }, 400);
    await write(
      "dairy/admin/farmers/" + id,
      { ...farmer, mobile: number },
      400,
      "PUT",
    );
  }
  await write(
    "admin/users",
    { name: "Message Operator", email, password },
    201,
  );
  await page.reload();
  await field("Search farmers").fill(mobile);
  await button("View").click();
  await button("Edit").click();
  const input = field("Mobile");
  await input.fill("123");
  await input.pressSequentially("a -()+");
  assert.equal(await input.inputValue(), "123");
  await input.evaluate((el) => {
    const data = new DataTransfer();
    data.setData("text", "45678901");
    el.dispatchEvent(
      new ClipboardEvent("paste", {
        bubbles: true,
        cancelable: true,
        clipboardData: data,
      }),
    );
  });
  assert.equal(await input.inputValue(), "123");
  await button("Save").click();
  await page
    .getByRole("alert")
    .getByText("Enter exactly 10 digits for the mobile number.")
    .or(page.locator("dialog .error"))
    .first()
    .waitFor();
  await input.fill(mobile);
  await input.pressSequentially("9");
  assert.equal(await input.inputValue(), mobile);
  await button("Save").click();
  await page.locator("dialog").waitFor({ state: "hidden" });
  await checkProfile();
  // Retain compatibility checks for authenticated clients of the existing API.
  const payload = {
    channel: "WhatsApp",
    key: crypto.randomUUID(),
    expectedMobile: mobile,
    body: sample,
    consent: true,
  };
  assert.equal(
    (await (await write(path, payload)).json()).outcome,
    "Simulated",
  );
  await write(path, { ...payload, body: "Other" }, 409);
  await write(
    path,
    { ...payload, expectedMobile: "0000000000", key: crypto.randomUUID() },
    409,
  );
  for (const invalid of [
    { body: " " },
    { body: "a".repeat(641) },
    { channel: "Email" },
    { consent: false },
  ]) {
    await write(
      path,
      { ...payload, ...invalid, key: crypto.randomUUID() },
      400,
    );
  }
  await button("Sign out").click();
  await field("Email").waitFor();
  assert.equal((await page.request.get(endpoint)).status(), 401);
  await write(path, payload, 401);
  await login(email, password);
  await field("Search farmers").fill(mobile);
  await button("View").click();
  await write(path, payload, 409);
  await button("Toggle dark theme").click();
  await page.setViewportSize({ width: 320, height: 800 });
  await checkProfile();
  assert.deepEqual(errors, []);
  console.log(
    "PASS both roles, mobile validation, consent, no manual controls, simulated API outcomes, stale contact, replay and expired session",
  );
} finally {
  await browser.close();
}
