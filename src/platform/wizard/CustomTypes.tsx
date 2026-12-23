import { useMemo, useRef, useState } from "react";
import { Plus, X } from "lucide-react";
import type { BusinessType } from "@/types/store";
import type { BusinessTypeRef } from "@/api/reference";
import { useApiStores } from "@/api/stores";
import { useAuth } from "@/lib/auth/session";
import {
  CUSTOM_TYPE_MAX,
  customTypeError,
  mergeCustomTypes,
  readCustomTypes,
  writeCustomTypes,
  type CustomType,
} from "@/lib/data/customTypes";
import { Field } from "../ui";
import { typeIcon } from "./typeIcons";

/** The owner's own types: cards after the built-in ones, then the card that adds another. */
export function CustomTypes({
  builtIn,
  selected,
  onSelect,
  onClear,
}: {
  builtIn: BusinessTypeRef[];
  selected: CustomType | null;
  onSelect: (t: CustomType) => void;
  onClear: () => void;
}) {
  const account = useAuth().user?.email ?? "local";
  const [saved, setSaved] = useState(() => readCustomTypes(account));
  const stores = useApiStores().data;
  const used = useMemo(
    () =>
      (stores ?? []).flatMap((s) =>
        s.identity.businessTypeLabel
          ? [{ label: s.identity.businessTypeLabel, base: s.identity.businessType }]
          : [],
      ),
    [stores],
  );
  const types = mergeCustomTypes(saved, used, selected ? [selected] : []);
  const [adding, setAdding] = useState(false);
  const [label, setLabel] = useState("");
  const [base, setBase] = useState<BusinessType>("general");
  const [error, setError] = useState<string | null>(null);
  const addButton = useRef<HTMLButtonElement>(null);

  const store = (next: CustomType[]) => {
    setSaved(next);
    writeCustomTypes(account, next);
  };
  const close = () => {
    setAdding(false);
    setLabel("");
    setError(null);
    window.setTimeout(() => addButton.current?.focus());
  };
  const add = () => {
    const problem = customTypeError(label, [
      ...builtIn.map((b) => b.label.en),
      ...types.map((t) => t.label),
    ]);
    if (problem) {
      setError(problem);
      return;
    }
    const type = { label: label.trim(), base };
    store([...saved, type]);
    onSelect(type);
    close();
  };
  const isUsed = (t: CustomType) =>
    used.some((u) => u.label.toLowerCase() === t.label.toLowerCase());

  return (
    <>
      {types.map((t) => {
        const on = selected?.label.toLowerCase() === t.label.toLowerCase();
        return (
          <div key={t.label} className="ct-card">
            <button
              type="button"
              className="ui-card-pick"
              aria-pressed={on}
              onClick={() => onSelect(t)}
            >
              <span className="ct-label">
                {typeIcon[t.base] ?? typeIcon.general}
                <span>{t.label}</span>
              </span>
            </button>
            {isUsed(t) ? null : (
              <button
                type="button"
                className="ct-remove"
                aria-label={`Remove ${t.label}`}
                onClick={() => {
                  store(saved.filter((s) => s.label !== t.label));
                  if (on) onClear();
                }}
              >
                <X size={13} />
              </button>
            )}
          </div>
        );
      })}
      {adding ? (
        <div
          className="ui-panel ct-form"
          role="group"
          aria-label="Add your own type"
          onKeyDown={(e) => {
            // Enter would move the wizard to the next step, Escape would close the full-screen preview
            if (e.key === "Escape") {
              e.stopPropagation();
              close();
            }
            if (e.key === "Enter" && (e.target as HTMLElement).tagName === "INPUT") {
              e.preventDefault();
              e.stopPropagation();
              add();
            }
          }}
        >
          <Field
            label="What do you sell?"
            htmlFor="ct-name"
            hint={`${label.length}/${CUSTOM_TYPE_MAX}`}
            error={error ?? undefined}
          >
            <input
              id="ct-name"
              className="ui-input"
              autoFocus
              maxLength={CUSTOM_TYPE_MAX}
              placeholder="e.g. Olive oil, handmade pottery"
              value={label}
              aria-invalid={Boolean(error)}
              onChange={(e) => {
                setLabel(e.target.value);
                setError(null);
              }}
            />
          </Field>
          <Field label="Start from the design and demo products of" htmlFor="ct-base">
            <select
              id="ct-base"
              className="ui-input"
              value={base}
              onChange={(e) => setBase(e.target.value as BusinessType)}
            >
              {builtIn.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.label.en}
                </option>
              ))}
            </select>
          </Field>
          <div style={{ display: "flex", gap: 8 }}>
            <button type="button" className="button button-primary button-sm" onClick={add}>
              Add type
            </button>
            <button type="button" className="button button-ghost button-sm" onClick={close}>
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <button
          ref={addButton}
          type="button"
          className="ui-card-pick ct-add"
          onClick={() => setAdding(true)}
        >
          <span className="ct-label">
            <Plus />
            <span>Add your own</span>
          </span>
        </button>
      )}
    </>
  );
}
