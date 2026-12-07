/**
 * Brand approval (MERN addition, services/account-approval.js): new brands start PENDING, cannot create, edit or
 * submit projects until an administrator approves them (403 BRAND_NOT_APPROVED), and every decision is audited
 * and sent to the brand. Also covers the administrators' read-only access to every project and order.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";

// Emails are captured instead of being sent or logged.
const mail = vi.hoisted(() => ({ sent: /** @type {{ to: string | string[], subject: string, text: string }[]} */ ([]) }));
vi.mock("../../src/lib/mail.js", async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    sendMailInBackground: (m) => void mail.sent.push(m),
    sendMail: async (m) => {
      mail.sent.push(m);
      return { sent: false };
    },
  };
});

const { createApp } = await import("../../src/app.js");
const { registerAccount, currentUserSummary } = await import("../../src/services/accounts.js");
const { addAttachment, cancelProject, deleteDraft, getProject, saveProject, submitProject } = await import("../../src/services/projects.js");
const {
  assertAccountApproved,
  assertBrandApproved,
  countAccountsByApproval,
  countBrandsByApproval,
  decideAccountApproval,
  decideBrandApproval,
  getAccount,
  getBrand,
  listAccounts,
  listBrands,
  requestAccountInfo,
} = await import("../../src/services/account-approval.js");
const { getOpportunity, listOpportunities } = await import("../../src/services/opportunities.js");
const { ManufacturerProfile } = await import("../../src/models/index.js");
const { listAllProjects } = await import("../../src/services/admin.js");
const { adminDashboard } = await import("../../src/services/dashboard.js");
const { getOrder } = await import("../../src/services/orders.js");
const { resetRateLimits } = await import("../../src/lib/rate-limit.js");
const { AuditLog, Notification, Project, User } = await import("../../src/models/index.js");
const { makeAdmin, makeBrand, makeFactory, makeOrder, makeSubmittedProject, makeUser, pdfFile, PASSWORD, resetDb } = await import("../support/fixtures.js");
const { sameOrigin, sessionCookie } = await import("../support/http.js");

const PENDING_MESSAGE = "Your brand is waiting for approval (usually 24–48 hours). You can create projects once it's approved.";
const REJECTED_MESSAGE = "Your brand was not approved. Contact us if you think this is a mistake.";

beforeEach(async () => {
  await resetDb();
  resetRateLimits();
  mail.sent.length = 0;
});

const app = createApp({ clientDistDir: "/nonexistent-client-dist", publicDir: "/nonexistent-public" });

describe("registration", () => {
  it("creates brands and factories PENDING and tells every active administrator about each", async () => {
    const admin = await makeAdmin();
    const second = await makeAdmin();
    await User.updateOne({ _id: second.id }, { $set: { status: "SUSPENDED" } });
    const id = await registerAccount({ role: "BRAND", name: "Ayesha Khan", organization: "Loom & Line", email: "ayesha@example.test", password: PASSWORD, confirmPassword: PASSWORD });
    expect(await User.findById(id).lean()).toMatchObject({ approvalStatus: "PENDING" });
    const notes = await Notification.find({ userId: admin.id }).lean();
    expect(notes).toEqual([expect.objectContaining({ title: "New brand awaiting approval", link: `/admin/accounts/${id}` })]);
    expect(await Notification.countDocuments({ userId: second.id })).toBe(0);
    // The administrators' email is sent after the transaction.
    expect(mail.sent).toEqual([expect.objectContaining({ to: [admin.email], subject: "New brand awaiting approval: Loom & Line" })]);
    expect(mail.sent[0].text).toContain(`/admin/accounts/${id}`);
    // The brand's own welcome notification explains the review.
    expect((await Notification.findOne({ userId: id }).lean()).message).toMatch(/within 24–48 hours/);

    // Factories wait for approval too.
    const factory = await makeUser("MANUFACTURER", "Indus Knits");
    expect(await User.findById(factory.id).lean()).toMatchObject({ approvalStatus: "PENDING" });
    expect(await Notification.findOne({ userId: admin.id, link: `/admin/accounts/${factory.id}` }).lean()).toMatchObject({ title: "New factory awaiting approval" });
    expect(mail.sent.map((m) => m.subject)).toContain("New factory awaiting approval: Indus Knits");
    expect((await Notification.findOne({ userId: factory.id }).lean()).message).toMatch(/reviews every new factory within 24–48 hours/);
  });

  it("lets trusted callers (the demo seed) create an approved brand without a review request", async () => {
    const admin = await makeAdmin();
    const id = await registerAccount(
      { role: "BRAND", name: "Demo Brand Manager", organization: "Demo Brand (Demo)", email: "demo@example.test", password: PASSWORD, confirmPassword: PASSWORD },
      { approved: true },
    );
    expect(await User.findById(id).lean()).toMatchObject({ approvalStatus: "APPROVED" });
    expect(await Notification.countDocuments({ userId: admin.id })).toBe(0);
    expect(mail.sent).toEqual([]);
  });

  it("reads users without the field (created before approvals) as approved", async () => {
    const brand = await makeBrand({ approved: false });
    await User.collection.updateOne({ _id: (await User.findById(brand.id))._id }, { $unset: { approvalStatus: "" } });
    await expect(assertBrandApproved(brand)).resolves.toBeUndefined();
    expect(await currentUserSummary(brand)).toMatchObject({ approvalStatus: "APPROVED", approvalNote: null });
  });
});

describe("project gating", () => {
  it("refuses to create projects for a pending brand, with the waiting message", async () => {
    const brand = await makeBrand({ approved: false });
    await expect(saveProject(brand, null, { name: "Organic tee", category: "T_SHIRTS" }, 1)).rejects.toMatchObject({
      code: "BRAND_NOT_APPROVED",
      message: PENDING_MESSAGE,
    });
    expect(await Project.countDocuments()).toBe(0);

    const cookie = await sessionCookie(brand.id);
    const res = await sameOrigin(request(app).post("/api/projects/save-step"))
      .set("Cookie", cookie)
      .send({ step: 1, name: "Organic tee", category: "T_SHIRTS", description: "" });
    expect(res.status).toBe(403);
    expect(res.body.error).toEqual({ code: "BRAND_NOT_APPROVED", message: PENDING_MESSAGE });
    // The profile stays editable while waiting.
    const profile = await sameOrigin(request(app).put("/api/profile/brand"))
      .set("Cookie", cookie)
      .send({ companyName: "North Thread", country: "United Kingdom", city: "", website: "", phone: "", description: "" });
    expect(profile.body).toEqual({ ok: true, message: "Company profile saved." });
    // GET /api/auth/me tells the client.
    const me = await request(app).get("/api/auth/me").set("Cookie", cookie);
    expect(me.body.user).toMatchObject({ role: "BRAND", approvalStatus: "PENDING", approvalNote: null });
  });

  it("stops edits, files and submission when approval is withdrawn, but allows cancelling and deleting drafts", async () => {
    const admin = await makeAdmin();
    const brand = await makeBrand();
    const draftId = await saveProject(brand, null, { name: "Draft tee", category: "T_SHIRTS" }, 1);
    const otherDraft = await saveProject(brand, null, { name: "Second draft", category: "T_SHIRTS" }, 1);
    await makeFactory(admin);
    const { projectId } = await makeSubmittedProject(brand);
    await decideBrandApproval(admin, brand.id, "REJECTED", "We could not confirm the company.");

    const refused = { code: "BRAND_NOT_APPROVED", message: REJECTED_MESSAGE };
    await expect(saveProject(brand, null, { name: "New tee", category: "T_SHIRTS" }, 1)).rejects.toMatchObject(refused);
    await expect(saveProject(brand, draftId, { name: "Renamed tee", category: "T_SHIRTS" }, 1)).rejects.toMatchObject(refused);
    await expect(submitProject(brand, draftId)).rejects.toMatchObject(refused);
    await expect(addAttachment(brand, draftId, pdfFile(), "TECH_PACK")).rejects.toMatchObject(refused);
    // Reading, cancelling and deleting stay possible.
    expect((await getProject(brand, draftId)).name).toBe("Draft tee");
    await deleteDraft(brand, otherDraft);
    await cancelProject(brand, projectId, "Brand not approved");
    expect((await Project.findById(projectId).lean()).status).toBe("CANCELLED");

    const me = await request(app).get("/api/auth/me").set("Cookie", await sessionCookie(brand.id));
    expect(me.body.user).toMatchObject({ approvalStatus: "REJECTED", approvalNote: "We could not confirm the company." });
  });
});

describe("administrator decisions", () => {
  it("approves a brand: verified, audited, notified in the app and by email", async () => {
    const admin = await makeAdmin();
    const brand = await makeBrand({ approved: false });
    mail.sent.length = 0;
    await decideBrandApproval(admin, brand.id, "APPROVED", "  Website and registry checked.  ");
    const user = await User.findById(brand.id).lean();
    expect(user).toMatchObject({ approvalStatus: "APPROVED", approvalNote: "Website and registry checked." });
    expect(user.approvalReviewedAt).toBeInstanceOf(Date);
    expect(String(user.approvalReviewedById)).toBe(admin.id);
    expect(await AuditLog.findOne({ targetId: brand.id }).lean()).toMatchObject({
      action: "BRAND_APPROVED",
      actorId: expect.anything(),
      targetType: "User",
      reason: "Website and registry checked.",
      metadata: { from: "PENDING", to: "APPROVED" },
    });
    const note = await Notification.findOne({ userId: brand.id, title: "Your brand is approved" }).lean();
    expect(note).toMatchObject({ type: "VERIFICATION_DECISION", link: "/projects/new" });
    expect(note.message).toContain("Website and registry checked.");
    expect(mail.sent).toEqual([expect.objectContaining({ to: brand.email, subject: "Your brand is approved on Fashinza" })]);
    // Now it can create projects.
    await expect(saveProject(brand, null, { name: "Organic tee", category: "T_SHIRTS" }, 1)).resolves.toEqual(expect.any(String));
    // Repeating the same decision is refused; revisiting it is allowed.
    await expect(decideBrandApproval(admin, brand.id, "APPROVED")).rejects.toMatchObject({ code: "CONFLICT", message: "This brand is already approved." });
  });

  it("rejects only with a reason, which the brand receives, and allows a later approval", async () => {
    const admin = await makeAdmin();
    const brand = await makeBrand({ approved: false });
    mail.sent.length = 0;
    await expect(decideBrandApproval(admin, brand.id, "REJECTED", "   ")).rejects.toMatchObject({
      code: "INVALID",
      fieldErrors: { note: "Give a reason for rejecting the brand." },
    });
    await decideBrandApproval(admin, brand.id, "REJECTED", "The website does not exist.");
    expect(await User.findById(brand.id).lean()).toMatchObject({ approvalStatus: "REJECTED", approvalNote: "The website does not exist." });
    expect(await AuditLog.findOne({ targetId: brand.id, action: "BRAND_REJECTED" }).lean()).toMatchObject({ reason: "The website does not exist." });
    expect(await Notification.findOne({ userId: brand.id, title: "Brand not approved" }).lean()).toMatchObject({ message: "The website does not exist." });
    expect(mail.sent).toHaveLength(1);
    expect(mail.sent[0]).toMatchObject({ to: brand.email, subject: "Your Fashinza brand registration" });
    expect(mail.sent[0].text).toContain("Reason: The website does not exist.");

    await decideBrandApproval(admin, brand.id, "APPROVED");
    expect(await User.findById(brand.id).lean()).toMatchObject({ approvalStatus: "APPROVED", approvalNote: null });
    expect(await AuditLog.countDocuments({ targetId: brand.id, action: { $in: ["BRAND_APPROVED", "BRAND_REJECTED"] } })).toBe(2);
  });

  it("is only for administrators, and only for brands", async () => {
    const admin = await makeAdmin();
    const brand = await makeBrand({ approved: false });
    const factory = await makeUser("MANUFACTURER");
    await expect(decideBrandApproval(brand, brand.id, "APPROVED")).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(listBrands(factory)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(decideBrandApproval(admin, factory.id, "APPROVED")).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(getBrand(admin, "not-an-id")).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("lists brands by approval status (pending oldest first), with search and tab counts", async () => {
    const admin = await makeAdmin();
    const older = await makeBrand({ approved: false });
    const approved = await makeBrand();
    const newer = await makeBrand({ approved: false });
    // Mongoose ignores updates to createdAt, so back-date it in the collection directly.
    await User.collection.updateOne({ _id: (await User.findById(older.id))._id }, { $set: { createdAt: new Date(Date.now() - 3 * 86400000) } });
    const pending = await listBrands(admin, { status: "PENDING" });
    // The pending queue puts the longest wait first; the older one is past the 48-hour promise.
    expect(pending.items.map((b) => b.id)).toEqual([older.id, newer.id]);
    expect(pending.items[0]).toMatchObject({ role: "BRAND", approvalStatus: "PENDING", overdue: true, activity: 0, business: { name: expect.stringMatching(/^Brand /) } });
    expect(pending.items[1]).toMatchObject({ overdue: false });
    expect((await listBrands(admin, { status: "APPROVED" })).items.map((b) => b.id)).toEqual([approved.id]);
    expect((await listBrands(admin, {})).total).toBe(3);
    expect(await countBrandsByApproval(admin)).toEqual({ PENDING: 2, APPROVED: 1, REJECTED: 0 });
    // Search by email, person or company name.
    expect((await listBrands(admin, { q: older.email.toUpperCase() })).items.map((b) => b.id)).toEqual([older.id]);
    const company = (await getBrand(admin, newer.id)).profile.companyName;
    expect((await listBrands(admin, { q: company })).items.map((b) => b.id)).toContain(newer.id);
    expect((await adminDashboard(admin)).pendingBrands).toBe(2);
  });

  it("serves the queue, the review page and decisions over HTTP to administrators only", async () => {
    const admin = await makeAdmin();
    const brand = await makeBrand({ approved: false });
    const adminCookie = await sessionCookie(admin.id);

    const queue = await request(app).get("/api/admin/brands").set("Cookie", adminCookie);
    expect(queue.status).toBe(200);
    expect(queue.body).toMatchObject({ status: "PENDING", total: 1, counts: { PENDING: 1, APPROVED: 0, REJECTED: 0 }, items: [{ id: brand.id }] });
    const all = await request(app).get("/api/admin/brands?status=ALL").set("Cookie", adminCookie);
    expect(all.body).toMatchObject({ status: null, total: 1 });

    const review = await request(app).get(`/api/admin/brands/${brand.id}`).set("Cookie", adminCookie);
    expect(review.body).toMatchObject({
      brand: { id: brand.id, email: brand.email, approvalStatus: "PENDING", profileCompleted: true },
      profile: { companyName: expect.any(String), country: "United Kingdom", socialLinks: [] },
      projects: { total: 0, recent: [], activeOrders: 0 },
      history: [],
    });

    const missing = await sameOrigin(request(app).post(`/api/admin/brands/${brand.id}/approval`)).set("Cookie", adminCookie).send({ decision: "REJECTED" });
    expect(missing.status).toBe(400);
    expect(missing.body.error.fieldErrors).toEqual({ note: "Give a reason for rejecting the brand." });
    const approve = await sameOrigin(request(app).post(`/api/admin/brands/${brand.id}/approval`)).set("Cookie", adminCookie).send({ decision: "APPROVED", note: "" });
    expect(approve.body).toEqual({ ok: true, message: "Brand approved. The brand has been notified by email and in the app." });
    const after = await request(app).get(`/api/admin/brands/${brand.id}`).set("Cookie", adminCookie);
    expect(after.body.brand).toMatchObject({ approvalStatus: "APPROVED", approvalReviewedBy: { name: "Admin" } });
    expect(after.body.history).toEqual([expect.objectContaining({ action: "BRAND_APPROVED", actor: { name: "Admin" } })]);

    const brandCookie = await sessionCookie(brand.id);
    expect((await request(app).get("/api/admin/brands").set("Cookie", brandCookie)).body.error.code).toBe("ROLE_DENIED");
    const forged = await sameOrigin(request(app).post(`/api/admin/brands/${brand.id}/approval`)).set("Cookie", brandCookie).send({ decision: "APPROVED" });
    expect(forged.status).toBe(403);
  });
});

describe("administrators can open every project and order", () => {
  it("lists every project and opens drafts, submitted projects and orders read-only", async () => {
    const { admin, brand, projectId, order } = await makeOrder();
    const other = await makeBrand();
    const draftId = await saveProject(other, null, { name: "Private draft", category: "DENIM" }, 1);

    const all = await listAllProjects(admin);
    expect(all.items.map((p) => p.id).sort()).toEqual([projectId, draftId].sort());
    expect(all.items.find((p) => p.id === projectId)).toMatchObject({ brand: { id: brand.id, approvalStatus: "APPROVED" }, order: { id: order.id } });
    expect((await listAllProjects(admin, { status: "DRAFT" })).items.map((p) => p.id)).toEqual([draftId]);
    expect((await listAllProjects(admin, { status: "ACTIVE" })).items.map((p) => p.id)).toEqual([projectId]);
    expect((await listAllProjects(admin, { q: "private" })).items.map((p) => p.id)).toEqual([draftId]);
    expect(all.counts).toMatchObject({ DRAFT: 1 });
    await expect(listAllProjects(brand)).rejects.toMatchObject({ code: "FORBIDDEN" });

    expect((await getProject(admin, draftId)).name).toBe("Private draft");
    expect((await getOrder(admin, order.id)).id).toBe(order.id);

    const cookie = await sessionCookie(admin.id);
    for (const id of [draftId, projectId]) {
      const res = await request(app).get(`/api/projects/${id}/detail`).set("Cookie", cookie);
      expect(res.status, id).toBe(200);
      expect(res.body.project.id).toBe(id);
    }
    expect((await request(app).get(`/api/orders/${order.id}`).set("Cookie", cookie)).body.order.id).toBe(order.id);
    const list = await request(app).get("/api/admin/projects?status=ACTIVE").set("Cookie", cookie);
    expect(list.body).toMatchObject({ total: 1, items: [{ id: projectId }] });
    // Read-only: administrators cannot change a brand's project.
    const save = await sameOrigin(request(app).post("/api/projects/save-step")).set("Cookie", cookie).send({ step: 1, projectId: draftId, name: "Changed", category: "DENIM" });
    expect(save.body.error.code).toBe("ROLE_DENIED");
  });
});

describe("factory approval", () => {
  const FACTORY_PENDING = "Your factory account is under review (usually 24–48 hours). You can see projects and send quotations once it's approved.";

  it("keeps a pending factory away from opportunities and quotations, then approval verifies it", async () => {
    const admin = await makeAdmin();
    const factory = await makeFactory(admin, { approved: false, verify: false });
    await expect(assertAccountApproved(factory)).rejects.toMatchObject({ code: "FACTORY_NOT_APPROVED", message: FACTORY_PENDING });
    await expect(listOpportunities(factory)).rejects.toMatchObject({ code: "FACTORY_NOT_APPROVED" });
    await expect(getOpportunity(factory, "000000000000000000000000")).rejects.toMatchObject({ code: "FACTORY_NOT_APPROVED" });
    const cookie = await sessionCookie(factory.id);
    const res = await request(app).get("/api/opportunities").set("Cookie", cookie);
    expect(res.status).toBe(403);
    expect(res.body.error).toEqual({ code: "FACTORY_NOT_APPROVED", message: FACTORY_PENDING });
    // The session summary tells the client.
    expect(await currentUserSummary(factory)).toMatchObject({ approvalStatus: "PENDING" });

    await decideAccountApproval(admin, factory.id, "APPROVED", "Registry entry checked.");
    expect(await User.findById(factory.id).lean()).toMatchObject({ approvalStatus: "APPROVED", approvalNote: "Registry entry checked." });
    expect(await ManufacturerProfile.findOne({ userId: factory.id }).lean()).toMatchObject({ verificationStatus: "VERIFIED" });
    await expect(listOpportunities(factory)).resolves.toMatchObject({ items: [] });
    expect(await Notification.findOne({ userId: factory.id, title: "Your factory is approved" }).lean()).toMatchObject({ link: "/opportunities" });
    expect(mail.sent.at(-1)).toMatchObject({ to: factory.email, subject: "Your factory is approved on Fashinza" });
    expect(await AuditLog.findOne({ action: "FACTORY_APPROVED", targetId: factory.id }).lean()).toMatchObject({ reason: "Registry entry checked." });
  });

  it("rejecting a factory needs a reason and withdraws its verification", async () => {
    const admin = await makeAdmin();
    const factory = await makeFactory(admin);
    await User.updateOne({ _id: factory.id }, { $set: { approvalStatus: "PENDING" } });
    await expect(decideAccountApproval(admin, factory.id, "REJECTED", " ")).rejects.toMatchObject({ code: "INVALID", message: "Give a reason for rejecting the factory." });
    await decideAccountApproval(admin, factory.id, "REJECTED", "No factory at the listed address.");
    expect(await ManufacturerProfile.findOne({ userId: factory.id }).lean()).toMatchObject({ verificationStatus: "REJECTED", verificationNote: "No factory at the listed address." });
    await expect(listOpportunities(factory)).rejects.toMatchObject({ code: "FACTORY_NOT_APPROVED", message: /was not approved/ });
  });

  it("verifying a factory's documents also approves its pending account", async () => {
    const admin = await makeAdmin();
    const factory = await makeFactory(admin, { approved: false });
    expect(await User.findById(factory.id).lean()).toMatchObject({ approvalStatus: "APPROVED" });
  });

  it("asks a pending account for more information without deciding", async () => {
    const admin = await makeAdmin();
    const brand = await makeBrand({ approved: false });
    await expect(requestAccountInfo(admin, brand.id, "  ")).rejects.toMatchObject({ code: "INVALID" });
    await requestAccountInfo(admin, brand.id, "Please add your website or Instagram page.");
    expect(await User.findById(brand.id).lean()).toMatchObject({ approvalStatus: "PENDING", approvalInfoRequest: "Please add your website or Instagram page." });
    expect(await currentUserSummary(brand)).toMatchObject({ approvalInfoRequest: "Please add your website or Instagram page." });
    expect(await Notification.findOne({ userId: brand.id, title: "Fashinza needs more information" }).lean()).toMatchObject({ link: "/profile" });
    expect(mail.sent.at(-1)).toMatchObject({ to: brand.email, subject: "Fashinza needs more information to approve your account" });
    // A decision clears the request; asking again after a decision is refused.
    await decideAccountApproval(admin, brand.id, "APPROVED");
    expect((await User.findById(brand.id).lean()).approvalInfoRequest).toBeUndefined();
    await expect(requestAccountInfo(admin, brand.id, "More?")).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("lists brands and factories in one queue with role filters, counts and the review page", async () => {
    const admin = await makeAdmin();
    const brand = await makeBrand({ approved: false });
    const factory = await makeFactory(admin, { approved: false, verify: false });
    await User.collection.updateOne({ _id: (await User.findById(factory.id))._id }, { $set: { createdAt: new Date(Date.now() - 3 * 86400000) } });
    const queue = await listAccounts(admin, { status: "PENDING" });
    expect(queue.items.map((a) => a.id)).toEqual([factory.id, brand.id]);
    expect(queue.items[0]).toMatchObject({ role: "MANUFACTURER", overdue: true, business: { name: expect.stringMatching(/^Factory /), verificationStatus: "UNSUBMITTED" } });
    expect((await listAccounts(admin, { status: "PENDING", role: "MANUFACTURER" })).items.map((a) => a.id)).toEqual([factory.id]);
    expect(await countAccountsByApproval(admin)).toEqual({ PENDING: 2, APPROVED: 0, REJECTED: 0, overdue: 1 });
    const review = await getAccount(admin, factory.id);
    expect(review).toMatchObject({ account: { role: "MANUFACTURER", approvalStatus: "PENDING", overdue: true }, activity: { quotations: 0, activeOrders: 0 }, documents: [] });
    expect(review.factoryProfileId).toEqual(expect.any(String));
    expect(await adminDashboard(admin)).toMatchObject({ pendingBrands: 1, pendingFactoryAccounts: 1, overdueApprovals: 1 });

    const cookie = await sessionCookie(admin.id);
    const list = await request(app).get("/api/admin/accounts?role=MANUFACTURER").set("Cookie", cookie);
    expect(list.body).toMatchObject({ status: "PENDING", role: "MANUFACTURER", total: 1, counts: { PENDING: 1 } });
    const ask = await sameOrigin(request(app).post(`/api/admin/accounts/${brand.id}/request-info`)).set("Cookie", cookie).send({ message: "Add a website." });
    expect(ask.status).toBe(200);
    const decide = await sameOrigin(request(app).post(`/api/admin/accounts/${factory.id}/approval`)).set("Cookie", cookie).send({ decision: "APPROVED" });
    expect(decide.body.message).toMatch(/^Account approved/);
    const brandCookie = await sessionCookie(brand.id);
    expect((await request(app).get("/api/admin/accounts").set("Cookie", brandCookie)).status).toBe(403);
  });
});
