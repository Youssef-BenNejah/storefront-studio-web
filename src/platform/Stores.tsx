import { useMemo, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { nanoid } from "nanoid";
import {
  Columns2,
  Copy,
  Download,
  ExternalLink,
  LayoutDashboard,
  Plus,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { useStudioStore } from "@/store/useStudioStore";
import { useHydrated } from "@/store/useHydrated";
import { Storefront, StorefrontPreview } from "@/storefront/Storefront";
import { computeUniqueness } from "@/lib/uniqueness/compute";
import { createDefaultDraft } from "@/lib/data/defaults";
import type { Store } from "@/types/store";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { BrowserFrame } from "./BrowserFrame";
import { ExportModal } from "./ExportModal";
import { PlatformNav } from "./chrome";
import "./platform.css";

const W = 1440;
const H = 960;
export function Thumb({ store, scale = 0.22 }: { store: Store; scale?: number }) {
  return (
    <div
      style={{
        width: W * scale,
        height: H * scale,
        overflow: "hidden",
        borderRadius: 12,
        border: "1px solid var(--border)",
        position: "relative",
        background: "#fff",
      }}
      aria-hidden="true"
    >
      <div
        style={{
          width: W,
          height: H,
          transform: `scale(${scale})`,
          transformOrigin: "top left",
          position: "absolute",
          top: 0,
          left: 0,
          pointerEvents: "none",
        }}
      >
        <Storefront
          store={store}
          path=""
          onNavigate={() => undefined}
          interactive={false}
          basePath="#"
        />
      </div>
    </div>
  );
}

export default function Stores() {
  const hydrated = useHydrated();
  const stores = useStudioStore((s) => s.stores);
  const deleteStore = useStudioStore((s) => s.deleteStore);
  const saveDraft = useStudioStore((s) => s.saveDraft);
  const navigate = useNavigate();
  const [compare, setCompare] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [del, setDel] = useState<Store | null>(null);
  const [exporting, setExporting] = useState<Store | null>(null);
  const scores = useMemo(
    () =>
      Object.fromEntries(
        stores.map((s) => [
          s.id,
          computeUniqueness(
            s.design,
            stores.filter((o) => o.id !== s.id).map((o) => o.design),
          ),
        ]),
      ),
    [stores],
  );
  const pair = picked
    .map((id) => stores.find((s) => s.id === id))
    .filter((s): s is Store => Boolean(s));

  const duplicate = (s: Store) => {
    const base = createDefaultDraft(s.identity.businessType, s.identity.language);
    saveDraft({
      ...base,
      identity: { ...base.identity, ...s.identity, name: `${s.identity.name} copy` },
      design: structuredClone(s.design),
      settings: structuredClone(s.settings),
      domain: { ...base.domain, name: "" },
    });
    toast.success("Design copied into a new draft");
    void navigate({ to: "/create" });
  };
  const toggle = (id: string) =>
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p.slice(-1), id]));

  if (!hydrated)
    return <div className="min-h-screen grid place-items-center muted">Loading your stores…</div>;
  return (
    <div style={{ minHeight: "100vh" }}>
      <PlatformNav />
      <main
        className="container-studio"
        style={{ paddingBlock: "24px 80px", display: "grid", gap: 28 }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "end",
            gap: 16,
            flexWrap: "wrap",
          }}
        >
          <div>
            <span className="eyebrow muted">Your workspace</span>
            <h1
              className="display-font"
              style={{
                fontSize: "clamp(34px,4vw,52px)",
                letterSpacing: "-.045em",
                margin: "12px 0 0",
              }}
            >
              My stores
            </h1>
          </div>
          <div style={{ display: "flex", gap: 10 }}>
            {stores.length > 1 ? (
              <button
                type="button"
                className={`button button-sm ${compare ? "button-primary" : "button-outline"}`}
                aria-pressed={compare}
                onClick={() => {
                  setCompare(!compare);
                  setPicked([]);
                }}
              >
                <Columns2 size={15} />
                Compare stores
              </button>
            ) : null}
            <Link to="/create" className="button button-primary button-sm">
              <Plus size={15} />
              New store
            </Link>
          </div>
        </div>

        {stores.length === 0 ? (
          <div
            className="ui-panel"
            style={{
              textAlign: "center",
              padding: "72px 24px",
              display: "grid",
              gap: 16,
              justifyItems: "center",
            }}
          >
            <div
              className="studio-logo-mark"
              style={{ width: 54, height: 54, color: "var(--ink)" }}
            >
              <i />
              <i />
              <i />
            </div>
            <h2 className="display-font" style={{ fontSize: 30, margin: 0 }}>
              No stores yet
            </h2>
            <p className="muted" style={{ maxWidth: 440 }}>
              Create your first store in a few minutes. It gets its own domain, a full storefront
              and an admin dashboard.
            </p>
            <Link to="/create" className="button button-primary button-lg">
              Create your first store
            </Link>
          </div>
        ) : null}

        {compare ? (
          <div className="ui-panel" style={{ display: "grid", gap: 16 }}>
            <div
              style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}
            >
              <strong>Compare two stores</strong>
              <span className="muted" style={{ fontSize: 13 }}>
                {pair.length < 2
                  ? `Pick ${2 - pair.length} more below`
                  : `Difference score: ${computeUniqueness(pair[0]!.design, [pair[1]!.design])} / 100`}
              </span>
            </div>
            {pair.length === 2 ? (
              <div className="ok-previews" style={{ gridTemplateColumns: "1fr 1fr" }}>
                {pair.map((s) => (
                  <BrowserFrame
                    key={s.id}
                    domain={s.domain.name}
                    title={s.identity.name}
                    favicon={s.identity.logoDataUrl}
                    height={560}
                    toolbar={false}
                    className="compact"
                  >
                    <StorefrontPreview store={s} />
                  </BrowserFrame>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}

        <div
          className="ui-grid-auto"
          style={{
            gridTemplateColumns: "repeat(auto-fill, minmax(min(340px, 100%), 1fr))",
            gap: 22,
          }}
        >
          {stores.map((s) => (
            <article
              key={s.id}
              className="ui-panel"
              style={{
                display: "grid",
                gap: 14,
                padding: 18,
                outline: picked.includes(s.id) ? "3px solid var(--purple)" : undefined,
              }}
            >
              <div
                style={{
                  display: "grid",
                  placeItems: "center",
                  background: "var(--secondary)",
                  borderRadius: 14,
                  padding: 10,
                }}
              >
                <Thumb store={s} scale={0.2} />
              </div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  gap: 10,
                  alignItems: "start",
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <h2 style={{ margin: 0, fontSize: 18, letterSpacing: "-.02em" }}>
                    {s.identity.name}
                  </h2>
                  <span className="muted" style={{ fontSize: 13 }}>
                    {s.domain.name}
                  </span>
                </div>
                <span className={`ui-badge ${s.status === "live" ? "ok" : "warn"}`}>
                  {s.status === "live" ? "Live" : "Provisioning"}
                </span>
              </div>
              <div
                className="muted"
                style={{ fontSize: 12.5, display: "flex", gap: 14, flexWrap: "wrap" }}
              >
                <span>Created {new Date(s.createdAt).toLocaleDateString()}</span>
                <span>Uniqueness {scores[s.id]}/100</span>
                <span>
                  {s.catalog.products.length} products · {s.orders.length} orders
                </span>
              </div>
              {compare ? (
                <button
                  type="button"
                  className={`button button-sm ${picked.includes(s.id) ? "button-primary" : "button-outline"}`}
                  aria-pressed={picked.includes(s.id)}
                  onClick={() => toggle(s.id)}
                >
                  {picked.includes(s.id) ? "Selected" : "Select to compare"}
                </button>
              ) : (
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  {s.status === "live" ? (
                    <>
                      <Link
                        to="/site/$storeId"
                        params={{ storeId: s.id }}
                        search={{ s: undefined }}
                        className="button button-primary button-sm"
                      >
                        <ExternalLink size={14} />
                        Open store
                      </Link>
                      <Link
                        to="/site/$storeId/$"
                        params={{ storeId: s.id, _splat: "admin" }}
                        search={{ s: undefined }}
                        className="button button-outline button-sm"
                      >
                        <LayoutDashboard size={14} />
                        Admin
                      </Link>
                      <button
                        type="button"
                        className="button button-ghost button-sm"
                        onClick={() => setExporting(s)}
                      >
                        <Download size={14} />
                        .zip
                      </button>
                    </>
                  ) : (
                    <Link
                      to="/create/provisioning/$id"
                      params={{ id: s.id }}
                      className="button button-primary button-sm"
                    >
                      Resume setup
                    </Link>
                  )}
                  <button
                    type="button"
                    className="button button-ghost button-sm"
                    onClick={() => duplicate(s)}
                  >
                    <Copy size={14} />
                    Duplicate design
                  </button>
                  <button
                    type="button"
                    className="button button-ghost button-sm"
                    style={{ color: "#b3261e" }}
                    onClick={() => setDel(s)}
                  >
                    <Trash2 size={14} />
                    Delete
                  </button>
                </div>
              )}
            </article>
          ))}
        </div>
      </main>
      <AlertDialog
        open={Boolean(del)}
        onOpenChange={(o) => {
          if (!o) setDel(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {del?.identity.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              The store, its products and its orders will be removed from this browser. This can’t
              be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (del) {
                  deleteStore(del.id);
                  toast.success(`${del.identity.name} deleted`);
                }
                setDel(null);
              }}
            >
              Delete store
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {exporting ? <ExportModal store={exporting} onClose={() => setExporting(null)} /> : null}
      <span hidden>{nanoid.length}</span>
    </div>
  );
}
