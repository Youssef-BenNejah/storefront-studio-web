import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Loader2,
  RefreshCcw,
  ShieldCheck,
  TriangleAlert,
  Upload,
  Eye,
  EyeOff,
  Search,
  X,
} from "lucide-react";
import { toast } from "sonner";
import type { BusinessType, Currency, Language } from "@/types/store";
import {
  useBusinessTypes,
  useCountries,
  useCurrencies,
  useFontPairs,
  usePaymentMethods,
  useRegistrars,
  useDnsSetup,
} from "@/api/reference";
import { ApiError, apiEnabled, describeError } from "@/api/client";
import { storeApi } from "@/api/stores";
import { extrasApi } from "@/api/extras";
import { clampSlogan, createDefaultDesign, type WizardData } from "@/lib/data/defaults";
import { domainSuggestions } from "@/lib/data/countries";
import { DOMAIN_BUYING } from "@/lib/domain/buying";
import { validateDomain } from "@/lib/domain/validators";
import { generatePassword, passwordStrength } from "@/lib/auth/password";
import { logoIcons, monogramFonts, processLogoFile } from "@/lib/art/logos";
import { CASH_ONLY_NOTE, togglePayment } from "@/lib/data/payments";
import { Choice, Field, Panel, Range, Switch } from "../ui";
import { CustomTypes } from "./CustomTypes";
import { typeIcon } from "./typeIcons";
import { ContentPanel } from "./DesignPanels";

export interface LogoCfg {
  letters: string;
  shape: string;
  font: string;
  icon: string;
  position: "left" | "top";
  tracking: number;
  wordFont: string;
  crop: boolean;
}
export interface StepProps {
  data: WizardData;
  setData: (fn: (d: WizardData) => WizardData) => void;
  errors: Record<string, string>;
}

/* ---------- 1. Identity ---------- */
export function IdentityStep({ data, setData, errors }: StepProps) {
  const countries = useCountries();
  const currencies = useCurrencies();
  const businessTypeList = useBusinessTypes();
  const id = data.identity;
  const [q, setQ] = useState(id.country);
  const [open, setOpen] = useState(false);
  const patch = (p: Partial<WizardData["identity"]>) =>
    setData((d) => ({ ...d, identity: { ...d.identity, ...p } }));
  const redesign = (type: BusinessType, language: Language, label: string | null) =>
    setData((d) => {
      const fresh = createDefaultDesign(type, language, d.design.seed);
      return {
        ...d,
        identity: {
          ...d.identity,
          businessType: type,
          businessTypeLabel: label,
          language,
          slogan: clampSlogan(fresh.content.heroSubtitle.split(".")[0] ?? ""),
        },
        design: fresh,
      };
    });
  const list = countries.filter(
    (c) => c.name.toLowerCase().includes(q.toLowerCase()) || q === id.country,
  );
  return (
    <div style={{ display: "grid", gap: 20 }}>
      <Field
        label="Store name"
        htmlFor="w-name"
        error={errors["name"]}
        hint={`${id.name.length}/40`}
      >
        <input
          id="w-name"
          className="ui-input"
          value={id.name}
          maxLength={40}
          aria-invalid={Boolean(errors["name"])}
          onChange={(e) => patch({ name: e.target.value })}
        />
        <NameAvailability name={id.name} />
      </Field>
      <Field
        label="Slogan (optional)"
        htmlFor="w-slogan"
        error={errors["slogan"]}
        hint={`${id.slogan.length}/80`}
      >
        <input
          id="w-slogan"
          className="ui-input"
          value={id.slogan}
          maxLength={80}
          onChange={(e) => patch({ slogan: e.target.value })}
        />
      </Field>
      <Field
        label="Description"
        htmlFor="w-desc"
        error={errors["description"]}
        hint={`${id.description.length}/300`}
      >
        <textarea
          id="w-desc"
          className="ui-input"
          rows={4}
          maxLength={300}
          value={id.description}
          aria-invalid={Boolean(errors["description"])}
          onChange={(e) => patch({ description: e.target.value })}
        />
      </Field>
      <Field label="What do you sell?" hint="Pre-fills palette, fonts, sections and a demo catalog">
        <div
          className="ui-grid-auto"
          style={{ gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))" }}
        >
          {businessTypeList.map((b) => (
            <button
              key={b.id}
              type="button"
              className="ui-card-pick"
              aria-pressed={!id.businessTypeLabel && id.businessType === b.id}
              onClick={() => redesign(b.id, id.language, null)}
            >
              <span
                style={{
                  display: "flex",
                  gap: 8,
                  alignItems: "center",
                  fontWeight: 650,
                  fontSize: 13,
                }}
              >
                {typeIcon[b.id]}
                {b.label.en}
              </span>
            </button>
          ))}
          <CustomTypes
            builtIn={businessTypeList}
            selected={
              id.businessTypeLabel ? { label: id.businessTypeLabel, base: id.businessType } : null
            }
            onSelect={(t) => redesign(t.base, id.language, t.label)}
            onClear={() => patch({ businessTypeLabel: null })}
          />
        </div>
      </Field>
      <Choice
        label="Storefront language"
        value={id.language}
        onChange={(v) => {
          redesign(id.businessType, v, id.businessTypeLabel ?? null);
          if (v === "ar") patch({ language: v });
        }}
        options={[
          { value: "en", label: "English" },
          { value: "fr", label: "Français" },
          { value: "ar", label: "العربية (RTL)" },
        ]}
      />
      <div className="ui-grid-auto" style={{ gridTemplateColumns: "1fr 1fr" }}>
        <Field label="Country" htmlFor="w-country">
          <div style={{ position: "relative" }}>
            <input
              id="w-country"
              className="ui-input"
              role="combobox"
              aria-expanded={open}
              aria-controls="country-list"
              value={q}
              onFocus={() => {
                setOpen(true);
                setQ("");
              }}
              onChange={(e) => setQ(e.target.value)}
              onBlur={() =>
                window.setTimeout(() => {
                  setOpen(false);
                  setQ(id.country);
                }, 140)
              }
              placeholder="Search a country"
            />
            {open ? (
              <ul
                id="country-list"
                role="listbox"
                className="ui-panel"
                style={{
                  position: "absolute",
                  zIndex: 20,
                  insetInline: 0,
                  top: 48,
                  padding: 6,
                  maxHeight: 220,
                  overflow: "auto",
                  margin: 0,
                  listStyle: "none",
                }}
              >
                {list.map((c) => (
                  <li key={c.name} role="option" aria-selected={c.name === id.country}>
                    <button
                      type="button"
                      className="button button-ghost button-sm"
                      style={{ width: "100%", justifyContent: "flex-start" }}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        patch({ country: c.name, currency: c.currency });
                        setQ(c.name);
                        setOpen(false);
                      }}
                    >
                      {c.flag} {c.name}
                    </button>
                  </li>
                ))}
                {list.length === 0 ? (
                  <li className="muted" style={{ padding: 10, fontSize: 13 }}>
                    No match
                  </li>
                ) : null}
              </ul>
            ) : null}
          </div>
        </Field>
        <Field label="Currency" htmlFor="w-cur">
          <select
            id="w-cur"
            className="ui-input"
            value={id.currency}
            onChange={(e) => patch({ currency: e.target.value as Currency })}
          >
            {currencies.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Field>
      </div>
    </div>
  );
}

/* ---------- 2. Logo ---------- */
export function LogoStep({
  data,
  setData,
  cfg,
  setCfg,
}: StepProps & { cfg: LogoCfg; setCfg: (p: Partial<LogoCfg>) => void }) {
  const mode = data.identity.logoMode;
  const [error, setError] = useState("");
  const [drag, setDrag] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const logo = data.identity.logoDataUrl;
  const upload = async (file: File | undefined) => {
    if (!file) return;
    try {
      const url = await processLogoFile(file, cfg.crop);
      setError("");
      setData((d) => ({ ...d, identity: { ...d.identity, logoDataUrl: url, logoMode: "upload" } }));
    } catch (e) {
      setError((e as Error).message);
    }
  };
  const pairs = useFontPairs();
  const headings = [...new Set(pairs.map((f) => f.heading))];
  return (
    <div style={{ display: "grid", gap: 20 }}>
      <div
        className="ui-tabs"
        role="tablist"
        aria-label="Logo source"
        style={{ justifySelf: "start" }}
      >
        {(
          [
            ["upload", "Upload"],
            ["generated-monogram", "Monogram"],
            ["generated-wordmark", "Wordmark"],
          ] as const
        ).map(([v, l]) => (
          <button
            key={v}
            type="button"
            role="tab"
            aria-selected={mode === v}
            onClick={() => setData((d) => ({ ...d, identity: { ...d.identity, logoMode: v } }))}
          >
            {l}
          </button>
        ))}
      </div>
      {mode === "upload" ? (
        <div style={{ display: "grid", gap: 14 }}>
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDrag(true);
            }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDrag(false);
              void upload(e.dataTransfer.files[0]);
            }}
            className="lab-box"
            style={{
              display: "grid",
              placeItems: "center",
              gap: 10,
              minHeight: 170,
              textAlign: "center",
              borderColor: drag ? "var(--primary)" : undefined,
              background: drag ? "var(--secondary)" : undefined,
            }}
          >
            <Upload />
            <span style={{ fontSize: 14 }}>Drag and drop your logo here</span>
            <button
              type="button"
              className="button button-outline button-sm"
              onClick={() => input.current?.click()}
            >
              Choose a file
            </button>
            <input
              ref={input}
              hidden
              type="file"
              accept="image/png,image/jpeg,image/svg+xml"
              aria-label="Upload logo"
              onChange={(e) => void upload(e.target.files?.[0])}
            />
            <span className="muted" style={{ fontSize: 12 }}>
              PNG, JPG or SVG · max 2 MB
            </span>
          </div>
          <Switch
            label="Crop to a centered square"
            checked={cfg.crop}
            onChange={(v) => setCfg({ crop: v })}
          />
          {error ? (
            <span className="ui-error" role="alert">
              <TriangleAlert size={14} />
              {error}
            </span>
          ) : null}
        </div>
      ) : null}
      {mode === "generated-monogram" ? (
        <div style={{ display: "grid", gap: 16 }}>
          <Field label="Letters (1–3)">
            <input
              className="ui-input"
              maxLength={3}
              value={cfg.letters}
              onChange={(e) => setCfg({ letters: e.target.value.toUpperCase() })}
            />
          </Field>
          <Choice
            label="Shape"
            value={cfg.shape}
            onChange={(v) => setCfg({ shape: v })}
            options={["circle", "square", "hexagon", "shield", "arch"].map((s) => ({
              value: s,
              label: s,
            }))}
          />
          <Choice
            label="Letter style"
            value={cfg.font}
            onChange={(v) => setCfg({ font: v })}
            options={monogramFonts.map((f) => ({ value: f.id, label: f.label }))}
          />
        </div>
      ) : null}
      {mode === "generated-wordmark" ? (
        <div style={{ display: "grid", gap: 16 }}>
          <Field label="Display font">
            <select
              className="ui-input"
              value={cfg.wordFont}
              onChange={(e) => setCfg({ wordFont: e.target.value })}
            >
              {headings.map((h) => (
                <option key={h}>{h}</option>
              ))}
            </select>
          </Field>
          <Field label="Icon (optional)">
            <div className="ui-chips" role="group" aria-label="Wordmark icon">
              <button
                type="button"
                className="ui-chip"
                aria-pressed={cfg.icon === "none"}
                onClick={() => setCfg({ icon: "none" })}
              >
                None
              </button>
              {logoIcons.map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  className="ui-chip"
                  style={{ display: "inline-flex", gap: 6, alignItems: "center" }}
                  aria-pressed={cfg.icon === id}
                  onClick={() => setCfg({ icon: id })}
                >
                  <Icon size={14} />
                  {label}
                </button>
              ))}
            </div>
          </Field>
          <Choice
            label="Icon position"
            value={cfg.position}
            onChange={(v) => setCfg({ position: v })}
            options={[
              { value: "left", label: "Left" },
              { value: "top", label: "Top" },
            ]}
          />
          <Range
            label="Letter-spacing"
            value={cfg.tracking}
            min={-2}
            max={12}
            onChange={(v) => setCfg({ tracking: v })}
            suffix="px"
          />
        </div>
      ) : null}
      <Panel title="Preview">
        <div className="ui-grid-auto" style={{ gridTemplateColumns: "1fr 1fr" }}>
          <div
            className="lab-box"
            style={{ display: "grid", placeItems: "center", minHeight: 110, background: "#fff" }}
          >
            {logo ? (
              <img
                src={logo}
                alt="Logo on a light background"
                style={{ maxHeight: 70, maxWidth: "100%" }}
              />
            ) : (
              <span className="muted">No logo yet</span>
            )}
          </div>
          <div
            className="lab-box"
            style={{ display: "grid", placeItems: "center", minHeight: 110, background: "#15171a" }}
          >
            {logo ? (
              <img
                src={logo}
                alt="Logo on a dark background"
                style={{ maxHeight: 70, maxWidth: "100%" }}
              />
            ) : null}
          </div>
        </div>
        <div style={{ display: "flex", gap: 12, alignItems: "center", fontSize: 13 }}>
          <span className="bf-tab" style={{ borderRadius: 10, background: "var(--secondary)" }}>
            {logo ? <img src={logo} alt="" /> : null}
            <span>{data.identity.name}</span>
          </span>
          <span className="muted">Favicon preview in a browser tab</span>
        </div>
      </Panel>
    </div>
  );
}

/** F-02: asks the server whether the address made from the name is free (API mode only). */
function NameAvailability({ name }: { name: string }) {
  const [state, setState] = useState<{ available: boolean; suggestions: string[] } | null>(null);
  const slug = name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  useEffect(() => {
    setState(null);
    if (!apiEnabled() || slug.length < 3) return;
    let live = true;
    const h = window.setTimeout(() => {
      extrasApi
        .storeSlugAvailable(slug)
        .then((r) => live && setState(r))
        .catch(() => undefined);
    }, 400);
    return () => {
      live = false;
      window.clearTimeout(h);
    };
  }, [slug]);
  if (!state) return null;
  return (
    <small className="muted" role="status" style={{ display: "block", marginTop: 4 }}>
      {state.available
        ? `The address “${slug}” is free.`
        : `“${slug}” is taken${state.suggestions.length ? `. Try: ${state.suggestions.slice(0, 3).join(", ")}` : "."}`}
    </small>
  );
}

/* ---------- 3. Domain ---------- */
type Check = { state: "idle" | "checking" | "ok" | "warn" | "bad"; message: string };
export function DomainStep({
  data,
  setData,
  errors,
  verified,
  setVerified,
}: StepProps & { verified: boolean; setVerified: (v: boolean) => void }) {
  const dns = useDnsSetup();
  const d = data.domain;
  const [check, setCheck] = useState<Check>({ state: "idle", message: "" });
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState(false);
  const [buying, setBuying] = useState<{ tld: string; price: number } | null>(null);
  const [paying, setPaying] = useState(false);
  const registrars = useRegistrars();
  const registrar = registrars.find((r) => r.id === d.registrar) ?? registrars[0]!;
  const patch = (p: Partial<WizardData["domain"]>) =>
    setData((x) => ({ ...x, domain: { ...x.domain, ...p } }));
  const run = async () => {
    const r = validateDomain(d.name);
    if (!r.valid) {
      setCheck({ state: "bad", message: r.message });
      setVerified(false);
      return;
    }
    setCheck({ state: "checking", message: "Checking domain…" });
    if (apiEnabled()) {
      // H-01: the server is the authority (format, blocked platforms, and whether another store has it)
      try {
        const res = await storeApi.validateDomain(d.name);
        if (!res.valid || res.available === false) {
          setCheck({ state: "bad", message: res.message });
          setVerified(false);
          return;
        }
        setCheck({
          state: res.domain?.endsWith(".tn") ? "warn" : "ok",
          message: res.message,
        });
        setVerified(true);
        if (res.domain) patch({ name: res.domain });
        return;
      } catch (err) {
        if (!(err instanceof ApiError) || err.status !== 0) {
          setCheck({ state: "bad", message: describeError(err) });
          setVerified(false);
          return;
        }
        // offline: fall through to the local check below
      }
    }
    window.setTimeout(
      () => {
        const tn = r.domain?.endsWith(".tn");
        setCheck({
          state: tn ? "warn" : "ok",
          message: tn
            ? ".tn domains need to be registered by a Tunisian owner. Make sure your registrar account is in your name."
            : "Domain format valid, ready to connect.",
        });
        setVerified(true);
        if (r.domain) patch({ name: r.domain });
      },
      apiEnabled() ? 0 : 1200 + Math.random() * 800,
    );
  };
  const copy = (text: string) => {
    void navigator.clipboard?.writeText(text);
    toast.success("Copied to clipboard");
  };
  const base =
    query
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, "") || data.identity.name.toLowerCase().replace(/[^a-z0-9]/g, "");
  const pay = () => {
    setPaying(true);
    window.setTimeout(() => {
      if (buying) {
        patch({ name: `${base}${buying.tld}`, mode: "bought-through-platform" });
        setVerified(true);
        setCheck({ state: "ok", message: `${base}${buying.tld} registered. Ready to connect.` });
        toast.success("Domain registered (demo payment)");
      }
      setPaying(false);
      setBuying(null);
    }, 1400);
  };
  return (
    <div style={{ display: "grid", gap: 20 }}>
      {DOMAIN_BUYING ? (
        <div className="ui-grid-auto" style={{ gridTemplateColumns: "1fr 1fr" }}>
          {(
            [
              [
                "bought-elsewhere",
                "I already bought this domain",
                "Connect a domain from any registrar.",
              ],
              [
                "bought-through-platform",
                "Buy it for me",
                "Preview feature · search and register here.",
              ],
            ] as const
          ).map(([v, t, s]) => (
            <button
              key={v}
              type="button"
              role="radio"
              aria-checked={d.mode === v}
              className="ui-card-pick"
              onClick={() => patch({ mode: v })}
            >
              <strong style={{ fontSize: 14 }}>{t}</strong>
              <span className="muted" style={{ fontSize: 12 }}>
                {s}
              </span>
            </button>
          ))}
        </div>
      ) : null}
      {d.mode === "bought-elsewhere" ? (
        <>
          <Field
            label="Enter the domain you bought"
            htmlFor="w-domain"
            error={errors["domain"] ?? (check.state === "bad" ? check.message : undefined)}
          >
            <div style={{ display: "flex", gap: 10 }}>
              <input
                id="w-domain"
                className="ui-input"
                placeholder="roseparfum.com"
                value={d.name}
                aria-invalid={check.state === "bad"}
                onChange={(e) => {
                  patch({ name: e.target.value });
                  setVerified(false);
                  setCheck({ state: "idle", message: "" });
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    run();
                  }
                }}
              />
              <button
                type="button"
                className="button button-primary button-md"
                onClick={run}
                disabled={check.state === "checking"}
              >
                {check.state === "checking" ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  "Check"
                )}
              </button>
            </div>
          </Field>
          {check.state === "checking" ? (
            <span className="ui-badge" role="status">
              <Loader2 size={13} className="animate-spin" />
              {check.message}
            </span>
          ) : null}
          {check.state === "ok" ? (
            <span className="ui-badge ok" role="status">
              <CheckCircle2 size={14} />
              {check.message}
            </span>
          ) : null}
          {check.state === "warn" ? (
            <span className="ui-badge warn" role="status" style={{ borderRadius: 12 }}>
              <TriangleAlert size={14} />
              {check.message}
            </span>
          ) : null}
          <Field label="Where did you buy it?">
            <select
              className="ui-input"
              value={d.registrar ?? "OVH"}
              onChange={(e) => patch({ registrar: e.target.value })}
            >
              {registrars.map((r) => (
                <option key={r.id}>{r.id}</option>
              ))}
            </select>
          </Field>
          <Panel
            title={`Add these two records at ${registrar.id === "Other" ? "your registrar" : registrar.id}`}
          >
            <RecordTable copy={copy} />
            {registrar.id === "OVH" ? (
              <ol
                className="muted"
                style={{ fontSize: 13, paddingInlineStart: 18, listStyle: "decimal" }}
              >
                <li>
                  In your OVH control panel open <b>Web Cloud → Domain names</b>, choose your
                  domain, then <b>DNS zone</b>.
                </li>
                <li>
                  Delete the A and AAAA records OVH already put on the domain itself and on{" "}
                  <code>www</code>. Keep the MX records, they are for e-mail.
                </li>
                <li>
                  Add an <b>A</b> record with the subdomain left empty (that is <code>@</code>),
                  then a second one with the subdomain <code>www</code>.
                </li>
              </ol>
            ) : (
              <p className="muted" style={{ fontSize: 13 }}>
                Open the DNS settings of your domain, delete any other A, AAAA or CNAME record on{" "}
                <code>@</code> and <code>www</code>, then add these two. Keep the MX records, they
                are for e-mail.
              </p>
            )}
            <p className="muted" style={{ fontSize: 13 }}>
              {dns.configured
                ? "You can do this now or later."
                : "Follow these steps once the server address appears above."}{" "}
              Changes usually take a few minutes, sometimes up to 24 hours, and your store connects
              by itself once they are visible.
            </p>
          </Panel>
        </>
      ) : (
        <div style={{ display: "grid", gap: 14 }}>
          <Field label="Search a domain">
            <div style={{ display: "flex", gap: 10 }}>
              <input
                className="ui-input"
                placeholder="roseparfum"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    setShown(true);
                  }
                }}
              />
              <button
                type="button"
                className="button button-primary button-md"
                onClick={() => setShown(true)}
              >
                <Search size={16} />
                Search
              </button>
            </div>
          </Field>
          {shown ? (
            <div style={{ display: "grid", gap: 8 }}>
              {domainSuggestions.map((s) => (
                <div
                  key={s.tld}
                  className="sec-row"
                  style={{ gridTemplateColumns: "1fr auto auto" }}
                >
                  <strong>
                    {base}
                    {s.tld}
                  </strong>
                  <span className="ui-badge ok">Available</span>
                  <span style={{ display: "flex", gap: 10, alignItems: "center" }}>
                    ${s.price}/yr
                    <button
                      type="button"
                      className="button button-primary button-sm"
                      onClick={() => setBuying(s)}
                    >
                      Buy
                    </button>
                  </span>
                </div>
              ))}
            </div>
          ) : null}
          {errors["domain"] ? (
            <span className="ui-error" role="alert">
              {errors["domain"]}
            </span>
          ) : null}
          {verified ? (
            <span className="ui-badge ok">
              <CheckCircle2 size={14} />
              {d.name} registered
            </span>
          ) : null}
        </div>
      )}
      <Panel title="What will happen automatically">
        {[
          "Check your DNS records and connect the domain",
          "Issue a free HTTPS certificate",
          "Redirect www → apex",
          "Redirect http → https",
        ].map((t) => (
          <span key={t} style={{ display: "flex", gap: 10, alignItems: "center", fontSize: 13.5 }}>
            <Check size={16} color="#237a57" />
            {t}
          </span>
        ))}
      </Panel>
      {buying ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Demo payment"
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 100,
            background: "rgb(10 10 10 / .5)",
            display: "grid",
            placeItems: "center",
            padding: 16,
          }}
        >
          <div className="ui-panel" style={{ width: "min(100%, 420px)", display: "grid", gap: 14 }}>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <strong>
                Register {base}
                {buying.tld}
              </strong>
              <button
                type="button"
                className="bf-ibtn"
                aria-label="Close"
                onClick={() => setBuying(null)}
              >
                <X size={16} />
              </button>
            </div>
            <span className="ui-badge warn" style={{ justifySelf: "start" }}>
              Demo payment · no real card is charged
            </span>
            <Field label="Card number">
              <input
                className="ui-input"
                defaultValue="4242 4242 4242 4242"
                readOnly
                aria-label="Demo card number"
              />
            </Field>
            <div className="ui-grid-auto" style={{ gridTemplateColumns: "1fr 1fr" }}>
              <Field label="Expiry">
                <input className="ui-input" defaultValue="12 / 30" readOnly />
              </Field>
              <Field label="CVC">
                <input className="ui-input" defaultValue="123" readOnly />
              </Field>
            </div>
            <button
              type="button"
              className="button button-primary button-lg"
              disabled={paying}
              onClick={pay}
            >
              {paying ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  Processing…
                </>
              ) : (
                <>
                  <CreditCard size={16} />
                  Pay ${buying.price}
                </>
              )}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function RecordTable({ copy, domain }: { copy: (t: string) => void; domain?: string }) {
  const dns = useDnsSetup();
  return (
    <div style={{ overflowX: "auto" }}>
      {dns.configured ? null : (
        <p className="ui-badge warn" role="status" style={{ borderRadius: 12, marginBottom: 8 }}>
          <TriangleAlert size={14} />
          The server address isn’t available yet. Leave your DNS as it is for now.
        </p>
      )}
      <table className="dns-table">
        <thead>
          <tr>
            <th scope="col">Type</th>
            <th scope="col">Host</th>
            <th scope="col">Value</th>
            {dns.configured ? (
              <th scope="col">
                <span className="sr-only">Copy</span>
              </th>
            ) : null}
          </tr>
        </thead>
        <tbody>
          {dns.records.map((r) => (
            <tr key={r.host}>
              <td>
                <strong>{r.type}</strong>
              </td>
              <td className="ui-code">
                {r.host}
                {domain ? ` (${domain})` : ""}
              </td>
              {dns.configured ? (
                <>
                  <td className="ui-code">{r.value}</td>
                  <td>
                    <button
                      type="button"
                      className="ui-copy"
                      aria-label={`Copy the ${r.host} record value`}
                      onClick={() => copy(r.value)}
                    >
                      <Copy size={11} style={{ display: "inline" }} /> Copy
                    </button>
                  </td>
                </>
              ) : (
                <td className="muted">Not available yet</td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
export { RecordTable };

/* ---------- 9. Extras ---------- */
const pageNames = ["About", "Contact", "Shipping", "Returns", "Privacy", "Terms", "FAQ"];
export function ExtrasStep({
  data,
  setData,
  onDesign,
}: StepProps & { onDesign: (fn: (d: WizardData["design"]) => WizardData["design"]) => void }) {
  const s = data.settings;
  const payments = usePaymentMethods();
  const patch = (p: Partial<WizardData["settings"]>) =>
    setData((d) => ({ ...d, settings: { ...d.settings, ...p } }));
  const toggle = (list: string[], item: string) =>
    list.includes(item) ? list.filter((x) => x !== item) : [...list, item];
  return (
    <div style={{ display: "grid", gap: 20 }}>
      <ContentPanel
        design={data.design}
        onChange={(next) => onDesign(() => next)}
        language={data.identity.language}
      />
      <Field label="Footer text">
        <input
          className="ui-input"
          value={s.footerText}
          onChange={(e) => patch({ footerText: e.target.value })}
        />
      </Field>
      <div className="ui-grid-auto" style={{ gridTemplateColumns: "1fr 1fr" }}>
        <Field label="Contact email">
          <input
            className="ui-input"
            type="email"
            value={data.identity.email}
            onChange={(e) =>
              setData((d) => ({ ...d, identity: { ...d.identity, email: e.target.value } }))
            }
          />
        </Field>
        <Field label="Phone">
          <input
            className="ui-input"
            value={data.identity.phone}
            onChange={(e) =>
              setData((d) => ({ ...d, identity: { ...d.identity, phone: e.target.value } }))
            }
          />
        </Field>
      </div>
      <div className="ui-grid-auto" style={{ gridTemplateColumns: "1fr 1fr" }}>
        {(["instagram", "facebook", "tiktok", "whatsapp"] as const).map((k) => (
          <Field key={k} label={k[0]!.toUpperCase() + k.slice(1)}>
            <input
              className="ui-input"
              value={s.socials[k] ?? ""}
              onChange={(e) => {
                patch({ socials: { ...s.socials, [k]: e.target.value } });
                setData((d) => ({
                  ...d,
                  identity: {
                    ...d.identity,
                    socials: { ...d.identity.socials, [k]: e.target.value },
                  },
                }));
              }}
            />
          </Field>
        ))}
      </div>
      <Panel title="Static pages">
        <div className="ui-chips">
          {pageNames.map((p) => (
            <button
              key={p}
              type="button"
              className="ui-chip"
              aria-pressed={s.pages.includes(p)}
              onClick={() => patch({ pages: toggle(s.pages, p) })}
            >
              {p}
            </button>
          ))}
        </div>
      </Panel>
      <Panel title="Payment methods">
        <div className="ui-chips">
          {payments.map((p) => (
            <button
              key={p.id}
              type="button"
              className="ui-chip"
              aria-pressed={s.paymentMethods.includes(p.id)}
              onClick={() => patch({ paymentMethods: togglePayment(s.paymentMethods, p.id) })}
            >
              {p.label}
            </button>
          ))}
        </div>
        {payments.some((p) => p.online) ? null : (
          <p className="muted" style={{ fontSize: 12.5 }}>
            {CASH_ONLY_NOTE}
          </p>
        )}
        <Choice
          label="Checkout"
          value={s.checkoutStyle}
          onChange={(v) => patch({ checkoutStyle: v })}
          options={[
            { value: "one-page", label: "One page" },
            { value: "three-step", label: "3 steps" },
          ]}
        />
      </Panel>
      <Panel title="Shipping">
        <Range
          label="Flat rate"
          value={s.shippingFlatRate}
          min={0}
          max={40}
          onChange={(v) => patch({ shippingFlatRate: v })}
        />
        <Range
          label="Free shipping over"
          value={s.freeShippingOver}
          min={0}
          max={400}
          step={10}
          onChange={(v) => patch({ freeShippingOver: v })}
        />
        <Switch
          label="Offer store pickup"
          checked={s.pickupEnabled}
          onChange={(v) => patch({ pickupEnabled: v })}
        />
      </Panel>
      <Panel title="Demo catalog">
        <Range
          label="How many demo products to start with?"
          value={data.productCount}
          min={0}
          max={24}
          step={8}
          onChange={(v) => setData((d) => ({ ...d, productCount: v as 0 | 8 | 16 | 24 }))}
        />
        <p className="muted" style={{ fontSize: 12.5 }}>
          {data.productCount === 0
            ? "You will start with an empty catalog."
            : `${data.productCount} products across 6–8 categories, written for your business type.`}
        </p>
      </Panel>
    </div>
  );
}

/* ---------- 10. Admin ---------- */
export function AdminStep({
  data,
  setData,
  errors,
  mode,
  setMode,
}: StepProps & { mode: "generate" | "own"; setMode: (m: "generate" | "own") => void }) {
  const a = data.admin;
  const [show, setShow] = useState(false);
  const patch = (p: Partial<WizardData["admin"]>) =>
    setData((d) => ({ ...d, admin: { ...d.admin, ...p } }));
  const strength = passwordStrength(a.password);
  return (
    <div style={{ display: "grid", gap: 18 }}>
      <Field label="Admin email" htmlFor="a-email" error={errors["adminEmail"]}>
        <input
          id="a-email"
          className="ui-input"
          type="email"
          value={a.email}
          onChange={(e) => patch({ email: e.target.value })}
          aria-invalid={Boolean(errors["adminEmail"])}
        />
      </Field>
      <Field label="Full name" htmlFor="a-name" error={errors["adminName"]}>
        <input
          id="a-name"
          className="ui-input"
          value={a.fullName}
          onChange={(e) => patch({ fullName: e.target.value })}
        />
      </Field>
      <Choice
        label="Password"
        value={mode}
        onChange={(m) => {
          setMode(m);
          if (m === "generate") patch({ password: generatePassword() });
        }}
        options={[
          { value: "generate", label: "Generate a strong password for me" },
          { value: "own", label: "I’ll set it myself" },
        ]}
      />
      <Field
        label={mode === "generate" ? "Generated password" : "Your password"}
        htmlFor="a-pw"
        error={errors["password"]}
      >
        <div style={{ display: "flex", gap: 8 }}>
          <input
            id="a-pw"
            className="ui-input ui-code"
            type={show ? "text" : "password"}
            value={a.password}
            readOnly={mode === "generate"}
            onChange={(e) => patch({ password: e.target.value })}
            aria-invalid={Boolean(errors["password"])}
          />
          <button
            type="button"
            className="button button-outline button-md"
            aria-label={show ? "Hide password" : "Show password"}
            onClick={() => setShow(!show)}
          >
            {show ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
          {mode === "generate" ? (
            <button
              type="button"
              className="button button-outline button-md"
              aria-label="Generate another password"
              onClick={() => patch({ password: generatePassword() })}
            >
              <RefreshCcw size={16} />
            </button>
          ) : null}
        </div>
      </Field>
      {mode === "own" ? (
        <div
          aria-label="Password strength"
          style={{ display: "flex", gap: 6, alignItems: "center" }}
        >
          {[1, 2, 3, 4].map((n) => (
            <i
              key={n}
              style={{
                flex: 1,
                height: 6,
                borderRadius: 99,
                background:
                  n <= strength
                    ? ["#c0392b", "#e08a1e", "#7fb03a", "#237a57"][strength - 1]
                    : "var(--border)",
              }}
            />
          ))}
          <span className="muted" style={{ fontSize: 12, minWidth: 60 }}>
            {["Too weak", "Weak", "Okay", "Good", "Strong"][strength]}
          </span>
        </div>
      ) : null}
      <span className="ui-badge" style={{ justifySelf: "start" }}>
        <ShieldCheck size={14} />
        You’ll get a link to change this password after first login.
      </span>
    </div>
  );
}
