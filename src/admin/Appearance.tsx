import { useMemo, useState } from "react";
import { History, Redo2, RotateCcw, Undo2 } from "lucide-react";
import { nanoid } from "nanoid";
import { toast } from "sonner";
import type { DesignConfig } from "@/types/store";
import { useStudioStore } from "@/store/useStudioStore";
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
import { PageHead, Pill, Skeleton, dateTimeFmt, useLatency, type PageProps } from "./shared";

const tabs = ["Palette", "Typography", "Style", "Components", "Layout", "Content"] as const;
export default function Appearance({ store, storeId }: PageProps) {
  const ready = useLatency("appearance");
  const saveDesign = useStudioStore((s) => s.saveDesign);
  const update = useStudioStore((s) => s.updateStore);
  const [draft, setDraft] = useState<DesignConfig>(store.design);
  const [past, setPast] = useState<DesignConfig[]>([]);
  const [future, setFuture] = useState<DesignConfig[]>([]);
  const [tab, setTab] = useState<(typeof tabs)[number]>("Palette");
  const [device, setDevice] = useState<Device>("desktop");
  const [showHistory, setShowHistory] = useState(false);
  const dirty = useMemo(
    () => JSON.stringify(draft) !== JSON.stringify(store.design),
    [draft, store.design],
  );
  const change = (next: DesignConfig) => {
    setPast((p) => [...p.slice(-40), draft]);
    setFuture([]);
    setDraft(next);
  };
  const previewStore = useMemo(() => ({ ...store, design: draft }), [store, draft]);
  const lang = store.identity.language;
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
              onClick={() => {
                const prev = past[past.length - 1];
                if (!prev) return;
                setFuture([draft, ...future]);
                setPast(past.slice(0, -1));
                setDraft(prev);
              }}
            >
              <Undo2 size={14} />
            </button>
            <button
              type="button"
              className="ad-btn sm"
              disabled={!future.length}
              aria-label="Redo"
              onClick={() => {
                const nx = future[0];
                if (!nx) return;
                setPast([...past, draft]);
                setFuture(future.slice(1));
                setDraft(nx);
              }}
            >
              <Redo2 size={14} />
            </button>
            <button
              type="button"
              className="ad-btn sm"
              onClick={() => setShowHistory(!showHistory)}
            >
              <History size={14} />
              History ({store.settings.designHistory.length})
            </button>
            <button
              type="button"
              className="ad-btn"
              disabled={!dirty}
              onClick={() => {
                setDraft(store.design);
                setPast([]);
                setFuture([]);
              }}
            >
              <RotateCcw size={14} />
              Discard
            </button>
            <button type="button" className="ad-btn primary" disabled={!dirty} onClick={publish}>
              {dirty ? "Publish changes" : "Published"}
            </button>
          </>
        }
      />
      {dirty ? <Pill kind="warn">Unpublished changes</Pill> : null}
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
          {showHistory ? (
            <div style={{ display: "grid", gap: 8 }}>
              <h3 style={{ margin: 0, fontSize: 14 }}>Version history</h3>
              {store.settings.designHistory.length === 0 ? (
                <span className="ad-sub">Published versions will be listed here.</span>
              ) : (
                store.settings.designHistory.map((h) => (
                  <div
                    key={h.id}
                    style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 13 }}
                  >
                    <i
                      style={{
                        width: 22,
                        height: 22,
                        borderRadius: 6,
                        background: h.design.palette.primary,
                      }}
                    />
                    {dateTimeFmt(h.createdAt)}
                    <button
                      type="button"
                      className="ad-btn sm"
                      style={{ marginInlineStart: "auto" }}
                      onClick={() => change(h.design)}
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
