import type { SessionUser } from "@/modules/auth/application/staff-auth";
import { logoutAction } from "@/modules/auth/interfaces/login-actions";
import { messages } from "@/shared/messages/messages.es";
import { Button } from "@/shared/ui/button";

/** Encabezado del personal: el nombre del sistema, quién tiene la sesión abierta y cómo cerrarla. */
export function AppHeader({ user }: { user: SessionUser }) {
  return (
    <header className="border-b border-border bg-surface">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3">
        <p className="font-semibold text-strong">{messages.app.name}</p>
        <div className="flex items-center gap-3">
          <p className="hidden text-sm sm:block">
            <span className="font-semibold text-strong">{user.displayName}</span> ·{" "}
            {messages.auth.roles[user.role]}
          </p>
          <form action={logoutAction}>
            <Button type="submit" variant="secondary" className="min-h-10 px-4 py-1.5 text-sm">
              {messages.auth.panel.logout}
            </Button>
          </form>
        </div>
      </div>
    </header>
  );
}
