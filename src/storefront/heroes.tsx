import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { heroUrl, useSf, artUrl } from "./ctx";
import { Price, ProductImg } from "./cards";
import { HeroImg, SIZES_CARD, SIZES_FULL } from "./Img";

function HeroText({
  center = false,
  light = false,
  big = false,
}: {
  center?: boolean;
  light?: boolean;
  big?: boolean;
}) {
  const { store, go, t } = useSf();
  const c = store.design.content;
  return (
    <div className="sf-reveal" style={{ textAlign: center ? "center" : undefined }}>
      <span className="sf-eyebrow" style={light ? { color: "inherit", opacity: 0.85 } : undefined}>
        {store.identity.slogan || store.identity.name}
      </span>
      <h1 className="sf-h" style={{ marginTop: 14, fontSize: big ? undefined : undefined }}>
        {c.heroTitle}
      </h1>
      <p className="lede">{c.heroSubtitle}</p>
      <div className="sf-actions">
        <button type="button" className="sf-btn" onClick={() => go("collections/all")}>
          {c.heroCta}
        </button>
        <button
          type="button"
          className="sf-btn sf-btn-alt"
          style={light ? { color: "#fff", borderColor: "rgb(255 255 255 / .6)" } : undefined}
          onClick={() => go("pages/about")}
        >
          {t.story}
        </button>
      </div>
    </div>
  );
}

function Split() {
  const { store } = useSf();
  return (
    <section className="sf-hero">
      <div className="sf-wrap sf-split">
        <HeroText />
        <div
          className="sf-img"
          style={{ aspectRatio: store.design.surface.imageShape === "circle" ? "1" : "4 / 5" }}
        >
          <HeroImg seed={store.design.seed % 9} priority />
        </div>
      </div>
    </section>
  );
}

function Full() {
  const { store } = useSf();
  return (
    <section className="sf-hero sf-hero-full">
      <HeroImg seed={3} mode={1} priority sizes={SIZES_FULL} />
      <div className="sf-wrap" style={{ maxWidth: 820 }}>
        <HeroText center light />
      </div>
    </section>
  );
}

function Slider() {
  const { store, go, t } = useSf();
  const [i, setI] = useState(0);
  const c = store.design.content;
  const slides = [
    {
      title: c.heroTitle,
      text: c.heroSubtitle,
      cta: c.heroCta,
      path: "collections/all",
      img: heroUrl(store, 1, 0),
    },
    {
      title: store.catalog.categories[0]?.name ?? t.shop,
      text: store.catalog.categories[0]?.description ?? "",
      cta: t.shopNow,
      path: `collections/${store.catalog.categories[0]?.slug ?? "all"}`,
      img: heroUrl(store, 4, 1),
    },
    {
      title: store.catalog.categories[1]?.name ?? t.featured,
      text: store.catalog.categories[1]?.description ?? "",
      cta: t.shopNow,
      path: `collections/${store.catalog.categories[1]?.slug ?? "all"}`,
      img: heroUrl(store, 7, 2),
    },
  ];
  useEffect(() => {
    if (store.design.motion === "none") return;
    const id = window.setInterval(() => setI((n) => (n + 1) % slides.length), 5200);
    return () => window.clearInterval(id);
  }, [slides.length, store.design.motion]);
  return (
    <section
      className="sf-hero sf-slider"
      aria-roledescription="carousel"
      aria-label={store.identity.name}
    >
      {slides.map((s, n) => (
        <div key={n} className={`sf-slide${n === i ? " on" : ""}`} aria-hidden={n !== i}>
          <div className="sf-wrap sf-split" style={{ minHeight: 560 }}>
            <div>
              <span className="sf-eyebrow">
                {n + 1} / {slides.length}
              </span>
              <h1 className="sf-h" style={{ marginTop: 14 }}>
                {s.title}
              </h1>
              <p className="lede">{s.text}</p>
              <button type="button" className="sf-btn" onClick={() => go(s.path)}>
                {s.cta}
              </button>
            </div>
            <div className="sf-img" style={{ aspectRatio: "5 / 4" }}>
              <img src={s.img} alt="" />
            </div>
          </div>
        </div>
      ))}
      <button
        type="button"
        className="sf-arrow prev"
        aria-label="Previous slide"
        onClick={() => setI((i + slides.length - 1) % slides.length)}
      >
        <ChevronLeft size={20} />
      </button>
      <button
        type="button"
        className="sf-arrow next"
        aria-label="Next slide"
        onClick={() => setI((i + 1) % slides.length)}
      >
        <ChevronRight size={20} />
      </button>
      <div className="sf-dots">
        {slides.map((_, n) => (
          <button
            key={n}
            type="button"
            className={`sf-dot${n === i ? " on" : ""}`}
            aria-label={`Slide ${n + 1}`}
            onClick={() => setI(n)}
          />
        ))}
      </div>
    </section>
  );
}

function Typographic() {
  const { store, go } = useSf();
  const c = store.design.content;
  const words = [c.heroCta, store.identity.name, c.announcement || store.identity.slogan].filter(
    Boolean,
  );
  const row = Array.from({ length: 6 }, (_, n) => <span key={n}>{words[n % words.length]} ✺</span>);
  return (
    <section className="sf-hero sf-typo">
      <div className="sf-wrap">
        <span className="sf-eyebrow">{store.identity.slogan || store.identity.name}</span>
        <h1 className="sf-h" style={{ marginTop: 18 }}>
          {c.heroTitle}
        </h1>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            gap: 24,
            alignItems: "end",
            marginTop: 28,
            flexWrap: "wrap",
          }}
        >
          <p className="lede" style={{ margin: 0 }}>
            {c.heroSubtitle}
          </p>
          <button type="button" className="sf-btn" onClick={() => go("collections/all")}>
            {c.heroCta}
          </button>
        </div>
      </div>
      <div className="sf-strip" aria-hidden="true">
        <div className="sf-marquee">
          {row}
          {row}
        </div>
      </div>
    </section>
  );
}

function Collage() {
  const { store } = useSf();
  return (
    <section className="sf-hero">
      <div className="sf-wrap sf-collage">
        <div className="txt">
          <HeroText />
        </div>
        <div className="sf-free-img a">
          <HeroImg seed={2} mode={0} priority sizes={SIZES_CARD} />
        </div>
        <div className="sf-free-img b">
          <HeroImg seed={5} mode={1} sizes={SIZES_CARD} />
        </div>
        <div className="sf-free-img c">
          <HeroImg seed={8} mode={2} sizes={SIZES_CARD} />
        </div>
        <div className="sf-free-img d">
          <HeroImg seed={11} mode={1} sizes={SIZES_CARD} />
        </div>
      </div>
    </section>
  );
}

function Spotlight() {
  const { store, go, products, addToCart, t } = useSf();
  const p = products[0];
  if (!p) return <Split />;
  const c = store.design.content;
  return (
    <section className="sf-hero">
      <div className="sf-wrap sf-spot">
        <button
          type="button"
          className="img-btn"
          style={{ background: "none", border: 0, padding: 0 }}
          onClick={() => go(`products/${p.slug}`)}
          aria-label={p.title}
        >
          <ProductImg product={p} size={640} />
        </button>
        <div className="sf-reveal" style={{ display: "grid", gap: 18 }}>
          <span className="sf-eyebrow">{c.heroCta}</span>
          <h1 className="sf-h">{c.heroTitle}</h1>
          <p className="lede" style={{ margin: 0 }}>
            {c.heroSubtitle}
          </p>
          <div className="sf-spot-box">
            <strong style={{ fontSize: "1.2em" }}>{p.title}</strong>
            <div className="sf-buy" style={{ position: "static", gap: 6 }}>
              <div className="price">
                <Price product={p} />
              </div>
            </div>
            <div className="sf-actions">
              <button type="button" className="sf-btn" onClick={() => addToCart(p)}>
                {t.add}
              </button>
              <button
                type="button"
                className="sf-btn sf-btn-alt"
                onClick={() => go(`products/${p.slug}`)}
              >
                {t.details}
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export function Hero({ variant }: { variant: number }) {
  void artUrl;
  switch (variant) {
    case 2:
      return <Full />;
    case 3:
      return <Slider />;
    case 4:
      return <Typographic />;
    case 5:
      return <Collage />;
    case 6:
      return <Spotlight />;
    default:
      return <Split />;
  }
}
