import { ErrorLottie } from "@/components/lottie/Lottie";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ExternalLink, History, Redo2, RotateCcw, Undo2 } from "lucide-react";
import { nanoid } from "nanoid";
import { toast } from "sonner";
import type { DesignConfig } from "@/types/store";
import { useStudioStore } from "@/store/useStudioStore";
import { apiEnabled, describeError } from "@/api/client";
import {
  designAdminApi,
  useDesignHistory,
  useDesignRefresh,
  useDesignState,
  type DesignState,
} from "@/api/designAdmin";
import { StorefrontPreview } from "@/storefront/Storefront";
import { BrowserFrame, type Device } from "@/platform/BrowserFrame";
import {
  ComponentsPanel,
  ContentPanel,
  PalettePanel,
  SectionsPanel,
  StylePanel,
  TypographyPanel,
} from "@/platform/wizard/DesignPanels";
import "@/platform/platform.css";
import { QuickPublishCard } from "./Extras";
import { PageHead, Pill, Skeleton, dateTimeFmt, useLatency, type PageProps } from "./shared";

const tabs = ["Palette", "Typography", "Style", "Components", "Layout", "Content"] as const;

export default function Appearance(props: PageProps) {
  return apiEnabled() ? <ApiAppearance {...props} /> : <LocalAppearance {...props} />;
}

/** One row of the version list, whatever its source. */
interface HistoryRow {
  id: string;
  label: string;
  color: string | null;
  note?: string | null;
  current?: boolean;
  onRestore: () => void;
}

interface EditorProps {
  store: PageProps["store"];
  design: DesignConfig;
  past: DesignConfig[];
  future: DesignConfig[];
  onChange: (next: DesignConfig) => void;
  onUndo: () => void;
  onRedo: () => void;
  dirty: boolean;
  /** Short status next to the title, e.g. "Saving…" / "Draft saved". */
  status?: string | undefined;
  error?: string | undefined;
  busy?: boolean;
  history: HistoryRow[];
  historyLoading?: boolean;
  onPublish: () => void;
  onDiscard: () => void;
  onPreview?: (() => void) | undefined;
  /** API mode: extra controls under the panels (quick publish, similarity). */
  extras?: ReactNode;
}

function LocalAppearance({ store, storeId }: PageProps) {
  const ready = useLatency("appearance");
  const update = useStudioStore((s) => s.updateStore);
  const [draft, setDraft] = useState<DesignConfig>(store.design);
  const [past, setPast] = useState<DesignConfig[]>([]);
  const [future, setFuture] = useState<DesignConfig[]>([]);
  const dirty = useMemo(
    () => JSON.stringify(draft) !== JSON.stringify(store.design),
    [draft, store.design],
  );
  const change = (next: DesignConfig) => {
    setPast((p) => [...p.slice(-40), draft]);
    setFuture([]);
    setDraft(next);
  };
  const publish = () => {
    update(storeId, (s) => ({
      ...s,
      design: draft,
      settings: {
        ...s.settings,
        designHistory: [
          { id: nanoid(6), createdAt: Date.now(), design: s.design },
          ...s.settings.designHistory,
        ].slice(0, 12),
      },
    }));
    toast.success("Published. Your storefront is updated.");
  };
  if (!ready)
    return (
      <div className="ad-page">
        <Skeleton />
      </div>
    );
  return (
    <Editor
      store={store}
      design={draft}
      past={past}
      future={future}
      onChange={change}
      onUndo={() => {
        const prev = past[past.length - 1];
        if (!prev) return;
        setFuture([draft, ...future]);
        setPast(past.slice(0, -1));
        setDraft(prev);
      }}
      onRedo={() => {
        const nx = future[0];
        if (!nx) return;
        setPast([...past, draft]);
        setFuture(future.slice(1));
        setDraft(nx);
      }}
      dirty={dirty}
      history={store.settings.designHistory.map((h) => ({
        id: h.id,
        label: dateTimeFmt(h.createdAt),
        color: h.design.palette.primary,
        onRestore: () => change(h.design),
      }))}
      onPublish={publish}
      onDiscard={() => {
        setDraft(store.design);
        setPast([]);
        setFuture([]);
      }}
    />
  );
}

const AUTOSAVE_MS = 800;

/** API mode: the draft autosaves (Q-02, 800 ms debounce, ETag), Publish is Q-04, Discard Q-03, versions Q-05..Q-07. */
function ApiAppearance({ store, storeId }: PageProps) {
  const state = useDesignState(storeId);
  if (state.isPending)
    return (
      <div className="ad-page">
        <Skeleton />
      </div>
    );
  if (state.isError || !state.data)
    return (
      <div className="ad-page">
        <div className="ad-empty">
          <ErrorLottie />
          <b style={{ fontSize: 18, color: "var(--ad-text)" }}>Could not load the design</b>
          <span>{describeError(state.error)}</span>
          <button type="button" className="ad-btn primary" onClick={() => void state.refetch()}>
            Try again
          </button>
        </div>
      </div>
    );
  return <ApiEditor store={store} storeId={storeId} initial={state.data} />;
}

function ApiEditor({
  store,
  storeId,
  initial,
}: {
  store: PageProps["store"];
  storeId: string;
  initial: DesignState;
}) {
  const refresh = useDesignRefresh(storeId);
  const [published, setPublished] = useState(initial.published);
  const [design, setDesign] = useState<DesignConfig>(
    initial.draft?.config ?? initial.published.config,
  );
  const [hasDraft, setHasDraft] = useState(Boolean(initial.draft));
  const [past, setPast] = useState<DesignConfig[]>([]);
  const [future, setFuture] = useState<DesignConfig[]>([]);
  const [status, setStatus] = useState<"idle" | "pending" | "saving" | "saved" | "error">(
    initial.draft ? "saved" : "idle",
  );
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const etag = useRef<string | null>(initial.draft?.etag ?? null);
  const timer = useRef<number | null>(null);
  const latest = useRef(design);
  const inFlight = useRef<Promise<void> | null>(null);
  const history = useDesignHistory(storeId, true);

  const dirty = hasDraft || JSON.stringify(design) !== JSON.stringify(published.config);

  const save = async (): Promise<void> => {
    if (timer.current !== null) {
      window.clearTimeout(timer.current);
      timer.current = null;
    }
    // saves never overlap: the ETag of the previous one is what the next one must send
    if (inFlight.current) await inFlight.current;
    const body = latest.current;
    setStatus("saving");
    const run = (async () => {
      try {
        etag.current =
          (await designAdminApi.saveDraft(storeId, body, etag.current ?? undefined)) ??
          etag.current;
        setHasDraft(true);
        setError("");
        setStatus("saved");
      } catch (err) {
        setStatus("error");
        setError(describeError(err));
        throw err;
      }
    })();
    inFlight.current = run
      .catch(() => undefined)
      .finally(() => {
        inFlight.current = null;
      });
    await run;
  };

  const change = (next: DesignConfig) => {
    setPast((p) => [...p.slice(-40), design]);
    setFuture([]);
    latest.current = next;
    setDesign(next);
    setStatus("pending");
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void save().catch(() => undefined), AUTOSAVE_MS);
  };
  const jump = (next: DesignConfig) => {
    latest.current = next;
    setDesign(next);
    setStatus("pending");
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void save().catch(() => undefined), AUTOSAVE_MS);
  };

  // leaving the page with an edit still waiting: write it now rather than lose it
  useEffect(
    () => () => {
      if (timer.current !== null) {
        window.clearTimeout(timer.current);
        void designAdminApi
          .saveDraft(storeId, latest.current, etag.current ?? undefined)
          .catch(() => undefined);
      }
    },
    [storeId],
  );

  const publish = async () => {
    setBusy(true);
    try {
      if (status === "pending" || status === "error" || !hasDraft) await save();
      else if (inFlight.current) await inFlight.current;
      const result = await designAdminApi.publish(storeId);
      setPublished({
        version: result.version,
        config: latest.current,
        publishedAt: result.publishedAt,
        uniquenessScore: result.uniquenessScore,
      });
      setHasDraft(false);
      etag.current = null;
      setPast([]);
      setFuture([]);
      setStatus("idle");
      setError("");
      refresh();
      toast.success("Published. Your storefront is updated.");
    } catch (err) {
      setError(describeError(err));
      toast.error(describeError(err));
    } finally {
      setBusy(false);
    }
  };
  const discard = async () => {
    setBusy(true);
    try {
      if (timer.current !== null) window.clearTimeout(timer.current);
      timer.current = null;
      if (inFlight.current) await inFlight.current;
      if (hasDraft) await designAdminApi.discard(storeId);
      latest.current = published.config;
      setDesign(published.config);
      setHasDraft(false);
      etag.current = null;
      setPast([]);
      setFuture([]);
      setStatus("idle");
      setError("");
      refresh();
    } catch (err) {
      toast.error(describeError(err));
    } finally {
      setBusy(false);
    }
  };
  const restore = async (version: number) => {
    setBusy(true);
    try {
      if (timer.current !== null) window.clearTimeout(timer.current);
      timer.current = null;
      if (inFlight.current) await inFlight.current;
      const next = await designAdminApi.restore(storeId, version);
      if (next.draft) {
        setPast((p) => [...p.slice(-40), design]);
        setFuture([]);
        latest.current = next.draft.config;
        setDesign(next.draft.config);
        etag.current = next.draft.etag;
        setHasDraft(true);
        setStatus("saved");
      }
      refresh();
      toast.success(`Version ${version} restored into your draft. Publish to put it live.`);
    } catch (err) {
      toast.error(describeError(err));
    } finally {
      setBusy(false);
    }
  };
  const preview = async () => {
    try {
      if (status === "pending" || status === "error") await save();
      const token = await designAdminApi.previewToken(storeId);
      window.open(token.url, "_blank", "noopener");
    } catch (err) {
      toast.error(describeError(err));
    }
  };

  const rows: HistoryRow[] = (history.data ?? []).map((h) => ({
    id: String(h.version),
    label: `v${h.version}${h.state === "published" ? " · live" : ""} · ${
      h.publishedAt ? dateTimeFmt(Date.parse(h.publishedAt)) : "draft"
    }`,
    color: null,
    note: h.note,
    current: h.state === "published",
    onRestore: () => void restore(h.version),
  }));
  return (
    <Editor
      store={store}
      design={design}
      past={past}
      future={future}
      onChange={change}
      onUndo={() => {
        const prev = past[past.length - 1];
        if (!prev) return;
        setFuture([design, ...future]);
        setPast(past.slice(0, -1));
        jump(prev);
      }}
      onRedo={() => {
        const nx = future[0];
        if (!nx) return;
        setPast([...past, design]);
        setFuture(future.slice(1));
        jump(nx);
      }}
      dirty={dirty}
      status={
        status === "saving"
          ? "Saving…"
          : status === "pending"
            ? "Unsaved edits…"
            : status === "saved"
              ? "Draft saved"
              : undefined
      }
      error={status === "error" || error ? error : undefined}
      busy={busy}
      history={rows}
      historyLoading={history.isPending}
      onPublish={() => void publish()}
      onDiscard={() => void discard()}
      onPreview={() => void preview()}
      extras={
        <QuickPublishCard
          storeId={storeId}
          sections={design.sections}
          darkMode={design.darkMode}
          onDone={async () => {
            // the server also synced the open draft, so take its new ETag and the new live version
            if (inFlight.current) await inFlight.current;
            const fresh = await designAdminApi.get(storeId);
            setPublished(fresh.published);
            etag.current = fresh.draft?.etag ?? null;
            setHasDraft(Boolean(fresh.draft));
            if (fresh.draft) {
              latest.current = fresh.draft.config;
              setDesign(fresh.draft.config);
            } else {
              latest.current = fresh.published.config;
              setDesign(fresh.published.config);
            }
            refresh();
          }}
        />
      }
    />
  );
}

function Editor({
  store,
  design: draft,
  past,
  future,
  onChange: change,
  onUndo,
  onRedo,
  dirty,
  status,
  error,
  busy = false,
  history,
  historyLoading = false,
  onPublish,
  onDiscard,
  onPreview,
  extras,
}: EditorProps) {
  const [tab, setTab] = useState<(typeof tabs)[number]>("Palette");
  const [device, setDevice] = useState<Device>("desktop");
  const [showHistory, setShowHistory] = useState(false);
  const previewStore = useMemo(() => ({ ...store, design: draft }), [store, draft]);
  const lang = store.identity.language;
  const panel = () => {
    const p = { design: draft, onChange: change, language: lang };
    switch (tab) {
      case "Palette":
        return <PalettePanel {...p} logo={store.identity.logoDataUrl} />;
      case "Typography":
        return <TypographyPanel {...p} name={store.identity.name} slogan={store.identity.slogan} />;
      case "Style":
        return <StylePanel {...p} />;
      case "Components":
        return <ComponentsPanel {...p} />;
      case "Layout":
        return <SectionsPanel {...p} />;
      default:
        return <ContentPanel {...p} />;
    }
  };
  return (
    <div
      className="ad-page"
      style={{ gridTemplateRows: "auto 1fr", height: "100%", overflow: "hidden" }}
    >
      <PageHead
        title="Appearance"
        sub="Change anything. The preview updates live; publish when you’re happy."
        actions={
          <>
            <button
              type="button"
              className="ad-btn sm"
              disabled={!past.length}
              aria-label="Undo"
              onClick={onUndo}
            >
              <Undo2 size={14} />
            </button>
            <button
              type="button"
              className="ad-btn sm"
              disabled={!future.length}
              aria-label="Redo"
              onClick={onRedo}
            >
              <Redo2 size={14} />
            </button>
            <button
              type="button"
              className="ad-btn sm"
              onClick={() => setShowHistory(!showHistory)}
            >
              <History size={14} />
              History ({history.length})
            </button>
            {onPreview ? (
              <button type="button" className="ad-btn sm" onClick={onPreview}>
                <ExternalLink size={14} />
                Preview
              </button>
            ) : null}
            <button type="button" className="ad-btn" disabled={!dirty || busy} onClick={onDiscard}>
              <RotateCcw size={14} />
              Discard
            </button>
            <button
              type="button"
              className="ad-btn primary"
              disabled={!dirty || busy}
              onClick={onPublish}
            >
              {busy ? "Working…" : dirty ? "Publish changes" : "Published"}
            </button>
          </>
        }
      />
      {dirty || status || error ? (
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          {dirty ? <Pill kind="warn">Unpublished changes</Pill> : null}
          {status ? (
            <span className="ad-sub" role="status">
              {status}
            </span>
          ) : null}
          {error ? (
            <span className="ad-err" role="alert">
              {error}
            </span>
          ) : null}
        </div>
      ) : null}
      <div
        className="ad-split"
        style={{
          minHeight: 0,
          overflow: "hidden",
          gridTemplateColumns: "minmax(340px, 440px) minmax(0, 1fr)",
        }}
      >
        <div
          className="ad-card"
          style={{
            overflow: "auto",
            maxHeight: "100%",
            display: "grid",
            gap: 16,
            alignContent: "start",
          }}
        >
          <div
            className="ad-seg"
            role="tablist"
            aria-label="Design areas"
            style={{ flexWrap: "wrap" }}
          >
            {tabs.map((t) => (
              <button
                key={t}
                type="button"
                role="tab"
                aria-pressed={tab === t}
                onClick={() => setTab(t)}
              >
                {t}
              </button>
            ))}
          </div>
          <div className="ap-panels">{panel()}</div>
          {extras}
          {showHistory ? (
            <div style={{ display: "grid", gap: 8 }}>
              <h3 style={{ margin: 0, fontSize: 14 }}>Version history</h3>
              {historyLoading ? (
                <span className="ad-sub">Loading…</span>
              ) : history.length === 0 ? (
                <span className="ad-sub">Published versions will be listed here.</span>
              ) : (
                history.map((h) => (
                  <div
                    key={h.id}
                    style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 13 }}
                  >
                    {h.color ? (
                      <i style={{ width: 22, height: 22, borderRadius: 6, background: h.color }} />
                    ) : null}
                    <span>
                      {h.label}
                      {h.note ? <span className="ad-sub"> · {h.note}</span> : null}
                    </span>
                    <button
                      type="button"
                      className="ad-btn sm"
                      style={{ marginInlineStart: "auto" }}
                      disabled={busy || h.current}
                      onClick={h.onRestore}
                    >
                      Restore
                    </button>
                  </div>
                ))
              )}
            </div>
          ) : null}
        </div>
        <div style={{ minHeight: 0, height: "100%", minWidth: 0 }}>
          <BrowserFrame
            domain={store.domain.name}
            title={store.identity.name}
            favicon={store.identity.logoDataUrl}
            height="100%"
            device={device}
            onDevice={setDevice}
            className="compact"
          >
            <StorefrontPreview store={previewStore} key={lang} />
          </BrowserFrame>
        </div>
      </div>
    </div>
  );
}
