// Port of tests/e2e/admin-access.spec.ts for the MERN app (same steps, same selectors).
import { expect, test } from "@playwright/test";
import { ACCOUNTS } from "./env.js";
import { chip, confirmDialog, login, logout, pdf } from "./helpers.js";

test.describe.configure({ mode: "serial" });

// New passwords follow the policy: 12–16 characters with a capital, a small letter, a number and a symbol.
const factory = { email: `factory-${Date.now()}@e2e.test`, password: "Factory#Pass26", name: "E2E Stitch Works" };

test("a new manufacturer onboards and uploads documents while its account is under review", async ({ page }) => {
  await page.goto("/register?role=manufacturer");
  await page.getByLabel("Full name").fill("Bilal Ahmed");
  await page.getByLabel("Factory or business name").fill(factory.name);
  await page.getByLabel("Work email").fill(factory.email);
  await page.getByRole("textbox", { name: "Password", exact: true }).fill(factory.password);
  await page.getByLabel("Confirm password").fill(factory.password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/onboarding/);
  // Every new factory is reviewed by Fashinza; the factory is told so straight away.
  const review = page.getByRole("region", { name: "Your factory account is under review" });
  await expect(review).toBeVisible();
  await expect(review.getByText(/Fashinza reviews every new factory within 24–48 hours/)).toBeVisible();

  await page.getByLabel("About the factory").fill("Woven shirt specialist with 120 machines and an in-house sampling room.");
  await page.getByRole("textbox", { name: "Country", exact: true }).fill("Pakistan");
  await page.getByRole("textbox", { name: "City", exact: true }).fill("Faisalabad");
  await chip(page, "Product categories", "Shirts");
  await chip(page, "Production processes", "Cut and sew");
  await page.getByLabel("Minimum order (units)").fill("150");
  await page.getByLabel("Monthly capacity (units)").fill("6000");
  // Machinery: one machine type per row with a count.
  await page.getByLabel("Machine type, row 1").fill("Single-needle lockstitch");
  await page.getByLabel("Quantity of Single-needle lockstitch").fill("40");
  await page.getByRole("button", { name: "Add machine" }).click();
  await page.getByLabel("Machine type, row 2").fill("Overlock 4-thread");
  await page.getByLabel("Quantity of Overlock 4-thread").fill("12");
  await page.getByRole("button", { name: "Save and continue" }).click();
  await expect(page).toHaveURL(/\/factory\?welcome=1/);
  await expect(page.getByLabel("Machine type, row 1")).toHaveValue("Single-needle lockstitch");
  await expect(page.getByLabel("Quantity of Overlock 4-thread")).toHaveValue("12");

  // The review happens anyway, so there is no separate verification request while the account is pending.
  await expect(page.getByRole("region", { name: "Your factory account is under review" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Request verification" })).toHaveCount(0);
  await page.locator("#doc-file").setInputFiles(pdf("registration.pdf"));
  await page.getByRole("button", { name: "Upload" }).click();
  await expect(page.getByRole("link", { name: "Business registration" })).toBeVisible();

  // Opportunities stay closed until the account is approved; the page shows the notice instead.
  await page.goto("/opportunities");
  await expect(page.getByRole("heading", { name: "Opportunities", level: 1 })).toBeVisible();
  await expect(page.getByRole("region", { name: "Your factory account is under review" })).toBeVisible();
});

test("an administrator reviews the factory, asks for more information and approves it", async ({ page }) => {
  await logout(page);
  await login(page, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  await page.goto("/admin/accounts?role=MANUFACTURER");
  await expect(page.getByRole("heading", { name: "Account approvals", level: 1 })).toBeVisible();
  await page.getByRole("link", { name: factory.name }).filter({ visible: true }).first().click();
  await expect(page.getByRole("heading", { name: factory.name, level: 1 })).toBeVisible();
  const reviewUrl = page.url();

  await page.getByRole("button", { name: "Ask for more information" }).click();
  await confirmDialog(page, "Send request", { "What do you need?": "Please add your website or a social media page." });
  await expect(page.getByText("Information requested").first()).toBeVisible();

  // The uploaded documents are checked on the factory documents page, which also lists the machinery.
  await page.getByRole("link", { name: "Review documents" }).click();
  await expect(page.getByText("Single-needle lockstitch")).toBeVisible();
  await page.getByRole("button", { name: "Verify" }).first().click();
  await confirmDialog(page, "Verify document");

  await page.goto(reviewUrl);
  await page.getByRole("button", { name: "Approve factory" }).click();
  await confirmDialog(page, "Approve factory", { "Note to the factory": "Registration certificate checked against the registry." });
  await expect(page.getByText("Approved factory").first()).toBeVisible();

  await logout(page);
  await login(page, factory.email, factory.password);
  await page.goto("/notifications");
  await expect(page.getByText("Your factory is approved")).toBeVisible();
  await page.goto("/opportunities");
  await expect(page.getByRole("region", { name: "Your factory account is under review" })).toHaveCount(0);
  await expect(page.getByRole("navigation", { name: "Opportunity views" })).toBeVisible();
});

test("a verified factory updates its machinery, with errors shown on the incomplete row", async ({ page }) => {
  await logout(page);
  await login(page, factory.email, factory.password);
  await page.goto("/factory");
  await page.getByRole("button", { name: "Add machine" }).click();
  await page.getByLabel("Machine type, row 3").fill("Flatlock / coverstitch");
  await page.getByRole("button", { name: "Save factory profile" }).click();
  await expect(page.getByText("Enter how many.")).toBeVisible();
  await page.getByLabel("Quantity of Flatlock / coverstitch").fill("6");
  await page.getByRole("button", { name: "Remove Overlock 4-thread" }).click();
  await page.getByRole("button", { name: "Save factory profile" }).click();
  await expect(page.getByText("Factory profile saved.")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Machine type, row 2")).toHaveValue("Flatlock / coverstitch");
  await expect(page.getByLabel("Machine type, row 3")).toHaveCount(0);
});

test("an administrator suspends an account and it can no longer sign in", async ({ page }) => {
  await logout(page);
  await login(page, ACCOUNTS.admin.email, ACCOUNTS.admin.password);
  await page.goto(`/admin/users?q=${encodeURIComponent(factory.email)}`);
  await page.getByRole("button", { name: "Suspend" }).click();
  await confirmDialog(page, "Suspend account", { "Reason (recorded in the audit log)": "E2E suspension test" });
  await expect(page.getByRole("cell", { name: /Suspended/ })).toBeVisible();

  await logout(page);
  await page.goto("/login");
  await page.getByLabel("Email").fill(factory.email);
  await page.getByRole("textbox", { name: "Password", exact: true }).fill(factory.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText(/This account has been suspended/)).toBeVisible();
});

test.describe("access control and validation", () => {
  test("signed-out visitors are sent to login with a return path", async ({ page }) => {
    await page.goto("/orders");
    await expect(page).toHaveURL(/\/login\?next=%2Forders/);
  });

  test("non-admins cannot open admin pages", async ({ page }) => {
    await login(page, ACCOUNTS.knitFactory.email, ACCOUNTS.knitFactory.password);
    await page.goto("/admin/users");
    await expect(page).toHaveURL(/\/dashboard\?denied=1/);
    await expect(page.getByText("That page is not available for your account type.")).toBeVisible();
  });

  test("files cannot be downloaded without a session", async ({ request }) => {
    const res = await request.get("/api/files/projects/00000000000000000000000000000000.pdf");
    expect(res.status()).toBe(401);
  });

  test("webhooks with a bad signature are rejected", async ({ request }) => {
    const res = await request.post("/api/webhooks/payments/sandbox", { data: { id: "evt_fake", type: "payment.succeeded", data: { providerRef: "x" } }, headers: { "x-fashinza-signature": "t=1,v1=00" } });
    expect(res.status()).toBe(400);
  });

  test("login and registration show field-level validation", async ({ page }) => {
    await page.goto("/login");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByText("Enter a valid email address.")).toBeVisible();
    await page.getByLabel("Email").fill("nobody@e2e.test");
    await page.getByRole("textbox", { name: "Password", exact: true }).fill("WrongPassword1");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByText("The email or password is incorrect.")).toBeVisible();

    await page.goto("/register");
    const password = page.getByRole("textbox", { name: "Password", exact: true });
    await password.fill("short");
    // The checklist under the field ticks each rule of the password policy as it is met.
    const rules = page.locator("#password-requirements");
    await expect(rules.locator("li", { hasText: "A small letter" })).toHaveAttribute("data-met", "true");
    await expect(rules.locator("li", { hasText: "12 to 16 characters" })).toHaveAttribute("data-met", "false");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.getByText("Use 12 to 16 characters.")).toBeVisible();
    await expect(page.getByText("Enter your full name.")).toBeVisible();
    await password.fill("Shortpass1234");
    await expect(rules.locator("li", { hasText: "12 to 16 characters" })).toHaveAttribute("data-met", "true");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.getByText("Include at least one symbol, such as ! @ # $ %.")).toBeVisible();
  });

  test("the health check reports the database", async ({ request }) => {
    const res = await request.get("/api/health");
    expect(res.ok()).toBe(true);
    expect(await res.json()).toMatchObject({ status: "ok", database: "ok" });
  });
});
