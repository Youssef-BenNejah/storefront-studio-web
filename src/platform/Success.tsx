import { Suspense, lazy, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { QRCodeSVG } from "qrcode.react";
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  EyeOff,
  Mail,
  Maximize2,
  Plus,
  RefreshCcw,
  ShieldAlert,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiEnabled, describeError } from "@/api/client";
import { domainApi, successApi, useDomainStatus } from "@/api/provisioning";
import { useStudioStore } from "@/store/useStudioStore";
import { useHydrated } from "@/store/useHydrated";
import { Storefront } from "@/storefront/Storefront";
import { downloadBlob } from "@/lib/download";
import { BrowserFrame } from "./BrowserFrame";
import { PlatformLogo } from "./chrome";
import { ExportModal } from "./ExportModal";
import { Panel } from "./ui";
import "./platform.css";

const AdminApp = lazy(() => import("@/admin/AdminApp"));

function Confetti() {
  const pieces = useMemo(
    () =>
      Array.from({ length: 70 }, (_, i) => ({
        i,
        left: Math.random() * 100,
        dx: (Math.random() - 0.5) * 260,
        r: Math.random() * 720,
        delay: Math.random() * 0.6,
        c: ["#d9f99d", "#b7a6f4", "#191d1a", "#f5c84c", "#ff7a7a"][i % 5]!,
      })),
    [],
  );
  return (
    <>
      {pieces.map((p) => (
        <i
          key={p.i}
          className="confetti"
          style={{
            left: `${p.left}%`,
            background: p.c,
            animationDelay: `${p.delay}s`,
            ["--dx" as string]: `${p.dx}px`,
            ["--r" as string]: `${p.r}deg`,
          }}
        />
      ))}
    </>
  );
}

export default function Success({ id }: { id: string }) {
  const hydrated = useHydrated();
  const store = useStudioStore((s) => s.stores.find((x) => x.id === id));
  const clearPw = useStudioStore((s) => s.clearInitialPassword);
  const setSession = useStudioStore((s) => s.setAdminSession);
  const updateStore = useStudioStore((s) => s.updateStore);
  const navigate = useNavigate();
  const [path, setPath] = useState("");
  const [adminPath, setAdminPath] = useState("");
  const [tab, setTab] = useState<"site" | "admin">("site");
  const [reveal, setReveal] = useState(false);
  const [confetti, setConfetti] = useState(false);
  const [checking, setChecking] = useState(false);
  const [email, setEmail] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [steps, setSteps] = useState<Record<string, boolean>>({});
  // API mode (I-01..I-04, H-04/H-07): the server owns the credentials, the QR and the domain status
  const api = apiEnabled();
  const queryClient = useQueryClient();
  const successQ = useQuery({
    queryKey: ["success", id],
    queryFn: () => successApi.get(id),
    enabled: api && !!id,
  });
  const domainQ = useDomainStatus(id);
  const [revealed, setRevealed] = useState<string | null>(null);
  const [revealing, setRevealing] = useState(false);
  const [mailedTo, setMailedTo] = useState<string | null>(null);

  useEffect(() => {
    if (store) setSession(id, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store?.id, id, setSession]);
  useEffect(() => {
    if (!hydrated || !store || matchMedia("(prefers-reduced-motion: reduce)").matches)
      return undefined;
    setConfetti(true);
    const t = window.setTimeout(() => setConfetti(false), 3400);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, store?.id]);

  if (!hydrated) return <div className="min-h-screen grid place-items-center muted">Loading…</div>;
  if (!store)
    return (
      <div className="min-h-screen grid place-items-center text-center px-6">
        <div className="grid gap-4 justify-items-center">
          <h1 className="display-font text-3xl">We couldn’t find this store</h1>
          <Link to="/stores" className="button button-primary button-md">
            My stores
          </Link>
        </div>
      </div>
    );
  const url = `https://${store.domain.name}`;
  const apiCreds = api ? successQ.data?.credentials : undefined;
  const adminEmail = apiCreds?.email ?? store.admin.email;
  const pw = api ? (revealed ?? "") : store.admin.initialPasswordPlain;
  const dns = api && domainQ.data ? domainQ.data.dnsStatus : store.domain.dnsStatus;
  const ssl = api && domainQ.data ? domainQ.data.sslStatus : store.domain.sslStatus;
  const canReveal = api && !!apiCreds?.available && !revealed;
  const reveal1 = async () => {
    setRevealing(true);
    try {
      const r = await successApi.reveal(id);
      setRevealed(r.temporaryPassword);
      setReveal(true);
      void queryClient.invalidateQueries({ queryKey: ["success", id] });
    } catch (err) {
      toast.error(describeError(err));
    } finally {
      setRevealing(false);
    }
  };
  const saved = async () => {
    if (!api) {
      clearPw(id);
      toast.success("Password removed from storage");
      return;
    }
    try {
      await successApi.acknowledge(id);
      setRevealed(null);
      setReveal(false);
      void queryClient.invalidateQueries({ queryKey: ["success", id] });
      toast.success("Password removed from this page");
    } catch (err) {
      toast.error(describeError(err));
    }
  };
  const sendMail = async () => {
    if (api) {
      try {
        const r = await successApi.emailAccess(id);
        setMailedTo(r.sentTo[0] ?? adminEmail);
      } catch (err) {
        toast.error(describeError(err));
        return;
      }
    }
    setEmail(true);
  };
  const copy = (text: string, label = "Copied") => {
    void navigator.clipboard?.writeText(text);
    toast.success(label);
  };
  const credsText = `Storefront Studio — admin credentials\n\nStore: ${store.identity.name}\nWebsite: ${url}\nAdmin: ${url}/admin\nEmail: ${adminEmail}\nPassword: ${pw || "(already removed)"}\n\nChange this password after your first login.\n`;
  const recheck = () => {
    setChecking(true);
    if (api) {
      void domainApi
        .verify(id)
        .then(() => queryClient.invalidateQueries({ queryKey: ["domain", id] }))
        .catch((err: unknown) => toast.error(describeError(err)))
        .finally(() => setChecking(false));
      return;
    }
    window.setTimeout(() => {
      setChecking(false);
      updateStore(id, (s) => ({
        ...s,
        domain: { ...s.domain, dnsStatus: "verified", sslStatus: "issued" },
      }));
      toast.success("DNS and HTTPS verified");
    }, 1400);
  };
  const checklist = [
    ["product", "Add your first product", "products"],
    ["home", "Customize your homepage", "appearance"],
    ["pay", "Connect payment", "settings"],
    ["share", "Share your store", ""],
  ] as const;
  return (
    <div style={{ background: "var(--background)" }}>
      {confetti ? <Confetti /> : null}
      <section className="ok-hero">
        <div
          className="container-studio"
          style={{ position: "relative", zIndex: 1, width: "min(100% - 32px, 1500px)" }}
        >
          <div className="platform-nav">
            <PlatformLogo light />
            <div style={{ display: "flex", gap: 8 }}>
              <Link
                to="/stores"
                className="button button-outline button-sm"
                style={{ color: "#fff", borderColor: "rgb(255 255 255 / .3)" }}
              >
                My stores
              </Link>
            </div>
          </div>
          <div style={{ padding: "28px 0 36px", display: "grid", gap: 10 }}>
            <span className="eyebrow" style={{ color: "#d9f99d" }}>
              <CheckCircle2 size={14} />
              Live
            </span>
            <h1
              className="display-font"
              style={{
                fontSize: "clamp(36px, 5vw, 64px)",
                letterSpacing: "-.05em",
                lineHeight: 1,
                margin: 0,
              }}
            >
              {store.identity.name} is live at{" "}
              <em style={{ color: "#d9f99d", fontWeight: 400 }}>{store.domain.name}</em>
            </h1>
            <p style={{ color: "#b7bcb5", maxWidth: 640 }}>
              Both previews below are the real generated website and admin dashboard. Place an order
              on the left and watch it land in the dashboard on the right.
            </p>
          </div>
          <div
            className="ok-tabs ui-tabs"
            role="tablist"
            aria-label="Preview"
            style={{ background: "rgb(255 255 255 / .1)", marginBottom: 12 }}
          >
            {(["site", "admin"] as const).map((t) => (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={tab === t}
                style={{ color: tab === t ? "#111" : "#ddd" }}
                onClick={() => setTab(t)}
              >
                {t === "site" ? "Website" : "Admin dashboard"}
              </button>
            ))}
          </div>
          <div className="ok-previews" data-tab={tab} style={{ paddingBottom: 40 }}>
            <div data-pane="site" style={{ display: "grid", gap: 10, alignContent: "start" }}>
              <span className="eyebrow" style={{ color: "#b7bcb5" }}>
                Your website · try adding to the cart
              </span>
              <BrowserFrame
                domain={store.domain.name}
                path={path}
                title={store.identity.name}
                favicon={store.identity.logoDataUrl}
                height={620}
                onFull={() =>
                  void navigate({
                    to: "/site/$storeId",
                    params: { storeId: id },
                    search: { s: undefined },
                  })
                }
              >
                <Storefront store={store} path={path} onNavigate={setPath} basePath="#" />
              </BrowserFrame>
              <div>
                <button
                  type="button"
                  className="button button-secondary button-sm"
                  onClick={() =>
                    void navigate({
                      to: "/site/$storeId",
                      params: { storeId: id },
                      search: { s: undefined },
                    })
                  }
                >
                  <Maximize2 size={14} />
                  Open full screen
                </button>
              </div>
            </div>
            <div data-pane="admin" style={{ display: "grid", gap: 10, alignContent: "start" }}>
              <span className="eyebrow" style={{ color: "#b7bcb5" }}>
                Admin dashboard · signed in
              </span>
              <BrowserFrame
                domain={store.domain.name}
                path={`admin/${adminPath}`}
                title={`${store.identity.name} · Admin`}
                favicon={store.identity.logoDataUrl}
                height={620}
                toolbar={false}
                onFull={() =>
                  void navigate({
                    to: "/site/$storeId/$",
                    params: { storeId: id, _splat: "admin" },
                    search: { s: undefined },
                  })
                }
              >
                <Suspense
                  fallback={
                    <div className="grid h-full place-items-center muted">Loading dashboard…</div>
                  }
                >
                  <AdminApp storeId={id} path={adminPath} onNavigate={setAdminPath} compact />
                </Suspense>
              </BrowserFrame>
              <div>
                <button
                  type="button"
                  className="button button-secondary button-sm"
                  onClick={() =>
                    void navigate({
                      to: "/site/$storeId/$",
                      params: { storeId: id, _splat: "admin" },
                      search: { s: undefined },
                    })
                  }
                >
                  <Maximize2 size={14} />
                  Open full screen
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div
        className="container-studio"
        style={{
          width: "min(100% - 32px, 1500px)",
          padding: "44px 0 80px",
          display: "grid",
          gap: 22,
        }}
      >
        <div className="ok-cards">
          <Panel title="Your website">
            <div className="ok-card">
              <a
                href={`/site/${id}`}
                className="display-font"
                style={{ fontSize: 28, letterSpacing: "-.03em", wordBreak: "break-all" }}
              >
                {url}
              </a>
              <div style={{ display: "flex", gap: 16, alignItems: "center" }}>
                <div
                  style={{
                    background: "#fff",
                    padding: 10,
                    borderRadius: 14,
                    border: "1px solid var(--border)",
                  }}
                >
                  {api && successQ.data ? (
                    <img
                      src={`data:image/svg+xml;utf8,${encodeURIComponent(successQ.data.qr.svg)}`}
                      width={104}
                      height={104}
                      alt={`QR code for ${url}`}
                    />
                  ) : (
                    <QRCodeSVG value={url} size={104} aria-label={`QR code for ${url}`} />
                  )}
                </div>
                <div style={{ display: "grid", gap: 8 }}>
                  <button
                    type="button"
                    className="button button-outline button-sm"
                    onClick={() => copy(url, "Link copied")}
                  >
                    <Copy size={14} />
                    Copy link
                  </button>
                  <Link
                    to="/site/$storeId"
                    params={{ storeId: id }}
                    search={{ s: undefined }}
                    className="button button-primary button-sm"
                  >
                    Visit store
                  </Link>
                </div>
              </div>
            </div>
          </Panel>
          <Panel title="Your admin dashboard">
            <div className="ok-card">
              <a
                href={`/site/${id}/admin`}
                className="display-font"
                style={{ fontSize: 26, letterSpacing: "-.03em", wordBreak: "break-all" }}
              >
                {url}/admin
              </a>
              <p className="muted" style={{ fontSize: 13 }}>
                Manage orders, products, customers, your design and your domain.
              </p>
              <Link
                to="/site/$storeId/$"
                params={{ storeId: id, _splat: "admin" }}
                search={{ s: undefined }}
                className="button button-primary button-sm"
                style={{ justifySelf: "start" }}
              >
                Open admin
              </Link>
            </div>
          </Panel>
          <Panel title="Admin credentials">
            <div className="ok-card">
              <div style={{ display: "grid", gap: 8, fontSize: 14 }}>
                <span>
                  Email <strong>{adminEmail}</strong>{" "}
                  <button type="button" className="ui-copy" onClick={() => copy(adminEmail)}>
                    Copy
                  </button>
                </span>
                <span style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                  Password{" "}
                  <strong className="ui-code">
                    {pw ? (reveal ? pw : "•".repeat(14)) : canReveal ? "hidden" : "removed"}
                  </strong>
                  {pw ? (
                    <>
                      <button
                        type="button"
                        className="bf-ibtn"
                        aria-label={reveal ? "Hide password" : "Reveal password"}
                        onClick={() => setReveal(!reveal)}
                      >
                        {reveal ? <EyeOff size={15} /> : <Eye size={15} />}
                      </button>
                      <button
                        type="button"
                        className="ui-copy"
                        onClick={() => copy(pw, "Password copied")}
                      >
                        Copy
                      </button>
                    </>
                  ) : null}
                </span>
              </div>
              {pw ? (
                <div
                  role="alert"
                  className="ui-badge warn"
                  style={{ borderRadius: 12, padding: 12, alignItems: "start" }}
                >
                  <ShieldAlert size={16} style={{ flex: "none" }} />
                  Save this password now. For security it is shown only once.
                </div>
              ) : canReveal ? (
                <div style={{ display: "grid", gap: 8 }}>
                  <span className="muted" style={{ fontSize: 13 }}>
                    Your temporary password is ready. It can be shown one time only.
                  </span>
                  <button
                    type="button"
                    className="button button-primary button-sm"
                    style={{ justifySelf: "start" }}
                    disabled={revealing}
                    onClick={() => void reveal1()}
                  >
                    <Eye size={14} />
                    {revealing ? "Revealing…" : "Reveal password (once)"}
                  </button>
                </div>
              ) : (
                <span className="ui-badge ok">
                  {api
                    ? "Password already shown. Use “Forgot password” to reset it"
                    : "Password removed from this browser"}
                </span>
              )}
              {pw ? (
                <button
                  type="button"
                  className="button button-outline button-sm"
                  style={{ justifySelf: "start" }}
                  onClick={() => void saved()}
                >
                  <Check size={14} />I saved it
                </button>
              ) : null}
            </div>
          </Panel>
          <Panel title="Domain status">
            <div className="ok-card">
              <span style={{ display: "flex", gap: 8, alignItems: "center" }}>
                DNS{" "}
                <span className={`ui-badge ${dns === "verified" ? "ok" : "warn"}`}>
                  {dns === "verified" ? "✓ verified" : dns}
                </span>
              </span>
              <span style={{ display: "flex", gap: 8, alignItems: "center" }}>
                SSL{" "}
                <span className={`ui-badge ${ssl === "issued" ? "ok" : "warn"}`}>
                  {ssl === "issued" ? "✓ issued" : ssl}
                </span>
              </span>
              <button
                type="button"
                className="button button-outline button-sm"
                style={{ justifySelf: "start" }}
                disabled={checking}
                onClick={recheck}
              >
                <RefreshCcw size={14} className={checking ? "animate-spin" : ""} />
                {checking ? "Checking…" : "Re-check"}
              </button>
            </div>
          </Panel>
          <Panel title="Next steps">
            <div style={{ display: "grid", gap: 10 }}>
              {checklist.map(([k, label, to]) => (
                <label
                  key={k}
                  style={{
                    display: "flex",
                    gap: 10,
                    alignItems: "center",
                    fontSize: 14,
                    cursor: "pointer",
                  }}
                >
                  <input
                    type="checkbox"
                    checked={Boolean(steps[k])}
                    style={{ accentColor: "var(--primary)", width: 18, height: 18 }}
                    onChange={(e) => setSteps({ ...steps, [k]: e.target.checked })}
                  />
                  <span style={{ textDecoration: steps[k] ? "line-through" : undefined, flex: 1 }}>
                    {label}
                  </span>
                  {to !== "" ? (
                    <Link
                      to="/site/$storeId/$"
                      params={{ storeId: id, _splat: `admin/${to}` }}
                      search={{ s: undefined }}
                      className="ui-copy"
                    >
                      Go
                    </Link>
                  ) : (
                    <button
                      type="button"
                      className="ui-copy"
                      onClick={() => copy(url, "Link copied")}
                    >
                      Copy link
                    </button>
                  )}
                </label>
              ))}
            </div>
          </Panel>
          <Panel title="Take it with you">
            <div style={{ display: "grid", gap: 10 }}>
              <button
                type="button"
                className="button button-primary button-md"
                onClick={() => setExporting(true)}
              >
                <Download size={16} />
                Download website (.zip)
              </button>
              <button
                type="button"
                className="button button-outline button-md"
                onClick={() => {
                  downloadBlob(
                    new Blob([credsText], { type: "text/plain" }),
                    `${store.domain.name}-admin-credentials.txt`,
                  );
                  toast.success("Credentials downloaded");
                }}
              >
                <Download size={16} />
                Download credentials (.txt)
              </button>
              <button
                type="button"
                className="button button-outline button-md"
                onClick={() => void sendMail()}
              >
                <Mail size={16} />
                Send credentials by email
              </button>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <Link to="/create" className="button button-ghost button-sm">
                  <Plus size={14} />
                  Create another store
                </Link>
                <Link to="/stores" className="button button-ghost button-sm">
                  View all my stores
                </Link>
              </div>
            </div>
          </Panel>
        </div>
      </div>
      {email ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Email preview"
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 150,
            background: "rgb(10 10 10 / .5)",
            display: "grid",
            placeItems: "center",
            padding: 16,
          }}
          onClick={() => setEmail(false)}
        >
          <div
            className="ui-panel"
            style={{ width: "min(100%, 520px)", display: "grid", gap: 12 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <strong>Email sent (simulated)</strong>
              <button
                type="button"
                className="bf-ibtn"
                aria-label="Close"
                onClick={() => setEmail(false)}
              >
                <X size={16} />
              </button>
            </div>
            <div className="lab-box" style={{ fontSize: 13, display: "grid", gap: 6 }}>
              <span className="muted">To: {mailedTo ?? adminEmail}</span>
              <strong>Welcome to {store.identity.name}. Your admin details</strong>
              <span>
                Your store is live at {url}. Sign in at {url}/admin with this email. For security
                your password is not included here.
              </span>
            </div>
            <button
              type="button"
              className="button button-primary button-md"
              onClick={() => {
                setEmail(false);
                toast.success(`Email sent to ${mailedTo ?? adminEmail}`);
              }}
            >
              Done
            </button>
          </div>
        </div>
      ) : null}
      {exporting ? <ExportModal store={store} onClose={() => setExporting(false)} /> : null}
    </div>
  );
}
