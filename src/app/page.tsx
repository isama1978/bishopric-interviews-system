import type { Metadata } from "next";
import { AppHeader } from "@/app/_components/app-header";
import { requireSignedIn } from "@/modules/auth/interfaces/page-guards";
import { messages } from "@/shared/messages/messages.es";

export const metadata: Metadata = { title: messages.auth.panel.title };
export const dynamic = "force-dynamic";

export default async function PanelPage() {
  const user = await requireSignedIn();
  return (
    <div className="min-h-dvh bg-surface-muted">
      <AppHeader user={user} />
      <main className="mx-auto max-w-5xl space-y-6 px-4 py-8">
        <h1 className="text-2xl">{messages.auth.panel.greeting(user.displayName)}</h1>
        {/* Las acciones se suman acá según el permiso de cada rol (la importación del padrón es la primera). */}
        <p>{messages.auth.panel.empty}</p>
      </main>
    </div>
  );
}
