"use server";

import { getMemberImportDeps, getStaffAuth } from "@/composition-root";
import { PERMISSIONS } from "@/modules/auth/domain/permissions";
import { requireActor } from "@/modules/auth/infrastructure/current-actor";
import { runAction } from "@/shared/http/error-handling";
import {
  applyImportFromUpload,
  previewImportFromUpload,
  type ImportScreenState,
} from "../application/member-import-screen";
import { CHECKED_VALUE, IMPORT_FIELDS, IMPORT_INTENTS } from "./import-form-fields";

/**
 * Una sola acción para los dos pasos de la pantalla: `intent` dice si se revisa el archivo o se
 * importa. En los dos casos el archivo llega de nuevo (el servidor no lo guarda entre pasos).
 * Primero se comprueba la sesión y el permiso, antes de leer nada del archivo.
 */
export async function importMembersAction(
  _previous: ImportScreenState | null,
  formData: FormData,
): Promise<ImportScreenState> {
  const outcome = await runAction(async () => {
    await requireActor(getStaffAuth(), PERMISSIONS.IMPORT_MEMBERS);
    const deps = getMemberImportDeps();
    const upload = formData.get(IMPORT_FIELDS.file);
    if (formData.get(IMPORT_FIELDS.intent) === IMPORT_INTENTS.apply) {
      return applyImportFromUpload(deps, upload, {
        confirmLargeRemoval: formData.get(IMPORT_FIELDS.confirmLargeRemoval) === CHECKED_VALUE,
      });
    }
    return previewImportFromUpload(deps, upload);
  });
  return outcome.ok ? outcome.data : { kind: "error", message: outcome.error.message };
}
