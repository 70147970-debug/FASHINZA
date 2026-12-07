import { BadgeCheck, MessageSquareText, XCircle } from "lucide-react";
import { ActionDialog } from "@/components/forms/action-dialog";
import { Field } from "@/components/ui/field";
import { Textarea } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

/** What approving and rejecting means, per role (shown in the dialogs). */
const COPY = {
  BRAND: {
    noun: "brand",
    approve: "The brand is shown as a verified brand and can create production projects straight away. It is told by email and in the app.",
    reject:
      "The brand can still sign in and edit its company profile, but cannot create, edit or submit projects. It sees your reason by email and in the app, and you can approve it later.",
  },
  MANUFACTURER: {
    noun: "factory",
    approve:
      "The factory is approved and verified: it is matched to brand projects that fit it and can send quotations straight away. It is told by email and in the app.",
    reject:
      "The factory can still sign in and edit its profile, but cannot see projects or send quotations, and its verification is withdrawn. It sees your reason by email and in the app, and you can approve it later.",
  },
};

/**
 * Approve / Reject for a brand or factory account (POST /api/admin/accounts/:id/approval). Approving needs no
 * reason (an optional note goes to the account holder); rejecting needs one, which they see. Decisions can be
 * revisited, so only the button for the current status is left out.
 * @param {{ accountId: string, role: "BRAND" | "MANUFACTURER", name: string, status: "PENDING" | "APPROVED" | "REJECTED" }} props
 */
export function AccountDecision({ accountId, role, name, status }) {
  const copy = COPY[role] ?? COPY.BRAND;
  const action = `/api/admin/accounts/${accountId}/approval`;
  return (
    <div className="flex flex-wrap gap-2">
      {status !== "APPROVED" && (
        <ActionDialog
          trigger={
            <Button variant="accent">
              <BadgeCheck /> Approve {copy.noun}
            </Button>
          }
          title={`Approve ${name}?`}
          description={copy.approve}
          action={action}
          hidden={{ decision: "APPROVED" }}
          confirmLabel={`Approve ${copy.noun}`}
          tone="accent"
        >
          <Field id="note" label={`Note to the ${copy.noun}`} hint="Recorded in the audit log and included in their notification.">
            <Textarea name="note" rows={3} />
          </Field>
        </ActionDialog>
      )}
      {status === "PENDING" && <RequestInfoButton accountId={accountId} name={name} />}
      {status !== "REJECTED" && (
        <ActionDialog
          trigger={
            <Button variant="outline">
              <XCircle /> {status === "APPROVED" ? "Withdraw approval" : `Reject ${copy.noun}`}
            </Button>
          }
          title={status === "APPROVED" ? `Withdraw ${name}'s approval?` : `Reject ${name}?`}
          description={copy.reject}
          action={action}
          hidden={{ decision: "REJECTED" }}
          confirmLabel={`Reject ${copy.noun}`}
          tone="danger"
        >
          <Field id="note" label={`Reason (shown to the ${copy.noun})`} required>
            <Textarea name="note" rows={3} />
          </Field>
        </ActionDialog>
      )}
    </div>
  );
}

/** Ask a pending account for more information without deciding (POST /api/admin/accounts/:id/request-info). */
export function RequestInfoButton({ accountId, name }) {
  return (
    <ActionDialog
      trigger={
        <Button variant="outline">
          <MessageSquareText /> Ask for more information
        </Button>
      }
      title={`Ask ${name} for more information`}
      description="The account stays under review. Your message is shown on their pages and sent by email and in the app."
      action={`/api/admin/accounts/${accountId}/request-info`}
      confirmLabel="Send request"
      tone="accent"
    >
      <Field id="message" label="What do you need?" hint="For example: a website or social media link, or a clearer business registration document." required>
        <Textarea name="message" rows={3} />
      </Field>
    </ActionDialog>
  );
}

/** Brand-only name kept for existing callers. */
export function BrandDecision({ brandId, name, status }) {
  return <AccountDecision accountId={brandId} role="BRAND" name={name} status={status} />;
}
