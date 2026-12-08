/**
 * Enumerations from prisma/schema.prisma, in declaration order. The order matters wherever the old
 * PostgreSQL queries sorted by an enum column (PostgreSQL sorts enums by declaration order).
 * Generated from src/generated/prisma/enums.ts; keep in sync with the schema.
 */

/** @type {readonly ["BRAND", "MANUFACTURER", "ADMIN"]} */
export const Role = Object.freeze(["BRAND", "MANUFACTURER", "ADMIN"]);

/** @type {readonly ["ACTIVE", "SUSPENDED"]} */
export const UserStatus = Object.freeze(["ACTIVE", "SUSPENDED"]);

/**
 * Brand approval (MERN addition, not in the Prisma schema): new brand accounts start PENDING until an administrator
 * approves or rejects them. Users without the field (older records, manufacturers, admins) count as APPROVED.
 * @type {readonly ["PENDING", "APPROVED", "REJECTED"]}
 */
export const ApprovalStatus = Object.freeze(["PENDING", "APPROVED", "REJECTED"]);

/** @type {readonly ["UNSUBMITTED", "PENDING", "VERIFIED", "REJECTED"]} */
export const VerificationStatus = Object.freeze(["UNSUBMITTED", "PENDING", "VERIFIED", "REJECTED"]);

/**
 * The first twelve values are the Prisma schema's; the rest were added in the MERN app only (appended, so
 * existing values keep their sort rank).
 * @type {readonly ["T_SHIRTS", "SHIRTS", "DRESSES", "DENIM", "TROUSERS", "ACTIVEWEAR", "OUTERWEAR", "KNITWEAR", "HOODIES_SWEATSHIRTS", "KIDSWEAR", "SLEEPWEAR", "ACCESSORIES", "POLO_SHIRTS", "BLOUSES_TOPS", "SKIRTS", "SHORTS", "JUMPSUITS", "SUITS_BLAZERS", "COATS", "SWIMWEAR", "LINGERIE", "LOUNGEWEAR", "UNIFORMS_WORKWEAR", "ETHNIC_WEAR", "BRIDAL_EVENINGWEAR", "MATERNITY", "BABYWEAR", "SPORTS_JERSEYS", "SOCKS_HOSIERY", "SCARVES_SHAWLS", "HEADWEAR", "BAGS"]}
 */
export const GarmentCategory = Object.freeze([
  "T_SHIRTS", "SHIRTS", "DRESSES", "DENIM", "TROUSERS", "ACTIVEWEAR", "OUTERWEAR", "KNITWEAR", "HOODIES_SWEATSHIRTS", "KIDSWEAR", "SLEEPWEAR", "ACCESSORIES",
  "POLO_SHIRTS", "BLOUSES_TOPS", "SKIRTS", "SHORTS", "JUMPSUITS", "SUITS_BLAZERS", "COATS", "SWIMWEAR", "LINGERIE", "LOUNGEWEAR", "UNIFORMS_WORKWEAR",
  "ETHNIC_WEAR", "BRIDAL_EVENINGWEAR", "MATERNITY", "BABYWEAR", "SPORTS_JERSEYS", "SOCKS_HOSIERY", "SCARVES_SHAWLS", "HEADWEAR", "BAGS",
]);

/** @type {readonly ["PRODUCTION", "FABRIC", "FINISHING"]} */
export const CapabilityKind = Object.freeze(["PRODUCTION", "FABRIC", "FINISHING"]);

/** @type {readonly ["CERTIFICATION", "BUSINESS_REGISTRATION", "OTHER"]} */
export const DocumentType = Object.freeze(["CERTIFICATION", "BUSINESS_REGISTRATION", "OTHER"]);

/** @type {readonly ["PENDING", "VERIFIED", "REJECTED"]} */
export const DocumentStatus = Object.freeze(["PENDING", "VERIFIED", "REJECTED"]);

/** @type {readonly ["DRAFT", "SUBMITTED", "QUOTING", "QUOTATION_ACCEPTED", "IN_PRODUCTION", "QUALITY_CHECK", "READY_TO_SHIP", "SHIPPED", "DELIVERED", "CANCELLED"]} */
export const ProjectStatus = Object.freeze(["DRAFT", "SUBMITTED", "QUOTING", "QUOTATION_ACCEPTED", "IN_PRODUCTION", "QUALITY_CHECK", "READY_TO_SHIP", "SHIPPED", "DELIVERED", "CANCELLED"]);

/** @type {readonly ["TECH_PACK", "SKETCH", "OTHER", "REFERENCE_IMAGE", "MEASUREMENT_CHART"]} */
export const AttachmentKind = Object.freeze(["TECH_PACK", "SKETCH", "OTHER", "REFERENCE_IMAGE", "MEASUREMENT_CHART"]);

/** @type {readonly ["DRAFT", "SUBMITTED", "REVISION_REQUESTED", "ACCEPTED", "REJECTED", "EXPIRED", "WITHDRAWN"]} */
export const QuotationStatus = Object.freeze(["DRAFT", "SUBMITTED", "REVISION_REQUESTED", "ACCEPTED", "REJECTED", "EXPIRED", "WITHDRAWN"]);

/** @type {readonly ["IN_PRODUCTION", "QUALITY_CHECK", "READY_TO_SHIP", "SHIPPED", "DELIVERED", "CANCELLED"]} */
export const OrderStatus = Object.freeze(["IN_PRODUCTION", "QUALITY_CHECK", "READY_TO_SHIP", "SHIPPED", "DELIVERED", "CANCELLED"]);

/** @type {readonly ["FABRIC_SOURCING", "SAMPLING", "CUTTING", "STITCHING", "FINISHING", "QUALITY_CONTROL", "SHIPPING", "DELIVERY"]} */
export const MilestoneStage = Object.freeze(["FABRIC_SOURCING", "SAMPLING", "CUTTING", "STITCHING", "FINISHING", "QUALITY_CONTROL", "SHIPPING", "DELIVERY"]);

/** @type {readonly ["NOT_STARTED", "IN_PROGRESS", "AWAITING_APPROVAL", "COMPLETED", "BLOCKED"]} */
export const MilestoneStatus = Object.freeze(["NOT_STARTED", "IN_PROGRESS", "AWAITING_APPROVAL", "COMPLETED", "BLOCKED"]);

/** @type {readonly ["BRAND", "MANUFACTURER"]} */
export const ResponsibleParty = Object.freeze(["BRAND", "MANUFACTURER"]);

/** @type {readonly ["SUBMITTED", "APPROVED", "REJECTED", "REVISION_REQUESTED"]} */
export const SampleStatus = Object.freeze(["SUBMITTED", "APPROVED", "REJECTED", "REVISION_REQUESTED"]);

/** @type {readonly ["PASS", "FAIL"]} */
export const QCResult = Object.freeze(["PASS", "FAIL"]);

/** @type {readonly ["CRITICAL", "MAJOR", "MINOR"]} */
export const DefectSeverity = Object.freeze(["CRITICAL", "MAJOR", "MINOR"]);

/** @type {readonly ["PENDING", "ACCEPTED", "REJECTED"]} */
export const QCDecision = Object.freeze(["PENDING", "ACCEPTED", "REJECTED"]);

/** @type {readonly ["OPEN", "COMPLETED"]} */
export const ReworkStatus = Object.freeze(["OPEN", "COMPLETED"]);

/** @type {readonly ["SCHEDULED", "DUE", "PROCESSING", "PAID", "FAILED", "REFUNDED"]} */
export const PaymentMilestoneStatus = Object.freeze(["SCHEDULED", "DUE", "PROCESSING", "PAID", "FAILED", "PARTIALLY_REFUNDED", "REFUNDED"]);

/** What a charge pays for: an order milestone, or a featured manufacturer listing. */
export const PaymentPurpose = Object.freeze(["MILESTONE", "FEATURED_LISTING"]);

/** @type {readonly ["CHARGE", "REFUND"]} */
export const TransactionType = Object.freeze(["CHARGE", "REFUND"]);

/** @type {readonly ["PENDING", "SUCCEEDED", "FAILED"]} */
export const TransactionStatus = Object.freeze(["PENDING", "SUCCEEDED", "FAILED"]);

/** @type {readonly ["PROJECT_SUBMITTED", "MATCH_FOUND", "QUOTATION_RECEIVED", "QUOTATION_REVISION_REQUESTED", "QUOTATION_REVISED", "QUOTATION_ACCEPTED", "QUOTATION_REJECTED", "ORDER_CREATED", "MILESTONE_UPDATED", "ORDER_DELAYED", "SAMPLE_SUBMITTED", "SAMPLE_DECISION", "QC_REPORT_SUBMITTED", "QC_OUTCOME", "PAYMENT_UPDATE", "ORDER_SHIPPED", "ORDER_DELIVERED", "VERIFICATION_DECISION", "DISPUTE_UPDATE", "MESSAGE_RECEIVED", "ACCOUNT_STATUS", "SYSTEM"]} */
export const NotificationType = Object.freeze(["PROJECT_SUBMITTED", "MATCH_FOUND", "QUOTATION_RECEIVED", "QUOTATION_REVISION_REQUESTED", "QUOTATION_REVISED", "QUOTATION_ACCEPTED", "QUOTATION_REJECTED", "ORDER_CREATED", "MILESTONE_UPDATED", "ORDER_DELAYED", "SAMPLE_SUBMITTED", "SAMPLE_DECISION", "QC_REPORT_SUBMITTED", "QC_OUTCOME", "PAYMENT_UPDATE", "ORDER_SHIPPED", "ORDER_DELIVERED", "VERIFICATION_DECISION", "DISPUTE_UPDATE", "MESSAGE_RECEIVED", "ACCOUNT_STATUS", "SYSTEM"]);

/** @type {readonly ["NEW", "IN_PROGRESS", "RESOLVED"]} */
export const InquiryStatus = Object.freeze(["NEW", "IN_PROGRESS", "RESOLVED"]);

/** @type {readonly ["OPEN", "IN_REVIEW", "RESOLVED", "CLOSED"]} */
export const IssueStatus = Object.freeze(["OPEN", "IN_REVIEW", "RESOLVED", "CLOSED"]);

/** @type {readonly ["QUALITY", "DELIVERY", "PAYMENT", "COMMUNICATION", "OTHER"]} */
export const IssueCategory = Object.freeze(["QUALITY", "DELIVERY", "PAYMENT", "COMMUNICATION", "OTHER"]);

/** Commission on an order (see commission.js). NO_RULE: no active rule for the order's currency (needs review). */
export const CommissionStatus = Object.freeze(["ESTIMATED", "PARTIALLY_RECOGNIZED", "RECOGNIZED", "PARTIALLY_COLLECTED", "COLLECTED", "REVERSED", "NO_RULE", "CANCELLED"]);

/** Manual (off-platform) commission settlement: recorded by one admin action, then approved or rejected. */
export const SettlementStatus = Object.freeze(["PENDING_APPROVAL", "APPROVED", "REJECTED"]);
export const SettlementMethod = Object.freeze(["BANK_TRANSFER", "CHEQUE", "CASH", "MOBILE_WALLET", "OTHER"]);

/** Featured manufacturer listing. An ACTIVE listing past its end date is shown as expired. */
export const FeaturedListingStatus = Object.freeze(["PENDING_PAYMENT", "ACTIVE", "FAILED", "CANCELLED"]);

/** Append-only financial ledger entry types. */
export const LedgerEntryType = Object.freeze([
  "PAYMENT_RECEIVED",
  "PAYMENT_FAILED",
  "REFUND_INITIATED",
  "REFUND_COMPLETED",
  "REFUND_FAILED",
  "COMMISSION_ESTIMATED",
  "COMMISSION_RECOGNIZED",
  "COMMISSION_REVERSED",
  "COMMISSION_COLLECTED",
  "SETTLEMENT_RECORDED",
  "SETTLEMENT_REJECTED",
  "FEATURED_PAYMENT_RECEIVED",
  "ADJUSTMENT",
]);

/** Index of a value in its enum (for sorting like PostgreSQL). Unknown values sort last. */
export function enumRank(values, value) {
  const i = values.indexOf(value);
  return i === -1 ? values.length : i;
}
