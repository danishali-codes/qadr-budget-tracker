import { expect, test } from "@playwright/test";

for (const [width, theme] of [[320, "light"], [390, "dark"]] as const) {
  test(`companion navigation and transaction entry at ${width}px in ${theme}`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 800 });
    await page.addInitScript(value => localStorage.setItem("qadr-theme", value), theme);
    await page.goto("http://127.0.0.1:4184/?apk=1");
    await page.getByRole("button", { name: /explore the demo/i }).click();
    const nav = page.getByRole("navigation", { name: "Primary navigation" });
    const capture = async (name: string) => {
      const path = testInfo.outputPath(name + ".png");
      await page.screenshot({ path });
      await testInfo.attach(name, { path, contentType: "image/png" });
    };
    await expect(nav.getByRole("button")).toHaveText(["Home", "Activity", "Accounts", "Insights", "More"]);
    for (const label of ["Home", "Activity", "Accounts", "Insights", "More"]) {
      const tab = nav.getByRole("button", { name: label, exact: true });
      await tab.click();
      await expect(tab).toHaveAttribute("aria-current", "page");
      await expect(page.getByRole("heading", { level: 1, name: label, exact: true })).toBeVisible();
      const rect = await tab.boundingBox();
      expect(rect!.width).toBeGreaterThanOrEqual(48);
      expect(rect!.height).toBeGreaterThanOrEqual(48);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      await capture(label);
      if (label === "Insights") {
        await page.getByRole("tab", { name: "Budgets" }).click();
        await capture("Budgets");
      }
      if (label === "More") {
        await page.getByRole("button", { name: /SMS Inbox & Auto-Capture/ }).click();
        await capture("SMS review");
        await page.getByRole("button", { name: "Back", exact: true }).click();
        await expect(nav.getByRole("button", { name: "More" })).toHaveAttribute("aria-current", "page");
      }
    }
    await nav.getByRole("button", { name: "Home" }).click();
    const add = page.getByRole("button", { name: "Add transaction", exact: true });
    await add.click();
    const form = page.getByRole("dialog", { name: "Add transaction" });
    await expect(form).toBeVisible();
    await capture("Expense calculator");
    await form.getByRole("tab", { name: "Transfer" }).click();
    await form.getByRole("button", { name: "5", exact: true }).click();
    await form.getByLabel("Note", { exact: true }).fill("Companion demo transfer");
    await capture("Transfer");
    await form.getByRole("button", { name: /Add Transfer/ }).click();
    await expect(form).toBeHidden();
    await nav.getByRole("button", { name: "Activity" }).click();
    const record = page.getByRole("button", { name: /Companion demo transfer/i }).first();
    await record.click();
    const details = page.getByRole("dialog", { name: "Transaction details" });
    await expect(details).toBeVisible();
    await capture("Transaction details");
    await details.getByRole("button", { name: "Close" }).click();
    await expect(record).toBeFocused();
  });
}

test("native More opens the whole household page", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto("http://127.0.0.1:4184/?apk=1");
  await page.getByRole("button", { name: /explore the demo/i }).click();
  const nav = page.getByRole("navigation", { name: "Primary navigation" });
  await nav.getByRole("button", { name: "More", exact: true }).click();
  await page.getByRole("button", { name: "Household", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Household", exact: true })).toBeVisible();
  await page.getByLabel("New household name", { exact: true }).fill("Phone home");
  await page.getByRole("button", { name: "Create household", exact: true }).click();
  await expect(page.getByRole("button", { name: "Generate invite code", exact: true })).toBeVisible();
  await expect(page.getByText("Shared categories", { exact: true })).toBeVisible();
});
