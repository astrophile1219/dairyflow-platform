import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { dayKey } from "../src/shared/format.js";

const baseURL = process.env.DAIRY_TEST_URL;
const dir = process.env.DAIRY_TEST_ARTIFACTS;
assert.ok(baseURL, "Use a disposable test centre");
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ||
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
});
const page = await browser.newPage({
  baseURL,
  reducedMotion: "reduce",
  viewport: { width: 1360, height: 960 },
});
page.setDefaultTimeout(15000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const dialog = page.getByRole("dialog");
const field = (name) => dialog.getByLabel(name, { exact: true });
const button = (name) => page.getByRole("button", { name, exact: true });
const link = (name) => page.getByRole("link", { name, exact: true });
const workspace = async () =>
  (await page.request.get("/api/v1/dairy/workspace")).json();
async function login(email, password) {
  await page.goto("/");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await button("Sign in").click();
  await link("Farmers").waitFor();
}
async function pdf(name, count) {
  const wait = page.waitForEvent("download");
  await button("Download PDF").click();
  const file = await wait;
  if (dir) await file.saveAs(dir + "/" + name + ".pdf");
  const chunks = [];
  for await (const data of await file.createReadStream()) chunks.push(data);
  const bytes = Buffer.concat(chunks);
  assert.equal(bytes.toString("ascii", 0, 4), "%PDF");
  assert.equal(
    bytes.toString("latin1").match(/\/Type\s*\/Page\b/g)?.length,
    count,
  );
}
async function generate(language, from) {
  await field("From Date").fill(from);
  await field("To Date").fill(dayKey());
  await field("Receipt language").selectOption(language);
  await button("Preview receipts").click();
  await dialog.locator("svg.payment-sheet").waitFor();
}
try {
  await login(process.env.DAIRY_TEST_EMAIL, process.env.DAIRY_TEST_PASSWORD);
  const { farmers, settings } = await workspace();
  assert.equal(settings.receiptMode, "demo");
  assert.ok(farmers.length > 1);
  const first = farmers.find((f) => f.name === "Asha Patil") || farmers[0];
  await link("Payments").click();
  await button("Payment receipts").click();
  await field("From Date").fill(dayKey(1));
  assert.ok(await button("Preview receipts").isDisabled());
  await field("Farmer").selectOption(String(first.id));
  await generate("mr-IN", dayKey(-9));
  const sheet = dialog.locator("svg.payment-sheet");
  const preview = await sheet.textContent();
  for (const label of [
    "सकाळ",
    "संध्याकाळ",
    "निव्वळ देय",
    first.name,
    first.farmer_code,
    settings.centre_name,
  ])
    assert.ok(preview.includes(label), label);
  assert.equal(
    (await sheet.locator("text").allTextContents()).filter((v) =>
      /^\d{2}\/\d{2}\/\d{4}$/.test(v),
    ).length,
    10,
  );
  if (dir) await dialog.screenshot({ path: dir + "/dialog.png" });
  await pdf("single-mr", 1);
  await generate("kn-IN", dayKey(-30));
  assert.match(await sheet.textContent(), /ಬೆಳಿಗ್ಗೆ/);
  await button("Next").click();
  assert.match(await sheet.textContent(), /ನಿವ್ವಳ ಪಾವತಿ/);
  await pdf("long-kn", 2);
  await field("Farmer").selectOption("");
  await generate("en-IN", dayKey(-9));
  await pdf("all-en", farmers.length);
  await page.evaluate(() => {
    window.print = () => {
      window.printCalled = true;
    };
  });
  await button("Print (" + farmers.length + ")").click();
  assert.ok(await page.evaluate(() => window.printCalled));
  const printed = page.locator(".receipt-printout .payment-sheet");
  assert.equal(await printed.count(), farmers.length);
  for (const [i, f] of farmers.entries())
    assert.equal(
      await printed.nth(i).getAttribute("aria-label"),
      f.name + " · " + f.farmer_code,
    );
  const print = await page.pdf({
    preferCSSPageSize: true,
    printBackground: true,
    ...(dir ? { path: dir + "/printed.pdf" } : {}),
  });
  assert.equal(
    print.toString("latin1").match(/\/Type\s*\/Page\b/g)?.length,
    farmers.length,
  );
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  await page.keyboard.press("Escape");
  const email = "cash-" + Date.now() + "@example.test",
    password = crypto.randomUUID();
  const csrf = await (await page.request.get("/api/v1/auth/csrf")).json();
  const created = await page.request.post("/api/v1/admin/users", {
    data: { name: "Receipt Operator", email, password },
    headers: { [csrf.headerName]: csrf.token },
  });
  assert.equal(created.status(), 201);
  await button("Sign out").click();
  await page.getByLabel("Email", { exact: true }).waitFor();
  await login(email, password);
  await link("Farmers").click();
  await page.getByLabel("Search farmers").fill(first.mobile);
  await button("View").click();
  await button("Payment receipt").click();
  assert.equal(await field("Farmer").inputValue(), String(first.id));
  await generate("en-IN", dayKey(-9));
  await pdf("single-operator", 1);
  await page.setViewportSize({ width: 360, height: 760 });
  assert.ok(
    await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
  );
  if (dir) await page.screenshot({ path: dir + "/mobile.png" });
  assert.deepEqual(errors, []);
  console.log(
    "PASS single and bulk, inclusive days, three languages, browser print, PDF pagination, operator, mobile",
    farmers.length,
  );
} finally {
  await browser.close();
}
