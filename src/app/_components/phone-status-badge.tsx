import { messages } from "@/shared/messages/messages.es";
import { cx } from "@/shared/ui/classes";

/** Si el miembro tiene teléfono o no. Dice la palabra además de usar color, para que no dependa de verlo. */
export function PhoneStatusBadge({ hasPhone }: { hasPhone: boolean }) {
  const text = messages.members.status;
  return (
    <span
      className={cx(
        "inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-sm font-semibold",
        hasPhone ? "bg-success-soft text-success" : "bg-warning-soft text-warning",
      )}
    >
      {hasPhone ? text.withPhone : text.withoutPhone}
    </span>
  );
}
