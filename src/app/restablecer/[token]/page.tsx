import type { Metadata } from "next";
import { StaffTokenPage } from "@/app/_components/staff-token-page";
import { messages } from "@/shared/messages/messages.es";

// El enlace lleva el token en la dirección: que el navegador no lo pase a otros sitios.
export const metadata: Metadata = {
  title: messages.auth.token.activateTitle,
  referrer: "no-referrer",
};

export default function Page({ params }: { params: Promise<{ token: string }> }) {
  return <StaffTokenPage params={params} />;
}
