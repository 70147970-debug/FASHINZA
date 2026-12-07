/**
 * Account approval for brands and factories. Every new BRAND and MANUFACTURER account starts PENDING; an
 * administrator checks that the business is real (usually within 24–48 hours) and approves it or rejects it with
 * a reason. The administrator can also ask the account holder for more information without deciding. Decisions
 * can be revisited.
 *
 * While an account is not approved its holder can sign in, edit their profile and (factories) upload documents,
 * but:
 *  - a brand cannot create, edit or submit production projects (403 BRAND_NOT_APPROVED);
 *  - a factory cannot see opportunities or send quotations (403 FACTORY_NOT_APPROVED), and is not matched.
 * Approving a factory also verifies it (ManufacturerProfile.verificationStatus VERIFIED), so it can be matched to
 * projects straight away; rejecting a factory withdraws its verification. Individual documents and certificates
 * are still reviewed on the factory verification pages (services/admin.js).
 *
 * Stored on the user (models/User.js): approvalStatus, approvalNote, approvalReviewedAt, approvalReviewedById,
 * approvalInfoRequest, approvalInfoRequestedAt. A missing approvalStatus (records created before this feature)
 * counts as APPROVED.
 */
import { ApprovalStatus, ProjectStatus } from "@fashinza/shared/enums.js";
import { withTransaction } from "../db.js";
import { assertRole } from "../lib/access.js";
import { AppError, conflict, invalid, notFound } from "../lib/errors.js";
import { audit, notify } from "../lib/events.js";
import { idOf, toObjectId } from "../lib/ids.js";
import { appLink, composeEmail, sendMailInBackground } from "../lib/mail.js";
import { mapById, oneByRef } from "../lib/relations.js";
import { containsInsensitive, serialize } from "../lib/serialize.js";
import { config } from "../config.js";
import { AuditLog, BrandProfile, ManufacturerDocument, ManufacturerProfile, Order, Project, Quotation, User } from "../models/index.js";
import { countBy, resolveAuditTargets } from "./admin.js";

/** Roles whose accounts need approval. */
export const REVIEWED_ROLES = Object.freeze(["BRAND", "MANUFACTURER"]);

/** How long a review should take; pending accounts older than this are flagged as overdue. */
export const REVIEW_HOURS = 48;

export const BRAND_NOT_APPROVED_MESSAGES = Object.freeze({
  PENDING: "Your brand is waiting for approval (usually 24–48 hours). You can create projects once it's approved.",
  REJECTED: "Your brand was not approved. Contact us if you think this is a mistake.",
});

export const FACTORY_NOT_APPROVED_MESSAGES = Object.freeze({
  PENDING: "Your factory account is under review (usually 24–48 hours). You can see projects and send quotations once it's approved.",
  REJECTED: "Your factory account was not approved. Contact us if you think this is a mistake.",
});

/** Words used in messages, per role. */
const NOUN = { BRAND: "brand", MANUFACTURER: "factory" };

/** The effective approval status of a user document (missing → APPROVED). */
export function approvalOf(user) {
  return user?.approvalStatus ?? "APPROVED";
}

/** MongoDB filter on `user` for one approval status (APPROVED includes users without the field). */
export function approvalFilter(status) {
  return status === "APPROVED" ? { approvalStatus: { $in: ["APPROVED", null] } } : { approvalStatus: status };
}

/** Whether a pending account has waited longer than the review promise. */
export function isOverdue(user, now = Date.now()) {
  return approvalOf(user) === "PENDING" && !!user.createdAt && now - new Date(user.createdAt).getTime() > REVIEW_HOURS * 3600_000;
}

/**
 * Throws 403 unless the account behind `actor` is approved: BRAND_NOT_APPROVED for brands, FACTORY_NOT_APPROVED
 * for factories. Administrators pass (role checks are the caller's job). Reads the database, not the actor, so a
 * decision applies to sessions that are already open.
 * @param {{ id: string, role: string }} actor
 * @param {import("mongoose").ClientSession} [session]
 */
export async function assertAccountApproved(actor, session) {
  if (!REVIEWED_ROLES.includes(actor.role)) return;
  const user = await User.findById(toObjectId(actor.id), { approvalStatus: 1 })
    .session(session ?? null)
    .lean();
  const status = approvalOf(user);
  if (status === "APPROVED") return;
  if (actor.role === "BRAND") {
    throw new AppError(BRAND_NOT_APPROVED_MESSAGES[status] ?? BRAND_NOT_APPROVED_MESSAGES.PENDING, "BRAND_NOT_APPROVED");
  }
  throw new AppError(FACTORY_NOT_APPROVED_MESSAGES[status] ?? FACTORY_NOT_APPROVED_MESSAGES.PENDING, "FACTORY_NOT_APPROVED");
}

/** Brand-only check kept for the project services (other roles pass). */
export async function assertBrandApproved(actor, session) {
  if (actor.role !== "BRAND") return;
  await assertAccountApproved(actor, session);
}

/**
 * Tells every active administrator that a brand or factory registered (in-app, inside the registration
 * transaction). Returns their email addresses for `emailAdminsAboutNewAccount`, called after the commit.
 * @param {{ id: string, name: string, email: string, organization: string, role: "BRAND" | "MANUFACTURER" }} account
 */
export async function notifyAdminsOfNewAccount(session, account) {
  const admins = await User.find({ role: "ADMIN", status: "ACTIVE" }, { _id: 1, email: 1 })
    .session(session ?? null)
    .lean();
  if (!admins.length) return [];
  const noun = NOUN[account.role] ?? "account";
  await notify(
    session,
    admins.map((a) => idOf(a._id)),
    "SYSTEM",
    `New ${noun} awaiting approval`,
    `${account.organization} (${account.name}) registered and is waiting for approval. Check the ${noun} within 24–48 hours.`,
    `/admin/accounts/${account.id}`,
  );
  return admins.map((a) => a.email);
}

/** Email to the administrators about a new brand or factory. Never throws. */
export function emailAdminsAboutNewAccount(adminEmails, account) {
  if (!adminEmails?.length) return;
  const noun = NOUN[account.role] ?? "account";
  const blocked = account.role === "BRAND" ? "cannot create production projects" : "cannot see projects or send quotations";
  const { text, html } = composeEmail({
    greeting: "Hello,",
    paragraphs: [
      `${account.organization} registered on Fashinza as a ${account.role === "BRAND" ? "fashion brand" : "garment factory"} (${account.name}, ${account.email}).`,
      `The ${noun} ${blocked} until it is approved. Please check that the business is genuine and approve or reject it within 24–48 hours.`,
    ],
    action: { label: `Review the ${noun}`, href: appLink(`/admin/accounts/${account.id}`) },
  });
  sendMailInBackground({ to: adminEmails, subject: `New ${noun} awaiting approval: ${account.organization}`, text, html });
}

// ───────────────────────────── Admin: list, review, decide ─────────────────────────────

const page = (p) => Math.max(1, p ?? 1);
const pages = (total, size) => Math.max(1, Math.ceil(total / size));

/** Users matching the search (name, email, company or factory name), optionally one role and approval status. */
async function accountWhere(f) {
  const roles = f.role && REVIEWED_ROLES.includes(f.role) ? [f.role] : REVIEWED_ROLES;
  /** @type {Record<string, unknown>} */
  const where = { role: { $in: roles }, ...(f.status ? approvalFilter(f.status) : {}) };
  if (f.q) {
    const rx = containsInsensitive(f.q);
    const [brands, factories] = await Promise.all([BrandProfile.distinct("userId", { companyName: rx }), ManufacturerProfile.distinct("userId", { businessName: rx })]);
    where.$or = [{ name: rx }, { email: rx }, { _id: { $in: [...brands, ...factories] } }];
  }
  return where;
}

/** Projects per brand and quotations per factory (all statuses). */
async function activityCounts(users) {
  const brandIds = users.filter((u) => u.role === "BRAND").map((u) => u._id);
  const factoryIds = users.filter((u) => u.role === "MANUFACTURER").map((u) => u._id);
  const [projects, quotes] = await Promise.all([
    brandIds.length ? Project.aggregate([{ $match: { brandId: { $in: brandIds } } }, { $group: { _id: "$brandId", n: { $sum: 1 } } }]) : [],
    factoryIds.length ? Quotation.aggregate([{ $match: { manufacturerId: { $in: factoryIds } } }, { $group: { _id: "$manufacturerId", n: { $sum: 1 } } }]) : [],
  ]);
  return new Map([...projects, ...quotes].map((r) => [idOf(r._id), r.n]));
}

/** The business behind an account, in one shape for both roles. */
function businessOf(user, brandProfile, factoryProfile) {
  const p = user.role === "BRAND" ? brandProfile : factoryProfile;
  if (!p) return null;
  return {
    name: user.role === "BRAND" ? p.companyName : p.businessName,
    country: p.country || null,
    city: p.city ?? null,
    website: p.website ?? null,
    socialLinks: Array.isArray(p.socialLinks) ? p.socialLinks.length : 0,
    ...(user.role === "MANUFACTURER" ? { verificationStatus: p.verificationStatus ?? "UNSUBMITTED" } : {}),
  };
}

/** One row of the admin queue. */
function queueItem(u, business, activity, now) {
  return {
    id: idOf(u._id),
    role: u.role,
    name: u.name,
    email: u.email,
    status: u.status,
    profileCompleted: u.profileCompleted,
    createdAt: u.createdAt,
    approvalStatus: approvalOf(u),
    approvalNote: u.approvalNote ?? null,
    approvalReviewedAt: u.approvalReviewedAt ?? null,
    infoRequestedAt: u.approvalInfoRequestedAt ?? null,
    overdue: isOverdue(u, now),
    business,
    activity,
  };
}

/**
 * Admin approval queue, newest registrations first (pending queue: oldest first, so overdue accounts lead).
 * @param {{ role?: "BRAND" | "MANUFACTURER", status?: "PENDING" | "APPROVED" | "REJECTED", q?: string, page?: number }} f
 */
export async function listAccounts(actor, f = {}) {
  assertRole(actor, "ADMIN");
  const size = 20;
  const where = await accountWhere(f);
  const order = f.status === "PENDING" ? 1 : -1;
  const [users, total] = await Promise.all([
    User.find(where)
      .sort({ createdAt: order, _id: order })
      .skip((page(f.page) - 1) * size)
      .limit(size)
      .lean(),
    User.countDocuments(where),
  ]);
  const ids = users.map((u) => u._id);
  const projection = { userId: 1, companyName: 1, businessName: 1, country: 1, city: 1, website: 1, socialLinks: 1, verificationStatus: 1 };
  const [brandProfiles, factoryProfiles, counts] = await Promise.all([
    oneByRef(BrandProfile, "userId", ids, projection),
    oneByRef(ManufacturerProfile, "userId", ids, projection),
    activityCounts(users),
  ]);
  const now = Date.now();
  const items = users.map((u) =>
    queueItem(u, businessOf(u, brandProfiles.get(idOf(u._id)), factoryProfiles.get(idOf(u._id))), counts.get(idOf(u._id)) ?? 0, now),
  );
  return { items, total, page: page(f.page), pages: pages(total, size) };
}

/** Accounts per approval status (same role and search as listAccounts), plus overdue pending accounts. */
export async function countAccountsByApproval(actor, f = {}) {
  assertRole(actor, "ADMIN");
  const where = await accountWhere({ role: f.role, q: f.q });
  const cutoff = new Date(Date.now() - REVIEW_HOURS * 3600_000);
  const [rows, overdue] = await Promise.all([
    User.aggregate([{ $match: where }, { $group: { _id: { $ifNull: ["$approvalStatus", "APPROVED"] }, n: { $sum: 1 } } }]),
    User.countDocuments({ ...where, approvalStatus: "PENDING", createdAt: { $lt: cutoff } }),
  ]);
  return { ...Object.fromEntries(ApprovalStatus.map((s) => [s, rows.find((r) => r._id === s)?.n ?? 0])), overdue };
}

/** Pending accounts per role and how many are overdue (admin overview). */
export async function approvalQueueSummary() {
  const cutoff = new Date(Date.now() - REVIEW_HOURS * 3600_000);
  const rows = await User.aggregate([
    { $match: { role: { $in: [...REVIEWED_ROLES] }, approvalStatus: "PENDING" } },
    { $group: { _id: "$role", n: { $sum: 1 }, overdue: { $sum: { $cond: [{ $lt: ["$createdAt", cutoff] }, 1, 0] } } } },
  ]);
  const of = (role) => rows.find((r) => r._id === role) ?? { n: 0, overdue: 0 };
  return { brands: of("BRAND").n, factories: of("MANUFACTURER").n, overdue: of("BRAND").overdue + of("MANUFACTURER").overdue };
}

/** Review page: account, business profile, activity, documents (factories), decisions on the account. */
export async function getAccount(actor, id) {
  assertRole(actor, "ADMIN");
  const oid = toObjectId(id);
  const user = oid ? await User.findOne({ _id: oid, role: { $in: [...REVIEWED_ROLES] } }).lean() : null;
  if (!user) throw notFound("Account");
  const brand = user.role === "BRAND";
  const [profile, reviewer, entries] = await Promise.all([
    brand ? BrandProfile.findOne({ userId: oid }).lean() : ManufacturerProfile.findOne({ userId: oid }).lean(),
    user.approvalReviewedById ? User.findById(user.approvalReviewedById, { name: 1 }).lean() : null,
    AuditLog.find({ targetId: { $in: [idOf(oid)] } })
      .sort({ createdAt: -1, _id: -1 })
      .limit(50)
      .lean(),
  ]);
  const [actors, targets] = await Promise.all([mapById(User, entries.map((e) => e.actorId), { name: 1 }), resolveAuditTargets(entries)]);

  /** @type {Record<string, unknown>} */
  let activity;
  /** @type {unknown[] | null} */
  let documents = null;
  if (brand) {
    const [byStatus, recent, activeOrders] = await Promise.all([
      countBy(Project, "status", ProjectStatus, { brandId: oid }),
      Project.find({ brandId: oid }, { name: 1, status: 1, category: 1, updatedAt: 1 }).sort({ updatedAt: -1, _id: -1 }).limit(5).lean(),
      Order.countDocuments({ brandId: oid, status: { $nin: ["DELIVERED", "CANCELLED"] } }),
    ]);
    activity = { projects: byStatus.reduce((n, r) => n + r._count, 0), byStatus, recent: serialize(Project, recent), activeOrders };
  } else {
    const [quotations, activeOrders, docs] = await Promise.all([
      Quotation.countDocuments({ manufacturerId: oid }),
      Order.countDocuments({ manufacturerId: oid, status: { $nin: ["DELIVERED", "CANCELLED"] } }),
      profile
        ? ManufacturerDocument.find({ profileId: profile._id }, { type: 1, status: 1, fileName: 1, certificationName: 1, createdAt: 1 })
            .sort({ createdAt: 1, _id: 1 })
            .lean()
        : [],
    ]);
    activity = { quotations, activeOrders };
    documents = docs.map((d) => ({
      id: idOf(d._id),
      type: d.type,
      status: d.status,
      fileName: d.fileName,
      certificationName: d.certificationName ?? null,
      createdAt: d.createdAt,
    }));
  }

  const account = {
    id: idOf(user._id),
    role: user.role,
    name: user.name,
    email: user.email,
    status: user.status,
    statusReason: user.statusReason ?? null,
    profileCompleted: user.profileCompleted,
    createdAt: user.createdAt,
    lastLoginAt: user.lastLoginAt ?? null,
    approvalStatus: approvalOf(user),
    approvalNote: user.approvalNote ?? null,
    approvalReviewedAt: user.approvalReviewedAt ?? null,
    approvalReviewedBy: reviewer ? { name: reviewer.name } : null,
    infoRequest: user.approvalInfoRequest ?? null,
    infoRequestedAt: user.approvalInfoRequestedAt ?? null,
    overdue: isOverdue(user),
  };
  return {
    account,
    // `brand` and `projects` keep the shape of the earlier brand-only review page.
    ...(brand ? { brand: account, projects: { total: activity.projects, byStatus: activity.byStatus, recent: activity.recent, activeOrders: activity.activeOrders } } : {}),
    profile: profile ? serialize(brand ? BrandProfile : ManufacturerProfile, profile) : null,
    factoryProfileId: !brand && profile ? idOf(profile._id) : null,
    activity,
    documents,
    history: entries.map((e) => {
      const a = actors.get(idOf(e.actorId));
      return { ...serialize(AuditLog, e), actor: a ? { name: a.name } : null, target: targets[e.targetId] };
    }),
  };
}

/** The business name for messages (company name, factory name, or the person's name). */
async function businessName(user, session) {
  if (user.role === "BRAND") {
    const p = await BrandProfile.findOne({ userId: user._id }, { companyName: 1 }).session(session).lean();
    return p?.companyName ?? user.name;
  }
  const p = await ManufacturerProfile.findOne({ userId: user._id }, { businessName: 1 }).session(session).lean();
  return p?.businessName ?? user.name;
}

/**
 * Admin decision on a brand or factory: APPROVED (optional note) or REJECTED (reason required). Decisions can be
 * revisited, but not repeated. Approving a factory verifies it; rejecting one withdraws its verification. Audit
 * {BRAND|FACTORY}_{APPROVED|REJECTED}, in-app notification and email to the account holder.
 * @param {"APPROVED" | "REJECTED"} decision
 * @param {string | undefined} note
 * @param {{ role?: "BRAND" | "MANUFACTURER" }} [only] restrict to one role (the brand-only endpoints)
 */
export async function decideAccountApproval(actor, accountId, decision, note, only = {}) {
  assertRole(actor, "ADMIN");
  const text = typeof note === "string" && note.trim() ? note.trim() : undefined;
  /** @type {{ role: string, name: string, email: string, business: string } | null} */
  let decided = null;
  await withTransaction(async (session) => {
    const id = toObjectId(accountId);
    const roles = only.role ? [only.role] : [...REVIEWED_ROLES];
    const user = id ? await User.findOne({ _id: id, role: { $in: roles } }, { name: 1, email: 1, role: 1, approvalStatus: 1 }).session(session).lean() : null;
    if (!user) throw notFound(only.role === "BRAND" ? "Brand" : "Account");
    const noun = NOUN[user.role];
    if (decision === "REJECTED" && !text) throw invalid(`Give a reason for rejecting the ${noun}.`, { note: `Give a reason for rejecting the ${noun}.` });
    const from = approvalOf(user);
    if (from === decision) throw conflict(decision === "APPROVED" ? `This ${noun} is already approved.` : `This ${noun} has already been rejected.`);
    const business = await businessName(user, session);
    await User.updateOne(
      { _id: id },
      {
        $set: { approvalStatus: decision, approvalNote: text ?? null, approvalReviewedAt: new Date(), approvalReviewedById: toObjectId(actor.id) },
        $unset: { approvalInfoRequest: "", approvalInfoRequestedAt: "" },
      },
      { session },
    );
    if (user.role === "MANUFACTURER") {
      await ManufacturerProfile.updateOne(
        { userId: id },
        decision === "APPROVED"
          ? { $set: { verificationStatus: "VERIFIED", verifiedAt: new Date(), verificationNote: null } }
          : { $set: { verificationStatus: "REJECTED", verifiedAt: null, verificationNote: text } },
        { session },
      );
    }
    const prefix = user.role === "BRAND" ? "BRAND" : "FACTORY";
    await audit(session, {
      actorId: actor.id,
      action: `${prefix}_${decision}`,
      targetType: "User",
      targetId: idOf(id),
      reason: text,
      metadata: { from, to: decision, ...(user.role === "BRAND" ? { companyName: business } : { businessName: business }) },
    });
    await notify(session, idOf(id), "VERIFICATION_DECISION", ...decisionNotice(user.role, decision, business, text));
    decided = { role: user.role, name: user.name, email: user.email, business };
  });
  if (decided) emailDecision(decided, decision, text);
}

/** [title, message, link] of the in-app notification about a decision. */
function decisionNotice(role, decision, business, note) {
  const extra = note ? ` Note from the team: ${note}` : "";
  if (role === "BRAND") {
    return decision === "APPROVED"
      ? ["Your brand is approved", `Fashinza verified ${business}. You can now create production projects and get matched with verified factories.${extra}`, "/projects/new"]
      : ["Brand not approved", note, "/dashboard"];
  }
  return decision === "APPROVED"
    ? ["Your factory is approved", `Fashinza approved ${business}. You can now be matched to brand projects and send quotations.${extra}`, "/opportunities"]
    : ["Factory not approved", note, "/dashboard"];
}

/** Email to the account holder about the decision (sent after the commit; never throws). */
function emailDecision(account, decision, note) {
  const firstName = account.name.split(" ")[0] || account.name;
  const brand = account.role === "BRAND";
  const { text, html } =
    decision === "APPROVED"
      ? composeEmail({
          greeting: `Hello ${firstName},`,
          paragraphs: [
            `Good news: we've checked ${account.business} and approved your ${brand ? "brand" : "factory"} on Fashinza.`,
            brand
              ? "You can now create production projects. Verified factories that meet every requirement of a project are invited to quote."
              : "You can now be matched to brand projects that fit your factory, and send quotations from your opportunities page.",
            ...(note ? [`Note from the team: ${note}`] : []),
          ],
          action: brand ? { label: "Create a production project", href: appLink("/projects/new") } : { label: "Open your opportunities", href: appLink("/opportunities") },
        })
      : composeEmail({
          greeting: `Hello ${firstName},`,
          paragraphs: [
            `We've reviewed ${account.business} and could not approve it on Fashinza.`,
            `Reason: ${note}`,
            `You can still sign in and update your ${brand ? "company" : "factory"} profile. If you think this is a mistake, contact us at ${config.contactEmail}.`,
          ],
          action: { label: "Open Fashinza", href: appLink("/dashboard") },
        });
  sendMailInBackground({
    to: account.email,
    subject:
      decision === "APPROVED"
        ? `Your ${brand ? "brand" : "factory"} is approved on Fashinza`
        : `Your Fashinza ${brand ? "brand" : "factory"} registration`,
    text,
    html,
  });
}

/**
 * Admin asks a pending account for more information (for example a website, a social media link or a business
 * registration document) without deciding. The message is shown on the account holder's pages, sent in the app
 * and by email, and audited as ACCOUNT_INFO_REQUESTED. The account stays PENDING.
 */
export async function requestAccountInfo(actor, accountId, message) {
  assertRole(actor, "ADMIN");
  const text = typeof message === "string" ? message.trim() : "";
  if (!text) throw invalid("Write what you need from them.", { message: "Write what you need from them." });
  /** @type {{ role: string, name: string, email: string, business: string } | null} */
  let target = null;
  await withTransaction(async (session) => {
    const id = toObjectId(accountId);
    const user = id ? await User.findOne({ _id: id, role: { $in: [...REVIEWED_ROLES] } }, { name: 1, email: 1, role: 1, approvalStatus: 1 }).session(session).lean() : null;
    if (!user) throw notFound("Account");
    if (approvalOf(user) !== "PENDING") throw conflict("You can only ask for more information while the account is waiting for review.");
    const business = await businessName(user, session);
    await User.updateOne({ _id: id }, { $set: { approvalInfoRequest: text, approvalInfoRequestedAt: new Date() } }, { session });
    await audit(session, { actorId: actor.id, action: "ACCOUNT_INFO_REQUESTED", targetType: "User", targetId: idOf(id), reason: text });
    const profilePath = user.role === "BRAND" ? "/profile" : "/factory";
    await notify(session, idOf(id), "VERIFICATION_DECISION", "Fashinza needs more information", text, profilePath);
    target = { role: user.role, name: user.name, email: user.email, business };
  });
  if (target) {
    const firstName = target.name.split(" ")[0] || target.name;
    const { text: body, html } = composeEmail({
      greeting: `Hello ${firstName},`,
      paragraphs: [
        `We're reviewing ${target.business} on Fashinza and need a little more information before we can approve it:`,
        text,
        `Please update your ${target.role === "BRAND" ? "company" : "factory"} profile. We'll finish the review as soon as we can.`,
      ],
      action: { label: "Update your profile", href: appLink(target.role === "BRAND" ? "/profile" : "/factory") },
    });
    sendMailInBackground({ to: target.email, subject: "Fashinza needs more information to approve your account", text: body, html });
  }
}

// ───────────────────────────── Brand-only names (earlier API, kept for callers and tests) ─────────────────────────────

export const notifyAdminsOfNewBrand = (session, brand) => notifyAdminsOfNewAccount(session, { ...brand, role: "BRAND" });
export const emailAdminsAboutNewBrand = (emails, brand) => emailAdminsAboutNewAccount(emails, { ...brand, role: "BRAND" });
export const listBrands = (actor, f = {}) => listAccounts(actor, { ...f, role: "BRAND" });
export async function countBrandsByApproval(actor, f = {}) {
  const { overdue, ...counts } = await countAccountsByApproval(actor, { ...f, role: "BRAND" });
  return counts;
}
export async function getBrand(actor, id) {
  assertRole(actor, "ADMIN");
  const oid = toObjectId(id);
  if (!oid || !(await User.exists({ _id: oid, role: "BRAND" }))) throw notFound("Brand");
  return getAccount(actor, id);
}
export const decideBrandApproval = (actor, brandId, decision, note) => decideAccountApproval(actor, brandId, decision, note, { role: "BRAND" });
