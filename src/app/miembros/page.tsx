import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AppHeader } from "@/app/_components/app-header";
import { PERMISSIONS } from "@/modules/auth/domain/permissions";
import { requirePagePermission } from "@/modules/auth/interfaces/page-guards";
import { ROUTES } from "@/shared/constants/routes";
import { messages } from "@/shared/messages/messages.es";
import { Card } from "@/shared/ui/card";
import { MemberSearchScreen } from "./member-search-screen";

const text = messages.members;

export const metadata: Metadata = { title: text.title };

/** Todo lo que depende de la sesión: sin sesión va a iniciar sesión; sin permiso, vuelve al panel. */
async function MembersContent() {
  const user = await requirePagePermission(PERMISSIONS.EDIT_MEMBER_CONTACT);
  return (
    <>
      <AppHeader user={user} />
      <main className="mx-auto max-w-3xl space-y-6 px-4 py-8">
        <Link href={ROUTES.panel} className="inline-block text-sm font-semibold">
          {text.backToPanel}
        </Link>
        <h1 className="text-2xl">{text.title}</h1>
        <p>{text.intro}</p>
        <Card>
          <MemberSearchScreen />
        </Card>
      </main>
    </>
  );
}

export default function MembersPage() {
  return (
    <div className="min-h-dvh bg-surface-muted">
      <Suspense fallback={<p className="px-4 py-8 text-muted">{messages.common.loading}</p>}>
        <MembersContent />
      </Suspense>
    </div>
  );
}
