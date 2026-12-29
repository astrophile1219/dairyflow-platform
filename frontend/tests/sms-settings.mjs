import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const baseURL = process.env.DAIRY_TEST_URL;
assert.ok(baseURL && process.env.DAIRY_TEST_PASSWORD);
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ||
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
});
try {
  const page = await browser.newPage({ baseURL, serviceWorkers: "block" });
  page.setDefaultTimeout(8000);
  const field = (name) => page.getByLabel(name, { exact: true });
  const button = (name) => page.getByRole("button", { name, exact: true });
  await page.goto("/");
  await field("Email").fill(process.env.DAIRY_TEST_EMAIL);
  await field("Password").fill(process.env.DAIRY_TEST_PASSWORD);
  await button("Sign in").click();
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  const workspace = await (
    await page.request.get("/api/v1/dairy/workspace")
  ).json();
  assert.equal(workspace.settings.receiptMode, "setup");
  await field("Gateway mode").waitFor();
  let saved = await (await page.request.get("/api/v1/dairy/admin/sms")).json();
  assert.ok(saved.enabled && saved.local && saved.cloud);
  assert.ok(!JSON.stringify(saved).includes("password"));
  // Only exercise the form. No synthetic credentials leave this browser.
  const calls = [];
  await page.route("**/dairy/admin/sms**", async (route) => {
    const body = route.request().postDataJSON();
    if (!body) return route.fulfill({ json: saved });
    calls.push(body);
    if (route.request().method() === "POST")
      return route.fulfill({ json: { devices: ["qa-phone"] } });
    const { username, device, url, sim, mode } = body;
    saved = {
      ...saved,
      mode,
      revision: saved.revision + 1,
      [mode]: { username, device, url, sim },
    };
    return route.fulfill({ json: saved });
  });
  for (const mode of ["local", "cloud"]) {
    await field("Gateway mode").selectOption(mode);
    const label = mode === "cloud" ? "Cloud" : "Local";
    if (mode === "local")
      await field("Local Server URL").fill("http://192.168.1.25:8080");
    await field(label + " username").fill("synthetic-" + mode);
    await page.locator(".sms-secret input").fill("synthetic-test");
    assert.ok(await button("Save gateway").isDisabled());
    await button("Test connection").click();
    await button("Save gateway").click();
    await page.getByText("Gateway saved.", { exact: false }).waitFor();
    assert.equal(calls.at(-1).mode, mode);
    assert.equal(calls.at(-1).device, "qa-phone");
    assert.equal(await page.locator(".sms-secret input").inputValue(), "");
  }
  await field("Gateway mode").selectOption("local");
  assert.equal(await field("Local username").inputValue(), "synthetic-local");
  assert.equal(
    await field("Local Server URL").inputValue(),
    "http://192.168.1.25:8080",
  );
  assert.equal(calls.length, 4);
  console.log(
    "PASS setup-only mode, separate Cloud and Local fields, verification and password clearing (intercepted requests)",
  );
} finally {
  await browser.close();
}
