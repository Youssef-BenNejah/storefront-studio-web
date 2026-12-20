import { useState } from "react";
import { History } from "lucide-react";
import { toast } from "sonner";
import { describeError } from "@/api/client";
import { platformApi, useDraftHistory } from "@/api/platformExtras";

/** D-04: the last 20 auto-saves of the wizard draft, each one restorable. */
export function DraftHistory() {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState("");
  const history = useDraftHistory(open);
  return (
    <div style={{ position: "relative" }}>
      <button
        type="button"
        className="button button-ghost button-sm"
        aria-expanded={open}
        aria-label="Earlier auto-saves"
        onClick={() => setOpen(!open)}
      >
        <History size={15} />
      </button>
      {open ? (
        <div
          role="dialog"
          aria-label="Earlier auto-saves"
          className="ui-panel"
          style={{
            position: "absolute",
            right: 0,
            top: "110%",
            width: 280,
            zIndex: 30,
            display: "grid",
            gap: 8,
            maxHeight: 320,
            overflow: "auto",
          }}
        >
          <strong style={{ fontSize: 13 }}>Earlier auto-saves</strong>
          {history.isPending ? <span className="muted">Loading…</span> : null}
          {history.data?.length === 0 ? (
            <span className="muted" style={{ fontSize: 12 }}>
              Nothing yet. Older versions appear as you keep editing.
            </span>
          ) : null}
          {history.data?.map((h) => (
            <div
              key={h.id}
              style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 12.5 }}
            >
              <span>
                {h.name || "Untitled"} · step {h.step + 1}
                <br />
                <span className="muted">{new Date(h.savedAt).toLocaleString()}</span>
              </span>
              <button
                type="button"
                className="button button-outline button-sm"
                disabled={busy !== ""}
                onClick={async () => {
                  setBusy(h.id);
                  try {
                    await platformApi.draftRestore(h.id);
                    toast.success("Restored. Reloading the draft…");
                    window.location.reload();
                  } catch (err) {
                    toast.error(describeError(err));
                    setBusy("");
                  }
                }}
              >
                Restore
              </button>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
