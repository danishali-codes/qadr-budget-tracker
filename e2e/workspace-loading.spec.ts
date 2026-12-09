import { expect, test, type Page } from "@playwright/test";

type TestWindow = Window & { workspaceLoads: Array<(outcome: string) => void> };

async function openWithSlowLedger(page: Page, mobile = false) {
  await page.route("**/src/client.ts*", async (route) => {
    const response = await route.fetch();
    const source = await response.text();
    const body = source.replace(/export const backend = [\s\S]*?;\n/, `
      window.workspaceLoads = [];
      export const backend = {
        kind: "supabase", url: "https://synthetic.invalid",
        getSession: async () => ({ token: "synthetic", user: { id: "fixture-owner", email: "owner@example.test", verified: true } }),
        subscribe: () => () => {}, probeCollection: async () => true, list: async () => [],
        load: () => new Promise((resolve, reject) => window.workspaceLoads.push(async (outcome) => {
          if (outcome === "error") return reject(new Error("Test network failure"));
          if (outcome === "empty") return resolve({ accounts: [], transactions: [], categories: [] });
          try { resolve((await import("/src/demo.ts")).demoLedger()); } catch (error) { reject(error); }
        })),
        loadCapturedAlerts: async () => ({ alerts: [], supported: true }),
        save: async () => { throw new Error("Test save failure"); }
      };
    `);
    await route.fulfill({ response, body });
  });
  await page.goto(`http://127.0.0.1:4184/${mobile ? "?apk=1" : "?login=1"}`);
  await expect.poll(() =>
    page.evaluate(() => (window as TestWindow).workspaceLoads?.length ?? 0),
  ).toBeGreaterThan(0);
}

async function finish(page: Page, outcome: "data" | "empty" | "error") {
  await page.evaluate((value) => {
    for (const done of (window as TestWindow).workspaceLoads.splice(0)) done(value);
  }, outcome);
}

test("initial request uses skeletons; failure can retry and a real empty account list renders", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await openWithSlowLedger(page);
  await expect(page.locator(".workspace-sk-hero")).toBeVisible();
  await expect(page.locator(".workspace-sk-grid .workspace-sk-card")).toHaveCount(4);
  await expect(page.getByRole("heading", { name: "On-budget net worth" })).toHaveCount(0);
  await page.getByRole("navigation", { name: "Workspace navigation" })
    .getByRole("button", { name: "Accounts", exact: true }).click();
  await expect(page.getByText("No accounts yet")).toHaveCount(0);
  await finish(page, "error");
  await expect(page.getByRole("alert")).toContainText("Test network failure");
  await expect(page.locator(".workspace-skeleton")).toHaveCount(0);
  await page.getByRole("button", { name: "Retry", exact: true }).click();
  await expect(page.locator(".workspace-skeleton")).toBeVisible();
  await expect.poll(() => page.evaluate(() => (window as TestWindow).workspaceLoads.length)).toBeGreaterThan(0);
  await finish(page, "empty");
  await expect(page.getByText("No accounts yet")).toBeVisible();
});

test("mobile shell shows placeholders and reveals actual data when it arrives", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openWithSlowLedger(page, true);
  await expect(page.locator(".m-app .workspace-skeleton")).toBeVisible();
  await expect(page.locator(".workspace-sk-card i").first()).toHaveCSS("animation-name", "none");
  await expect(page.locator(".m-mini-acc-card")).toHaveCount(0);
  await finish(page, "data");
  await expect(page.locator(".m-mini-acc-card")).toHaveCount(4);
  await expect(page.locator(".workspace-skeleton")).toHaveCount(0);
});

test("a background reload leaves the previous data visible", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await openWithSlowLedger(page);
  await finish(page, "data");
  await page.getByRole("navigation", { name: "Workspace navigation" })
    .getByRole("button", { name: "Categories", exact: true }).click();
  const categories = page.locator(".compact-row.categories");
  await expect(categories.first()).toBeVisible();
  await categories.first().locator(".compact-name b").click({ button: "right" });
  await page.getByRole("menuitem", { name: "Move down" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Refreshing workspace" })).toBeVisible();
  await expect(categories.first()).toBeVisible();
  await expect(page.locator(".workspace-skeleton")).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => (window as TestWindow).workspaceLoads.length)).toBeGreaterThan(0);
  await finish(page, "data");
  await expect(page.getByText("Refreshing workspace…")).toHaveCount(0);
  await expect(categories.first()).toBeVisible();
});
