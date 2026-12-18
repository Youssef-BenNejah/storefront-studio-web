import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { Check, Loader2 } from "lucide-react";
import { useStudioStore } from "@/store/useStudioStore";
import { useHydrated } from "@/store/useHydrated";
import type { Store } from "@/types/store";
import { pipeline } from "./pipeline";
import { BrowserFrame } from "./BrowserFrame";
import { PlatformLogo } from "./chrome";
import "./platform.css";

function CountUp({ to, on, prefix = "" }: { to: number; on: boolean; prefix?: string }) {
  const [v, setV] = useState(0);
  useEffect(() => {
    if (!on) return;
    let raf = 0;
    const t0 = performance.now();
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / 1400);
      setV(Math.round(to * (1 - (1 - p) ** 3)));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [on, to]);
  return (
    <>
      {prefix}
      {v.toLocaleString()}
    </>
  );
}

function WebsiteBlueprint({ store, stage }: { store: Store; stage: number }) {
  const p = store.design.palette;
  const bar = (w: string, c = p.text, o = 0.18) => (
    <i
      style={{ display: "block", height: 6, width: w, background: c, opacity: o, borderRadius: 3 }}
    />
  );
  return (
    <div
      style={{
        background: p.background,
        height: "100%",
        display: "grid",
        gridTemplateRows: "auto auto 1fr auto",
        overflow: "hidden",
      }}
    >
      <div
        className={`bp-drop${stage >= 3 ? " on" : ""}`}
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          padding: "8px 12px",
          borderBottom: `1px solid ${p.border}`,
        }}
      >
        <span style={{ width: 54, height: 10, borderRadius: 3, background: p.primary }} />
        <span style={{ display: "flex", gap: 8 }}>
          {bar("26px")}
          {bar("26px")}
          {bar("26px")}
        </span>
        <span style={{ width: 14, height: 14, borderRadius: 99, background: p.accent }} />
      </div>
      <div
        className={`bp-in${stage >= 3 ? " on" : ""}`}
        style={{
          margin: 10,
          borderRadius: 10,
          background: `linear-gradient(120deg, ${p.primary}, ${p.accent})`,
          height: 86,
          padding: 14,
          display: "grid",
          gap: 6,
          alignContent: "center",
        }}
      >
        {bar("55%", p.primaryContrast, 0.9)}
        {bar("38%", p.primaryContrast, 0.5)}
        <i
          style={{
            display: "block",
            width: 46,
            height: 14,
            borderRadius: 7,
            background: p.primaryContrast,
          }}
        />
      </div>
      <div
        style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 8, padding: "0 10px" }}
      >
        {[0, 1, 2, 3].map((n) => (
          <div
            key={n}
            className={`bp-in${stage >= 4 ? " on" : ""}`}
            style={{
              transitionDelay: `${n * 120}ms`,
              display: "grid",
              gap: 4,
              alignContent: "start",
            }}
          >
            <i
              style={{
                display: "block",
                aspectRatio: "1",
                borderRadius: 8,
                background: p.surfaceAlt,
              }}
            />
            {bar("80%")}
            {bar("40%", p.primary, 0.7)}
          </div>
        ))}
      </div>
      <div
        className={`bp-in${stage >= 7 ? " on" : ""}`}
        style={{ background: p.surfaceAlt, height: 28, marginTop: 8 }}
      />
    </div>
  );
}

function AdminBlueprint({ store, stage }: { store: Store; stage: number }) {
  const c = store.design.palette.primary;
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "58px 1fr",
        height: "100%",
        background: "#f4f5f7",
      }}
    >
      <div
        className={`bp-side${stage >= 5 ? " on" : ""}`}
        style={{
          background: "#fff",
          borderRight: "1px solid #e5e7eb",
          padding: 8,
          display: "grid",
          gap: 8,
          alignContent: "start",
        }}
      >
        <i style={{ display: "block", height: 20, borderRadius: 6, background: c }} />
        {[0, 1, 2, 3, 4].map((n) => (
          <i
            key={n}
            style={{ display: "block", height: 8, borderRadius: 3, background: "#d9dce2" }}
          />
        ))}
      </div>
      <div style={{ padding: 10, display: "grid", gap: 8, alignContent: "start" }}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 6 }}>
          {[
            ["Revenue", 48210, "$"],
            ["Orders", 1284, ""],
            ["Visitors", 18940, ""],
          ].map(([l, n, pre]) => (
            <div
              key={String(l)}
              className={`bp-in${stage >= 5 ? " on" : ""}`}
              style={{
                background: "#fff",
                borderRadius: 8,
                padding: 8,
                fontSize: 9,
                color: "#6b7280",
              }}
            >
              {l}
              <div style={{ fontSize: 14, fontWeight: 700, color: "#111" }}>
                <CountUp to={Number(n)} on={stage >= 5} prefix={String(pre)} />
              </div>
            </div>
          ))}
        </div>
        <div
          className={`bp-in${stage >= 5 ? " on" : ""}`}
          style={{ background: "#fff", borderRadius: 8, padding: 8 }}
        >
          <svg viewBox="0 0 200 60" width="100%" height="60" aria-hidden="true">
            <path
              className={`bp-line${stage >= 5 ? " on" : ""}`}
              d="M0 48 C20 40 30 52 50 36 S85 20 105 28 S150 8 200 14"
              fill="none"
              stroke={c}
              strokeWidth="3"
              strokeLinecap="round"
            />
          </svg>
        </div>
        <div style={{ background: "#fff", borderRadius: 8, padding: 8, display: "grid", gap: 5 }}>
          {[0, 1, 2, 3].map((n) => (
            <i
              key={n}
              className={`bp-in${stage >= 5 ? " on" : ""}`}
              style={{
                display: "block",
                height: 7,
                borderRadius: 3,
                background: "#e5e7eb",
                transitionDelay: `${900 + n * 200}ms`,
                width: `${90 - n * 12}%`,
              }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

export default function Provisioning({ id }: { id: string }) {
  const hydrated = useHydrated();
  const store = useStudioStore((s) => s.stores.find((x) => x.id === id));
  const updateStore = useStudioStore((s) => s.updateStore);
  const navigate = useNavigate();
  const [index, setIndex] = useState(0);
  const [done, setDone] = useState<Set<string>>(new Set());
  const [logs, setLogs] = useState<string[]>([]);
  const [subs, setSubs] = useState<Record<string, string[]>>({});
  const [delay, setDelay] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const delayRef = useRef(false);
  const skipRef = useRef<() => void>(() => {});
  const started = useRef(false);
  const term = useRef<HTMLDivElement>(null);
  delayRef.current = delay;

  useEffect(() => {
    term.current?.scrollTo({ top: term.current.scrollHeight });
  }, [logs]);
  useEffect(() => {
    if (!hydrated || !store || started.current) return;
    if (store.status === "live") {
      void navigate({ to: "/create/done/$id", params: { id } });
      return;
    }
    started.current = true;
    const stamp = () => new Date().toTimeString().slice(0, 8);
    void (async () => {
      for (let i = 0; i < pipeline.length; i += 1) {
        const step = pipeline[i]!;
        setIndex(i);
        await step.run({
          store,
          delayMode: () => delayRef.current,
          log: (l) => setLogs((x) => [...x, `[${stamp()}] ${l}`]),
          sub: (l) =>
            setSubs((s) => {
              const cur = s[step.id] ?? [];
              const rep = l.startsWith("Waiting") && cur[cur.length - 1]?.startsWith("Waiting");
              return { ...s, [step.id]: [...(rep ? cur.slice(0, -1) : cur), l] };
            }),
          onDelayNotice: () => setWaiting(true),
          skipWait: () =>
            new Promise<void>((r) => {
              skipRef.current = () => {
                setWaiting(false);
                r();
              };
            }),
        });
        setDone((d) => new Set(d).add(step.id));
      }
      setIndex(pipeline.length);
      updateStore(id, (s) => ({
        ...s,
        status: "live",
        domain: { ...s.domain, dnsStatus: "verified", sslStatus: "issued" },
      }));
      window.setTimeout(() => void navigate({ to: "/create/done/$id", params: { id } }), 1600);
    })();
  }, [hydrated, store, id, navigate, updateStore]);

  if (!hydrated) return <div className="pv grid place-items-center">Loading…</div>;
  if (!store)
    return (
      <div className="pv grid place-items-center text-center px-6">
        <div className="grid gap-4 justify-items-center">
          <h1 className="display-font text-3xl">We couldn’t find this store</h1>
          <Link to="/create" className="button button-secondary button-md">
            Start over
          </Link>
        </div>
      </div>
    );
  const pct = Math.round((done.size / pipeline.length) * 100);
  return (
    <div className="pv">
      <div className="container-studio" style={{ width: "min(100% - 32px, 1400px)" }}>
        <div className="platform-nav">
          <PlatformLogo light />
          <span style={{ fontSize: 13, color: "#9aa095" }}>{pct}% complete</span>
        </div>
        <div className="pv-grid">
          <div style={{ display: "grid", gap: 18 }}>
            <div>
              <span className="eyebrow" style={{ color: "#d9f99d" }}>
                Building {store.identity.name}
              </span>
              <h1
                className="display-font"
                style={{
                  fontSize: 34,
                  letterSpacing: "-.04em",
                  margin: "12px 0 0",
                  lineHeight: 1.05,
                }}
              >
                Your store is being created
              </h1>
            </div>
            <ol className="pv-steps" aria-label="Provisioning steps">
              {pipeline.map((s, i) => {
                const state = done.has(s.id) ? "done" : i === index ? "running" : "pending";
                return (
                  <li
                    key={s.id}
                    className="pv-step"
                    data-state={state}
                    aria-current={state === "running" ? "step" : undefined}
                  >
                    <span className="pv-dot">
                      {state === "done" ? (
                        <Check size={13} />
                      ) : state === "running" ? (
                        <Loader2 size={13} className="animate-spin" />
                      ) : null}
                    </span>
                    <div>
                      {s.label(store)}
                      {(subs[s.id] ?? []).length ? (
                        <div className="pv-sub">
                          {subs[s.id]!.map((l) => (
                            <span key={l}>{l}</span>
                          ))}
                        </div>
                      ) : null}
                      {s.id === "dns" && waiting ? (
                        <div
                          style={{
                            marginTop: 10,
                            padding: 12,
                            borderRadius: 12,
                            background: "#1b1f1a",
                            color: "#e8e8e0",
                            fontSize: 12.5,
                            display: "grid",
                            gap: 8,
                          }}
                        >
                          DNS can take up to 48h. We’ll keep checking and email you. Meanwhile your
                          preview link works.
                          <button
                            type="button"
                            className="button button-secondary button-sm"
                            style={{ justifySelf: "start" }}
                            onClick={() => skipRef.current()}
                          >
                            Skip wait (demo)
                          </button>
                        </div>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ol>
            <label
              style={{
                display: "flex",
                gap: 10,
                alignItems: "center",
                fontSize: 12.5,
                color: "#9aa095",
              }}
            >
              <input
                type="checkbox"
                checked={delay}
                onChange={(e) => setDelay(e.target.checked)}
                disabled={done.has("dns") || index > 7}
                style={{ accentColor: "#d9f99d" }}
              />
              Simulate a DNS delay (demo)
            </label>
          </div>
          <div style={{ display: "grid", gap: 18, minWidth: 0 }}>
            <div
              className="pv-term"
              ref={term}
              role="log"
              aria-live="off"
              aria-label="Provisioning log"
            >
              {logs.map((l, i) => {
                const m = /^(\[[^\]]+\]) (\S+) (.*)$/.exec(l);
                return (
                  <div key={i}>
                    {m ? (
                      <>
                        <span className="t">{m[1]}</span> <b>{m[2]}</b> {m[3]}
                      </>
                    ) : (
                      l
                    )}
                  </div>
                );
              })}
              <span className="t">▍</span>
            </div>
            <div className="pv-previews">
              <div>
                <div className="bp-label">Your website</div>
                <BrowserFrame
                  className="compact"
                  domain={store.domain.name}
                  title={store.identity.name}
                  favicon={store.identity.logoDataUrl}
                  height={330}
                  toolbar={false}
                >
                  <div className="bp" style={{ border: 0, borderRadius: 0, height: "100%" }}>
                    <WebsiteBlueprint store={store} stage={index} />
                  </div>
                </BrowserFrame>
              </div>
              <div>
                <div className="bp-label">Your admin dashboard</div>
                <BrowserFrame
                  className="compact"
                  domain={store.domain.name}
                  path="admin"
                  title={`${store.identity.name} · Admin`}
                  favicon={store.identity.logoDataUrl}
                  height={330}
                  toolbar={false}
                >
                  <div className="bp" style={{ border: 0, borderRadius: 0, height: "100%" }}>
                    <AdminBlueprint store={store} stage={index} />
                  </div>
                </BrowserFrame>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
