import type { Metadata } from "next";
import { Suspense } from "react";
import { AppHeader } from "@/app/_components/app-header";
import { PanelActionCard } from "@/app/_components/panel-action-card";
import { can, PERMISSIONS } from "@/modules/auth/domain/permissions";
import { requireSignedIn } from "@/modules/auth/interfaces/page-guards";
import { ROUTES } from "@/shared/constants/routes";
import { messages } from "@/shared/messages/messages.es";

export const metadata: Metadata = { title: messages.auth.panel.title };

/** Todo lo que depende de la sesión: sin sesión válida manda a iniciar sesión antes de mostrar nada. */
async function PanelContent() {
  const user = await requireSignedIn();
  const actor = { staffUserId: user.staffUserId, role: user.role };
  const cards = messages.auth.panel.actions;
  const actions = [
    {
      permission: PERMISSIONS.IMPORT_MEMBERS,
      card: cards.importMembers,
      href: ROUTES.importMembers,
    },
    { permission: PERMISSIONS.EDIT_MEMBER_CONTACT, card: cards.members, href: ROUTES.members },
  ].filter((action) => can(actor, action.permission));
  return (
    <>
      <AppHeader user={user} />
      <main className="mx-auto max-w-5xl space-y-6 px-4 py-8">
        <h1 className="text-2xl">{messages.auth.panel.greeting(user.displayName)}</h1>
        {/* Las acciones se suman acá según el permiso de cada rol. */}
        {actions.length > 0 ? (
          <div className="grid gap-4 sm:grid-cols-2">
            {actions.map(({ card, href }) => (
              <PanelActionCard
                key={href}
                title={card.title}
                description={card.description}
                href={href}
                openLabel={card.open}
              />
            ))}
          </div>
        ) : (
          <p>{messages.auth.panel.empty}</p>
        )}
      </main>
    </>
  );
}

export default function PanelPage() {
  return (
    <div className="min-h-dvh bg-surface-muted">
      <Suspense fallback={<p className="px-4 py-8 text-muted">{messages.common.loading}</p>}>
        <PanelContent />
      </Suspense>
    </div>
  );
}
