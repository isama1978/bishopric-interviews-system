import type { ReactNode } from "react";
import { messages } from "@/shared/messages/messages.es";
import { Card } from "./card";

/** Pantalla centrada con una tarjeta: inicio de sesión y enlaces del personal. */
export function AuthLayout({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-surface-muted">
      <header className="bg-surface px-4 py-4 shadow-card">
        <p className="mx-auto max-w-5xl text-base font-semibold text-strong">{messages.app.name}</p>
      </header>
      <main className="flex flex-1 items-start justify-center px-4 py-8 sm:items-center">
        <Card className="w-full max-w-md space-y-6">
          <h1 className="text-2xl">{title}</h1>
          {children}
        </Card>
      </main>
    </div>
  );
}
