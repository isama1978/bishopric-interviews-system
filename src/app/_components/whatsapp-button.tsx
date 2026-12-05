import Link from "next/link";
import { messages } from "@/shared/messages/messages.es";
import { cx } from "@/shared/ui/classes";

const BUTTON =
  "inline-flex min-h-11 items-center justify-center rounded-full px-6 py-2.5 text-base font-semibold";

/**
 * Botón de WhatsApp para las pantallas del personal (enlace personal, avisos de citas).
 * - Con `href` (el enlace `wa.me` ya armado): abre WhatsApp en otra pestaña.
 * - Con `href` en `null` (el miembro no tiene teléfono): queda deshabilitado y dice por qué, con
 *   un enlace a `loadPhoneHref` para cargarlo. Nunca se ofrece un botón que no pueda funcionar.
 */
export function WhatsAppButton({
  href,
  label,
  loadPhoneHref,
}: {
  href: string | null;
  label: string;
  loadPhoneHref: string;
}) {
  if (href !== null) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className={cx(
          BUTTON,
          "bg-primary text-on-primary transition-colors hover:bg-primary-hover",
        )}
      >
        {label}
      </a>
    );
  }
  const text = messages.members.whatsapp;
  return (
    <div className="space-y-1.5">
      <button
        type="button"
        disabled
        className={cx(BUTTON, "cursor-not-allowed bg-primary text-on-primary opacity-60")}
      >
        {label}
      </button>
      <p className="text-sm text-muted">
        {text.missing}{" "}
        <Link href={loadPhoneHref} className="font-semibold">
          {text.loadPhone}
        </Link>
      </p>
    </div>
  );
}
