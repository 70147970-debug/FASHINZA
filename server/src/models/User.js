import { ApprovalStatus, Role, UserStatus } from "@fashinza/shared/enums.js";
import { BOTH, bool, enumOf, makeSchema, model, optDate, optRef, optStr } from "./_schema.js";

const schema = makeSchema(
  {
    name: { type: String, required: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    emailVerified: bool(false),
    image: optStr(),
    role: enumOf(Role, "BRAND"),
    status: enumOf(UserStatus, "ACTIVE"),
    statusReason: optStr(),
    profileCompleted: bool(false),
    lastLoginAt: optDate(),
    // Account approval. New BRAND and MANUFACTURER accounts are created PENDING (services/accounts.js
    // registerAccount); an administrator checks that the business is real (usually within 24–48 hours) and
    // approves or rejects it (services/account-approval.js). Until then brands cannot create projects and
    // factories cannot see opportunities or send quotations. The default keeps existing users and administrators
    // approved; lean reads of older documents may lack the field, so a missing value counts as APPROVED.
    approvalStatus: enumOf(ApprovalStatus, "APPROVED"),
    approvalNote: optStr(),
    approvalReviewedAt: optDate(),
    approvalReviewedById: optRef("User"),
    // The latest "more information needed" message from an administrator (cleared by a decision).
    approvalInfoRequest: optStr(),
    approvalInfoRequestedAt: optDate(),
  },
  { collection: "user", timestamps: BOTH },
);
schema.index({ email: 1 }, { unique: true });
schema.index({ role: 1, status: 1 });
schema.index({ role: 1, approvalStatus: 1, createdAt: -1 });

export const User = model("User", schema);
export default User;
