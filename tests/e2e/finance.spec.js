// Payments, commission and monetization in the browser (docs/payments.md): the admin finance pages, commission
// tiers, a factory buying a featured listing through the sandbox, and the labelled sponsored placement for brands.
import { expect, test } from "@playwright/test";
import { ACCOUNTS, E2E_ENV } from "./env.js";
import { login, logout } from "./helpers.js";

test.describe.configure({ mode: "serial" });

const SHOTS = process.env.FINANCE_SHOTS_DIR;
const shot = async (page, name) => SHOTS && page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
const demoBrand = { email: "demo-brand@fashinza.test", password: E2E_ENV.SEED_DEMO_PASSWORD };

test("admins find every finance tool under Finance in the menu", async ({ page }) => {
  await login(page, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  await page.goto("/admin");
  const nav = page.getByRole("navigation").first();
  for (const name of ["Finance overview", "Commissions", "Payments and refunds", "Ledger", "Commission tiers", "Featured listings"]) {
    await expect(nav.getByRole("link", { name, exact: true })).toBeVisible();
  }
  await nav.getByRole("link", { name: "Finance overview", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Finance", exact: true })).toBeVisible();
  await expect(page.getByText("not escrow")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Needs attention" })).toBeVisible();
  await shot(page, "admin-finance");
});

test("the launch PKR tiers are listed and an administrator adds tiers for another currency", async ({ page }) => {
  await login(page, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  await page.goto("/admin/commission-rules");
  await expect(page.getByRole("heading", { name: "PKR tiers" })).toBeVisible();
  await expect(page.getByText("PKR 0.00 – under PKR 200,000.00: 5%")).toBeVisible();
  await expect(page.getByText("PKR 1,000,000.00 and above: 3%")).toBeVisible();

  const add = page.getByRole("region", { name: "Add tiers for another currency" });
  await add.getByLabel("Currency").selectOption("EUR");
  await add.getByLabel("Tier 1 from").fill("0");
  await add.getByLabel("Tier 1 up to").fill("1000");
  await add.getByLabel("Tier 1 rate").fill("5");
  await add.getByRole("button", { name: "Add tier" }).click();
  await add.getByLabel("Tier 2 from").fill("2000");
  await add.getByLabel("Tier 2 rate").fill("4");
  await add.getByRole("button", { name: "Save EUR tiers" }).click();
  await expect(page.getByText(/leave a gap/)).toBeVisible();
  await add.getByLabel("Tier 2 from").fill("1000");
  await add.getByRole("button", { name: "Save EUR tiers" }).click();
  await expect(page.getByRole("heading", { name: "EUR tiers" })).toBeVisible();
  // The "add" form starts fresh for the next currency.
  await expect(add.getByRole("button", { name: "Save USD tiers" })).toBeVisible();
  await expect(add.getByLabel("Tier 1 from")).toHaveValue("");
  await shot(page, "admin-commission-rules");
});

test("the PKR demo order shows its 4% commission, and a manual settlement counts only once approved", async ({ page }) => {
  await login(page, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  await page.goto("/admin/commissions?currency=PKR");
  const row = page.getByRole("row").filter({ hasText: "Piqué polo shirts" });
  await expect(row).toContainText("4%");
  await expect(row).toContainText("PKR 17,400.00");
  await expect(row).toContainText("PKR 5,220.00");
  await expect(row).toContainText("Partly earned");

  await row.getByRole("button", { name: "Record payment" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel(/^Amount/).fill("6000");
  await dialog.getByLabel("Bank or receipt reference").fill("MEEZAN-TRX-7781");
  await dialog.getByRole("button", { name: "Record payment" }).click();
  await expect(dialog.getByText(/more than the PKR 5220\.00/)).toBeVisible();
  await dialog.getByLabel(/^Amount/).fill("5220");
  await dialog.getByRole("button", { name: "Record payment" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  const pending = page.getByRole("region", { name: /Settlements awaiting approval \(1\)/ });
  await expect(pending).toContainText("MEEZAN-TRX-7781");
  await expect(row).toContainText("Partly earned");
  await pending.getByRole("button", { name: "Approve" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Approve" }).click();
  await expect(page.getByRole("region", { name: /Settlements awaiting approval \(0\)/ })).toBeVisible();
  await expect(row).toContainText("Partly collected");
  await shot(page, "admin-commissions-settled");

  await page.goto("/admin/ledger?type=COMMISSION_COLLECTED");
  await expect(page.getByRole("cell", { name: "PKR 5,220.00" })).toBeVisible();
});

test("the factory sees its own statement with the rate applied to each order", async ({ page }) => {
  await login(page, ACCOUNTS.knitFactory.email, ACCOUNTS.knitFactory.password);
  await page.goto("/commission");
  const item = page.getByRole("listitem").filter({ hasText: "Piqué polo shirts" });
  await expect(item).toContainText("4% of PKR 435,000.00");
  await expect(item).toContainText("MEEZAN-TRX-7781");
  await expect(item).toContainText("Approved");
  await expect(page.getByRole("region", { name: "PKR commission" })).toContainText("PKR 5,220.00");
});

test("a factory buys a featured listing; it activates only through the provider webhook", async ({ page }) => {
  await login(page, ACCOUNTS.knitFactory.email, ACCOUNTS.knitFactory.password);
  await page.goto("/dashboard");
  await page.getByRole("navigation").first().getByRole("link", { name: "Commission", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Commission and featured listing" })).toBeVisible();
  await expect(page.getByText("This statement is not a tax invoice.", { exact: false })).toBeVisible();
  await expect(page.getByText("Your factory is not featured right now.")).toBeVisible();
  await page.getByRole("button", { name: /Get featured · PKR 2,000\.00/ }).click();
  await expect(page).toHaveURL(/\/sandbox-checkout\//);
  await expect(page.getByRole("heading", { name: "Featured listing · 30 days" })).toBeVisible();
  await page.getByRole("button", { name: "Simulate successful payment" }).click();
  await expect(page).toHaveURL(/\/commission\?payment=returned/);
  await expect(page.getByText(/^Featured$/).first()).toBeVisible();
  await expect(page.getByRole("button", { name: /Extend by 30 days/ })).toBeVisible();
  await shot(page, "factory-commission");
});

test("brands see the featured factory in a section labelled as sponsored", async ({ page }) => {
  await login(page, demoBrand.email, demoBrand.password);
  await page.goto("/dashboard");
  const panel = page.getByRole("region", { name: "Featured (sponsored)" });
  await expect(panel).toContainText("Demo Knitwear Mills (Demo)");
  await expect(panel).toContainText("says nothing about verification status or quality");
  await shot(page, "brand-dashboard-featured");
});

test("admins see the purchase in featured listings, the ledger and the overview, and can change the price", async ({ page }) => {
  await logout(page);
  await login(page, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  await page.goto("/admin/featured");
  await expect(page.getByRole("cell", { name: /Demo Knitwear Mills/ })).toBeVisible();
  await page.getByLabel("Price").fill("2500");
  await page.getByRole("button", { name: "Save price" }).click();
  await expect(page.getByText("Currently PKR 2,500.00 for 30 days.", { exact: false })).toBeVisible();
  await shot(page, "admin-featured");

  await page.goto("/admin/ledger?type=FEATURED_PAYMENT_RECEIVED");
  await expect(page.getByRole("cell", { name: "Featured listing paid" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "PKR 2,000.00" })).toBeVisible();
  await shot(page, "admin-ledger");

  await page.goto("/admin/finance?currency=PKR");
  await expect(page.getByRole("heading", { name: "PKR", exact: true })).toBeVisible();
  const payments = page.getByRole("region", { name: "PKR payments" });
  await expect(payments).toContainText("Featured listing revenue");
  await expect(payments).toContainText("PKR 2,000.00");
  await shot(page, "admin-finance-pkr");

  await page.goto("/admin/commissions");
  await expect(page.getByRole("heading", { name: "Commissions", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: /Settlements awaiting approval/ })).toBeVisible();
  await shot(page, "admin-commissions");
});

test("the price change applies to the next purchase only", async ({ page }) => {
  await login(page, ACCOUNTS.knitFactory.email, ACCOUNTS.knitFactory.password);
  await page.goto("/commission");
  await expect(page.getByRole("button", { name: /Extend by 30 days · PKR 2,500\.00/ })).toBeVisible();
  await expect(page.getByText("PKR 2,000.00 ·", { exact: false })).toBeVisible();
});

test("non-admins cannot open the finance pages", async ({ page }) => {
  await login(page, ACCOUNTS.knitFactory.email, ACCOUNTS.knitFactory.password);
  for (const path of ["/admin/finance", "/admin/commissions", "/admin/commission-rules"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { name: "Finance", exact: true })).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Commission tiers" })).toHaveCount(0);
  }
  // A refund dialog is only for administrators; the factory has no such control on its own payments page.
  await page.goto("/payments");
  await expect(page.getByRole("button", { name: "Refund" })).toHaveCount(0);
});
