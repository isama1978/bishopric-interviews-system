import { redirect } from "next/navigation";
import { getSessionUser } from "@/modules/auth/interfaces/page-guards";
import { ROUTES } from "@/shared/constants/routes";

export const dynamic = "force-dynamic";

/** La raíz no tiene contenido: lleva al panel si hay sesión, o a iniciar sesión si no. */
export default async function HomePage() {
  const user = await getSessionUser();
  redirect(user === null ? ROUTES.login : ROUTES.panel);
}
