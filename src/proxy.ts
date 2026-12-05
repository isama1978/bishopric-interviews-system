import { NextResponse, type NextRequest } from "next/server";
import { sessionCookieName } from "@/modules/auth/infrastructure/session-cookie-name";
import { ROUTES } from "@/shared/constants/routes";

/**
 * Redirige al inicio de sesión, de inmediato, a quien entra a una página del personal sin cookie de
 * sesión. Es solo una comodidad (evita mostrar «Cargando…» antes de redirigir): NO es la seguridad.
 * Que la sesión sea válida y que la persona tenga permiso lo comprueba cada página y cada acción.
 */
export function proxy(request: NextRequest) {
  if (request.cookies.has(sessionCookieName())) return NextResponse.next();
  const login = request.nextUrl.clone();
  login.pathname = ROUTES.login;
  login.search = "";
  return NextResponse.redirect(login);
}

// Next exige textos literales acá (no admite constantes): tienen que coincidir con ROUTES.panel, ROUTES.importMembers y ROUTES.members.
export const config = {
  matcher: ["/panel/:path*", "/importar/:path*", "/miembros/:path*"],
};
