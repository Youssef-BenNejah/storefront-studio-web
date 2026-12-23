import { ErrorLottie, Lottie, PageLoader } from "@/components/lottie/Lottie";
import { useMemo, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { nanoid } from "nanoid";
import {
  Columns2,
  Copy,
  Download,
  CopyPlus,
  ExternalLink,
  LayoutDashboard,
  Plus,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { useStudioStore } from "@/store/useStudioStore";
import { apiEnabled, describeError } from "@/api/client";
import { storeFromApi, useApiStores, useDeleteStore } from "@/api/stores";
import { teamApi, useAccountInvitations } from "@/api/admin";
import { useQueryClient } from "@tanstack/react-query";
import { useHydrated } from "@/store/useHydrated";
import { Storefront, StorefrontPreview } from "@/storefront/Storefront";
import { useCatalogSeed } from "@/api/reference";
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
import { platformApi } from "@/api/platformExtras";
import { useQuery } from "@tanstack/react-query";
import { BrowserFrame } from "./BrowserFrame";
import { DeletedStores, DuplicateStoreDialog, ServerThumb } from "./StoreExtras";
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
  const localStores = useStudioStore((s) => s.stores);
  const remote = useApiStores();
  const removeRemote = useDeleteStore();
  const invitations = useAccountInvitations();
  const queryClient = useQueryClient();
  const answerInvitation = async (id: string, accept: boolean) => {
    try {
      if (accept) await teamApi.accept(id);
      else await teamApi.decline(id);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["account", "invitations"] }),
        queryClient.invalidateQueries({ queryKey: ["stores"] }),
      ]);
      toast.success(accept ? "You joined the store." : "Invitation declined.");
    } catch (err) {
      toast.error(describeError(err));
    }
  };
  const [confirmName, setConfirmName] = useState("");
  const [password, setPassword] = useState("");
  const api = apiEnabled();
  // API mode: the server list (F-02) is the source of truth; local mode: this browser's stores
  const stores = useMemo(
    () => (api ? (remote.data ?? []).map((v) => storeFromApi(v)) : localStores),
    [api, remote.data, localStores],
  );
  const meta = useMemo(
    () =>
      Object.fromEntries(
        (remote.data ?? []).map((v) => [
          v.id,
          { products: v.counts.products, orders: v.counts.orders, score: v.uniquenessScore },
        ]),
      ),
    [remote.data],
  );
  const deleteStore = useStudioStore((s) => s.deleteStore);
  const saveDraft = useStudioStore((s) => s.saveDraft);
  const navigate = useNavigate();
  const [compare, setCompare] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const serverCompare = useQuery({
    queryKey: ["stores", "compare", ...picked],
    queryFn: () => platformApi.compare([picked[0]!, picked[1]!]),
    enabled: api && compare && picked.length === 2,
  });
  const [del, setDel] = useState<Store | null>(null);
  const [exporting, setExporting] = useState<Store | null>(null);
  const [copying, setCopying] = useState<Store | null>(null);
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

  const duplicate = async (s: Store) => {
    const base = createDefaultDraft(s.identity.businessType, s.identity.language);
    const copy = {
      ...base,
      identity: { ...base.identity, ...s.identity, name: `${s.identity.name} copy` },
      design: structuredClone(s.design),
      settings: structuredClone(s.settings),
      domain: { ...base.domain, name: "" },
    };
    if (api) {
      try {
        await platformApi.duplicate(s.id, { mode: "design" }); // F-06: the server saves the wizard draft
      } catch (err) {
        toast.error(describeError(err));
        return;
      }
    } else saveDraft(copy);
    toast.success("Design copied into a new draft");
    void navigate({ to: "/create" });
  };
  const toggle = (id: string) =>
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p.slice(-1), id]));

  if (!hydrated || (api && remote.isPending)) return <PageLoader label="Loading your stores…" />;
  if (api && remote.isError)
    return (
      <div className="min-h-screen grid place-items-center">
        <div
          className="ui-panel"
          style={{ display: "grid", gap: 12, textAlign: "center", justifyItems: "center" }}
        >
          <ErrorLottie />
          <strong>Couldn’t load your stores</strong>
          <span className="muted">{describeError(remote.error)}</span>
          <button
            type="button"
            className="button button-primary button-sm"
            onClick={() => void remote.refetch()}
          >
            Try again
          </button>
        </div>
      </div>
    );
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

        {api && (invitations.data?.length ?? 0) > 0 ? (
          <div className="ui-panel" style={{ display: "grid", gap: 10 }} data-testid="invitations">
            <strong>Invitations</strong>
            {invitations.data!.map((inv) => (
              <div
                key={inv.id}
                style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}
              >
                <span style={{ flex: 1 }}>
                  Join <b>{inv.storeName}</b> as {inv.role.toLowerCase()}
                </span>
                <button
                  type="button"
                  className="button button-primary button-sm"
                  onClick={() => void answerInvitation(inv.id, true)}
                >
                  Accept
                </button>
                <button
                  type="button"
                  className="button button-outline button-sm"
                  onClick={() => void answerInvitation(inv.id, false)}
                >
                  Decline
                </button>
              </div>
            ))}
          </div>
        ) : null}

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
            <Lottie name="empty-box" width={140} />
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

        {api ? <DeletedStores /> : null}

        {compare ? (
          <div className="ui-panel" style={{ display: "grid", gap: 16 }}>
            <div
              style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}
            >
              <strong>Compare two stores</strong>
              <span className="muted" style={{ fontSize: 13 }}>
                {pair.length < 2
                  ? `Pick ${2 - pair.length} more below`
                  : `Difference score: ${serverCompare.data?.difference ?? computeUniqueness(pair[0]!.design, [pair[1]!.design])} / 100`}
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
                    <SeededPreview store={s} />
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
                {api ? (
                  <ServerThumb storeId={s.id} fallback={<Thumb store={s} scale={0.2} />} />
                ) : (
                  <Thumb store={s} scale={0.2} />
                )}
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
                <span>Uniqueness {meta[s.id]?.score ?? scores[s.id]}/100</span>
                <span>
                  {meta[s.id]?.products ?? s.catalog.products.length} products ·{" "}
                  {meta[s.id]?.orders ?? s.orders.length} orders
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
                        to="/shop/$storeId"
                        params={{ storeId: s.id }}
                        search={{ s: undefined }}
                        target="_blank"
                        rel="noopener"
                        className="button button-primary button-sm"
                      >
                        <ExternalLink size={14} />
                        Open store
                      </Link>
                      <Link
                        to="/site/$storeId/$"
                        params={{ storeId: s.id, _splat: "admin" }}
                        search={{ s: undefined }}
                        target="_blank"
                        rel="noopener"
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
                    onClick={() => void duplicate(s)}
                  >
                    <Copy size={14} />
                    Duplicate design
                  </button>
                  {api ? (
                    <button
                      type="button"
                      className="button button-ghost button-sm"
                      onClick={() => setCopying(s)}
                    >
                      <CopyPlus size={14} />
                      Copy as new store
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="button button-ghost button-sm"
                    style={{ color: "#b3261e" }}
                    onClick={() => {
                      setConfirmName("");
                      setPassword("");
                      setDel(s);
                    }}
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
              {api
                ? "The store is hidden now and permanently removed after 30 days. Type its name and your password to confirm."
                : "The store, its products and its orders will be removed from this browser. This can’t be undone."}
            </AlertDialogDescription>
            {api ? (
              <div style={{ display: "grid", gap: 8 }}>
                <input
                  className="ui-input"
                  aria-label="Store name"
                  placeholder={del?.identity.name}
                  value={confirmName}
                  onChange={(e) => setConfirmName(e.target.value)}
                />
                <input
                  className="ui-input"
                  type="password"
                  aria-label="Your password"
                  placeholder="Your password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
            ) : null}
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction
              disabled={api && (confirmName !== del?.identity.name || !password)}
              onClick={(e) => {
                if (!del) return;
                if (!api) {
                  deleteStore(del.id);
                  toast.success(`${del.identity.name} deleted`);
                  setDel(null);
                  return;
                }
                e.preventDefault(); // keep the dialog open until the server answers
                removeRemote.mutate(
                  { id: del.id, confirmName, password },
                  {
                    onSuccess: () => {
                      deleteStore(del.id);
                      toast.success(`${del.identity.name} deleted`);
                      setDel(null);
                    },
                    onError: (err) => toast.error(describeError(err)),
                  },
                );
              }}
            >
              Delete store
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <DuplicateStoreDialog
        store={copying ? { id: copying.id, name: copying.identity.name } : null}
        onClose={() => setCopying(null)}
      />
      {exporting ? <ExportModal store={exporting} onClose={() => setExporting(null)} /> : null}
      <span hidden>{nanoid.length}</span>
    </div>
  );
}

/** The compare view: in API mode the products come from the server's seed for this store's design. */
function SeededPreview({ store }: { store: Store }) {
  const seed = useCatalogSeed(
    store.identity.businessType,
    store.identity.language,
    store.design.seed,
    8,
    [store.design.palette.text, store.design.palette.primary, store.design.palette.surfaceAlt],
  );
  return <StorefrontPreview store={seed ? { ...store, catalog: seed } : store} />;
}
