import { useEffect, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { describeError } from "@/api/client";
import { platformApi, useDeletedStores, useRestoreStore } from "@/api/platformExtras";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

/** F-12: the server-rendered PNG of a store; shows `fallback` while loading or if the call fails. */
export function ServerThumb({
  storeId,
  version,
  fallback,
}: {
  storeId: string;
  version?: string;
  fallback: ReactNode;
}) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    let made: string | null = null;
    platformApi
      .thumbnail(storeId)
      .then((blob) => {
        if (!alive) return;
        made = URL.createObjectURL(blob);
        setUrl(made);
      })
      .catch(() => alive && setUrl(null));
    return () => {
      alive = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [storeId, version]);
  if (!url) return <>{fallback}</>;
  return (
    <img
      src={url}
      alt=""
      aria-hidden="true"
      data-testid="server-thumbnail"
      style={{
        width: 288,
        maxWidth: "100%",
        aspectRatio: "8 / 5",
        borderRadius: 12,
        border: "1px solid var(--border)",
        objectFit: "cover",
      }}
    />
  );
}

/** F-06 mode "store": a full copy under a new domain. */
export function DuplicateStoreDialog({
  store,
  onClose,
}: {
  store: { id: string; name: string } | null;
  onClose: () => void;
}) {
  const client = useQueryClient();
  const [name, setName] = useState("");
  const [domain, setDomain] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (store) {
      setName(`${store.name} copy`);
      setDomain("");
    }
  }, [store]);
  const valid = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/i.test(
    domain.trim(),
  );
  return (
    <AlertDialog open={!!store} onOpenChange={(o) => !o && !busy && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Copy {store?.name} as a new store</AlertDialogTitle>
          <AlertDialogDescription>
            The identity, design, categories and products are copied. Orders, customers and
            discounts are not. The copy needs its own domain.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div style={{ display: "grid", gap: 10 }}>
          <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
            Store name
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label style={{ display: "grid", gap: 4, fontSize: 13 }}>
            New domain
            <input
              className="input"
              placeholder="my-copy.com"
              value={domain}
              onChange={(e) => setDomain(e.target.value)}
            />
          </label>
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
          <button
            type="button"
            className="button button-primary"
            disabled={busy || !store || !valid || !name.trim()}
            onClick={async () => {
              if (!store) return;
              setBusy(true);
              try {
                await platformApi.duplicate(store.id, {
                  mode: "store",
                  name: name.trim(),
                  domain: { name: domain.trim().toLowerCase(), mode: "bought-elsewhere" },
                });
                await client.invalidateQueries({ queryKey: ["stores"] });
                toast.success(`${name.trim()} created`);
                onClose();
              } catch (err) {
                toast.error(describeError(err));
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? "Copying…" : "Create copy"}
          </button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** F-08: deleted stores can be brought back for 30 days. */
export function DeletedStores() {
  const deleted = useDeletedStores();
  const restore = useRestoreStore();
  const rows = deleted.data ?? [];
  if (rows.length === 0) return null;
  return (
    <section
      className="ui-panel"
      style={{ display: "grid", gap: 10 }}
      aria-label="Recently deleted"
    >
      <strong>Recently deleted</strong>
      {rows.map((r) => (
        <div
          key={r.id}
          style={{
            display: "flex",
            justifyContent: "space-between",
            gap: 12,
            alignItems: "center",
          }}
        >
          <div style={{ minWidth: 0 }}>
            <div>{r.name}</div>
            <span className="muted" style={{ fontSize: 12 }}>
              {r.domain ?? ""}
              {r.purgeAt ? ` · gone for good on ${new Date(r.purgeAt).toLocaleDateString()}` : ""}
            </span>
          </div>
          <button
            type="button"
            className="button button-outline button-sm"
            disabled={restore.isPending}
            onClick={() =>
              restore.mutate(r.id, {
                onSuccess: () => toast.success(`${r.name} restored`),
                onError: (err) => toast.error(describeError(err)),
              })
            }
          >
            <RotateCcw size={14} />
            Restore
          </button>
        </div>
      ))}
    </section>
  );
}
