import { DraftHistory } from "./DraftHistory";
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  Maximize2,
  Minimize2,
  PanelLeftClose,
  PanelLeftOpen,
  Redo2,
  Save,
  Undo2,
  X,
} from "lucide-react";
import { nanoid } from "nanoid";
import { toast } from "sonner";
import { z } from "zod";
import type { DesignConfig, SectionId } from "@/types/store";
import { buildStore, clampSlogan, createDefaultDraft, type WizardData } from "@/lib/data/defaults";
import { useStudioStore } from "@/store/useStudioStore";
import { ApiError, apiEnabled, describeError, fieldErrors, newIdempotencyKey } from "@/api/client";
import { fromDraftPayload, useDeleteDraft, useSaveDraft, useServerDraft } from "@/api/drafts";
import { useServerUniqueness } from "@/api/design";
import { useApiStores, useCreateStore } from "@/api/stores";
import { useCatalogSeed } from "@/api/reference";
import { loadRealCatalog } from "@/lib/data/catalogs";
import { useHydrated } from "@/store/useHydrated";
import { hashPassword, generatePassword } from "@/lib/auth/password";
import { withAvailableMode } from "@/lib/domain/buying";
import { validateDomain } from "@/lib/domain/validators";
import { acceptedPayments } from "@/lib/data/payments";
import { computeUniqueness, mostSimilar } from "@/lib/uniqueness/compute";
import { surprise, type SurpriseScope } from "@/lib/random/surprise";
import { monogramSvg, wordmarkPng } from "@/lib/art/logos";
import { StorefrontPreview } from "@/storefront/Storefront";
import { BrowserFrame, type Device } from "../BrowserFrame";
import { PlatformLogo } from "../chrome";
import { Choice, Panel } from "../ui";
import {
  ComponentsPanel,
  PalettePanel,
  SectionsPanel,
  StylePanel,
  SurpriseButton,
  TypographyPanel,
  sectionMeta,
} from "./DesignPanels";
import { AdminStep, DomainStep, ExtrasStep, IdentityStep, LogoStep, type LogoCfg } from "./steps";
import "../platform.css";

const STEPS = [
  "Brand",
  "Logo",
  "Domain",
  "Palette",
  "Typography",
  "Style",
  "Components",
  "Layout",
  "Content",
  "Admin",
  "Review",
] as const;
const SUBTITLES = [
  "Tell us who you are. Your business type pre-fills a tailored design and catalog.",
  "Upload a logo or generate one that follows your palette.",
  "Connect the domain you bought: two DNS records, and HTTPS is handled for you.",
  "Pick a palette with built-in accessibility checks.",
  "Choose a font pairing and fine-tune it.",
  "Choose a personality, then adjust every detail.",
  "Style buttons, cards, inputs, cart and navigation.",
  "Reorder, enable and pick a layout for every homepage section.",
  "Write your words, and choose pages, payments and shipping.",
  "Create the account you’ll use to manage the store.",
  "Check everything, then create your store.",
];
const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase() || "S";

function useWizardHistory(initial: WizardData) {
  const [data, setRaw] = useState<WizardData>(initial);
  const past = useRef<WizardData[]>([]);
  const future = useRef<WizardData[]>([]);
  const last = useRef(0);
  const [, force] = useState(0);
  const set = useCallback((fn: (d: WizardData) => WizardData, record = true) => {
    setRaw((cur) => {
      const next = fn(cur);
      if (record && JSON.stringify(next.design) !== JSON.stringify(cur.design)) {
        const now = Date.now();
        if (now - last.current > 600) {
          past.current = [...past.current.slice(-60), cur];
        }
        last.current = now;
        future.current = [];
        queueMicrotask(() => force((n) => n + 1));
      }
      return next;
    });
  }, []);
  const undo = useCallback(() => {
    setRaw((cur) => {
      const prev = past.current.pop();
      if (!prev) return cur;
      future.current.push(cur);
      queueMicrotask(() => force((n) => n + 1));
      return { ...prev, identity: { ...prev.identity, logoDataUrl: cur.identity.logoDataUrl } };
    });
  }, []);
  const redo = useCallback(() => {
    setRaw((cur) => {
      const next = future.current.pop();
      if (!next) return cur;
      past.current.push(cur);
      queueMicrotask(() => force((n) => n + 1));
      return { ...next, identity: { ...next.identity, logoDataUrl: cur.identity.logoDataUrl } };
    });
  }, []);
  return {
    data,
    set,
    undo,
    redo,
    canUndo: past.current.length > 0,
    canRedo: future.current.length > 0,
  };
}

interface KnownStore {
  id: string;
  name: string;
  design: DesignConfig;
}

/** The caller's existing stores: from the API in API mode, from this browser otherwise. */
function useKnownStores(): KnownStore[] {
  const local = useStudioStore((s) => s.stores);
  const remote = useApiStores();
  return useMemo(
    () =>
      apiEnabled()
        ? (remote.data ?? []).map((s) => ({ id: s.id, name: s.identity.name, design: s.design }))
        : local.map((s) => ({ id: s.id, name: s.identity.name, design: s.design })),
    [local, remote.data],
  );
}

function UniquenessMeter({ design }: { design: DesignConfig }) {
  const stores = useKnownStores();
  const score = computeUniqueness(
    design,
    stores.map((s) => s.design),
  );
  const similar = mostSimilar(design, stores);
  const color = score >= 70 ? "#237a57" : score >= 60 ? "#a15c08" : "#b3261e";
  return (
    <div
      className="ui-panel"
      style={{ padding: 14, display: "grid", gap: 8 }}
      role="status"
      aria-label="Uniqueness score"
    >
      <div
        style={{ display: "flex", justifyContent: "space-between", fontSize: 13, fontWeight: 650 }}
      >
        <span>Uniqueness score</span>
        <span style={{ color }}>{score} / 100</span>
      </div>
      <div style={{ height: 6, borderRadius: 99, background: "var(--border)", overflow: "hidden" }}>
        <i
          style={{
            display: "block",
            height: "100%",
            width: `${score}%`,
            background: color,
            transition: "width .4s",
          }}
        />
      </div>
      {stores.length === 0 ? (
        <span className="muted" style={{ fontSize: 12 }}>
          You have no other stores yet, so this design is unique by default.
        </span>
      ) : score < 60 && similar ? (
        <span style={{ fontSize: 12.5 }}>
          This looks similar to <strong>{similar.name}</strong>. Try changing the hero or card
          style.
        </span>
      ) : similar ? (
        <span className="muted" style={{ fontSize: 12 }}>
          Most similar store: {similar.name}
        </span>
      ) : null}
    </div>
  );
}

export default function Wizard() {
  const hydrated = useHydrated();
  const localDraft = useStudioStore((s) => s.draft);
  const remote = useServerDraft();
  const loading = !hydrated || (apiEnabled() && remote.isPending);
  if (loading)
    return <div className="min-h-screen grid place-items-center muted">Preparing the studio…</div>;
  if (apiEnabled()) {
    const restored = remote.data ? fromDraftPayload(remote.data) : null;
    return (
      <WizardInner
        initial={restored?.data ?? createDefaultDraft("perfume-beauty", "en")}
        initialStep={restored?.step ?? 0}
        resumed={Boolean(restored)}
      />
    );
  }
  return (
    <WizardInner
      initial={localDraft ?? createDefaultDraft("perfume-beauty", "en")}
      initialStep={0}
      resumed={Boolean(localDraft)}
    />
  );
}

function WizardInner({
  initial,
  initialStep,
  resumed,
}: {
  initial: WizardData;
  initialStep: number;
  resumed: boolean;
}) {
  const navigate = useNavigate();
  const { data, set, undo, redo, canUndo, canRedo } = useWizardHistory({
    ...initial,
    identity: { ...initial.identity, slogan: clampSlogan(initial.identity.slogan) },
    domain: withAvailableMode(initial.domain),
    settings: {
      ...initial.settings,
      paymentMethods: acceptedPayments(initial.settings.paymentMethods),
    },
    admin: {
      ...initial.admin,
      password:
        initial.admin.password.length >= 14 &&
        !/^[A-Z][a-z]+-\d+-Secure$/.test(initial.admin.password)
          ? initial.admin.password
          : generatePassword(),
    },
  });
  const stores = useKnownStores();
  const createStore = useStudioStore((s) => s.createStore);
  const saveDraft = useStudioStore((s) => s.saveDraft);
  const saveRemoteDraft = useSaveDraft();
  const deleteRemoteDraft = useDeleteDraft();
  const createRemote = useCreateStore();
  const idempotencyKey = useRef(newIdempotencyKey());
  const [step, setStep] = useState(initialStep);
  const [seen, setSeen] = useState(initialStep);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [verified, setVerified] = useState(false);
  const [pwMode, setPwMode] = useState<"generate" | "own">("generate");
  const [confirmed, setConfirmed] = useState(false);
  const [creating, setCreating] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  /** The preview fills the window; the form stays beside it so every change shows at once. */
  const [full, setFull] = useState(false);
  const [showForm, setShowForm] = useState(true);
  const formRef = useRef<HTMLDivElement>(null);
  const openFull = () => {
    setPreviewOpen(false);
    // a phone has room for one of the two: start with the preview
    setShowForm(window.matchMedia("(min-width: 1001px)").matches);
    setFull(true);
  };
  const [device, setDevice] = useState<Device>("desktop");
  const [focus, setFocus] = useState<{ id: SectionId; n: number } | null>(null);
  const baseRef = useRef<DesignConfig | null>(null);
  const [cfg, setCfgState] = useState<LogoCfg>({
    letters: initials(initial.identity.name),
    shape: "circle",
    font: "classic",
    icon: "leaf",
    position: "left",
    tracking: 1,
    wordFont: initial.design.typography.headingFont,
    crop: true,
  });
  const setCfg = (p: Partial<LogoCfg>) => setCfgState((c) => ({ ...c, ...p }));
  const prevName = useRef(initial.identity.name);

  useEffect(() => {
    if (resumed)
      toast.message("Draft restored", { description: "You can continue where you left off." });
  }, [resumed]);
  useEffect(() => {
    setCfgState((c) =>
      c.letters === initials(prevName.current)
        ? { ...c, letters: initials(data.identity.name) }
        : c,
    );
    prevName.current = data.identity.name;
  }, [data.identity.name]);
  useEffect(() => {
    if (verified === false && data.domain.mode === "bought-through-platform") return;
  }, [verified, data.domain.mode]);

  // API mode: every change is saved to the server draft (D-02) shortly after the user stops typing.
  const firstRender = useRef(true);
  const { mutate: persistDraft } = saveRemoteDraft;
  useEffect(() => {
    if (!apiEnabled()) return;
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    const timer = window.setTimeout(() => persistDraft({ data, step }), 1200);
    return () => window.clearTimeout(timer);
  }, [data, step, persistDraft]);

  // Keep a generated logo in sync with palette + settings.
  const palette = data.design.palette;
  const logoMode = data.identity.logoMode;
  useEffect(() => {
    let alive = true;
    const apply = (url: string) => {
      if (alive)
        set(
          (d) =>
            d.identity.logoDataUrl === url
              ? d
              : { ...d, identity: { ...d.identity, logoDataUrl: url } },
          false,
        );
    };
    if (logoMode === "generated-monogram")
      apply(
        monogramSvg(
          cfg.letters || initials(data.identity.name),
          cfg.shape,
          cfg.font,
          palette.primary,
          palette.primaryContrast,
        ),
      );
    if (logoMode === "generated-wordmark")
      void wordmarkPng(
        data.identity.name || "Store",
        cfg.wordFont,
        palette.primary,
        cfg.icon,
        cfg.position,
        cfg.tracking,
      ).then(apply);
    return () => {
      alive = false;
    };
  }, [logoMode, cfg, palette.primary, palette.primaryContrast, data.identity.name, set]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      const typing = el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && !typing) {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      }
      if (e.key === "Escape") {
        setPreviewOpen(false);
        setFull(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [undo, redo]);

  const design = data.design;
  const onDesign = useCallback(
    (fn: (d: DesignConfig) => DesignConfig) => set((d) => ({ ...d, design: fn(d.design) })),
    [set],
  );
  const setDesign = (next: DesignConfig) => onDesign(() => next);
  const deferred = useDeferredValue(data);
  const previewCount = Math.max(8, deferred.productCount) as 8 | 16 | 24;
  const api = apiEnabled();
  // API mode: the products come from the server's seed (empty until it arrives); offline mode builds them here
  const seeded = useCatalogSeed(
    deferred.identity.businessType,
    deferred.identity.language,
    deferred.design.seed,
    previewCount,
    [
      deferred.design.palette.text,
      deferred.design.palette.primary,
      deferred.design.palette.surfaceAlt,
    ],
  );
  useEffect(() => {
    if (!api) void loadRealCatalog().then(() => setCatalogReady(true));
  }, [api]);
  const [catalogReady, setCatalogReady] = useState(api);
  const previewStore = useMemo(() => {
    // `catalogReady` rebuilds the preview once the offline catalog has loaded
    void catalogReady;
    return buildStore(
      { ...deferred, productCount: previewCount },
      "preview-draft",
      "",
      "live",
      api ? (seeded ?? { categories: [], products: [] }) : undefined,
    );
  }, [deferred, previewCount, api, seeded, catalogReady]);

  const validate = (index: number) => {
    const e: Record<string, string> = {};
    if (index === 0) {
      const r = z
        .object({
          name: z.string().trim().min(2, "Enter at least 2 characters").max(40),
          description: z
            .string()
            .trim()
            .min(20, "Describe your store in at least 20 characters")
            .max(300),
          slogan: z.string().max(80, "Keep your slogan under 80 characters"),
        })
        .safeParse(data.identity);
      if (!r.success) for (const i of r.error.issues) e[String(i.path[0])] ??= i.message;
    }
    if (index === 2) {
      const v = validateDomain(data.domain.name);
      if (!v.valid) e["domain"] = v.message;
      else if (!verified) e["domain"] = "Run the domain check before continuing.";
    }
    if (index === 9) {
      if (!z.string().email().safeParse(data.admin.email).success)
        e["adminEmail"] = "Enter a valid email address";
      if (data.admin.fullName.trim().length < 2) e["adminName"] = "Enter the admin’s full name";
      if (data.admin.password.length < 8) e["password"] = "Use at least 8 characters";
    }
    setErrors(e);
    return Object.keys(e).length === 0;
  };
  const goTo = (n: number) => {
    if (n > step && !validate(step)) return;
    setErrors({});
    setStep(n);
    setSeen((s) => Math.max(s, n));
    window.scrollTo({ top: 0, behavior: "smooth" });
    formRef.current?.scrollTo({ top: 0 });
  };

  const runSurprise = (scope: SurpriseScope, seed?: number) => {
    const s = seed ?? Math.floor(10000 + Math.random() * 89999);
    if (!baseRef.current || seed === undefined) baseRef.current = design;
    const next = surprise(
      baseRef.current,
      s,
      scope,
      stores.map((x) => x.design),
      data.identity.language === "ar",
    );
    setDesign({ ...next, content: seed === undefined ? design.content : next.content });
  };
  const scopes: Partial<Record<number, SurpriseScope>> = {
    3: "palette",
    4: "typography",
    5: "style",
    6: "components",
    7: "layout",
  };
  const scope = scopes[step];

  const create = async () => {
    if (!validate(9) || !confirmed) return;
    setCreating(true);
    let id = nanoid(10);
    if (apiEnabled()) {
      try {
        const created = await createRemote.mutateAsync({
          data,
          key: idempotencyKey.current,
          passwordMode: pwMode,
        });
        id = created.store.id;
      } catch (err) {
        setCreating(false);
        // a network failure keeps the key so a retry is the same operation; anything else is a new attempt
        if (!(err instanceof ApiError) || err.status !== 0)
          idempotencyKey.current = newIdempotencyKey();
        const fields = fieldErrors(err);
        if (err instanceof ApiError && err.code.startsWith("DOMAIN_")) {
          setVerified(false);
          setErrors({ domain: describeError(err) });
          setStep(2);
        } else if (Object.keys(fields).some((f) => f.startsWith("identity"))) {
          setErrors(fields);
          setStep(0);
        }
        toast.error(describeError(err));
        return;
      }
    }
    const hash = await hashPassword(data.admin.password);
    if (!apiEnabled()) await loadRealCatalog();
    // API mode: the server creates the products; this local copy only needs the shell
    const built = buildStore(
      data,
      id,
      hash,
      "provisioning",
      apiEnabled() ? { categories: [], products: [] } : undefined,
    );
    // API mode: a generated password lives on the server (shown once on the success screen), never in this cache
    const store =
      apiEnabled() && pwMode === "generate"
        ? { ...built, admin: { ...built.admin, initialPasswordPlain: "" } }
        : built;
    createStore(store);
    if (apiEnabled()) deleteRemoteDraft.mutate();
    else saveDraft(null);
    void navigate({ to: "/create/provisioning/$id", params: { id } });
  };

  const stepBody = () => {
    const common = { data, setData: (fn: (d: WizardData) => WizardData) => set(fn), errors };
    switch (step) {
      case 0:
        return <IdentityStep {...common} />;
      case 1:
        return <LogoStep {...common} cfg={cfg} setCfg={setCfg} />;
      case 2:
        return <DomainStep {...common} verified={verified} setVerified={setVerified} />;
      case 3:
        return (
          <PalettePanel
            design={design}
            onChange={setDesign}
            language={data.identity.language}
            logo={data.identity.logoDataUrl}
          />
        );
      case 4:
        return (
          <TypographyPanel
            design={design}
            onChange={setDesign}
            language={data.identity.language}
            name={data.identity.name}
            slogan={data.identity.slogan}
          />
        );
      case 5:
        return (
          <StylePanel design={design} onChange={setDesign} language={data.identity.language} />
        );
      case 6:
        return (
          <ComponentsPanel design={design} onChange={setDesign} language={data.identity.language} />
        );
      case 7:
        return (
          <SectionsPanel
            design={design}
            onChange={setDesign}
            language={data.identity.language}
            onFocus={(id) => setFocus({ id, n: Date.now() })}
          />
        );
      case 8:
        return <ExtrasStep {...common} onDesign={onDesign} />;
      case 9:
        return <AdminStep {...common} mode={pwMode} setMode={setPwMode} />;
      default:
        return (
          <Review
            data={data}
            design={design}
            goTo={goTo}
            confirmed={confirmed}
            setConfirmed={setConfirmed}
            store={previewStore}
            device={device}
            setDevice={setDevice}
            onFull={openFull}
            showPreview={!full}
          />
        );
    }
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    const tag = (e.target as HTMLElement).tagName;
    if (
      e.key === "Enter" &&
      !["TEXTAREA", "BUTTON", "SELECT", "A"].includes(tag) &&
      step < STEPS.length - 1 &&
      (e.target as HTMLElement).getAttribute("role") !== "combobox"
    ) {
      e.preventDefault();
      goTo(step + 1);
    }
  };

  const last = step === STEPS.length - 1;
  return (
    <div className="wz" data-full={full} data-form={showForm} onKeyDown={onKeyDown}>
      <header className="wz-top">
        <div className="container-studio" style={{ width: "min(100% - 32px, 1500px)" }}>
          <div className="wz-top-row">
            <PlatformLogo />
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <button
                type="button"
                className="button button-ghost button-sm"
                onClick={undo}
                disabled={!canUndo}
                aria-label="Undo (Ctrl+Z)"
              >
                <Undo2 size={15} />
              </button>
              <button
                type="button"
                className="button button-ghost button-sm"
                onClick={redo}
                disabled={!canRedo}
                aria-label="Redo (Ctrl+Shift+Z)"
              >
                <Redo2 size={15} />
              </button>
              <button
                type="button"
                className="button button-outline button-sm"
                onClick={() => {
                  if (apiEnabled()) {
                    saveRemoteDraft.mutate(
                      { data, step },
                      {
                        onSuccess: () => toast.success("Draft saved. You can resume any time."),
                        onError: (err) => toast.error(describeError(err)),
                      },
                    );
                    return;
                  }
                  saveDraft(data);
                  toast.success("Draft saved. You can resume any time.");
                }}
              >
                <Save size={14} />
                <span className="wz-lbl">Save draft</span>
              </button>
              {apiEnabled() ? <DraftHistory /> : null}
              <button
                type="button"
                className="button button-ghost button-sm"
                onClick={() => void navigate({ to: "/" })}
                aria-label="Exit the creator"
              >
                <X size={16} />
              </button>
            </div>
          </div>
          <nav className="wz-steps" aria-label="Progress">
            {STEPS.map((s, i) => (
              <button
                key={s}
                type="button"
                aria-current={i === step ? "step" : undefined}
                data-done={i < step || i < seen}
                onClick={() => goTo(Math.min(i, seen))}
              >
                <i>{i < step ? "✓" : i + 1}</i>
                {s}
              </button>
            ))}
          </nav>
        </div>
        <div
          className="wz-progress"
          role="progressbar"
          aria-valuemin={1}
          aria-valuemax={STEPS.length}
          aria-valuenow={step + 1}
        >
          <i style={{ width: `${((step + 1) / STEPS.length) * 100}%` }} />
        </div>
      </header>

      <main
        className="container-studio wz-main"
        style={
          full
            ? { width: "100%", maxWidth: "none" }
            : {
                width: "min(100% - 32px, 1500px)",
                gridTemplateColumns: last ? "1fr" : undefined,
              }
        }
      >
        <div className="wz-form" ref={formRef}>
          <div key={step} className="wz-slide" style={{ display: "grid", gap: 22 }}>
            <div style={{ display: "grid", gap: 8 }}>
              <span className="eyebrow muted">
                Step {step + 1} of {STEPS.length}
              </span>
              <h1 className="wz-step-title">
                {
                  [
                    "Your brand",
                    "Your logo",
                    "Your domain",
                    "Colour palette",
                    "Typography",
                    "Visual style",
                    "Component styling",
                    "Homepage layout",
                    "Content & extras",
                    "Admin account",
                    "Review & create",
                  ][step]
                }
              </h1>
              <p className="muted" style={{ maxWidth: 560 }}>
                {SUBTITLES[step]}
              </p>
            </div>
            {scope ? (
              <div style={{ display: "grid", gap: 12 }}>
                <SurpriseButton
                  seed={design.seed}
                  onClick={() => runSurprise(scope)}
                  onSeed={(n) => runSurprise(scope, n)}
                />
                <UniquenessMeter design={design} />
              </div>
            ) : null}
            {stepBody()}
          </div>
        </div>
        {!last || full ? (
          <aside className="wz-preview" data-open={previewOpen} aria-label="Live preview">
            <LivePreview
              store={previewStore}
              device={device}
              setDevice={setDevice}
              focus={focus}
              onClose={() => setPreviewOpen(false)}
              onFull={full ? undefined : openFull}
            />
          </aside>
        ) : null}
      </main>

      <footer className="wz-bottom">
        <div
          className="container-studio wz-bottom-row"
          style={{ width: "min(100% - 32px, 1500px)" }}
        >
          <button
            type="button"
            className="button button-outline button-md"
            onClick={() => goTo(step - 1)}
            disabled={step === 0}
          >
            <ArrowLeft size={16} />
            <span className="wz-lbl">Back</span>
          </button>
          {full ? (
            <div style={{ display: "flex", gap: 8 }}>
              <button
                type="button"
                className="button button-outline button-md"
                aria-label={showForm ? "Hide form" : "Show form"}
                onClick={() => setShowForm(!showForm)}
              >
                {showForm ? <PanelLeftClose size={16} /> : <PanelLeftOpen size={16} />}
                <span className="wz-lbl">{showForm ? "Hide form" : "Show form"}</span>
              </button>
              <button
                type="button"
                className="button button-outline button-md"
                aria-label="Exit full screen"
                onClick={() => setFull(false)}
              >
                <Minimize2 size={16} />
                <span className="wz-lbl">Exit full screen</span>
              </button>
            </div>
          ) : (
            <div style={{ display: "flex", gap: 8 }}>
              <button
                type="button"
                className="button button-outline button-md wz-prev-toggle"
                onClick={() => setPreviewOpen(!previewOpen)}
              >
                <Eye size={16} />
                Preview
              </button>
              <button
                type="button"
                className="button button-outline button-md"
                aria-label="Full screen preview"
                onClick={openFull}
              >
                <Maximize2 size={16} />
                <span className="wz-lbl">Full screen preview</span>
              </button>
            </div>
          )}
          {last ? (
            <button
              type="button"
              className="button button-primary button-lg"
              onClick={() => void create()}
              disabled={!confirmed || creating}
            >
              {creating ? "Creating…" : "Create my store"}
              <ArrowRight size={16} />
            </button>
          ) : (
            <button
              type="button"
              className="button button-primary button-md"
              onClick={() => goTo(step + 1)}
            >
              Continue
              <ArrowRight size={16} />
            </button>
          )}
        </div>
      </footer>
    </div>
  );
}

function LivePreview({
  store,
  device,
  setDevice,
  focus,
  onClose,
  onFull,
}: {
  store: ReturnType<typeof buildStore>;
  device: Device;
  setDevice: (d: Device) => void;
  focus: { id: SectionId; n: number } | null;
  onClose: () => void;
  onFull: (() => void) | undefined;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (focus)
      wrap.current
        ?.querySelector(`[data-section="${focus.id}"]`)
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [focus]);
  return (
    <div ref={wrap} style={{ height: "100%", position: "relative" }}>
      <BrowserFrame
        className="compact"
        domain={store.domain.name || "yourdomain.com"}
        title={store.identity.name}
        favicon={store.identity.logoDataUrl}
        height="100%"
        device={device}
        onDevice={setDevice}
        {...(onFull ? { onFull } : {})}
      >
        <StorefrontPreview store={store} key={store.identity.language} />
      </BrowserFrame>
      <button
        type="button"
        className="button button-primary button-sm wz-prev-toggle"
        style={{ position: "absolute", top: 8, insetInlineEnd: 8 }}
        onClick={onClose}
        aria-label="Close preview"
      >
        <X size={14} />
      </button>
    </div>
  );
}

function Block({
  title,
  step,
  goTo,
  children,
}: {
  title: string;
  step: number;
  goTo: (n: number) => void;
  children: React.ReactNode;
}) {
  return (
    <Panel
      title={title}
      action={
        <button type="button" className="button button-ghost button-sm" onClick={() => goTo(step)}>
          Edit
        </button>
      }
    >
      {children}
    </Panel>
  );
}

function Review({
  data,
  design,
  goTo,
  confirmed,
  setConfirmed,
  store,
  device,
  setDevice,
  onFull,
  showPreview,
}: {
  data: WizardData;
  design: DesignConfig;
  goTo: (n: number) => void;
  confirmed: boolean;
  setConfirmed: (v: boolean) => void;
  store: ReturnType<typeof buildStore>;
  device: Device;
  setDevice: (d: Device) => void;
  onFull: () => void;
  /** Off in full screen, where the preview is already beside the review. */
  showPreview: boolean;
}) {
  const p = design.palette;
  const known = useKnownStores();
  const serverScore = useServerUniqueness(
    design,
    known.map((k) => k.id),
    apiEnabled(),
  );
  return (
    <div style={{ display: "grid", gap: 18 }}>
      <div
        className="ui-grid-auto"
        style={{ gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))" }}
      >
        {apiEnabled() ? (
          <Block title="Uniqueness" step={5} goTo={goTo}>
            <strong>
              {serverScore.data
                ? `${serverScore.data.score} / 100`
                : serverScore.isError
                  ? "Unavailable"
                  : "Scoring…"}
            </strong>
            <span className="muted" style={{ fontSize: 13 }}>
              {serverScore.data?.warnings[0] ?? "Checked by the server against your other stores."}
            </span>
          </Block>
        ) : null}
        <Block title="Identity" step={0} goTo={goTo}>
          <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
            {data.identity.logoDataUrl ? (
              <img
                src={data.identity.logoDataUrl}
                alt=""
                style={{ height: 48, maxWidth: 120, objectFit: "contain" }}
              />
            ) : null}
            <div>
              <strong>{data.identity.name}</strong>
              <br />
              <span className="muted" style={{ fontSize: 13 }}>
                {data.identity.slogan}
              </span>
            </div>
          </div>
          <span className="muted" style={{ fontSize: 13 }}>
            {data.identity.businessTypeLabel || data.identity.businessType} ·{" "}
            {data.identity.language.toUpperCase()} · {data.identity.currency} ·{" "}
            {data.identity.country}
          </span>
        </Block>
        <Block title="Domain" step={2} goTo={goTo}>
          <strong>https://{data.domain.name}</strong>
          <span className="muted" style={{ fontSize: 13 }}>
            {data.domain.mode === "bought-elsewhere"
              ? `Connected from ${data.domain.registrar ?? "your registrar"}`
              : "Registered through Storefront Studio"}
          </span>
        </Block>
        <Block title="Palette" step={3} goTo={goTo}>
          <div className="swatch-row">
            {[p.background, p.surfaceAlt, p.primary, p.secondary, p.accent, p.text].map((c) => (
              <i key={c} style={{ background: c }} />
            ))}
          </div>
        </Block>
        <Block title="Typography" step={4} goTo={goTo}>
          <span
            style={{
              fontFamily: `"${design.typography.headingFont} Variable","${design.typography.headingFont}",serif`,
              fontSize: 22,
            }}
          >
            {design.typography.headingFont}
          </span>
          <span className="muted" style={{ fontSize: 13 }}>
            Body: {design.typography.bodyFont}
          </span>
        </Block>
        <Block title="Style" step={5} goTo={goTo}>
          <div className="ui-chips">
            {[
              design.stylePreset,
              `radius ${design.shape.radius}`,
              design.shape.shadow,
              design.layout.density,
              design.surface.texture,
              design.components.nav,
              `card ${design.components.productCard.variant}`,
              `button ${design.components.button.fill}`,
            ].map((t) => (
              <span key={t} className="ui-badge">
                {t}
              </span>
            ))}
          </div>
        </Block>
        <Block title="Sections" step={7} goTo={goTo}>
          <span style={{ fontSize: 13 }}>
            {design.sections
              .filter((s) => s.enabled)
              .map((s) => sectionMeta[s.id].label)
              .join(" · ")}
          </span>
        </Block>
        <Block title="Admin" step={9} goTo={goTo}>
          <strong>{data.admin.email}</strong>
          <span className="muted" style={{ fontSize: 13 }}>
            {data.admin.fullName} · password shown once at the end
          </span>
        </Block>
      </div>
      {showPreview ? (
        <div style={{ height: "min(70vh, 640px)" }}>
          <BrowserFrame
            domain={data.domain.name}
            title={data.identity.name}
            favicon={data.identity.logoDataUrl}
            height="100%"
            device={device}
            onDevice={setDevice}
            onFull={onFull}
          >
            <StorefrontPreview store={store} key={`final-${store.identity.language}`} />
          </BrowserFrame>
        </div>
      ) : null}
      <label
        className="ui-panel"
        style={{ display: "flex", gap: 12, alignItems: "center", cursor: "pointer" }}
      >
        <input
          type="checkbox"
          checked={confirmed}
          onChange={(e) => setConfirmed(e.target.checked)}
          style={{ width: 20, height: 20, accentColor: "var(--primary)" }}
        />
        <span style={{ fontWeight: 600 }}>I confirm I own {data.domain.name || "this domain"}</span>
      </label>
      <span className="sr-only">
        <Choice
          label="Preview device"
          value={device}
          onChange={setDevice}
          options={[
            { value: "desktop", label: "Desktop" },
            { value: "mobile", label: "Mobile" },
          ]}
        />
      </span>
    </div>
  );
}
