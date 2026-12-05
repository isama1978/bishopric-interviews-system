import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AppHeader } from "@/app/_components/app-header";
import { getMemberContactDeps } from "@/composition-root";
import { getMemberPhoneView } from "@/modules/members/application/member-contact";
import { PERMISSIONS } from "@/modules/auth/domain/permissions";
import { requirePagePermission } from "@/modules/auth/interfaces/page-guards";
import { ROUTES } from "@/shared/constants/routes";
import { messages } from "@/shared/messages/messages.es";
import { Card } from "@/shared/ui/card";
import { cuidSchema } from "@/shared/validation";
import { MemberPhoneForm } from "./member-phone-form";

const text = messages.members;

export const metadata: Metadata = { title: text.title };

/** Ficha de un miembro: el teléfono se descifra acá, en el servidor, solo para quien tiene permiso. */
async function MemberContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requirePagePermission(PERMISSIONS.EDIT_MEMBER_CONTACT);
  const memberId = cuidSchema.safeParse(id);
  if (!memberId.success) notFound();
  const member = await getMemberPhoneView(getMemberContactDeps(), memberId.data);
  if (member === null) notFound();
  return (
    <>
      <AppHeader user={user} />
      <main className="mx-auto max-w-3xl space-y-6 px-4 py-8">
        <Link href={ROUTES.members} className="inline-block text-sm font-semibold">
          {text.backToSearch}
        </Link>
        <h1 className="text-2xl">{member.fullName}</h1>
        <Card>
          <MemberPhoneForm memberId={member.id} initialPhone={member.phone} />
        </Card>
      </main>
    </>
  );
}

export default function MemberPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <div className="min-h-dvh bg-surface-muted">
      <Suspense fallback={<p className="px-4 py-8 text-muted">{messages.common.loading}</p>}>
        <MemberContent params={params} />
      </Suspense>
    </div>
  );
}
