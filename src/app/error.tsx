"use client";

import { messages } from "@/shared/messages/messages.es";
import { Alert } from "@/shared/ui/alert";
import { AuthLayout } from "@/shared/ui/auth-layout";
import { Button } from "@/shared/ui/button";

/** Cualquier error inesperado de una página: un mensaje claro y un botón para reintentar, sin detalles técnicos. */
export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <AuthLayout title={messages.auth.error.title}>
      <Alert tone="danger">{messages.errors.unexpected}</Alert>
      <Button type="button" onClick={reset}>
        {messages.auth.error.retry}
      </Button>
    </AuthLayout>
  );
}
