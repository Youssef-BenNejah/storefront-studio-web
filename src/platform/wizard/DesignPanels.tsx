import { apiEnabled, describeError } from "@/api/client";
import { platformApi } from "@/api/platformExtras";
import { toast } from "sonner";
import { useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, GripVertical, Sparkles, Wand2 } from "lucide-react";
import type { DesignConfig, Language, SectionId } from "@/types/store";
import { useFontPairs, usePalettes } from "@/api/reference";
import { applyStylePreset } from "@/lib/data/defaults";
import { contrastRatio, fixContrast, passesAA, readableContrast } from "@/lib/design/contrast";
import { derivePalette, dominantColor, paletteFromColor } from "@/lib/design/derive";
import { Choice, Field, Panel, Range, Switch } from "../ui";
import { sfScope } from "@/storefront/scope";
import "@/storefront/storefront.css";

export interface PanelProps {
  design: DesignConfig;
  onChange: (next: DesignConfig) => void;
  language: Language;
}
const set = <K extends keyof DesignConfig>(
  d: DesignConfig,
  key: K,
  value: DesignConfig[K],
): DesignConfig => ({ ...d, [key]: value });

export function SurpriseButton({
  onClick,
  seed,
  onSeed,
}: {
  onClick: () => void;
  seed: number;
  onSeed: (n: number) => void;
}) {
  return (
    <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
      <button type="button" className="button button-secondary button-sm" onClick={onClick}>
        <Sparkles size={15} />
        Surprise me
      </button>
      <label
        style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12 }}
        className="muted"
      >
        seed
        <input
          className="ui-input"
          style={{ width: 96, minHeight: 34, padding: "4px 10px" }}
          inputMode="numeric"
          aria-label="Random seed"
          value={seed}
          onChange={(e) => onSeed(Number(e.target.value.replace(/\D/g, "")) || 0)}
        />
      </label>
    </div>
  );
}

/* ---------- Palette ---------- */
function ContrastBadge({ label, a, b }: { label: string; a: string; b: string }) {
  const ratio = contrastRatio(a, b);
  const ok = passesAA(a, b);
  return (
    <span className={`ui-badge ${ok ? "ok" : "bad"}`}>
      {ok ? "AA ✓" : "AA ✕"} {label} {ratio.toFixed(1)}:1
    </span>
  );
}

export function PalettePanel({ design, onChange, logo }: PanelProps & { logo?: string | null }) {
  const palettes = usePalettes();
  const p = design.palette;
  const moods = ["Warm", "Cool", "Neutral", "Bold", "Dark"] as const;
  const [custom, setCustom] = useState({
    primary: p.primary,
    secondary: p.secondary,
    accent: p.accent,
    background: p.background,
    text: p.text,
  });
  const [busy, setBusy] = useState(false);
  const failing = !passesAA(p.text, p.background) || !passesAA(p.primaryContrast, p.primary);
  const apply = (next: typeof custom) => {
    setCustom(next);
    onChange({
      ...design,
      palette: derivePalette(next.primary, next.secondary, next.accent, next.background, next.text),
    });
  };
  return (
    <div style={{ display: "grid", gap: 20 }}>
      {moods.map((mood) => (
        <div key={mood} style={{ display: "grid", gap: 10 }}>
          <span className="ui-sub">{mood}</span>
          <div className="ui-grid-auto">
            {palettes
              .filter((x) => x.mood === mood)
              .map((x) => (
                <button
                  key={x.id}
                  type="button"
                  className="ui-card-pick"
                  aria-pressed={
                    x.tokens.primary === p.primary && x.tokens.background === p.background
                  }
                  onClick={() => {
                    onChange({ ...design, palette: { ...x.tokens } });
                    setCustom({
                      primary: x.tokens.primary,
                      secondary: x.tokens.secondary,
                      accent: x.tokens.accent,
                      background: x.tokens.background,
                      text: x.tokens.text,
                    });
                  }}
                >
                  <div className="swatch-row">
                    {[
                      x.tokens.background,
                      x.tokens.surfaceAlt,
                      x.tokens.primary,
                      x.tokens.accent,
                      x.tokens.text,
                    ].map((c) => (
                      <i key={c} style={{ background: c }} />
                    ))}
                  </div>
                  <strong style={{ fontSize: 13 }}>{x.name}</strong>
                </button>
              ))}
          </div>
        </div>
      ))}
      <Panel title="Custom palette builder">
        <div
          className="ui-grid-auto"
          style={{ gridTemplateColumns: "repeat(auto-fill, minmax(130px, 1fr))" }}
        >
          {(["primary", "secondary", "accent", "background", "text"] as const).map((k) => (
            <Field key={k} label={k[0]!.toUpperCase() + k.slice(1)}>
              <input
                type="color"
                className="ui-input"
                style={{ padding: 4, height: 44 }}
                aria-label={`${k} colour`}
                value={custom[k]}
                onChange={(e) => apply({ ...custom, [k]: e.target.value })}
              />
            </Field>
          ))}
        </div>
        <div className="ui-chips">
          <ContrastBadge label="text / background" a={p.text} b={p.background} />
          <ContrastBadge label="button text / primary" a={p.primaryContrast} b={p.primary} />
          <ContrastBadge label="muted / background" a={p.textMuted} b={p.background} />
        </div>
        {failing ? (
          <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
            <span className="ui-badge warn">Some pairs fail WCAG AA</span>
            <button
              type="button"
              className="button button-outline button-sm"
              onClick={() =>
                onChange({
                  ...design,
                  palette: {
                    ...p,
                    text: fixContrast(p.text, p.background),
                    primaryContrast: readableContrast(p.primary),
                  },
                })
              }
            >
              <Wand2 size={14} />
              Fix automatically
            </button>
          </div>
        ) : (
          <span className="ui-badge ok">All key pairs pass WCAG AA</span>
        )}
        <button
          type="button"
          className="button button-outline button-sm"
          style={{ justifySelf: "start" }}
          disabled={!logo || busy}
          onClick={async () => {
            if (!logo) return;
            setBusy(true);
            const c = await dominantColor(logo);
            setBusy(false);
            if (c) {
              const next = paletteFromColor(c, p.background !== "" && p.background < "#555555");
              onChange({ ...design, palette: next });
              setCustom({
                primary: next.primary,
                secondary: next.secondary,
                accent: next.accent,
                background: next.background,
                text: next.text,
              });
            }
          }}
        >
          <Sparkles size={14} />
          {busy ? "Reading your logo…" : "Suggest a palette from my logo"}
        </button>
        {apiEnabled() ? (
          <ServerDerive
            dark={p.background !== "" && p.background < "#555555"}
            onDerived={(next) => {
              onChange({ ...design, palette: next });
              setCustom({
                primary: next.primary,
                secondary: next.secondary,
                accent: next.accent,
                background: next.background,
                text: next.text,
              });
            }}
          />
        ) : null}
      </Panel>
      <Choice
        label="Storefront theme"
        value={design.darkMode}
        onChange={(v) => onChange(set(design, "darkMode", v))}
        options={[
          { value: "light", label: "Light" },
          { value: "dark", label: "Dark" },
          { value: "both", label: "Both (customer can switch)" },
        ]}
      />
    </div>
  );
}

/** E-04: the server builds a full palette from one brand colour (same algorithm as the local one). */
function ServerDerive({
  dark,
  onDerived,
}: {
  dark: boolean;
  onDerived: (palette: DesignConfig["palette"]) => void;
}) {
  const [color, setColor] = useState("#6d5bd0");
  const [busy, setBusy] = useState(false);
  return (
    <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
      <input
        type="color"
        aria-label="Brand colour"
        value={color}
        onChange={(e) => setColor(e.target.value)}
      />
      <button
        type="button"
        className="button button-outline button-sm"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          try {
            const res = await platformApi.derivePalette({ color, dark });
            onDerived(res.palette);
            toast.success("Palette built from your colour");
          } catch (err) {
            toast.error(describeError(err));
          } finally {
            setBusy(false);
          }
        }}
      >
        <Sparkles size={14} />
        {busy ? "Working…" : "Build a palette from this colour"}
      </button>
    </div>
  );
}

/* ---------- Typography ---------- */
export function TypographyPanel({
  design,
  onChange,
  language,
  name,
  slogan,
}: PanelProps & { name: string; slogan: string }) {
  const t = design.typography;
  const arabic = language === "ar";
  const fontPairs = useFontPairs();
  const list = fontPairs.filter((f) => (arabic ? f.arabic : !f.arabic));
  const upd = (patch: Partial<DesignConfig["typography"]>) =>
    onChange({ ...design, typography: { ...t, ...patch } });
  return (
    <div style={{ display: "grid", gap: 20 }}>
      {arabic ? (
        <span className="ui-badge warn">
          Arabic storefronts use Arabic-capable fonts and RTL layout.
        </span>
      ) : null}
      <div
        className="ui-grid-auto"
        style={{ gridTemplateColumns: "repeat(auto-fill, minmax(230px, 1fr))" }}
      >
        {list.map((f) => (
          <button
            key={f.id}
            type="button"
            className="ui-card-pick"
            aria-pressed={f.heading === t.headingFont && f.body === t.bodyFont}
            onClick={() => upd({ headingFont: f.heading, bodyFont: f.body })}
          >
            <div className="specimen">
              <span
                style={{
                  fontFamily: `"${f.heading} Variable","${f.heading}",serif`,
                  fontSize: 26,
                  lineHeight: 1.1,
                  fontWeight: 600,
                }}
              >
                {name || "Your store"}
              </span>
              <span
                style={{
                  fontFamily: `"${f.body} Variable","${f.body}",sans-serif`,
                  fontSize: 13,
                  color: "#666",
                }}
              >
                {slogan || "Considered goods, delivered with care."}
              </span>
            </div>
            <span className="muted" style={{ fontSize: 11.5 }}>
              {f.heading} + {f.body}
            </span>
          </button>
        ))}
      </div>
      <Panel title="Fine tuning">
        <Choice
          label="Heading weight"
          value={t.headingWeight}
          onChange={(v) => upd({ headingWeight: v })}
          options={[400, 500, 600, 700, 800, 900].map((w) => ({
            value: w as 400,
            label: String(w),
          }))}
        />
        <Range
          label="Heading letter-spacing"
          value={t.headingTracking}
          min={-0.06}
          max={0.2}
          step={0.01}
          suffix="em"
          onChange={(v) => upd({ headingTracking: Math.round(v * 100) / 100 })}
        />
        <Choice
          label="Heading case"
          value={t.headingCase}
          onChange={(v) => upd({ headingCase: v })}
          options={[
            { value: "normal", label: "Normal" },
            { value: "uppercase", label: "Uppercase" },
            { value: "smallcaps", label: "Small caps" },
          ]}
        />
        <Choice
          label="Body size"
          value={t.baseSize}
          onChange={(v) => upd({ baseSize: v })}
          options={[14, 15, 16, 17].map((n) => ({ value: n as 16, label: `${n}px` }))}
        />
        <Range
          label="Line height"
          value={t.lineHeight}
          min={1.3}
          max={1.9}
          step={0.05}
          onChange={(v) => upd({ lineHeight: Math.round(v * 100) / 100 })}
        />
        <Choice
          label="Scale"
          value={t.scale}
          onChange={(v) => upd({ scale: v })}
          options={[
            { value: "compact", label: "Compact" },
            { value: "balanced", label: "Balanced" },
            { value: "airy", label: "Airy" },
          ]}
        />
      </Panel>
    </div>
  );
}

/* ---------- Style ---------- */
const presetInfo: { id: DesignConfig["stylePreset"]; name: string; note: string }[] = [
  { id: "minimal", name: "Minimal Clean", note: "Quiet, airy, precise" },
  { id: "luxury", name: "Luxury Editorial", note: "Serif, spacious, refined" },
  { id: "streetwear", name: "Bold Streetwear", note: "Loud, thick, offset" },
  { id: "organic", name: "Soft Organic", note: "Rounded, warm, natural" },
  { id: "playful", name: "Playful Pop", note: "Bubbly, colourful, moving" },
  { id: "brutalist", name: "Brutalist Raw", note: "Hard edges, heavy lines" },
  { id: "futuristic", name: "Tech Futuristic", note: "Glow, cut corners" },
  { id: "vintage", name: "Vintage Craft", note: "Paper, serif, nostalgic" },
];
export function StylePanel({ design, onChange }: PanelProps) {
  const s = design.shape;
  const l = design.layout;
  const sf = design.surface;
  const radii = [0, 2, 4, 8, 12, 16, 24, 999];
  return (
    <div style={{ display: "grid", gap: 20 }}>
      <div className="ui-grid-auto">
        {presetInfo.map((p) => (
          <button
            key={p.id}
            type="button"
            className="ui-card-pick"
            aria-pressed={design.stylePreset === p.id}
            onClick={() => onChange(applyStylePreset(design, p.id))}
          >
            <strong style={{ fontSize: 14 }}>{p.name}</strong>
            <span className="muted" style={{ fontSize: 12 }}>
              {p.note}
            </span>
          </button>
        ))}
      </div>
      <Panel title="Fine tuning">
        <Range
          label="Corner radius"
          value={Math.min(s.radius, 32)}
          min={0}
          max={32}
          onChange={(v) => onChange({ ...design, shape: { ...s, radius: v } })}
          suffix="px"
        />
        <div className="ui-chips">
          {radii.map((r) => (
            <button
              key={r}
              type="button"
              className="ui-chip"
              aria-pressed={s.radius === r}
              onClick={() => onChange({ ...design, shape: { ...s, radius: r } })}
            >
              {r === 999 ? "Pill" : r}
            </button>
          ))}
        </div>
        <Choice
          label="Border style"
          value={s.border}
          onChange={(v) => onChange({ ...design, shape: { ...s, border: v } })}
          options={(["none", "hairline", "regular", "thick", "double"] as const).map((v) => ({
            value: v,
            label: v,
          }))}
        />
        <Choice
          label="Shadow style"
          value={s.shadow}
          onChange={(v) => onChange({ ...design, shape: { ...s, shadow: v } })}
          options={(["none", "soft", "offset", "long", "glow", "neumorphic"] as const).map((v) => ({
            value: v,
            label: v === "offset" ? "crisp offset" : v,
          }))}
        />
        <Choice
          label="Spacing density"
          value={l.density}
          onChange={(v) => onChange({ ...design, layout: { ...l, density: v } })}
          options={(["compact", "comfortable", "spacious", "airy"] as const).map((v) => ({
            value: v,
            label: v === "airy" ? "ultra-airy" : v,
          }))}
        />
        <Choice
          label="Container width"
          value={l.container}
          onChange={(v) => onChange({ ...design, layout: { ...l, container: v } })}
          options={[
            { value: "narrow", label: "Narrow 1100" },
            { value: "standard", label: "Standard 1280" },
            { value: "wide", label: "Wide 1440" },
            { value: "full", label: "Full-bleed" },
          ]}
        />
        <Choice
          label="Texture / surface"
          value={sf.texture}
          onChange={(v) => onChange({ ...design, surface: { ...sf, texture: v } })}
          options={[
            { value: "flat", label: "Flat" },
            { value: "grain", label: "Subtle grain" },
            { value: "paper", label: "Paper" },
            { value: "mesh", label: "Gradient mesh" },
            { value: "dots", label: "Dotted grid" },
          ]}
        />
        <Choice
          label="Image shape"
          value={sf.imageShape}
          onChange={(v) => onChange({ ...design, surface: { ...sf, imageShape: v } })}
          options={(["square", "4:5", "3:4", "16:9", "circle", "arch", "blob"] as const).map(
            (v) => ({ value: v, label: v }),
          )}
        />
        <Choice
          label="Image hover"
          value={sf.imageHover}
          onChange={(v) => onChange({ ...design, surface: { ...sf, imageHover: v } })}
          options={[
            { value: "none", label: "None" },
            { value: "zoom", label: "Zoom" },
            { value: "swap", label: "Swap to 2nd image" },
            { value: "tilt", label: "Tilt" },
            { value: "border", label: "Reveal border" },
          ]}
        />
        <Choice
          label="Section divider"
          value={l.dividers}
          onChange={(v) => onChange({ ...design, layout: { ...l, dividers: v } })}
          options={(["none", "line", "wave", "slant", "zigzag", "curve"] as const).map((v) => ({
            value: v,
            label: v,
          }))}
        />
        <Choice
          label="Iconography"
          value={sf.icons}
          onChange={(v) => onChange({ ...design, surface: { ...sf, icons: v } })}
          options={(["line", "solid", "duotone"] as const).map((v) => ({ value: v, label: v }))}
        />
        <Choice
          label="Animation level"
          value={design.motion}
          onChange={(v) => onChange(set(design, "motion", v))}
          options={[
            { value: "none", label: "None" },
            { value: "subtle", label: "Subtle" },
            { value: "expressive", label: "Expressive" },
          ]}
        />
      </Panel>
    </div>
  );
}

/* ---------- Components ---------- */
export function ComponentsPanel({ design, onChange }: PanelProps) {
  const c = design.components;
  const b = c.button;
  const card = c.productCard;
  const scope = sfScope(design);
  const upd = (patch: Partial<DesignConfig["components"]>) =>
    onChange({ ...design, components: { ...c, ...patch } });
  const lab: ReactNode = (
    <div
      className="sf lab-box"
      {...scope.attrs}
      style={{
        ...scope.style,
        height: "auto",
        overflow: "visible",
        background: "var(--store-bg)",
        display: "grid",
        gap: 16,
      }}
      aria-label="Component lab"
    >
      <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
        <button type="button" className="sf-btn">
          Add to cart
        </button>
        <button type="button" className="sf-btn sf-btn-alt">
          Secondary
        </button>
        <span className="sf-badge">{card.badge ? "Sale" : "Badge"}</span>
      </div>
      <input className="sf-input" placeholder="Email address" aria-label="Sample input" readOnly />
    </div>
  );
  return (
    <div style={{ display: "grid", gap: 20 }}>
      <Panel title="Component lab">{lab}</Panel>
      <Panel title="Buttons">
        <Choice
          label="Shape"
          value={b.shape}
          onChange={(v) => upd({ button: { ...b, shape: v } })}
          options={(["rect", "rounded", "pill", "cut"] as const).map((v) => ({
            value: v,
            label: v === "cut" ? "cut-corner" : v,
          }))}
        />
        <Choice
          label="Fill"
          value={b.fill}
          onChange={(v) => upd({ button: { ...b, fill: v } })}
          options={[
            { value: "solid", label: "Solid" },
            { value: "outline", label: "Outline" },
            { value: "ghost", label: "Ghost" },
            { value: "gradient", label: "Gradient" },
            { value: "underline", label: "Underline" },
            { value: "offset3d", label: "3D offset" },
          ]}
        />
        <Choice
          label="Size"
          value={b.size}
          onChange={(v) => upd({ button: { ...b, size: v } })}
          options={(["S", "M", "L"] as const).map((v) => ({ value: v, label: v }))}
        />
        <Choice
          label="Hover effect"
          value={b.hover}
          onChange={(v) => upd({ button: { ...b, hover: v } })}
          options={(["lift", "slide", "glow", "invert", "none"] as const).map((v) => ({
            value: v,
            label: v === "slide" ? "fill-slide" : v,
          }))}
        />
        <Choice
          label="Text case"
          value={b.case}
          onChange={(v) => upd({ button: { ...b, case: v } })}
          options={[
            { value: "normal", label: "Normal" },
            { value: "upper", label: "Uppercase" },
          ]}
        />
      </Panel>
      <Panel title="Product cards">
        <div
          className="ui-grid-auto"
          style={{ gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))" }}
        >
          {(
            [
              ["Clean", 1],
              ["Overlay", 2],
              ["Bordered", 3],
              ["Editorial", 4],
              ["Compact row", 5],
              ["Hover-reveal", 6],
              ["Polaroid", 7],
              ["Badge-heavy", 8],
            ] as const
          ).map(([n, v]) => (
            <button
              key={v}
              type="button"
              className="ui-card-pick"
              aria-pressed={card.variant === v}
              onClick={() => upd({ productCard: { ...card, variant: v } })}
            >
              <strong style={{ fontSize: 13 }}>
                {v}. {n}
              </strong>
            </button>
          ))}
        </div>
        <div style={{ display: "grid", gap: 10 }}>
          <Switch
            label="Show rating"
            checked={card.showRating}
            onChange={(v) => upd({ productCard: { ...card, showRating: v } })}
          />
          <Switch
            label="Quick add"
            checked={card.quickAdd}
            onChange={(v) => upd({ productCard: { ...card, quickAdd: v } })}
          />
          <Switch
            label="Wishlist heart"
            checked={card.wishlist}
            onChange={(v) => upd({ productCard: { ...card, wishlist: v } })}
          />
          <Switch
            label="Sale / New badge"
            checked={card.badge}
            onChange={(v) => upd({ productCard: { ...card, badge: v } })}
          />
          <Switch
            label="Colour swatches"
            checked={card.swatches}
            onChange={(v) => upd({ productCard: { ...card, swatches: v } })}
          />
        </div>
        <Choice
          label="Price position"
          value={card.pricePosition}
          onChange={(v) => upd({ productCard: { ...card, pricePosition: v } })}
          options={(["below", "overlay", "beside"] as const).map((v) => ({ value: v, label: v }))}
        />
        <Choice
          label="Product grid"
          value={design.layout.grid}
          onChange={(v) => onChange({ ...design, layout: { ...design.layout, grid: v } })}
          options={[
            { value: "uniform", label: "Uniform" },
            { value: "masonry", label: "Masonry" },
            { value: "featured", label: "Featured first" },
            { value: "carousel", label: "Carousel" },
          ]}
        />
      </Panel>
      <Panel title="Forms, badges, cart and navigation">
        <Choice
          label="Inputs"
          value={c.input}
          onChange={(v) => upd({ input: v })}
          options={(["underline", "outlined", "filled", "floating"] as const).map((v) => ({
            value: v,
            label: v,
          }))}
        />
        <Choice
          label="Badges"
          value={c.badge}
          onChange={(v) => upd({ badge: v })}
          options={(["rounded", "square", "ribbon", "outlined"] as const).map((v) => ({
            value: v,
            label: v,
          }))}
        />
        <Choice
          label="Cart"
          value={c.cart}
          onChange={(v) => upd({ cart: v })}
          options={[
            { value: "drawer", label: "Slide-over drawer" },
            { value: "modal", label: "Modal" },
            { value: "page", label: "Dedicated page" },
          ]}
        />
        <Choice
          label="Header"
          value={c.nav}
          onChange={(v) => upd({ nav: v })}
          options={[
            { value: "header-1", label: "1 Classic" },
            { value: "header-2", label: "2 Centered" },
            { value: "header-3", label: "3 Burger" },
            { value: "header-4", label: "4 Split" },
            { value: "header-5", label: "5 Side rail" },
          ]}
        />
      </Panel>
    </div>
  );
}

/* ---------- Sections ---------- */
export const sectionMeta: Record<SectionId, { label: string; variants: number; locked?: boolean }> =
  {
    announcement: { label: "Announcement bar", variants: 3, locked: true },
    header: { label: "Header", variants: 1, locked: true },
    hero: { label: "Hero", variants: 6 },
    categories: { label: "Featured categories", variants: 4 },
    products: { label: "Featured products", variants: 4 },
    promo: { label: "Promo banner", variants: 3 },
    story: { label: "Brand story", variants: 3 },
    testimonials: { label: "Testimonials", variants: 3 },
    features: { label: "Features / USPs", variants: 3 },
    instagram: { label: "Instagram gallery", variants: 1 },
    newsletter: { label: "Newsletter", variants: 1 },
    faq: { label: "FAQ", variants: 1 },
    footer: { label: "Footer", variants: 4, locked: true },
  };

export function SectionsPanel({
  design,
  onChange,
  onFocus,
}: PanelProps & { onFocus?: (id: SectionId) => void }) {
  const [drag, setDrag] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const list = design.sections;
  const move = (from: number, to: number) => {
    if (to < 0 || to >= list.length || from === to) return;
    const a = [...list];
    const [m] = a.splice(from, 1);
    a.splice(to, 0, m!);
    const first = a.findIndex((s) => !sectionMeta[s.id].locked);
    void first;
    onChange({ ...design, sections: a });
  };
  const patch = (i: number, p: Partial<DesignConfig["sections"][number]>) =>
    onChange({ ...design, sections: list.map((s, n) => (n === i ? { ...s, ...p } : s)) });
  return (
    <div style={{ display: "grid", gap: 10 }}>
      <p className="muted" style={{ fontSize: 13 }}>
        Drag to reorder, switch sections on or off and pick a layout for each. The preview scrolls
        to the section you touch.
      </p>
      {list.map((s, i) => {
        const meta = sectionMeta[s.id];
        return (
          <div
            key={s.id}
            className="sec-row"
            data-drag={over === i ? "over" : undefined}
            data-off={!s.enabled}
            draggable={!meta.locked}
            onDragStart={() => setDrag(i)}
            onDragOver={(e) => {
              e.preventDefault();
              setOver(i);
            }}
            onDragEnd={() => {
              setDrag(null);
              setOver(null);
            }}
            onDrop={() => {
              if (drag !== null) move(drag, i);
              setDrag(null);
              setOver(null);
            }}
            onClick={() => onFocus?.(s.id)}
          >
            <GripVertical
              size={16}
              aria-hidden="true"
              style={{ opacity: meta.locked ? 0.2 : 0.6, cursor: meta.locked ? "default" : "grab" }}
            />
            <div style={{ display: "grid" }}>
              <strong style={{ fontSize: 13 }}>{meta.label}</strong>
              {meta.variants > 1 && s.id !== "header" ? (
                <select
                  className="ui-input"
                  style={{
                    minHeight: 32,
                    padding: "2px 8px",
                    fontSize: 12,
                    width: "fit-content",
                    marginTop: 4,
                  }}
                  aria-label={`${meta.label} layout`}
                  value={s.variant}
                  onChange={(e) => patch(i, { variant: Number(e.target.value) })}
                >
                  {Array.from({ length: meta.variants }, (_, n) => (
                    <option key={n} value={n + 1}>
                      Layout {n + 1}
                    </option>
                  ))}
                </select>
              ) : null}
            </div>
            <div style={{ display: "flex" }}>
              <button
                type="button"
                className="bf-ibtn"
                aria-label={`Move ${meta.label} up`}
                disabled={i === 0}
                onClick={(e) => {
                  e.stopPropagation();
                  move(i, i - 1);
                }}
              >
                <ArrowUp size={14} />
              </button>
              <button
                type="button"
                className="bf-ibtn"
                aria-label={`Move ${meta.label} down`}
                disabled={i === list.length - 1}
                onClick={(e) => {
                  e.stopPropagation();
                  move(i, i + 1);
                }}
              >
                <ArrowDown size={14} />
              </button>
            </div>
            <button
              type="button"
              role="switch"
              className="ui-switch"
              aria-label={`${meta.label} enabled`}
              aria-checked={s.enabled}
              onClick={(e) => {
                e.stopPropagation();
                patch(i, { enabled: !s.enabled });
              }}
            />
          </div>
        );
      })}
    </div>
  );
}

/* ---------- Content ---------- */
export function ContentPanel({ design, onChange }: PanelProps) {
  const c = design.content;
  const upd = (p: Partial<DesignConfig["content"]>) =>
    onChange({ ...design, content: { ...c, ...p } });
  return (
    <div style={{ display: "grid", gap: 16 }}>
      <Field label="Hero headline">
        <input
          className="ui-input"
          value={c.heroTitle}
          onChange={(e) => upd({ heroTitle: e.target.value })}
        />
      </Field>
      <Field label="Hero subtext">
        <textarea
          className="ui-input"
          rows={3}
          value={c.heroSubtitle}
          onChange={(e) => upd({ heroSubtitle: e.target.value })}
        />
      </Field>
      <Field label="Hero button label">
        <input
          className="ui-input"
          value={c.heroCta}
          onChange={(e) => upd({ heroCta: e.target.value })}
        />
      </Field>
      <Field label="Announcement bar text">
        <input
          className="ui-input"
          value={c.announcement}
          onChange={(e) => upd({ announcement: e.target.value })}
        />
      </Field>
    </div>
  );
}
