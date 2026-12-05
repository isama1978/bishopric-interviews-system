import { redirect } from "next/navigation";
import { ROUTES } from "@/shared/constants/routes";

/** La raíz no tiene contenido: lleva al panel, y el panel manda a iniciar sesión si no hay sesión. */
export default function HomePage() {
  redirect(ROUTES.panel);
}
