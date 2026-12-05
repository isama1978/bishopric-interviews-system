"use client";

import {
  startTransition,
  useActionState,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import type { ImportScreenState } from "@/modules/members/application/member-import-screen";
import { importMembersAction } from "@/modules/members/interfaces/import-actions";
import {
  canConfirmImport,
  removalWarningOf,
} from "@/modules/members/interfaces/import-confirmation";
import {
  CHECKED_VALUE,
  IMPORT_FIELDS,
  IMPORT_INTENTS,
  type ImportIntent,
} from "@/modules/members/interfaces/import-form-fields";
import { IMPORT_FILE_EXTENSION, MAX_IMPORT_FILE_BYTES } from "@/shared/constants/import.constants";
import { messages } from "@/shared/messages/messages.es";
import { Alert } from "@/shared/ui/alert";
import { Button } from "@/shared/ui/button";
import { Card } from "@/shared/ui/card";
import { TextField } from "@/shared/ui/text-field";

const text = messages.memberImport;
const BYTES_PER_KB = 1000;

function BulletList({ items }: { items: readonly string[] }) {
  return (
    <ul className="list-disc space-y-1 pl-5">
      {items.map((item, index) => (
        <li key={index}>{item}</li>
      ))}
    </ul>
  );
}

function Problems({ problems }: { problems: readonly string[] }) {
  if (problems.length === 0) return null;
  return (
    <div className="space-y-2">
      <h3 className="text-base font-semibold text-strong">{text.screen.problemsTitle}</h3>
      <BulletList items={problems} />
    </div>
  );
}

/** Lo que devolvió el servidor. Son solo cantidades y números de línea: nunca datos de personas. */
function ImportResult({
  state,
  acknowledged,
  onAcknowledge,
  canConfirm,
  confirming,
  onConfirm,
}: {
  state: ImportScreenState;
  acknowledged: boolean;
  onAcknowledge: (value: boolean) => void;
  canConfirm: boolean;
  confirming: boolean;
  onConfirm: () => void;
}) {
  if (state.kind === "error") return <Alert tone="danger">{state.message}</Alert>;
  if (state.kind === "rejected") {
    return (
      <div className="space-y-3">
        <Alert tone="danger">{state.title}</Alert>
        <Problems problems={state.problems} />
      </div>
    );
  }
  if (state.kind === "done") {
    return (
      <div className="space-y-4">
        <Alert tone="success">{state.title}</Alert>
        <BulletList items={state.summaryLines} />
        <Problems problems={state.problems} />
      </div>
    );
  }
  const warning = removalWarningOf(state);
  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold text-strong">{text.screen.summaryTitle}</h2>
      <BulletList items={state.summaryLines} />
      {state.kind === "preview" && !state.hasChanges && <Alert tone="info">{text.noChanges}</Alert>}
      {state.kind === "preview" && <Problems problems={state.problems} />}
      {warning !== null && (
        <>
          <Alert tone="warning">{warning}</Alert>
          <label className="flex items-start gap-3">
            <input
              type="checkbox"
              checked={acknowledged}
              onChange={(event) => onAcknowledge(event.target.checked)}
              className="mt-0.5 size-5 shrink-0"
            />
            <span>{text.largeRemovalCheckbox}</span>
          </label>
        </>
      )}
      <Button
        type="button"
        onClick={onConfirm}
        disabled={!canConfirm}
        pending={confirming}
        pendingLabel={text.screen.confirming}
      >
        {text.screen.confirm}
      </Button>
    </div>
  );
}

/**
 * Importación del padrón en dos pasos: revisar y confirmar. El archivo queda elegido en el
 * formulario y se envía de nuevo al confirmar (el servidor no lo guarda).
 *
 * El envío se hace a mano, con `startTransition`, y no con `<form action>`: React vacía el formulario
 * después de una acción de formulario y se perdería el archivo elegido antes de poder confirmar.
 */
export function ImportForm() {
  const [state, dispatch, pending] = useActionState<ImportScreenState | null, FormData>(
    importMembersAction,
    null,
  );
  const formRef = useRef<HTMLFormElement>(null);
  const [hasFile, setHasFile] = useState(false);
  // Si se cambia el archivo, lo último que se mostró ya no corresponde a lo que hay elegido.
  const [outdated, setOutdated] = useState(false);
  const [acknowledged, setAcknowledged] = useState(false);
  const [sending, setSending] = useState<ImportIntent>(IMPORT_INTENTS.preview);

  const shown = outdated ? null : state;

  function send(intent: ImportIntent) {
    if (formRef.current === null) return;
    const data = new FormData(formRef.current);
    data.set(IMPORT_FIELDS.intent, intent);
    data.set(IMPORT_FIELDS.confirmLargeRemoval, acknowledged ? CHECKED_VALUE : "");
    setSending(intent);
    setOutdated(false);
    if (intent === IMPORT_INTENTS.preview) setAcknowledged(false);
    startTransition(() => dispatch(data));
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    setHasFile((event.target.files?.length ?? 0) > 0);
    setOutdated(true);
    setAcknowledged(false);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    send(IMPORT_INTENTS.preview);
  }

  const canConfirm = canConfirmImport({ state: shown, hasFile, acknowledged, pending });

  return (
    <div className="space-y-6">
      <Card>
        <form ref={formRef} onSubmit={handleSubmit} className="space-y-4">
          <TextField
            name={IMPORT_FIELDS.file}
            label={text.screen.fileLabel}
            type="file"
            accept={`${IMPORT_FILE_EXTENSION},text/csv`}
            hint={text.screen.fileHint(Math.round(MAX_IMPORT_FILE_BYTES / BYTES_PER_KB))}
            required
            onChange={handleFileChange}
          />
          <Button
            type="submit"
            disabled={pending}
            pending={pending && sending === IMPORT_INTENTS.preview}
            pendingLabel={text.screen.reviewing}
          >
            {text.screen.review}
          </Button>
        </form>
      </Card>
      {shown !== null && (
        <Card aria-live="polite">
          <ImportResult
            state={shown}
            acknowledged={acknowledged}
            onAcknowledge={setAcknowledged}
            canConfirm={canConfirm}
            confirming={pending && sending === IMPORT_INTENTS.apply}
            onConfirm={() => send(IMPORT_INTENTS.apply)}
          />
        </Card>
      )}
    </div>
  );
}
