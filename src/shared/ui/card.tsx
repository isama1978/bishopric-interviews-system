import type { HTMLAttributes } from "react";
import { cx } from "./classes";

/** Tarjeta con borde fino y esquinas redondeadas, como las del sitio de la Iglesia. */
export function Card({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      {...rest}
      className={cx(
        "rounded-card border border-border bg-surface p-6 shadow-card sm:p-8",
        className,
      )}
    />
  );
}
