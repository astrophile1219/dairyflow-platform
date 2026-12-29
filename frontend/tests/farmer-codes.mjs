import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const baseURL = process.env.DAIRY_TEST_URL;
assert.ok(baseURL, "Use a disposable test centre.");
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ||
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
});
try {
  const page = await browser.newPage({ baseURL });
  page.setDefaultTimeout(10000);
  const field = (name) => page.getByLabel(name, { exact: true });
  const button = (name) => page.getByRole("button", { name, exact: true });
  await page.goto("/");
  await field("Email").fill(process.env.DAIRY_TEST_EMAIL);
  await field("Password").fill(process.env.DAIRY_TEST_PASSWORD);
  await button("Sign in").click();
  await page.getByRole("link", { name: "Farmers", exact: true }).click();
  const workspace = async () =>
    (await page.request.get("/api/v1/dairy/workspace")).json();
  const initial = await workspace();
  assert.equal(initial.settings.receiptMode, "demo");
  const codes = ["01", "001", "Ab-20", "F023"];
  const names = ["First", "Second", "Third", "Fourth"];
  for (const [index, code] of codes.entries()) {
    await button("Add farmer").click();
    await field("Farmer ID").fill(code);
    await field("Name").fill(names[index]);
    await field("Mobile").fill("000000010" + index);
    await page.getByRole("dialog").getByLabel("Village").fill("Test");
    await button("Save").click();
    await page.getByRole("dialog").waitFor({ state: "hidden" });
  }
  await page.reload();
  await button("Record milk").first().click();
  const saved = await workspace();
  for (const [index, code] of codes.entries()) {
    assert.equal(saved.farmers.find((f) => f.farmer_code === code)?.name, names[index]);
    await field("Farmer").fill(code);
    await page.getByText(code + " · " + names[index], { exact: true }).waitFor();
  }
  console.log("PASS exact farmer codes, leading zeros, typed prefix and collection lookup");
} finally {
  await browser.close();
}
