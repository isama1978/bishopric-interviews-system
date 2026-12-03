import {
  IMPORT_FILE_EXTENSION,
  MAX_IMPORT_FILE_BYTES,
  MAX_LISTED_PROBLEMS,
  REPLACEMENT_CHARACTER,
} from "@/shared/constants/import.constants";
import { messages } from "@/shared/messages/messages.es";
import type { MemberCsvIssue } from "../domain/member-csv";
import type { MemberImportSummary } from "../domain/member-import-plan";
import {
  applyMemberImport,
  previewMemberImport,
  type MemberImportDeps,
  type MemberImportRejection,
} from "./member-import";

const text = messages.memberImport;
const BYTES_PER_KB = 1000;

/**
 * Lo que la pantalla de importación muestra. Todo son textos ya armados en castellano y NUNCA
 * incluye nombres, uuid ni contactos: solo cantidades y números de línea.
 */
export type ImportScreenState =
  /** El archivo ni siquiera se pudo leer (no es .csv, es muy grande, mal codificado). */
  | { kind: "error"; message: string }
  /** Se leyó, pero no se puede importar. No se tocó nada. */
  | { kind: "rejected"; title: string; problems: string[] }
  /** Vista previa: lo que pasaría al confirmar. No se escribió nada. */
  | {
      kind: "preview";
      summaryLines: string[];
      problems: string[];
      hasChanges: boolean;
      /** Si es texto, hay que mostrarlo y pedir una confirmación aparte antes de importar. */
      largeRemovalWarning: string | null;
    }
  /** Se intentó importar sin la confirmación aparte que hacía falta. No se tocó nada. */
  | { kind: "needsConfirmation"; summaryLines: string[]; largeRemovalWarning: string }
  | { kind: "done"; title: string; summaryLines: string[]; problems: string[] };

export type UploadReadResult = { ok: true; content: string } | { ok: false; message: string };

/**
 * Valida y lee el archivo subido (llega desde un formulario como `File`): tiene que ser un .csv de
 * tamaño razonable y estar en UTF-8, para que los acentos y la ñ no se estropeen.
 */
export async function readImportUpload(upload: unknown): Promise<UploadReadResult> {
  // Un campo de archivo sin elegir llega como un File con nombre vacío.
  if (!(upload instanceof File) || upload.name === "") return { ok: false, message: text.noFile };
  if (!upload.name.toLowerCase().endsWith(IMPORT_FILE_EXTENSION))
    return { ok: false, message: text.notCsv };
  if (upload.size === 0) return { ok: false, message: text.emptyFile };
  if (upload.size > MAX_IMPORT_FILE_BYTES) {
    return {
      ok: false,
      message: text.fileTooLarge(Math.round(MAX_IMPORT_FILE_BYTES / BYTES_PER_KB)),
    };
  }
  const content = await upload.text();
  if (content.includes(REPLACEMENT_CHARACTER)) return { ok: false, message: text.notUtf8 };
  return { ok: true, content };
}

const SUMMARY_ORDER = [
  "totalRows",
  "created",
  "nameChanges",
  "phoneChanges",
  "emailChanges",
  "contactConflicts",
  "reactivated",
  "deleted",
  "archived",
  "unchanged",
  "skippedRows",
] as const satisfies readonly (keyof MemberImportSummary & keyof typeof text.summary)[];

/** Una línea «Etiqueta: cantidad» por cada dato que no sea cero (el total de filas se muestra siempre). */
export function describeSummary(summary: MemberImportSummary): string[] {
  return SUMMARY_ORDER.filter((key) => key === "totalRows" || summary[key] > 0).map(
    (key) => `${text.summary[key]}: ${summary[key]}`,
  );
}

/** Los problemas por línea, sin datos de la persona, hasta un máximo; el resto se resume en un conteo. */
export function describeProblems(issues: readonly MemberCsvIssue[]): string[] {
  const lines = issues.slice(0, MAX_LISTED_PROBLEMS).map((issue) => {
    if (issue.line === null) return issue.message;
    const column = issue.column === null ? null : text.columns[issue.column];
    return text.problemInLine(issue.line, column, issue.message);
  });
  const remaining = issues.length - MAX_LISTED_PROBLEMS;
  return remaining > 0 ? [...lines, text.moreProblems(remaining)] : lines;
}

function hasChanges(summary: MemberImportSummary): boolean {
  const { created, nameChanges, phoneChanges, emailChanges, reactivated, deleted, archived } =
    summary;
  return created + nameChanges + phoneChanges + emailChanges + reactivated + deleted + archived > 0;
}

function removalWarning(summary: MemberImportSummary): string | null {
  return summary.largeRemoval ? text.largeRemovalWarning(summary.deleted + summary.archived) : null;
}

function rejectedState(rejection: MemberImportRejection): ImportScreenState {
  const title = rejection.reason === "FILE_BLOCKED" ? text.rejectedUnreadable : text.rejectedNoRows;
  return { kind: "rejected", title, problems: describeProblems(rejection.issues) };
}

/** Paso 1: lee el archivo y muestra qué pasaría. No escribe nada. */
export async function previewImportFromUpload(
  deps: MemberImportDeps,
  upload: unknown,
): Promise<ImportScreenState> {
  const file = await readImportUpload(upload);
  if (!file.ok) return { kind: "error", message: file.message };
  const preview = await previewMemberImport(deps, file.content);
  if (preview.status === "REJECTED") return rejectedState(preview);
  return {
    kind: "preview",
    summaryLines: describeSummary(preview.summary),
    problems: describeProblems(preview.issues),
    hasChanges: hasChanges(preview.summary),
    largeRemovalWarning: removalWarning(preview.summary),
  };
}

/**
 * Paso 2: vuelve a leer el mismo archivo y lo importa. El archivo se sube de nuevo en lugar de
 * guardarlo en el servidor entre los dos pasos: así no queda ningún dato personal almacenado, y el
 * plan se recalcula contra lo que haya en la base en ese momento.
 */
export async function applyImportFromUpload(
  deps: MemberImportDeps,
  upload: unknown,
  options: { confirmLargeRemoval?: boolean } = {},
): Promise<ImportScreenState> {
  const file = await readImportUpload(upload);
  if (!file.ok) return { kind: "error", message: file.message };
  const result = await applyMemberImport(deps, file.content, options);
  if (result.status === "REJECTED") return rejectedState(result);
  const summaryLines = describeSummary(result.summary);
  if (result.status === "NEEDS_CONFIRMATION") {
    return {
      kind: "needsConfirmation",
      summaryLines,
      largeRemovalWarning: text.largeRemovalWarning(
        result.summary.deleted + result.summary.archived,
      ),
    };
  }
  return {
    kind: "done",
    title: text.done,
    summaryLines,
    problems: describeProblems(result.issues),
  };
}
