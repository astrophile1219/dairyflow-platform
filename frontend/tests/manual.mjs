import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { currentRates, localTime } from "../src/shared/format.js";

import { referenceRates } from "./referenceRates.js";

const baseURL = process.env.DAIRY_TEST_URL;
assert.ok(baseURL, "Set DAIRY_TEST_URL to a disposable test centre.");
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ||
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
});
const context = await browser.newContext({
  baseURL,
  viewport: { width: 1440, height: 940 },
  reducedMotion: "reduce",
});
const page = await context.newPage();
page.setDefaultTimeout(7000);
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));
const btn = (name) => page.getByRole("button", { name, exact: true });
const link = (name) => page.getByRole("link", { name, exact: true });
const field = (name) => page.getByLabel(name, { exact: true });
const state = () =>
  page.evaluate(async () => (await fetch("/api/v1/dairy/workspace")).json());
const dialog = page.getByRole("dialog");
const shots = process.env.DAIRY_TEST_ARTIFACTS;
async function layout(name) {
  for (const width of [1440, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 940 });
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      name + " page " + width,
    );
    if (await dialog.count())
      assert.ok(
        await dialog.evaluate((d) => d.scrollWidth <= d.clientWidth),
        name + " dialog " + width,
      );
    if (shots)
      await page.screenshot({ path: shots + "/" + name + width + ".png" });
  }
  await page.setViewportSize({ width: 1440, height: 940 });
}
try {
  await page.goto("/");
  await field("Email").fill(process.env.DAIRY_TEST_EMAIL);
  await field("Password").fill(process.env.DAIRY_TEST_PASSWORD);
  await btn("Sign in").click();
  await link("Rate charts").click();
  assert.equal(await link("Practice").count(), 0);
  const before = await state();
  await btn("Buffalo").click();
  assert.equal(await btn("Morning").count(), 0);
  assert.equal(await btn("Evening").count(), 0);
  await btn("New chart version").click();
  await btn("CSV").click();
  const csv = field("Fat, SNF, price per litre");
  const upload = (text) =>
    field("Import CSV").setInputFiles({
      name: "test.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(text),
    });
  await upload("FAT / SNF,9,9.0\n6,50,54");
  await dialog.getByRole("alert").waitFor();
  assert.ok(await btn("Publish version").isDisabled());
  await upload("FAT / SNF\t9%\t9.5%\n6%\t52.50\t\n6.5%\t55\t56.25");
  await btn("Keep previous rates").waitFor({ state: "hidden" });
  assert.match(await csv.inputValue(), /52.50/);
  await btn("Matrix").click();
  await field("Adjust prices (%)").fill("2");
  await btn("Apply %").click();
  assert.equal(await field("FAT 6 SNF 9").inputValue(), "53.55");
  assert.equal(await field("FAT 6 SNF 9.5").inputValue(), "");
  await btn("Undo").click();
  assert.equal(await field("FAT 6 SNF 9").inputValue(), "52.50");
  await field("New reading").fill("7");
  await btn("Add").click();
  await field("FAT 7 SNF 9").fill("60.00");
  await field("Effective from").fill(localTime(new Date(), true));
  await layout("matrix");
  await btn("Save draft").click();
  await dialog
    .getByText("Draft saved. Publish to use these rates for collections.")
    .waitFor();
  await btn("Close").click();
  assert.deepEqual((await state()).rates, before.rates);
  await btn("New chart version").click();
  assert.equal(await field("FAT 7 SNF 9").inputValue(), "60.00");
  await btn("Publish version").click();
  await dialog.getByRole("heading", { name: "Review rates" }).waitFor();
  assert.equal(await dialog.locator("tbody tr").count(), 4);
  const download = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Export Excel" }).click();
  const file = await download;
  assert.equal(await file.failure(), null);
  if (shots) await file.saveAs(shots + "/matrix.xlsx");
  await btn("Confirm publish").click();
  await page.getByText("Rates published.", { exact: true }).waitFor();
  await btn("Toggle dark theme").click();
  await layout("chart-dark");
  await btn("Record milk").click();
  await dialog.getByRole("button", { name: "Buffalo", exact: true }).click();
  await dialog.getByRole("button", { name: "Evening", exact: true }).click();
  await dialog.getByLabel("Fat %", { exact: true }).fill("7");
  await dialog.getByLabel("SNF %", { exact: true }).fill("9");
  await dialog.getByLabel("Quantity", { exact: true }).fill("5");
  assert.equal(await dialog.locator(".estimate strong").innerText(), "₹300.00");
  await dialog.getByRole("button", { name: "Morning", exact: true }).click();
  assert.equal(await dialog.locator(".estimate strong").innerText(), "₹300.00");
  await btn("Close").click();
  await link("Farmers").click();
  await btn("Add farmer").click();
  await btn("Save").click();
  const alert = dialog.getByRole("alert");
  assert.match(await alert.innerText(), /required/);
  await field("Farmer ID").fill("30");
  await field("Name").fill("Bad123");
  await btn("Save").click();
  assert.match(await alert.innerText(), /letters/);
  await field("Name").fill("QA Kale");
  const mobile = "0" + String(Date.now()).slice(-9);
  await field("Mobile").fill(mobile);
  const village = dialog.getByLabel("Village", { exact: true });
  await village.fill("123");
  await btn("Save").click();
  assert.match(await alert.innerText(), /place/);
  await village.fill("Demo");
  await dialog.locator("select[name=milkType]").selectOption("Both");
  await btn("Save").click();
  await dialog.waitFor({ state: "hidden" });
  const farmer = (await state()).farmers.find((f) => f.mobile === mobile);
  assert.ok(farmer);
  await link("Rate charts").click();
  for (const [type, samples] of Object.entries(referenceRates)) {
    await btn(type).click();
    await btn("New chart version").click();
    await btn("CSV").click();
    await csv.fill(
      samples
        .map(({ fat, snf, price }) => [fat, snf, price].join(","))
        .join("\n"),
    );
    await btn("Matrix").click();
    await field("Effective from").fill(localTime(new Date(), true));
    await btn("Publish version").click();
    await btn("Confirm publish").click();
    await dialog.waitFor({ state: "hidden" });
    const latest = currentRates(
      (await state()).rates,
      type,
      localTime(new Date(), true),
    );
    assert.equal(latest.length, type === "Cow" ? 84 : 9);
    for (const sample of samples) {
      const row = latest.find(
        (r) => r.fat === sample.fat && r.snf === sample.snf,
      );
      assert.equal(row?.price, sample.price);
    }
  }
  await link("Collections").click();
  const desk = page.locator(".collection-desk");
  for (const [type, fat, snf, price] of [
    ["Cow", "4", "8.5", 41.75],
    ["Buffalo", "6.5", "9.5", 58],
  ]) {
    for (const shift of ["Morning", "Evening"]) {
      await field("Farmer").fill(farmer.farmer_code);
      await desk.getByRole("button", { name: type, exact: true }).click();
      await desk.getByRole("button", { name: shift, exact: true }).click();
      await field("Fat %").fill(fat);
      await field("SNF %").fill(snf);
      await field("Quantity").fill("10.0001");
      await btn("Save collection").click();
      assert.match(await desk.getByRole("alert").innerText(), /three decimal/);
      await field("Quantity").fill("10");
      await desk.locator(".collection-matrix summary").click();
      assert.equal(
        await desk.locator(".matched-rate").innerText(),
        "₹" + price.toFixed(2),
      );
      assert.equal(
        await desk.locator(".estimate strong").innerText(),
        "₹" + (10 * price).toFixed(2),
      );
      if (type === "Cow" && shift === "Morning")
        await layout("collection-chart");
      await btn("Save collection").click();
      await dialog
        .getByRole("heading", { name: "Collection receipt" })
        .waitFor();
      const entry = (await state()).entries.find(
        (e) =>
          e.farmer_id === farmer.id &&
          e.milk_type === type &&
          e.shift_name === shift,
      );
      assert.equal(entry.price, price);
      assert.equal(entry.amount, price * 10);
      await btn("New collection").click();
    }
  }
  const other = await context.newPage();
  await other.goto("/");
  await other.getByRole("heading", { name: "Collection trend" }).waitFor();
  await btn("Sign out").click();
  await other.locator("input[name=password]").waitFor({ timeout: 5000 });
  assert.equal(
    await other.evaluate(() => sessionStorage.getItem("workspace")),
    null,
  );
  assert.deepEqual(errors, []);
  console.log(
    "PASS: validation, 93 shared rates, both shifts, saved amounts, rates, draft reload, bulk adjustment, export, publication, layout and cross-tab logout.",
  );
} finally {
  await browser.close();
}
