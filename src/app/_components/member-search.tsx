"use client";

import { useId, useRef, useState, type ChangeEvent, type KeyboardEvent } from "react";
import type { MemberSearchItem } from "@/modules/members/application/member-search";
import { MIN_SEARCH_LENGTH } from "@/modules/members/domain/member-search-query";
import { searchMembersAction } from "@/modules/members/interfaces/member-actions";
import { messages } from "@/shared/messages/messages.es";
import { cx } from "@/shared/ui/classes";
import { TextField } from "@/shared/ui/text-field";
import { PhoneStatusBadge } from "./phone-status-badge";

const text = messages.members.search;
const DEBOUNCE_MS = 250;

type Status = "idle" | "searching" | "done" | "error";

/**
 * Búsqueda de miembros con autocompletado (7.13). Se espera un momento después de la última
 * tecla y se descartan las respuestas de búsquedas viejas. Funciona con el teclado (flechas, Enter).
 * Es reutilizable: quien la usa decide qué pasa al elegir (`onSelect`).
 */
export function MemberSearch({ onSelect }: { onSelect: (item: MemberSearchItem) => void }) {
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<MemberSearchItem[]>([]);
  const [status, setStatus] = useState<Status>("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [active, setActive] = useState(-1);
  const timer = useRef<number | undefined>(undefined);
  const latestRequest = useRef(0);
  const listId = useId();

  const open = status === "done" && items.length > 0;

  async function runSearch(value: string, requestId: number) {
    let response;
    try {
      response = await searchMembersAction(value);
    } catch {
      response = { items: [], message: messages.errors.unexpected };
    }
    if (requestId !== latestRequest.current) return; // llegó tarde: ya se escribió otra cosa
    setItems(response.items);
    setErrorMessage(response.message);
    setStatus(response.message === null ? "done" : "error");
  }

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const value = event.target.value;
    const requestId = ++latestRequest.current;
    window.clearTimeout(timer.current);
    setQuery(value);
    setActive(-1);
    if (value.trim().length < MIN_SEARCH_LENGTH) {
      setItems([]);
      setErrorMessage(null);
      setStatus("idle");
      return;
    }
    setStatus("searching");
    timer.current = window.setTimeout(() => void runSearch(value, requestId), DEBOUNCE_MS);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (!open) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((index) => Math.min(index + 1, items.length - 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((index) => Math.max(index - 1, 0));
    } else if (event.key === "Enter" && active >= 0) {
      event.preventDefault();
      const chosen = items[active];
      if (chosen) onSelect(chosen);
    } else if (event.key === "Escape") {
      setActive(-1);
      setStatus("idle");
    }
  }

  const statusText =
    status === "searching"
      ? text.searching
      : status === "error"
        ? errorMessage
        : status === "done" && items.length === 0
          ? text.noResults
          : null;

  return (
    <div className="space-y-3">
      <TextField
        name="member-search"
        label={text.label}
        hint={text.hint(MIN_SEARCH_LENGTH)}
        value={query}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open && active >= 0 ? `${listId}-${active}` : undefined}
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
      />
      <p role="status" className="min-h-5 text-sm text-muted">
        {statusText}
      </p>
      {open && (
        <ul
          id={listId}
          role="listbox"
          aria-label={text.label}
          className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface"
        >
          {items.map((item, index) => (
            <li
              key={item.id}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={index === active}
              onClick={() => onSelect(item)}
              className={cx(
                "flex cursor-pointer items-center justify-between gap-3 px-4 py-3 hover:bg-surface-muted",
                index === active && "bg-surface-muted",
              )}
            >
              <span className="font-semibold text-strong">{item.fullName}</span>
              <PhoneStatusBadge hasPhone={item.hasPhone} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
