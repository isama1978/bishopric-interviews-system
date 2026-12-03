import {
  DEFAULT_APP_BASE_URL,
  INVALID_APP_BASE_URL_MESSAGE,
} from "@/shared/constants/auth.constants";

interface AppUrlSource {
  APP_BASE_URL?: string | undefined;
  NODE_ENV?: string | undefined;
}

/**
 * La dirección pública del sistema, sin barra final, para armar los enlaces que se mandan por
 * WhatsApp. Sin `APP_BASE_URL` se usa http://localhost:3000. En producción tiene que ser https:
 * un enlace con una contraseña nueva no puede viajar por una dirección insegura.
 */
export function getAppBaseUrl(source: AppUrlSource = process.env): string {
  const raw = source.APP_BASE_URL?.trim() || DEFAULT_APP_BASE_URL;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error(INVALID_APP_BASE_URL_MESSAGE);
  }
  const isHttp = url.protocol === "http:" || url.protocol === "https:";
  if (!isHttp || (source.NODE_ENV === "production" && url.protocol !== "https:")) {
    throw new Error(INVALID_APP_BASE_URL_MESSAGE);
  }
  return `${url.origin}${url.pathname.replace(/\/+$/, "")}`;
}
