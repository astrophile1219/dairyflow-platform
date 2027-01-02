import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { dayKey, money, number } from "../src/shared/format.js";
const baseURL = process.env.DAIRY_TEST_URL;
assert.ok(baseURL, "Use a synthetic test centre.");
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ||
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
});
const page = await browser.newPage({
  baseURL,
  viewport: { width: 1440, height: 900 },
});
page.setDefaultTimeout(6000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (msg) => {
  if (msg.type() === "error" && !msg.text().includes("401"))
    errors.push(msg.location().url + " " + msg.text());
});
page.on("response", (res) => {
  if (res.status() >= 400 && !res.url().endsWith("/auth/me"))
    errors.push(res.url() + " " + res.status());
});
const btn = (name) => page.getByRole("button", { name, exact: true });
const toggle = page.locator(".hamburger");
const assertLayout = async (name) => {
  const bad = await page.evaluate(() => {
    const issues = [];
    if (document.documentElement.scrollWidth > innerWidth)
      issues.push("document");
    for (const el of document.querySelectorAll(
      "dialog[open],.panel,.content,.topbar,.metric,.attendance-grid article,.modal-head,.form-grid,.collection-desk .field,.collection-desk .seg",
    )) {
      if (el.scrollWidth > el.clientWidth + 1)
        issues.push(el.className || el.tagName);
    }
    return issues;
  });
  assert.deepEqual(bad, [], name + " " + page.viewportSize().width);
};
async function signIn() {
  await page.goto("/");
  await page
    .getByLabel("Email", { exact: true })
    .fill(process.env.DAIRY_TEST_EMAIL);
  await page
    .getByLabel("Password", { exact: true })
    .fill(process.env.DAIRY_TEST_PASSWORD);
  await btn("Sign in").click();
  await btn("Morning Pending").waitFor();
}
try {
  // Layout checks are deterministic even on a runner without public internet.
  await page.route("https://www.gstatic.com/generate_204", (route) =>
    route.fulfill({ status: 204 }),
  );
  await signIn();
  const state = await page.evaluate(async () =>
    (await fetch("/api/v1/dairy/workspace")).json(),
  );
  const active = state.farmers.filter((f) => f.active);
  assert.equal(await btn("Today").getAttribute("aria-pressed"), "true");
  for (const days of [1, 7, 30]) {
    await btn(days === 1 ? "Today" : "Last " + days + " days").click();
    const dates = Array.from({ length: days }, (_, i) => dayKey(-i));
    const rows = state.entries.filter(
      (e) =>
        e.kind === "Collection" &&
        !e.reversed_by &&
        dates.includes(e.occurred_at.slice(0, 10)),
    );
    assert.equal(await page.locator(".bar").count(), days === 1 ? 2 : days);
    const metrics = page.locator(".metric strong");
    assert.equal(
      await metrics.nth(0).innerText(),
      number(rows.reduce((s, r) => s + r.litres, 0)) + " L",
    );
    assert.equal(
      await metrics.nth(1).innerText(),
      money(rows.reduce((s, r) => s + r.amount, 0)),
    );
    for (const shift of ["Morning", "Evening"]) {
      let pending = 0,
        complete = 0;
      for (const f of active)
        for (const milk of f.milk_type === "Both"
          ? ["Cow", "Buffalo"]
          : [f.milk_type])
          for (const d of dates) {
            if (
              d < f.registered_on ||
              state.pauses.some(
                (p) =>
                  p.farmer_id === f.id && d >= p.start_day && d < p.end_day,
              )
            )
              continue;
            if (
              rows.some(
                (r) =>
                  r.milk_type === milk &&
                  r.farmer_id === f.id &&
                  r.shift_name === shift &&
                  r.occurred_at.startsWith(d),
              )
            )
              complete++;
            else pending++;
          }
      assert.equal(
        await btn(shift + " Pending")
          .locator("b")
          .innerText(),
        number(pending),
      );
      assert.equal(
        await btn(shift + " Collected")
          .locator("b")
          .innerText(),
        number(complete),
      );
      assert.equal(
        await page
          .getByRole("progressbar", { name: shift })
          .getAttribute("value"),
        String(
          Number(((100 * complete) / (pending + complete || 1)).toFixed(1)),
        ),
      );
    }
  }
  console.log("PASS periods, counts, amounts and completion");
  const routes = await page.locator("nav a").allTextContents();
  assert.equal(routes.length, 12);
  for (const width of [320, 360, 375, 430, 600, 761, 768, 1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: 860 });
    if (width <= 760) {
      await toggle.click();
      await page.waitForFunction(
        () =>
          document.querySelector(".sidebar").getBoundingClientRect().x === 0 &&
          getComputedStyle(
            document.querySelector(".hamburger span:nth-child(2)"),
          ).opacity === "0",
      );
      assert.equal(await toggle.getAttribute("aria-expanded"), "true");
      assert.equal(
        await toggle
          .locator("span")
          .nth(1)
          .evaluate((el) => getComputedStyle(el).opacity),
        "0",
      );
      assert.equal(
        await page.evaluate(() => document.body.style.overflow),
        "hidden",
      );
      await page.keyboard.press("Escape");
      assert.equal(await toggle.getAttribute("aria-expanded"), "false");
      await toggle.click();
      await page.mouse.click(width - 6, 110);
      assert.equal(await toggle.getAttribute("aria-expanded"), "false");
      await toggle.click();
      await toggle.click();
      assert.equal(await page.evaluate(() => document.body.style.overflow), "");
    }
    await page.emulateMedia({ reducedMotion: "reduce" });
    for (const route of routes) {
      if (width <= 760) await toggle.click();
      const link = page.getByRole("link", { name: route.trim(), exact: true });
      await link.click();
      await page
        .locator("nav a[aria-current=page]")
        .filter({ hasText: route.trim() })
        .waitFor({ state: "attached" });
      assert.equal(await toggle.getAttribute("aria-expanded"), "false");
      await assertLayout(route);
      if (route === "Collections" && width === 320) {
        // Exercise wider button labels even on machines with narrow system fonts.
        const spacing = await page.addStyleTag({
          content: ".collection-desk .seg button { letter-spacing: 0.12em; }",
        });
        await assertLayout("Collections with wider labels");
        await spacing.evaluate((style) => style.remove());
      }
      if (route === "Overview") {
        await btn("Last 30 days").click();
        await assertLayout("month");
        await btn("Evening Pending").click();
        await assertLayout("pending list");
        await page.keyboard.press("Escape");
        await btn("Today").click();
        if (process.env.DAIRY_TEST_ARTIFACTS && [375, 1440].includes(width))
          await page.screenshot({
            path:
              process.env.DAIRY_TEST_ARTIFACTS + "/overview-" + width + ".png",
            fullPage: true,
          });
      }
      if (["Farmers", "Rate charts", "Collections"].includes(route)) {
        if (route === "Collections")
          await page.locator(".collection-matrix summary").click();
        else
          await btn(
            route === "Farmers" ? "Add farmer" : "New chart version",
          ).click();
        if (route !== "Collections") await page.locator("dialog").waitFor();
        await assertLayout(route + " form");
        if (route !== "Collections") await page.keyboard.press("Escape");
      }
    }
    if (width <= 760) await toggle.click();
    await page.getByRole("link", { name: "Overview", exact: true }).click();
    await btn("Morning Pending").waitFor();
    await page.emulateMedia({ reducedMotion: "no-preference" });
    console.log("PASS", width);
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
