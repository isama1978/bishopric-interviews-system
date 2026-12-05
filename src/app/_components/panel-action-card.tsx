import Link from "next/link";
import { Card } from "@/shared/ui/card";

/** Tarjeta del panel: una acción disponible para el rol, con su descripción y el enlace para ir. */
export function PanelActionCard({
  title,
  description,
  href,
  openLabel,
}: {
  title: string;
  description: string;
  href: string;
  openLabel: string;
}) {
  return (
    <Card className="space-y-3">
      <h2 className="text-lg font-semibold text-strong">{title}</h2>
      <p>{description}</p>
      <Link
        href={href}
        className="inline-flex min-h-11 items-center justify-center rounded-full bg-primary px-6 py-2.5 text-base font-semibold text-on-primary transition-colors hover:bg-primary-hover"
      >
        {openLabel}
      </Link>
    </Card>
  );
}
