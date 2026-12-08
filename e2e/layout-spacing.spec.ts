import { expect, test, type Page } from "@playwright/test";

/**
 * Layout guard: card content must not touch the card's edges, and no control may
 * fall back to the browser's default look (a sign of a class name with no CSS).
 *
 * Rule being checked: a `.panel` is a frame with no padding. Each direct child must
 * bring its own inset (`.panel-heading`, `.panel-body`, `.panel-footer`, a padded
 * list) or be marked `.panel-bleed` when it is meant to span the card (tables).
 */

const MIN_INSET = 12;
const VIEWPORTS = [
  { name: "desktop", width: 1440, height: 1000 },
  { name: "phone", width: 390, height: 844 },
] as const;

async function openDemo(page: Page) {
  await page.goto("/?login=1");
  await page.getByRole("button", { name: /explore the demo/i }).click();
  await expect(page.getByRole("heading", { name: "Home", exact: true })).toBeVisible();
}

/** Runs in the browser. Returns one line per problem found on the current screen. */
function auditScreen(minInset: number): string[] {
  const problems: string[] = [];
  const describe = (el: Element) =>
    `${el.tagName.toLowerCase()}${[...el.classList].map((c) => `.${c}`).join("")}`;
  const visible = (el: Element) => {
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none";
  };
  const px = (v: string) => parseFloat(v) || 0;

  for (const card of document.querySelectorAll(".panel, .card, .stat, .account-card, .horizon-card")) {
    if (!visible(card) || card.closest(".modal, .mobile-sheet, [role='dialog']")) continue;
    const cr = card.getBoundingClientRect();
    const cs = getComputedStyle(card);
    const innerLeft = cr.left + px(cs.borderLeftWidth);
    const innerRight = cr.right - px(cs.borderRightWidth);
    for (const child of card.children) {
      if (!visible(child) || child.classList.contains("panel-bleed")) continue;
      const s = getComputedStyle(child);
      if (s.position === "absolute" || s.position === "fixed") continue;
      const r = child.getBoundingClientRect();
      const contentLeft = r.left + px(s.borderLeftWidth) + px(s.paddingLeft);
      const contentRight = r.right - px(s.borderRightWidth) - px(s.paddingRight);
      const left = Math.round(contentLeft - innerLeft);
      const right = Math.round(innerRight - contentRight);
      if (left < minInset || right < minInset) {
        problems.push(`${describe(card)} > ${describe(child)} is ${left}px / ${right}px from the card edge`);
      }
    }
  }

  for (const el of document.querySelectorAll(
    'button, select, progress, input[type="checkbox"], input[type="radio"]',
  )) {
    if (!visible(el)) continue;
    const s = getComputedStyle(el);
    const native =
      el.tagName !== "BUTTON"
        ? s.appearance !== "none"
        : s.borderTopStyle === "outset" ||
          s.backgroundColor === "rgb(239, 239, 239)" ||
          s.backgroundColor === "rgb(240, 240, 240)";
    if (native) {
      const label = (el.textContent || el.getAttribute("aria-label") || "").trim().slice(0, 40);
      problems.push(`${describe(el)} "${label}" has the browser's default look`);
    }
  }
  return problems;
}

type Screen = { name: string; open: (page: Page) => Promise<void> };

function navTo(label: string): Screen["open"] {
  return async (page) => {
    await page
      .getByRole("navigation", { name: "Workspace navigation" })
      .getByRole("button", { name: new RegExp(`^${label}`) })
      .first()
      .click();
    await expect(page.locator("h1").first()).toBeVisible();
  };
}

const SCREENS: Screen[] = [
  { name: "Home", open: navTo("Home") },
  { name: "Activity", open: navTo("Activity") },
  { name: "Accounts", open: navTo("Accounts") },
  { name: "Insights", open: navTo("Insights") },
  { name: "Inbox", open: navTo("Inbox") },
  { name: "Budgets", open: navTo("Budgets") },
  ...["Schedules", "Suggestions", "Upcoming", "History", "Insights"].map<Screen>((tab) => ({
    name: `Recurring > ${tab}`,
    open: async (page) => {
      await navTo("Recurring")(page);
      await page.locator(".recurring-tab-btn", { hasText: tab }).first().click();
    },
  })),
  {
    name: "Goals (activity open)",
    open: async (page) => {
      await navTo("Goals")(page);
      // Each click turns "Show activity" into "Hide activity", so always take the first one left.
      const toggles = page.getByRole("button", { name: /show activity/i });
      while (await toggles.count()) await toggles.first().click();
    },
  },
  { name: "Net Worth", open: navTo("Net Worth") },
  { name: "Categories", open: navTo("Categories") },
];

for (const theme of ["light", "dark"] as const) {
  test(`cards keep their padding and no control looks native (${theme})`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize(VIEWPORTS[0]);
    await openDemo(page);
    await page.evaluate((t) => (document.documentElement.dataset.theme = t), theme);
    const problems: string[] = [];
    for (const screen of SCREENS) {
      await page.setViewportSize(VIEWPORTS[0]);
      await screen.open(page);
      for (const viewport of VIEWPORTS) {
        await page.setViewportSize(viewport);
        await page.waitForTimeout(150);
        for (const p of await page.evaluate(auditScreen, MIN_INSET)) {
          problems.push(`[${screen.name} @ ${viewport.name}] ${p}`);
        }
      }
    }
    const unique = [...new Set(problems)];
    expect(unique, `Layout problems:\n${unique.join("\n")}`).toEqual([]);
  });
}
