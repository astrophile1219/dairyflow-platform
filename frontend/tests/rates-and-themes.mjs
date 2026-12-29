import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { dayKey, localTime, money, number } from "../src/shared/format.js";

// This test publishes a chart. Set the URL to a disposable QA centre.
const baseURL = process.env.DAIRY_TEST_URL;
assert.ok(baseURL, "Set DAIRY_TEST_URL to a disposable seeded test centre");
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ||
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
});
const page = await browser.newPage({
  baseURL,
  viewport: { width: 1280, height: 900 },
});
const errors = [];
page.on("pageerror", (err) => errors.push(err.message));
// Match the desktop launcher, which dismisses native confirmation prompts.
const publishRequests = [];
page.on("request", (request) => {
  if (
    request.method() === "POST" &&
    new URL(request.url()).pathname === "/api/v1/dairy/admin/charts"
  ) {
    publishRequests.push(request.postDataJSON());
  }
});
const button = (name) => page.getByRole("button", { name, exact: true });
const link = (name) => page.getByRole("link", { name, exact: true });
const dialog = page.getByRole("dialog");
const field = (name) => dialog.getByLabel(name, { exact: true });
const css = (locator, property) =>
  locator.evaluate((el, key) => getComputedStyle(el)[key], property);

try {
  await page.goto("/");
  await page
    .getByLabel("Email", { exact: true })
    .fill(process.env.DAIRY_TEST_EMAIL);
  await page
    .getByLabel("Password", { exact: true })
    .fill(process.env.DAIRY_TEST_PASSWORD);
  await button("Sign in").click();
  await link("Farmers").click();
  for (const theme of ["light", "dark"]) {
    if (theme === "dark") await button("Toggle dark theme").click();
    const search = page.getByRole("textbox", { name: "Search farmers" });
    const wrapper = page.locator(".search").filter({ has: search });
    await search.focus();
    assert.equal(await css(search, "outlineStyle"), "none");
    assert.equal(await css(search, "borderTopWidth"), "0px");
    assert.notEqual(await css(wrapper, "boxShadow"), "none");
    await page.mouse.move(1, 1);
    for (const name of ["Add farmer", "Export CSV"]) {
      const control = button(name);
      const base = await css(control, "backgroundColor");
      await control.hover();
      await page.waitForFunction(
        ({ name, base }) =>
          Array.from(document.querySelectorAll("button")).some(
            (el) =>
              el.textContent.trim() === name &&
              getComputedStyle(el).backgroundColor !== base,
          ),
        { name, base },
      );
      await page.mouse.move(1, 1);
    }
    const select = page.getByRole("combobox", { name: "Status", exact: true });
    await select.selectOption("Active");
    assert.equal(await select.inputValue(), "Active");
    assert.equal(
      await page
        .locator("html")
        .evaluate((el) => getComputedStyle(el).colorScheme),
      theme,
    );
    await button("Add farmer").click();
    await field("Name").focus();
    assert.notEqual(await css(field("Name"), "boxShadow"), "none");
    await field("Milk type").selectOption("Buffalo");
    assert.equal(await field("Milk type").inputValue(), "Buffalo");
    await button("Close").click();
  }
  await link("Rate charts").click();
  await button("New chart version").click();
  await button("CSV").click();
  const csv = field("Fat, SNF, price per litre");
  const at = localTime(new Date(Date.now() - 60000), true);
  await field("Effective from").fill(at);
  await csv.fill("4.50,8.50,38.00\n4.5,8.5,40");
  await button("Publish version").click();
  await dialog
    .getByText("Each fat and SNF pair must appear only once.")
    .waitFor();
  await csv.fill("fat,snf,price\n4.50,8.50,38.00\n\n");
  await button("Save draft").click();
  await dialog
    .getByText("Draft saved. Publish to use these rates for collections.")
    .waitFor();
  await page.reload();
  await button("New chart version").click();
  await button("CSV").click();
  assert.equal(await csv.inputValue(), "fat,snf,price\n4.50,8.50,38.00\n\n");
  assert.equal(
    ((await field("Effective from").inputValue()) + ":00").slice(0, 19),
    at,
  );
  await button("Publish version").click();
  await dialog.getByRole("heading", { name: "Review rates" }).waitFor();
  await dialog.getByText("Cow", { exact: true }).waitFor();
  await dialog.getByText("₹38.00", { exact: true }).waitFor();
  assert.equal(publishRequests.length, 0);
  await dialog.getByRole("button", { name: "Edit", exact: true }).click();
  assert.equal(await csv.inputValue(), "fat,snf,price\n4.50,8.50,38.00\n\n");
  await button("Publish version").click();
  await button("Confirm publish").click();
  await page.getByText("Rates published.", { exact: true }).waitFor();
  assert.equal(publishRequests.length, 1);
  assert.deepEqual(publishRequests[0].rates, [
    { fat: 4.5, snf: 8.5, price: 38 },
  ]);
  const id = await page
    .getByLabel("Chart version", { exact: true })
    .inputValue();
  assert.ok(Number(id) > 0);
  await page.reload();
  await page.locator("table").getByText("₹38.00", { exact: true }).waitFor();
  assert.equal(
    await page.getByLabel("Chart version", { exact: true }).inputValue(),
    id,
  );
  await button("New chart version").click();
  await button("CSV").click();
  assert.equal((await csv.inputValue()).trim(), "4.5,8.5,38");
  await field("Effective from").fill(at);
  await button("Publish version").click();
  await button("Confirm publish").click();
  await dialog
    .getByRole("alert")
    .getByText(
      "A version already starts at this time. Choose another effective time.",
    )
    .waitFor();
  await dialog.getByRole("button", { name: "Edit", exact: true }).click();
  await button("Close").click();
  await button("Record milk").click();
  await field("Quantity").fill("10");
  await field("Fat %").fill("6");
  await field("SNF %").fill("8");
  await dialog.getByText("No published price for these readings.").waitFor();
  assert.ok(await button("Save collection").isDisabled());
  await field("Approved readings").selectOption("4.5,8.5");
  await dialog.getByText("₹380.00", { exact: true }).waitFor();
  await field("Date and time").fill("2001-01-01T00:00");
  await dialog
    .getByText("No published chart covers this milk type and collection time.")
    .waitFor();
  assert.ok(await button("Save collection").isDisabled());
  await page.setViewportSize({ width: 390, height: 844 });
  assert.ok(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth));
  await page.emulateMedia({ reducedMotion: "reduce" });
  assert.equal(await css(dialog, "animationName"), "none");
  await button("Close").click();
  assert.equal(await button("Set formulas").count(), 0);
  assert.equal(
    await page.getByText("Milk pricing", { exact: true }).count(),
    0,
  );
  // Existing formula versions must still support historical collections.
  const csrf = await (await page.request.get("/api/v1/auth/csrf")).json();
  const legacy = await page.request.post("/api/v1/dairy/admin/pricing", {
    headers: { [csrf.headerName]: csrf.token },
    data: {
      effectiveAt: localTime(new Date(), true),
      formulas: [
        {
          milkType: "Cow",
          basePrice: 40,
          baseFat: 4,
          baseSnf: 8,
          fatStep: 0.5,
          snfStep: 0.2,
        },
        {
          milkType: "Buffalo",
          basePrice: 54,
          baseFat: 6,
          baseSnf: 8.5,
          fatStep: 0.4,
          snfStep: 0.3,
        },
      ],
    },
  });
  assert.ok(legacy.ok(), await legacy.text());
  await page.reload();
  const state = () =>
    page.evaluate(async () => (await fetch("/api/v1/dairy/workspace")).json());
  const before = await state();
  const farmer = before.farmers.find((f) => f.mobile === "0000000000");
  const amount = dialog.locator(".estimate strong");
  await button("Record milk").click();
  await field("Farmer").fill(farmer.name);
  await field("Quantity").fill("10");
  await field("Fat %").fill("4");
  await field("SNF %").fill("7");
  assert.equal(await amount.innerText(), "₹380.00");
  assert.equal(await field("Approved readings").count(), 0);
  await field("Fat %").fill("6");
  assert.equal(await amount.innerText(), "₹480.00");
  await field("SNF %").fill("8");
  assert.equal(await amount.innerText(), "₹500.00");
  await dialog.getByRole("button", { name: "Evening", exact: true }).click();
  assert.equal(await amount.innerText(), "₹500.00");
  await button("Save collection").click();
  await dialog.getByRole("heading", { name: "Collection receipt" }).waitFor();
  const previousIds = new Set(before.entries.map((entry) => entry.id));
  const cow = (await state()).entries.find(
    (entry) => !previousIds.has(entry.id) && entry.farmer_id === farmer.id,
  );
  assert.equal(cow.price, 50);
  assert.equal(cow.amount, 500);
  assert.match(cow.message, /Fat \/ SNF\s+: 6\.0% \/ 8\.0%/);
  assert.match(cow.message, /Quantity\s+: 10 L/);
  assert.match(cow.message, /Rate \/ Litre\s+: ₹50\.00/);
  assert.match(cow.message, /Amount Earned\s+: ₹500\.00/);
  await button("Close").click();
  await button("Record milk").click();
  await dialog.getByRole("button", { name: "Buffalo", exact: true }).click();
  await field("Farmer").fill(farmer.name);
  await field("Quantity").fill("10");
  await field("Fat %").fill("6.25");
  await field("SNF %").fill("8.45");
  assert.equal(await field("CLR").count(), 0);
  assert.equal(await amount.innerText(), "₹548.50");
  await dialog.getByRole("button", { name: "Morning", exact: true }).click();
  assert.equal(await amount.innerText(), "₹548.50");
  await page.context().setOffline(true);
  await button("Save collection").click();
  await page
    .getByText("Collection saved on this device for synchronization.")
    .waitFor();
  await page.reload();
  await button("Record milk").waitFor();
  await page.context().setOffline(false);
  let after, buffalo;
  for (let attempt = 0; attempt < 25; attempt++) {
    after = await state();
    buffalo = after.entries.find(
      (e) =>
        e.id > cow.id && e.farmer_id === farmer.id && e.milk_type === "Buffalo",
    );
    if (buffalo) break;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  assert.ok(buffalo, "Offline buffalo collection did not synchronize");
  assert.equal(buffalo.price, 54.85);
  assert.equal(buffalo.clr, undefined);
  assert.equal(buffalo.amount, 548.5);
  assert.equal(buffalo.balance_after, farmer.balance + 1048.5);
  assert.equal(after.entries.length, before.entries.length + 2);
  await page.setViewportSize({ width: 1280, height: 900 });
  await link("Collections").click();
  const desk = page.locator(".collection-desk");
  const entry = (label) => desk.getByLabel(label, { exact: true });
  await entry("Farmer").fill(farmer.farmer_code);
  await desk
    .locator(".farmer-match")
    .filter({ hasText: farmer.name })
    .waitFor();
  await button("Cow").click();
  await entry("Farmer").press("Enter");
  assert.ok(
    await entry("Fat %").evaluate((el) => el === document.activeElement),
  );
  await entry("Fat %").fill("3.4");
  await entry("Fat %").press("Enter");
  assert.ok(
    await entry("SNF %").evaluate((el) => el === document.activeElement),
  );
  await entry("SNF %").fill("8.7");
  await entry("SNF %").press("Enter");
  assert.ok(
    await entry("Quantity").evaluate((el) => el === document.activeElement),
  );
  await entry("Quantity").fill("18.3");
  assert.equal(await entry("CLR").count(), 0);
  assert.equal(await desk.locator(".estimate b").innerText(), "₹38.40");
  assert.equal(await desk.locator(".estimate strong").innerText(), "₹702.72");
  await page.evaluate(() => {
    window.printCount = 0;
    window.print = () => window.printCount++;
  });
  await button("Save & print").click();
  await dialog.getByRole("heading", { name: "Collection receipt" }).waitFor();
  const receipt = await dialog.locator(".compact-receipt header b").innerText();
  await page.waitForFunction(() => window.printCount === 1);
  await page.emulateMedia({ media: "print" });
  await page.locator(".milk-slip").filter({ hasText: "SNF" }).waitFor();
  assert.equal(await page.locator(".sidebar").isVisible(), false);
  await page.emulateMedia({ media: "screen" });
  await button("Print receipt").click();
  assert.equal(await page.evaluate(() => window.printCount), 2);
  await button("New collection").click();
  assert.equal(await entry("Farmer").inputValue(), "");
  await entry("Farmer").fill(farmer.name);
  await desk.locator(".repeat-warning").waitFor();
  await desk
    .locator(".farmer-match")
    .filter({ hasText: farmer.name })
    .waitFor();
  await button("Clear").click();
  await page.reload();
  await page.getByLabel("Search collections").fill(receipt);
  const logged = page.locator(".collection-log tbody tr");
  await logged.getByText("₹702.72").waitFor();
  assert.equal(await logged.locator("td").count(), 10);
  assert.equal(await logged.count(), 1);
  assert.equal((await state()).entries.length, after.entries.length + 1);
  const download = page.waitForEvent("download");
  await button("Export all to Excel").click();
  const file = await download;
  assert.match(file.suggestedFilename(), /^DairyFlow-collections-.*\.xlsx$/);
  assert.equal(await file.failure(), null);
  await link("Overview").click();
  const posted = await state();
  for (const shift of ["Morning", "Evening"]) {
    const rows = posted.entries.filter(
      (r) =>
        r.kind === "Collection" &&
        !r.reversed_by &&
        r.occurred_at.startsWith(dayKey()) &&
        r.shift_name === shift,
    );
    const summary = page
      .locator(".shift-overview button")
      .filter({ hasText: shift });
    const litres = rows.reduce((sum, r) => sum + r.litres, 0);
    await summary.getByText(number(litres) + " L", { exact: true }).waitFor();
    await summary
      .getByText(money(rows.reduce((sum, r) => sum + r.amount, 0)), {
        exact: true,
      })
      .waitFor();
    await summary.click();
    await page.locator(".collection-log").waitFor();
    assert.equal(
      await desk
        .getByRole("button", { name: shift, exact: true })
        .getAttribute("aria-pressed"),
      "true",
    );
    assert.equal(
      await page
        .getByRole("combobox", { name: "Shift", exact: true })
        .inputValue(),
      shift,
    );
    assert.ok(
      (
        await page
          .locator(".collection-log tbody td:nth-child(3)")
          .allTextContents()
      ).every((value) => value === shift),
    );
    await link("Overview").click();
  }
  await link("Ledger").click();
  await button("Record payment").click();
  await field("Farmer").selectOption(String(farmer.id));
  await field("Amount").fill("10");
  await field("Notes").fill("QA voucher");
  await dialog.getByRole("button", { name: "Record payment" }).click();
  await dialog.getByText("Payment · -₹10.00").waitFor();
  await button("Edit").click();
  assert.equal(await field("Notes").inputValue(), "QA voucher");
  await field("Amount").fill("12");
  await dialog.getByRole("button", { name: "Record payment" }).click();
  assert.equal((await state()).entries.length, posted.entries.length);
  await button("Confirm entry").click();
  await dialog.waitFor({ state: "hidden" });
  await button("Ledger adjustment").click();
  await field("Farmer").selectOption(String(farmer.id));
  await field("Entry").selectOption("Adjustment");
  await field("Amount").fill("-5");
  await field("Notes").fill("QA deduction");
  await button("Post entry").click();
  await dialog.getByText("Adjustment · -₹5.00").waitFor();
  await page.route(
    "**/api/v1/dairy/workspace",
    (route) => route.fulfill({ status: 503, body: "Unavailable" }),
    { times: 1 },
  );
  await button("Confirm entry").click();
  await dialog.waitFor({ state: "hidden" });
  await page.getByText("Entry saved. Refresh the ledger to see it.").waitFor();
  await button("Retry").click();
  await button("Retry").waitFor({ state: "hidden" });
  const final = await state();
  assert.equal(final.entries.length, posted.entries.length + 2);
  const balance = (workspace) =>
    workspace.farmers.find((f) => f.id === farmer.id).balance;
  assert.equal(money(balance(final)), money(balance(posted) - 17));
  await link("Collections").click();
  await page.setViewportSize({ width: 390, height: 844 });
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  assert.deepEqual(errors, []);
  console.log(
    "PASS: themes, charts, formulas, offline pricing, no CLR, keyboard entry, printing, repeat warning, Excel, shift summaries and ledger confirmations.",
  );
} finally {
  await browser.close();
}
