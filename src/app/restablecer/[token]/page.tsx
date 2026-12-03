import type { Metadata } from "next";
import { StaffTokenScreen } from "@/app/_components/staff-token-screen";
import { messages } from "@/shared/messages/messages.es";

// El enlace lleva el token en la dirección: que el navegador no lo pase a otros sitios.
export const metadata: Metadata = {
  title: messages.auth.token.activateTitle,
  referrer: "no-referrer",
};
export const dynamic = "force-dynamic";

export default async function StaffTokenPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <StaffTokenScreen token={token} />;
}
