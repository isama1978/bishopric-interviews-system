import { Suspense } from "react";
import { messages } from "@/shared/messages/messages.es";
import { AuthLayout } from "@/shared/ui/auth-layout";
import { StaffTokenScreen } from "./staff-token-screen";

async function TokenContent({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <StaffTokenScreen token={token} />;
}

/** Marco estático de las pantallas de enlace; leer el token y consultar la base va en Suspense. */
export function StaffTokenPage({ params }: { params: Promise<{ token: string }> }) {
  return (
    <Suspense
      fallback={
        <AuthLayout title={messages.auth.token.activateTitle}>
          <p className="text-muted">{messages.common.loading}</p>
        </AuthLayout>
      }
    >
      <TokenContent params={params} />
    </Suspense>
  );
}
