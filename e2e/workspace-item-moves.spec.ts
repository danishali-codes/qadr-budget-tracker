import { expect, test } from "@playwright/test";

const fixture = "http://127.0.0.1:4184/e2e/fixtures/workspace-item-moves.html";

test("edit multiple category names, then move an unused category and keep a blocked item unchanged", async ({
  page,
}) => {
  await page.goto(fixture);
  await page.getByRole("checkbox", { name: "Select Groceries" }).check();
  await page.getByRole("checkbox", { name: "Select Transport" }).check();
  await page.getByRole("button", { name: "Edit or move selected" }).click();
  const dialog = page.getByRole("dialog", { name: "Edit selected categories" });
  await dialog.getByLabel("Category name: Groceries").fill("Food");
  await dialog.getByLabel("Category name: Transport").fill("Travel");
  await dialog.getByLabel("Replace description for all selected").check();
  await dialog
    .getByRole("textbox", { name: "Description", exact: true })
    .fill("Updated together");
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText("Updated together", { exact: true })).toHaveCount(
    2,
  );
  await page.getByRole("button", { name: "Clear selection" }).click();
  await page.getByRole("checkbox", { name: "Select Travel" }).check();
  await page.getByRole("checkbox", { name: "Select Used category" }).check();
  await page.getByRole("button", { name: "Edit or move selected" }).click();
  await dialog.getByLabel("Destination workspace").selectOption("h1");
  await dialog.getByRole("button", { name: "Move to workspace" }).click();
  await expect(dialog.getByRole("alert")).toHaveText("Category is in use.");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await page.getByRole("checkbox", { name: "Select Used category" }).uncheck();
  await page.getByRole("button", { name: "Edit or move selected" }).click();
  await dialog.getByLabel("Destination workspace").selectOption("h1");
  await dialog.getByRole("button", { name: "Move to workspace" }).click();
  await expect(dialog).toBeHidden();
  await expect(
    page.getByRole("region", {
      name: "Home · Owned by this household",
      exact: true,
    }),
  ).toContainText("Travel");
});

test("move a budget to a named category in another workspace at phone width", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 760 });
  await page.goto(fixture);
  await page
    .getByRole("button", { name: "Move budget: Groceries" })
    .last()
    .click();
  const dialog = page.getByRole("dialog", { name: "Move budget", exact: true });
  await expect(
    dialog.getByRole("button", { name: "Move to workspace" }),
  ).toHaveCount(0);
  await dialog.getByLabel("Destination workspace").selectOption("h1");
  await dialog.getByLabel("Destination category").selectOption("h");
  await dialog.getByRole("button", { name: "Move to workspace" }).click();
  await expect(dialog).toBeHidden();
  const destination = page.getByRole("region", {
    name: "Home household-owned budgets",
    exact: true,
  });
  await expect(destination).toContainText("Shared shop");
  await expect(destination).toContainText("AED 400");
});
