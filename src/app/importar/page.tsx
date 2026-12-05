import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AppHeader } from "@/app/_components/app-header";
import { PERMISSIONS } from "@/modules/auth/domain/permissions";
import { requirePagePermission } from "@/modules/auth/interfaces/page-guards";
import { ROUTES } from "@/shared/constants/routes";
import { messages } from "@/shared/messages/messages.es";
import { ImportForm } from "./import-form";

const text = messages.memberImport.screen;

export const metadata: Metadata = { title: text.title };

/** Todo lo que depende de la sesión: sin sesión va a iniciar sesión; sin permiso, vuelve al panel. */
async function ImportContent() {
  const user = await requirePagePermission(PERMISSIONS.IMPORT_MEMBERS);
  return (
    <>
      <AppHeader user={user} />
      <main className="mx-auto max-w-3xl space-y-6 px-4 py-8">
        <Link href={ROUTES.panel} className="inline-block text-sm font-semibold">
          {text.backToPanel}
        </Link>
        <h1 className="text-2xl">{text.title}</h1>
        <p>{text.intro}</p>
        <ImportForm />
      </main>
    </>
  );
}

export default function ImportPage() {
  return (
    <div className="min-h-dvh bg-surface-muted">
      <Suspense fallback={<p className="px-4 py-8 text-muted">{messages.common.loading}</p>}>
        <ImportContent />
      </Suspense>
    </div>
  );
}
