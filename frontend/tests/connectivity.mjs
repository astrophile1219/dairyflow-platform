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
page.setDefaultTimeout(16000);
const button = (name) => page.getByRole("button", { name, exact: true });
const field = (name) => page.getByLabel(name, { exact: true });

const link = (name) => page.getByRole("link", { name, exact: true });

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

const farmer = {
  name: "Queue Test",
  address: "Test Lane",
  farmerNumber: suffix,
  mobile: "01" + suffix,
  village: "Demo",
  milkType: "Both",
  language: "en-IN",
  active: true,
  receiptConsent: true,
};
const email = "test-" + suffix + "@example.test",
  password = crypto.randomUUID();

const badge = page.locator(".topbar .status");
const panel = page.locator(".queue-panel");
const queue = () =>
  page.locator("nav a").filter({ hasText: "Offline queue" }).click();
const status = async (label) => {
  await badge.filter({ hasText: new RegExp("^" + label + "$") }).waitFor();
};
async function layout(width, name) {
  await page.setViewportSize({ width, height: 820 });
  const aligned = await page.evaluate(() => {
    const left = (selector) =>
      document.querySelector(selector).getBoundingClientRect().left;
    return (
      Math.abs(left(".queue-panel h2") - left(".queue-panel .hint")) < 1 &&
      Math.abs(left(".queue-panel h2") - left(".queue-connection")) < 1 &&
      document.documentElement.scrollWidth <= innerWidth &&
      [
        ...document.querySelectorAll(
          ".queue-panel, .queue-panel header, .queue-panel td, .queue-connections, .topbar",
        ),
      ].every((el) => el.scrollWidth <= el.clientWidth + 1)
    );
  });
  assert.ok(aligned, "Queue alignment at " + width);
  if (name && process.env.DAIRY_TEST_ARTIFACTS)
    await page.screenshot({
      path: process.env.DAIRY_TEST_ARTIFACTS + "/" + name + ".png",
      fullPage: true,
    });
}
let internet = true,
  server = true;
const posts = [];
try {
  await page.route("https://www.gstatic.com/generate_204", async (route) => {
    const request = route.request();
    assert.equal(request.method(), "HEAD");
    const headers = await request.allHeaders();
    assert.ok(!headers.cookie && !headers.authorization && !headers.referer);
    return internet
      ? route.fulfill({ status: 204 })
      : route.abort("internetdisconnected");
  });
  await page.route("**/api/v1/**", (route) => {
    const request = route.request();
    if (
      request.method() === "POST" &&
      request.url().endsWith("/dairy/collections")
    )
      posts.push(request.postDataJSON().key);
    return server ? route.continue() : route.abort("connectionrefused");
  });
  await page.goto("/");
  await signIn(process.env.DAIRY_TEST_EMAIL, process.env.DAIRY_TEST_PASSWORD);
  await queue();
  await status("Online");
  internet = false;
  // No browser event and the local server still responds. Wait for the heartbeat.
  await status("Offline");
  assert.equal(await page.evaluate(() => navigator.onLine), true);
  await panel.getByText("Connected", { exact: true }).waitFor();
  await page.getByText(/Internet unavailable/).waitFor();
  await layout(1440, "queue-internet");
  const created = await write("dairy/farmers", farmer);
  assert.ok(created.ok());
  const { id } = await created.json();
  const rate = currentRates(
    (await state()).rates,
    "Cow",
    localTime(new Date(), true),
  )[0];
  assert.equal(
    (
      await write("admin/users", {
        name: "Queue Operator",
        email,
        password,
        mobile: "0100000004",
      })
    ).status(),
    201,
  );
  await button("Sign out").click();
  internet = true;
  await signIn(email, password);
  await queue();
  await status("Online");
  server = false;
  await page.evaluate(() => window.dispatchEvent(new Event("pageshow")));
  await status("Offline");
  assert.equal(await page.evaluate(() => navigator.onLine), true);
  await panel.getByText("No collections waiting on this device.").waitFor();
  await button("Record milk").click();
  await field("Farmer").fill(suffix);
  assert.equal(await field("Weight").count(), 0);
  await field("Fat %").fill(String(rate.fat));
  await field("SNF %").fill(String(rate.snf));
  await field("Quantity").fill("2");
  await button("Save collection").click();
  await panel.getByText("Pending sync").waitFor();
  assert.ok(await button("Synchronize").isDisabled());
  assert.equal(posts.length, 0);
  await page.context().setOffline(true);
  await page.waitForFunction(() =>
    [...document.querySelectorAll(".queue-connection strong")].every(
      (el) => el.textContent === "Offline",
    ),
  );
  await page.locator(".toast").waitFor({ state: "hidden" });
  for (const width of [1440, 1024, 768, 390, 320])
    await layout(width, width === 1440 ? "queue-pending" : null);
  await button("Toggle dark theme").click();
  await layout(375, "queue-mobile");
  for (const lang of ["kn-IN", "mr-IN", "en-IN"]) {
    await page.locator(".topbar select").selectOption(lang);
    await layout(320);
  }
  await page.context().setOffline(false);
  await panel.getByText("Connected", { exact: true }).waitFor();
  assert.equal(posts.length, 0);
  server = true;
  // Recovery without an online event must also drain the queue.
  await status("Online");
  await panel.getByText("All collections synchronized.").waitFor();
  assert.equal(posts.length, 1);
  const saved = (await state()).entries.filter(
    (e) => e.farmer_id === id && e.kind === "Collection",
  );
  assert.equal(saved.length, 1);
  assert.equal(saved[0].request_key, posts[0]);
  assert.equal(saved[0].channel, "SMS");
  assert.equal(saved[0].weight_kg, null);
  assert.match(saved[0].message, /: 2 L\n/);
  assert.doesNotMatch(saved[0].message, /DF-|kg|weight/i);
  let notice = saved[0];
  for (let i = 0; notice.status === "Queued" && i < 20; i++) {
    await page.waitForTimeout(500);
    notice = (await state()).entries.find((row) => row.id === saved[0].id);
  }
  assert.equal(notice.status, "Simulated");
  assert.equal(notice.attempts, 1);
  // A fresh server reset expires old rows for this owner only, before any POST.
  await page.route("**/api/v1/dairy/workspace", async (route) => {
    const response = await route.fetch();
    const json = await response.json();
    json.settings.cleared_through_farmer_id = id - 1;
    await route.fulfill({ response, json });
  });
  await page.evaluate(
    ({ id, email, storageId }) =>
      new Promise((resolve, reject) => {
        const request = indexedDB.open("dairyflow-queue", 1);
        request.onsuccess = () => {
          const db = request.result;
          const tx = db.transaction("collections", "readwrite");
          const add = (key, owner, farmerId, reason, centre = storageId) =>
            tx
              .objectStore("collections")
              .put({ key, owner, storageId: centre, body: { farmerId }, reason });
          add("different-centre", email, id, "Pending sync", "another-database");
          add("legacy", email, id - 1, "Pending sync", null);
          add("prior", email, id - 1, "Pending sync");
          add("other", "someone@example.test", id - 1, "Pending sync");
          add("new", email, id, "Review this entry.");
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onabort = () => reject(tx.error);
        };
      }),
    { id, email, storageId: (await state()).settings.storage_id },
  );
  await page.reload();
  await panel.getByText("Review this entry.").waitFor();
  await page.waitForFunction(
    () =>
      document.querySelectorAll(".queue-panel tbody tr").length === 1 &&
      document.querySelector(".queue-panel header button")?.textContent ===
        "Synchronize",
  );
  const keys = await page.evaluate(
    () =>
      new Promise((resolve) => {
        const request = indexedDB.open("dairyflow-queue", 1);
        request.onsuccess = () => {
          const db = request.result;
          const keys = db
            .transaction("collections")
            .objectStore("collections")
            .getAllKeys();
          keys.onsuccess = () => {
            db.close();
            resolve(keys.result);
          };
        };
      }),
  );
  assert.deepEqual(keys, ["different-centre", "legacy", "new", "other"]);
  assert.equal(posts.length, 1);
  await page.addInitScript(() => {
    Object.defineProperty(window, "indexedDB", {
      get: () => {
        throw new Error("Unavailable");
      },
    });
  });
  await page.reload();
  await panel
    .getByText("Offline storage is unavailable on this device.")
    .waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "PASS internet only, API only, full outage, automatic single replay, queue alignment, languages, reset isolation and unavailable storage",
  );
} finally {
  await browser.close();
}
