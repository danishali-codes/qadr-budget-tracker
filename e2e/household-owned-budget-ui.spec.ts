import { expect, test } from "@playwright/test";
const fixture = "http://127.0.0.1:4184/e2e/fixtures/household-budget-ui.html";

test("owned and same-name personal budgets count split parts once and keep closed periods", async ({ page }) => {
  await page.goto(fixture + "?mode=editor");
  const owned = page.getByRole("region", { name: "Home household-owned budgets", exact: true });
  await expect(owned.getByText("AED 20 of AED 100").first()).toBeVisible();
  const summary = page.locator("[data-tour=budgets-summary]");
  await expect(summary).toContainText("AED 21");
  await expect(summary).toContainText("AED 80 unbudgeted"); // Shared-in and cross-home are not owned spending.
  await expect(owned.getByText("Groceries", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("AED 20 of AED 120").first()).toBeVisible();
  await expect(page.getByText("Shared-in", { exact: true }).first()).toBeVisible();
  await owned.getByRole("button", { name: "End budget", exact: true }).click();
  const close = page.getByRole("dialog", { name: "End household budget" });
  await expect(close.getByText(/Earlier months and transaction history stay in place/)).toBeVisible();
  await close.getByLabel("Final month").fill("2027-01");
  await close.getByRole("button", { name: "End budget", exact: true }).click();
  await expect(close).toHaveCount(0);
  await expect(owned.getByText(/· Closed/)).toBeVisible();
  await expect(owned.getByText("AED 0 of AED 0")).toBeVisible();
  await expect(owned.getByText("AED 20 not covered by a household budget")).toBeVisible();
  await expect(owned.getByRole("button", { name: /delete/i })).toHaveCount(0);

  await owned.getByRole("button", { name: "Add household budget" }).click();
  const add = page.getByRole("dialog", { name: "Add household budget" });
  await expect(add.locator("select option")).toHaveCount(1);
  await add.locator("input[name=amount]").fill("80");
  await add.getByRole("button", { name: "Save budget" }).click();
  await expect(add).toHaveCount(0);
  await expect(owned.getByText("AED 20 of AED 80").first()).toBeVisible();
});

test("Me and Home keep distinct scopes, viewer is read-only, and flag off keeps legacy output", async ({ page }) => {
  await page.goto(fixture + "?mode=viewer");
  const owned = page.getByRole("region", { name: "Home household-owned budgets", exact: true });
  await expect(owned).toBeVisible();
  await expect(owned.getByRole("button", { name: /Add household budget|Edit period|End budget/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Me", exact: true }).click();
  await expect(owned).toHaveCount(0);
  await expect(page.getByText("AED 15 of AED 120").first()).toBeVisible();
  await page.getByRole("button", { name: "Home", exact: true }).click();
  await expect(owned.getByText("AED 20 of AED 100").first()).toBeVisible();
  await expect(page.getByText("AED 20 of AED 120")).toHaveCount(0);
  await expect(page.getByText("AED 1 of AED 8").first()).toBeVisible();
  await page.goto(fixture + "?mode=off");
  await expect(page.getByText("AED 20 of AED 120").first()).toBeVisible();
  await expect(owned).toHaveCount(0);
  await expect(page.locator("[data-tour=budgets-summary]")).toContainText("AED 100 unbudgeted");
});
