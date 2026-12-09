import { expect, test, type Page } from "@playwright/test";

/** Long-press / right-click menus, drag to reorder and bulk add (demo mode). */

async function openDemo(page: Page) {
  await page.goto("/?login=1");
  await page.getByRole("button", { name: /explore the demo/i }).click();
  await expect(page.getByRole("heading", { name: "Home", exact: true })).toBeVisible();
}

async function goTo(page: Page, name: string) {
  await page.locator("aside").getByRole("button", { name, exact: true }).first().click();
  await expect(page.getByRole("heading", { name, exact: true }).first()).toBeVisible();
}

// The demo uses the compact layout: one row per category.
const categoryRows = (page: Page) => page.locator(".compact-row.categories");
const categoryNames = (page: Page) =>
  categoryRows(page).locator(".compact-name b").allTextContents();

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await openDemo(page);
});

test("right-click a category opens its menu and Duplicate fills the editor", async ({ page }) => {
  await goTo(page, "Categories");
  const first = categoryRows(page).first();
  const name = (await first.locator(".compact-name b").textContent())!.trim();
  await first.locator(".compact-name b").click({ button: "right" });
  const menu = page.getByRole("menu");
  await expect(menu).toBeVisible();
  await expect(menu.getByRole("menuitem", { name: "Edit" })).toBeVisible();
  await expect(menu.getByRole("menuitem", { name: "Delete category" })).toBeVisible();
  await menu.getByRole("menuitem", { name: "Duplicate" }).click();
  await expect(page.getByRole("heading", { name: /add category/i })).toBeVisible();
  await expect(page.locator(".record-editor-modal input[name='name']")).toHaveValue(`${name} copy`);
});

test("Move down and dragging reorder categories", async ({ page }) => {
  await goTo(page, "Categories");
  const before = await categoryNames(page);
  await categoryRows(page).first().locator(".compact-name b").click({ button: "right" });
  await page.getByRole("menuitem", { name: "Move down" }).click();
  await expect.poll(() => categoryNames(page)).toEqual([before[1], before[0], ...before.slice(2)]);

  // Drag the third row onto the top half of the first one.
  const handle = categoryRows(page).nth(2).locator(".reorder-handle");
  const target = await categoryRows(page).first().boundingBox();
  const h = await handle.boundingBox();
  await page.mouse.move(h!.x + h!.width / 2, h!.y + h!.height / 2);
  await page.mouse.down();
  await page.mouse.move(target!.x + 200, target!.y + 6, { steps: 8 });
  await page.mouse.up();
  await expect
    .poll(() => categoryNames(page))
    .toEqual([before[2], before[1], before[0], ...before.slice(3)]);
});

test("bulk add categories from a list", async ({ page }) => {
  await goTo(page, "Categories");
  await page.getByRole("button", { name: "Add several" }).click();
  await page.locator(".bulk-add-input").fill("Gym\nPets\n🎁 Gifts\nGym");
  await expect(page.locator(".bulk-add-row")).toHaveCount(4);
  await page.getByRole("button", { name: /add 3 categories/i }).click();
  await expect(page.locator(".bulk-add-modal")).toHaveCount(0);
  const names = await categoryNames(page);
  expect(names).toEqual(expect.arrayContaining(["Gym", "Pets", "Gifts"]));
});

test("bulk add budgets creates missing categories", async ({ page }) => {
  await goTo(page, "Budgets");
  await page.getByRole("button", { name: "Add several" }).click();
  await page.locator(".bulk-add-input").fill("Snacks 120\nBooks 80");
  await page.getByRole("button", { name: /add 2 budgets/i }).click();
  await expect(page.locator(".bulk-add-modal")).toHaveCount(0);
  await expect(page.locator(".budget-row", { hasText: "Snacks" })).toBeVisible();
  await expect(page.locator(".budget-row", { hasText: "Books" })).toBeVisible();
});

test("right-click a transaction offers edit, duplicate and delete", async ({ page }) => {
  await goTo(page, "Activity");
  const row = page.locator("[data-reorder-id]").first();
  await row.click({ button: "right", position: { x: 200, y: 10 } });
  const menu = page.getByRole("menu");
  await expect(menu.getByRole("menuitem", { name: "Duplicate" })).toBeVisible();
  await expect(menu.getByRole("menuitem", { name: "Delete transaction" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
});
