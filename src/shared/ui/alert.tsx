import type { ReactNode } from "react";
import { cx } from "./classes";

type Tone = "info" | "success" | "warning" | "danger";

const TONES: Record<Tone, string> = {
  info: "bg-info-soft text-info",
  success: "bg-success-soft text-success",
  warning: "bg-warning-soft text-warning",
  danger: "bg-danger-soft text-danger",
};

/** Aviso de color. Los errores se anuncian enseguida (`alert`); el resto, con calma (`status`). */
export function Alert({
  tone = "info",
  children,
  className,
}: {
  tone?: Tone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      role={tone === "danger" || tone === "warning" ? "alert" : "status"}
      className={cx("rounded-lg px-4 py-3 text-sm font-semibold", TONES[tone], className)}
    >
      {children}
    </div>
  );
}
