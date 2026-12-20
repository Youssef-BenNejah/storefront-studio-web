import { useQuery } from "@tanstack/react-query";
import { engagementApi, shopperMessage } from "@/api/shopper";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Facebook,
  Heart,
  Instagram,
  MessageCircle,
  Plus,
  RefreshCcw,
  ShieldCheck,
  Truck,
  Music2,
} from "lucide-react";
import type { SectionId } from "@/types/store";
import { heroUrl, useSf } from "./ctx";
import { ProductGrid } from "./cards";
import { useHome } from "@/api/storeExtras";
import { Hero } from "./heroes";
import { Announcement } from "./headers";
import { faqs, navLabels, story, testimonials, usps } from "./content";

export function SecHead({
  eyebrow,
  title,
  text,
  action,
}: {
  eyebrow?: string;
  title: string;
  text?: string;
  action?: ReactNode;
}) {
  return (
    <div className="sf-sec-head">
      <div>
        {eyebrow ? <span className="sf-eyebrow">{eyebrow}</span> : null}
        <h2 className="sf-h sf-title" style={{ marginTop: eyebrow ? 10 : 0 }}>
          {title}
        </h2>
        {text ? <p>{text}</p> : null}
      </div>
      {action}
    </div>
  );
}

function Categories({ variant }: { variant: number }) {
  const { store, t, go } = useSf();
  const cats = store.catalog.categories;
  const count = (id: string) =>
    store.catalog.products.filter((p) => p.categoryId === id && p.status === "active").length;
  const img = (i: number) => heroUrl(store, i * 3 + 1, (i % 3) as 0 | 1 | 2);
  return (
    <section className="sf-section" id="categories">
      <div className="sf-wrap">
        <SecHead eyebrow={t.shop} title={t.categories} />
        {variant === 4 ? (
          <div className="sf-pills">
            {cats.map((c) => (
              <button
                key={c.id}
                type="button"
                className="sf-pill"
                onClick={() => go(`collections/${c.slug}`)}
              >
                {c.name}
                <small>{count(c.id)}</small>
              </button>
            ))}
          </div>
        ) : variant === 3 ? (
          <div className="sf-cats mosaic">
            {cats.slice(0, 5).map((c, i) => (
              <button
                key={c.id}
                type="button"
                className="sf-cat-mosaic"
                onClick={() => go(`collections/${c.slug}`)}
              >
                <img loading="lazy" decoding="async" src={img(i)} alt="" />
                <span>{c.name}</span>
              </button>
            ))}
          </div>
        ) : variant === 2 ? (
          <div className="sf-cats tall">
            {cats.slice(0, 6).map((c, i) => (
              <button
                key={c.id}
                type="button"
                className="sf-cat-tall"
                onClick={() => go(`collections/${c.slug}`)}
              >
                <img loading="lazy" decoding="async" src={img(i)} alt="" />
                <span>{c.name}</span>
              </button>
            ))}
          </div>
        ) : (
          <div className="sf-cats circles">
            {cats.slice(0, 8).map((c, i) => (
              <button
                key={c.id}
                type="button"
                className="sf-cat-circle"
                onClick={() => go(`collections/${c.slug}`)}
              >
                <span className="ring">
                  <img loading="lazy" decoding="async" src={img(i)} alt="" />
                </span>
                {c.name}
              </button>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

function Featured({ variant }: { variant: number }) {
  const { store, t, go, products, live } = useSf();
  const home = useHome(store.id, live);
  const layout =
    variant === 2
      ? "masonry"
      : variant === 3
        ? "featured"
        : variant === 4
          ? "carousel"
          : store.design.layout.grid;
  const max = layout === "featured" ? 7 : 8;
  // T-04: the server picks the featured products; the first catalogue rows are the fallback
  const picked = (home.data?.featured ?? [])
    .map((h) => products.find((p) => p.id === h.id))
    .filter((p): p is (typeof products)[number] => Boolean(p));
  const list = (picked.length ? picked : products).slice(0, max);
  return (
    <section className="sf-section" id="products">
      <div className="sf-wrap">
        <SecHead
          eyebrow={t.new}
          title={t.featured}
          action={
            <button type="button" className="sf-link" onClick={() => go("collections/all")}>
              {t.shopAll} →
            </button>
          }
        />
        {list.length ? (
          <ProductGrid items={list} layout={layout} />
        ) : (
          <p className="sf-muted">{t.noResults}</p>
        )}
      </div>
    </section>
  );
}

function useCountdown() {
  const [left, setLeft] = useState(() => 3 * 86400 + 5 * 3600 + 27 * 60);
  useEffect(() => {
    const id = window.setInterval(() => setLeft((n) => (n > 0 ? n - 1 : 3 * 86400)), 1000);
    return () => window.clearInterval(id);
  }, []);
  return {
    d: Math.floor(left / 86400),
    h: Math.floor((left % 86400) / 3600),
    m: Math.floor((left % 3600) / 60),
    s: left % 60,
  };
}

function Promo({ variant }: { variant: number }) {
  const { store, t, go } = useSf();
  const cd = useCountdown();
  const code = store.settings.discounts.find((d) => d.active && d.type === "percentage");
  const title = code ? `${code.value}% — ${code.code}` : t.sale;
  if (variant === 2) {
    return (
      <section className="sf-section">
        <div className="sf-wrap sf-promo-split">
          <div>
            <span className="sf-eyebrow">{t.new}</span>
            <h3 className="sf-h" style={{ fontSize: "1.8em" }}>
              {store.catalog.categories[0]?.name}
            </h3>
            <button
              type="button"
              className="sf-btn"
              onClick={() => go(`collections/${store.catalog.categories[0]?.slug ?? "all"}`)}
            >
              {t.shopNow}
            </button>
          </div>
          <div>
            <img loading="lazy" decoding="async" src={heroUrl(store, 6, 1)} alt="" />
            <span className="sf-eyebrow" style={{ color: "inherit" }}>
              {t.sale}
            </span>
            <h3 className="sf-h" style={{ fontSize: "1.8em" }}>
              {title}
            </h3>
            <button
              type="button"
              className="sf-btn sf-btn-alt"
              style={{ color: "inherit", borderColor: "currentColor" }}
              onClick={() => go("collections/all")}
            >
              {t.shopNow}
            </button>
          </div>
        </div>
      </section>
    );
  }
  return (
    <section
      className="sf-section"
      style={{ paddingBlock: "calc(var(--store-section-space) * .3)" }}
    >
      <div className="sf-wrap">
        <div
          className="sf-promo-strip"
          style={{
            borderRadius: "var(--store-radius)",
            background: variant === 3 ? "var(--store-primary)" : undefined,
            color: variant === 3 ? "var(--store-primary-contrast)" : undefined,
          }}
        >
          <strong className="sf-h" style={{ fontSize: "1.5em" }}>
            {title}
          </strong>
          {variant === 3 ? (
            <div className="sf-countdown" aria-label={t.ends}>
              {[
                [cd.d, t.days],
                [cd.h, t.hours],
                [cd.m, t.mins],
                [cd.s, t.secs],
              ].map(([n, l]) => (
                <div key={String(l)}>
                  <b>{String(n).padStart(2, "0")}</b>
                  <small>{l}</small>
                </div>
              ))}
            </div>
          ) : null}
          <button
            type="button"
            className="sf-btn"
            style={{
              background: "var(--store-accent)",
              color: "var(--store-text)",
              borderColor: "var(--store-accent)",
            }}
            onClick={() => go("collections/all")}
          >
            {t.shopNow}
          </button>
        </div>
      </div>
    </section>
  );
}

function Story({ variant }: { variant: number }) {
  const { store, t, go } = useSf();
  const s = story(store);
  if (variant === 2) {
    return (
      <section className="sf-section" id="story">
        <div className="sf-wrap">
          <SecHead eyebrow={t.story} title={s.title} text={s.text} />
          <div className="sf-stats">
            {s.stats.map((x) => (
              <div key={x.l}>
                <b>{x.n}</b>
                <span className="sf-muted">{x.l}</span>
              </div>
            ))}
          </div>
        </div>
      </section>
    );
  }
  if (variant === 3) {
    return (
      <section className="sf-section" id="story">
        <div className="sf-wrap">
          <SecHead eyebrow={t.story} title={s.title} />
          <div className="sf-timeline">
            {s.timeline.map((x) => (
              <div key={x.y}>
                <b>{x.y}</b>
                <p>{x.t}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    );
  }
  return (
    <section className="sf-section" id="story">
      <div className="sf-wrap sf-story-split">
        <div className="sf-img" style={{ aspectRatio: "4 / 5" }}>
          <img src={heroUrl(store, 9, 2)} alt="" loading="lazy" />
        </div>
        <div style={{ display: "grid", gap: 18 }}>
          <span className="sf-eyebrow">{t.story}</span>
          <h2 className="sf-h sf-title">{s.title}</h2>
          <p>{s.text}</p>
          <p className="sf-muted">{s.more}</p>
          <div>
            <button type="button" className="sf-btn" onClick={() => go("pages/about")}>
              {t.story}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

function Testimonials({ variant }: { variant: number }) {
  const { store, t, live } = useSf();
  // API mode (T-56): the store's own approved reviews; with none yet the section is simply not shown
  const real = useQuery({
    queryKey: ["testimonials", store.id],
    queryFn: () => engagementApi.testimonials(store.id),
    enabled: Boolean(live),
    staleTime: 120_000,
  });
  const list = live
    ? (real.data ?? []).map((r) => ({
        name: r.name,
        text: r.body,
        city: r.productTitle ?? "",
        rating: r.rating,
      }))
    : testimonials(store.identity.language, store.identity.name);
  const [i, setI] = useState(0);
  if (live && !list.length) return null;
  const Quote = ({ q }: { q: (typeof list)[number] }) => (
    <figure className="sf-quote" style={{ margin: 0 }}>
      <span aria-label={`${q.rating} / 5`} style={{ color: "#e2a62b", letterSpacing: 2 }}>
        {"★".repeat(q.rating)}
      </span>
      <blockquote style={{ margin: 0 }}>“{q.text}”</blockquote>
      <figcaption className="who">
        <span
          style={{
            width: 40,
            height: 40,
            borderRadius: 99,
            background: "var(--store-primary)",
            color: "var(--store-primary-contrast)",
            display: "grid",
            placeItems: "center",
            fontWeight: 700,
          }}
        >
          {q.name[0]}
        </span>
        <span>
          <strong>{q.name}</strong>
          <br />
          <span className="sf-muted">
            {q.city} · {t.verified}
          </span>
        </span>
      </figcaption>
    </figure>
  );
  return (
    <section className="sf-section" id="testimonials">
      <div className="sf-wrap">
        <SecHead eyebrow={live ? undefined : "★ 4.8 / 5"} title={t.reviews} />
        {variant === 2 ? (
          <div className="sf-masonry-q">
            {list.slice(0, 6).map((q) => (
              <Quote key={q.name} q={q} />
            ))}
          </div>
        ) : variant === 3 ? (
          <div className="sf-bigquote">
            <blockquote>“{list[i % list.length]!.text}”</blockquote>
            <strong>
              {list[i % list.length]!.name}{" "}
              <span className="sf-muted">· {list[i % list.length]!.city}</span>
            </strong>
            <div style={{ display: "flex", gap: 8 }}>
              {list.slice(0, 4).map((_, n) => (
                <button
                  key={n}
                  type="button"
                  className={`sf-dot${n === i % 4 ? " on" : ""}`}
                  aria-label={`Review ${n + 1}`}
                  onClick={() => setI(n)}
                  style={{ position: "static" }}
                />
              ))}
            </div>
          </div>
        ) : (
          <div style={{ position: "relative" }}>
            <div className="sf-grid carousel" style={{ ["--cols" as string]: 3, gap: 20 }}>
              {list.map((q) => (
                <div key={q.name} style={{ flex: "0 0 min(360px, 86%)", scrollSnapAlign: "start" }}>
                  <Quote q={q} />
                </div>
              ))}
            </div>
            <span className="sf-muted" style={{ fontSize: ".8em", display: "inline-flex", gap: 4 }}>
              <ChevronLeft size={14} />
              <ChevronRight size={14} />
            </span>
          </div>
        )}
      </div>
    </section>
  );
}

const uspIcons = { truck: Truck, refresh: RefreshCcw, shield: ShieldCheck, heart: Heart } as const;
function Features({ variant }: { variant: number }) {
  const { store } = useSf();
  const list = usps(store.identity.language);
  if (variant === 3) {
    const row = list.concat(list).map((u, n) => (
      <span key={n} style={{ display: "inline-flex", gap: 10, alignItems: "center" }}>
        <strong className="sf-h" style={{ fontSize: "1.3em" }}>
          {u.title}
        </strong>{" "}
        ✦
      </span>
    ));
    return (
      <section
        className="sf-section"
        style={{ paddingBlock: "calc(var(--store-section-space) * .3)" }}
      >
        <div
          style={{
            overflow: "hidden",
            borderBlock: "var(--store-border-width) solid var(--store-border)",
            padding: "20px 0",
            whiteSpace: "nowrap",
          }}
        >
          <div className="sf-marquee">
            {row}
            {row}
          </div>
        </div>
      </section>
    );
  }
  return (
    <section
      className="sf-section"
      style={{ paddingBlock: "calc(var(--store-section-space) * .45)" }}
    >
      <div className="sf-wrap sf-usp-row">
        {list.map((u) => {
          const Icon = uspIcons[u.icon as keyof typeof uspIcons];
          return (
            <div key={u.title} className={`sf-usp${variant === 2 ? " boxed" : ""}`}>
              <span className="ic">
                <Icon size={22} />
              </span>
              <strong>{u.title}</strong>
              <span className="sf-muted">{u.text}</span>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function InstagramGallery() {
  const { store, t } = useSf();
  const handle =
    store.identity.socials.instagram ||
    `@${store.identity.name.toLowerCase().replace(/[^a-z0-9]/g, "")}`;
  return (
    <section className="sf-section">
      <div className="sf-wrap">
        <SecHead eyebrow="Instagram" title={handle} text={t.followUs} />
        <div className="sf-insta">
          {Array.from({ length: 6 }, (_, n) => (
            <div key={n} className="sf-free-img">
              <img src={heroUrl(store, n * 2 + 3, (n % 3) as 0 | 1 | 2)} alt="" loading="lazy" />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export function NewsletterForm() {
  const { t, toast, live, store } = useSf();
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email)) {
      setError(t.invalidEmail);
      return;
    }
    setError("");
    if (!live) {
      setEmail("");
      toast(t.subscribed);
      return;
    }
    // T-50: double opt-in, the address is only kept once the link in the e-mail is opened
    engagementApi
      .subscribe(store.id, email.trim())
      .then(() => {
        setEmail("");
        toast(t.subscribeCheck);
      })
      .catch((err) => setError(shopperMessage(err, t)));
  };
  return (
    <form
      onSubmit={submit}
      noValidate
      style={{ display: "grid", gap: 6, width: "min(100%, 460px)" }}
    >
      <div style={{ display: "flex", gap: 10 }}>
        <input
          className="sf-input"
          type="email"
          aria-label={t.email}
          placeholder={t.email}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <button className="sf-btn" type="submit">
          {t.subscribe}
        </button>
      </div>
      {error ? (
        <span className="sf-error" role="alert" style={{ color: "inherit" }}>
          {error}
        </span>
      ) : null}
    </form>
  );
}

function Newsletter() {
  const { t } = useSf();
  return (
    <section className="sf-section" id="newsletter">
      <div className="sf-wrap">
        <div className="sf-news">
          <h2 className="sf-h sf-title">{t.newsletter}</h2>
          <NewsletterForm />
        </div>
      </div>
    </section>
  );
}

export function FaqList({ limit }: { limit?: number }) {
  const { store } = useSf();
  const list = faqs(store.identity.language, store.identity.name).slice(0, limit);
  return (
    <div className="sf-faq">
      {list.map((f) => (
        <details key={f.q}>
          <summary>
            {f.q}
            <Plus size={18} />
          </summary>
          <p>{f.a}</p>
        </details>
      ))}
    </div>
  );
}
function Faq() {
  const { t } = useSf();
  return (
    <section className="sf-section" id="faq">
      <div className="sf-wrap" style={{ maxWidth: 820 }}>
        <SecHead eyebrow={t.askMe} title={t.faq} />
        <FaqList limit={6} />
      </div>
    </section>
  );
}

export function Footer({ variant }: { variant: number }) {
  const { store, t, go, money } = useSf();
  const labels = navLabels(store.identity.language);
  const pages = store.settings.pages.map((p) => p.toLowerCase());
  const links = (
    ["about", "contact", "shipping", "returns", "privacy", "terms", "faq"] as const
  ).filter((p) => pages.includes(p));
  const social = store.settings.socials;
  void money;
  const socials = (
    <div style={{ display: "flex", gap: 10 }}>
      {social.instagram ? (
        <span className="sf-icon-btn" role="img" aria-label="Instagram">
          <Instagram size={19} />
        </span>
      ) : null}
      {social.facebook ? (
        <span className="sf-icon-btn" role="img" aria-label="Facebook">
          <Facebook size={19} />
        </span>
      ) : null}
      {social.tiktok ? (
        <span className="sf-icon-btn" role="img" aria-label="TikTok">
          <Music2 size={19} />
        </span>
      ) : null}
      {social.whatsapp ? (
        <span className="sf-icon-btn" role="img" aria-label="WhatsApp">
          <MessageCircle size={19} />
        </span>
      ) : null}
    </div>
  );
  const pay = (
    <div className="sf-pay">
      {store.settings.paymentMethods.map((m) => (
        <span key={m}>{m}</span>
      ))}
    </div>
  );
  const bottom = (
    <div className="sf-footer-bottom sf-wrap">
      <span>
        © {new Date().getFullYear()} {store.identity.name}. {t.rights}
      </span>
      {pay}
    </div>
  );
  if (variant === 2) {
    return (
      <footer className="sf-footer" style={{ marginTop: 0 }}>
        <div
          className="sf-wrap"
          style={{
            display: "flex",
            justifyContent: "space-between",
            gap: 20,
            padding: "28px 0",
            flexWrap: "wrap",
            alignItems: "center",
          }}
        >
          <strong className="sf-h">{store.identity.name}</strong>
          <nav style={{ display: "flex", gap: 18, flexWrap: "wrap" }} aria-label="Footer">
            {links.map((p) => (
              <button
                key={p}
                type="button"
                className="sf-link"
                style={{ textDecoration: "none", fontWeight: 500 }}
                onClick={() => go(`pages/${p}`)}
              >
                {labels[p]}
              </button>
            ))}
          </nav>
          {socials}
        </div>
        {bottom}
      </footer>
    );
  }
  const cols = (
    <>
      <div>
        <h4>{t.shop}</h4>
        <ul>
          {store.catalog.categories.slice(0, 5).map((c) => (
            <li key={c.id}>
              <button type="button" onClick={() => go(`collections/${c.slug}`)}>
                {c.name}
              </button>
            </li>
          ))}
        </ul>
      </div>
      <div>
        <h4>{t.help}</h4>
        <ul>
          {links
            .filter((p) => ["shipping", "returns", "faq", "contact"].includes(p))
            .map((p) => (
              <li key={p}>
                <button type="button" onClick={() => go(`pages/${p}`)}>
                  {labels[p]}
                </button>
              </li>
            ))}
        </ul>
      </div>
      <div>
        <h4>{t.company}</h4>
        <ul>
          {links
            .filter((p) => ["about", "privacy", "terms"].includes(p))
            .map((p) => (
              <li key={p}>
                <button type="button" onClick={() => go(`pages/${p}`)}>
                  {labels[p]}
                </button>
              </li>
            ))}
        </ul>
      </div>
    </>
  );
  if (variant === 4) {
    return (
      <footer
        className="sf-footer"
        style={{ background: "var(--store-primary)", color: "var(--store-primary-contrast)" }}
      >
        <div
          className="sf-wrap"
          style={{
            padding: "64px 0 30px",
            display: "grid",
            gap: 24,
            justifyItems: "center",
            textAlign: "center",
          }}
        >
          <h2 className="sf-h sf-title">{t.newsletter}</h2>
          <NewsletterForm />
          {socials}
        </div>
        <div className="sf-wrap sf-footer-cols" style={{ paddingBlock: 30, color: "inherit" }}>
          <div>
            <strong className="sf-h">{store.identity.name}</strong>
            <p style={{ opacity: 0.8, marginTop: 8 }}>{store.settings.footerText}</p>
          </div>
          {cols}
        </div>
        {bottom}
      </footer>
    );
  }
  return (
    <footer className={`sf-footer${variant === 3 ? " big" : ""}`}>
      <div className="sf-wrap sf-footer-cols">
        <div style={{ display: "grid", gap: 14, alignContent: "start" }}>
          <strong className="sf-h" style={{ fontSize: "1.5em" }}>
            {store.identity.name}
          </strong>
          <p className="sf-muted" style={{ maxWidth: 320 }}>
            {store.settings.footerText}
          </p>
          {socials}
          <span className="sf-muted">
            {store.identity.email} · {store.identity.phone}
          </span>
        </div>
        {cols}
      </div>
      {variant === 3 ? (
        <div className="sf-wrap">
          <div className="sf-bigname" aria-hidden="true">
            {store.identity.name}
          </div>
        </div>
      ) : null}
      {bottom}
    </footer>
  );
}

export function Divider() {
  const { store } = useSf();
  const d = store.design.layout.dividers;
  if (d === "none") return null;
  if (d === "line") return <div className="sf-div line" aria-hidden="true" />;
  const paths: Record<string, string> = {
    wave: "M0 24 C150 60 300 -10 480 24 S800 54 960 24 L960 48 L0 48Z",
    slant: "M0 48 L960 0 L960 48Z",
    zigzag:
      "M0 48 L40 12 L80 48 L120 12 L160 48 L200 12 L240 48 L280 12 L320 48 L360 12 L400 48 L440 12 L480 48 L520 12 L560 48 L600 12 L640 48 L680 12 L720 48 L760 12 L800 48 L840 12 L880 48 L920 12 L960 48Z",
    curve: "M0 48 Q480 -20 960 48Z",
  };
  return (
    <div className="sf-div" aria-hidden="true">
      <svg viewBox="0 0 960 48" preserveAspectRatio="none">
        <path d={paths[d] ?? paths["wave"]} />
      </svg>
    </div>
  );
}

export function renderSection(id: SectionId, variant: number): ReactNode {
  switch (id) {
    case "hero":
      return <Hero variant={variant} />;
    case "categories":
      return <Categories variant={variant} />;
    case "products":
      return <Featured variant={variant} />;
    case "promo":
      return <Promo variant={variant} />;
    case "story":
      return <Story variant={variant} />;
    case "testimonials":
      return <Testimonials variant={variant} />;
    case "features":
      return <Features variant={variant} />;
    case "instagram":
      return <InstagramGallery />;
    case "newsletter":
      return <Newsletter />;
    case "faq":
      return <Faq />;
    default:
      return null;
  }
}

export function HomePage() {
  const { store } = useSf();
  const sections = store.design.sections.filter(
    (s) => s.enabled && !["header", "announcement", "footer"].includes(s.id),
  );
  return (
    <>
      {sections.map((s, i) => (
        <div key={s.id} data-section={s.id}>
          {i > 0 && s.id !== "hero" ? <Divider /> : null}
          {renderSection(s.id, s.variant)}
        </div>
      ))}
    </>
  );
}

export { Announcement };
