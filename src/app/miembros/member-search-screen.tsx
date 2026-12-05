"use client";

import { useRouter } from "next/navigation";
import { MemberSearch } from "@/app/_components/member-search";
import { memberPath } from "@/shared/constants/routes";

/** La búsqueda de la pantalla de miembros: al elegir uno, se abre su ficha. */
export function MemberSearchScreen() {
  const router = useRouter();
  return <MemberSearch onSelect={(item) => router.push(memberPath(item.id))} />;
}
