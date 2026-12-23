import { Lottie, PageLoader } from "@/components/lottie/Lottie";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Link, useNavigate } from "@tanstack/react-router";
import { Check, Loader2 } from "lucide-react";
import { useStudioStore } from "@/store/useStudioStore";
import { useHydrated } from "@/store/useHydrated";
import type { Store } from "@/types/store";
import { ApiError, apiEnabled, describeError } from "@/api/client";
import { ensureLocalStore } from "@/api/stores";
import {
  domainApi,
  followProvisioning,
  provisioningApi,
  type ProvisioningEvent,
  type StepState,
} from "@/api/provisioning";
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

function LocalProvisioning({ id }: { id: string }) {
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

  if (!hydrated) return <PageLoader className="pv" />;
  if (!store)
    return (
      <div className="pv grid place-items-center text-center px-6">
        <div className="grid gap-4 justify-items-center">
          <Lottie name="not-found" width={280} />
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

type ApiPhase = "starting" | "running" | "done" | "failed" | "cancelled";

/**
 * API mode: the steps, logs and DNS wait come from the server's provisioning job (G-02 stream, replayed from the
 * start on every mount, so a reload or a dropped connection loses nothing). The demo toggles map to G-07 / G-03.
 */
function ApiProvisioning({ id }: { id: string }) {
  const hydrated = useHydrated();
  const store = useStudioStore((s) => s.stores.find((x) => x.id === id));
  const updateStore = useStudioStore((s) => s.updateStore);
  const navigate = useNavigate();
  const [missing, setMissing] = useState(false);
  const [phase, setPhase] = useState<ApiPhase>("starting");
  const [states, setStates] = useState<Record<string, StepState>>({});
  const [logs, setLogs] = useState<string[]>([]);
  const [subs, setSubs] = useState<Record<string, string[]>>({});
  const [delay, setDelay] = useState(false);
  const [demo, setDemo] = useState(true);
  const [waiting, setWaiting] = useState(false);
  const [failure, setFailure] = useState<{ stepId: string; message: string } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const term = useRef<HTMLDivElement>(null);

  useEffect(() => {
    term.current?.scrollTo({ top: term.current.scrollHeight });
  }, [logs]);

  // the local cache must hold this store (reload, or opened from another tab)
  useEffect(() => {
    if (!hydrated || store) return;
    void ensureLocalStore(id)
      .then((found) => setMissing(!found))
      .catch(() => setMissing(true));
  }, [hydrated, store, id]);

  const onEvent = useCallback(
    (e: ProvisioningEvent) => {
      const stamp = (iso?: string) => (iso ? new Date(iso) : new Date()).toTimeString().slice(0, 8);
      switch (e.type) {
        case "step":
          setStates((s) => ({ ...s, [e.data.id]: e.data.state }));
          if (e.data.id === "dns" && e.data.state === "done") setWaiting(false);
          break;
        case "sub":
          setSubs((s) => {
            const cur = s[e.data.id] ?? [];
            const rep =
              e.data.line.startsWith("Waiting") && cur[cur.length - 1]?.startsWith("Waiting");
            return { ...s, [e.data.id]: [...(rep ? cur.slice(0, -1) : cur), e.data.line] };
          });
          break;
        case "log":
          setLogs((x) => [...x, `[${stamp(e.data.at)}] ${e.data.line}`]);
          break;
        case "delay-notice":
          setWaiting(true);
          break;
        case "done":
          setPhase("done");
          setWaiting(false);
          break;
        case "error":
          setPhase("failed");
          setFailure({ stepId: e.data.stepId, message: e.data.message });
          break;
      }
    },
    [setStates],
  );

  useEffect(() => {
    if (!hydrated || !store) return;
    const abort = new AbortController();
    let last = 0;
    let finished = false;
    setPhase("running");
    setFailure(null);
    setStates({});
    setLogs([]);
    setSubs({});
    setWaiting(false);
    void (async () => {
      try {
        const view = await provisioningApi.view(id);
        setDelay(view.simulateDnsDelay);
        if (view.state === "cancelled") {
          setPhase("cancelled");
          return;
        }
      } catch (err) {
        if (err instanceof ApiError && err.status === 404) {
          setMissing(true);
          return;
        }
      }
      let failures = 0;
      while (!finished && !abort.signal.aborted) {
        try {
          last = await followProvisioning(
            id,
            (e) => {
              if (e.type === "done" || e.type === "error") finished = true;
              onEvent(e);
            },
            { lastEventId: last, signal: abort.signal },
          );
          failures = 0;
          if (!finished) {
            // the server closed an idle stream: ask whether the job is over before reconnecting
            const view = await provisioningApi.view(id).catch(() => null);
            if (view?.state === "cancelled") {
              setPhase("cancelled");
              finished = true;
            }
          }
        } catch (err) {
          if (abort.signal.aborted) return;
          if (err instanceof ApiError && [403, 404].includes(err.status)) {
            setMissing(true);
            return;
          }
          failures += 1;
          if (failures > 6) {
            toast.error(describeError(err));
            return;
          }
        }
        if (!finished) await new Promise((r) => setTimeout(r, Math.min(4000, 400 * 2 ** failures)));
      }
    })();
    return () => abort.abort();
  }, [hydrated, store?.id, id, attempt, onEvent]); // eslint-disable-line react-hooks/exhaustive-deps

  // finished: mirror the result into the local cache (status + DNS) and open the success screen
  useEffect(() => {
    if (phase !== "done") return;
    let alive = true;
    void (async () => {
      const dom = await domainApi.get(id).catch(() => null);
      updateStore(id, (s) => ({
        ...s,
        status: "live",
        domain: {
          ...s.domain,
          dnsStatus: dom && dom.dnsStatus !== "failed" ? dom.dnsStatus : s.domain.dnsStatus,
          sslStatus: dom?.sslStatus === "issued" ? "issued" : s.domain.sslStatus,
        },
      }));
      window.setTimeout(() => {
        if (alive) void navigate({ to: "/create/done/$id", params: { id } });
      }, 1400);
    })();
    return () => {
      alive = false;
    };
  }, [phase, id, navigate, updateStore]);

  const toggleDelay = async (on: boolean) => {
    setDelay(on);
    try {
      await provisioningApi.options(id, on);
    } catch (err) {
      setDelay(!on);
      if (err instanceof ApiError && err.status === 403) setDemo(false);
      else toast.error(describeError(err));
    }
  };
  const skip = async () => {
    try {
      await provisioningApi.skipWait(id);
      setWaiting(false);
    } catch (err) {
      toast.error(describeError(err));
    }
  };
  const retry = async () => {
    try {
      await provisioningApi.retry(id);
      setAttempt((n) => n + 1);
    } catch (err) {
      toast.error(describeError(err));
    }
  };
  const cancel = async () => {
    try {
      await provisioningApi.cancel(id);
      setPhase("cancelled");
    } catch (err) {
      toast.error(describeError(err));
    }
  };

  if (!hydrated || (!store && !missing)) return <PageLoader className="pv" />;
  if (!store)
    return (
      <div className="pv grid place-items-center text-center px-6">
        <div className="grid gap-4 justify-items-center">
          <Lottie name="not-found" width={280} />
          <h1 className="display-font text-3xl">We couldn’t find this store</h1>
          <Link to="/create" className="button button-secondary button-md">
            Start over
          </Link>
        </div>
      </div>
    );
  const doneCount = pipeline.filter((s) => states[s.id] === "done").length;
  const pct = Math.round((doneCount / pipeline.length) * 100);
  const index =
    phase === "done"
      ? pipeline.length
      : Math.max(
          0,
          pipeline.findIndex((s) => states[s.id] !== "done"),
        );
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
                {phase === "failed"
                  ? "Something went wrong"
                  : phase === "cancelled"
                    ? "Setup cancelled"
                    : "Your store is being created"}
              </h1>
            </div>
            <ol className="pv-steps" aria-label="Provisioning steps">
              {pipeline.map((s) => {
                const raw = states[s.id] ?? "pending";
                const state =
                  raw === "done"
                    ? "done"
                    : raw === "running"
                      ? "running"
                      : raw === "failed"
                        ? "failed"
                        : "pending";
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
                          {subs[s.id]!.map((l, n) => (
                            <span key={`${n}-${l}`}>{l}</span>
                          ))}
                        </div>
                      ) : null}
                      {state === "failed" && failure ? (
                        <div
                          role="alert"
                          style={{ marginTop: 8, color: "#fca5a5", fontSize: 12.5 }}
                        >
                          {failure.message}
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
                          {demo ? (
                            <button
                              type="button"
                              className="button button-secondary button-sm"
                              style={{ justifySelf: "start" }}
                              onClick={() => void skip()}
                            >
                              Skip wait (demo)
                            </button>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ol>
            {phase === "failed" || phase === "cancelled" ? (
              <div style={{ display: "flex", gap: 10 }}>
                <button
                  type="button"
                  className="button button-primary button-md"
                  onClick={() => void retry()}
                >
                  {phase === "failed" ? "Retry from this step" : "Resume setup"}
                </button>
                <Link to="/stores" className="button button-secondary button-md">
                  Back to my stores
                </Link>
              </div>
            ) : phase === "running" || phase === "starting" ? (
              <button
                type="button"
                className="button button-secondary button-sm"
                style={{ justifySelf: "start" }}
                onClick={() => void cancel()}
              >
                Cancel setup
              </button>
            ) : null}
            {demo ? (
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
                  onChange={(e) => void toggleDelay(e.target.checked)}
                  disabled={
                    states["dns"] === "done" || phase === "done" || states["dns"] === "running"
                  }
                  style={{ accentColor: "#d9f99d" }}
                />
                Simulate a DNS delay (demo)
              </label>
            ) : null}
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

export default function Provisioning({ id }: { id: string }) {
  return apiEnabled() ? <ApiProvisioning id={id} /> : <LocalProvisioning id={id} />;
}
