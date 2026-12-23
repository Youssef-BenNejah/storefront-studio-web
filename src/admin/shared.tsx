import { ErrorLottie, Lottie, type LottieName } from "@/components/lottie/Lottie";
import { useEffect, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import type { Store } from "@/types/store";
import { formatMoney } from "@/lib/i18n/dictionaries";

export interface PageProps {
  store: Store;
  storeId: string;
  go: (p: string) => void;
  compact: boolean;
}

export const money = (store: Store, n: number) => formatMoney(n, store.identity.currency, "en");
export const dateFmt = (t: number) =>
  new Date(t).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
export const dateTimeFmt = (t: number) =>
  new Date(t).toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });

/** Simulated network latency (300–600ms) so skeletons are visible. */
export function useLatency(key: string) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setReady(false);
    const t = window.setTimeout(() => setReady(true), 300 + Math.random() * 300);
    return () => window.clearTimeout(t);
  }, [key]);
  return ready;
}

export function Skeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div style={{ display: "grid", gap: 14 }} aria-busy="true" aria-label="Loading">
      <div className="ad-grid g4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="ad-skel" style={{ height: 88 }} />
        ))}
      </div>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="ad-skel" style={{ height: 44 }} />
      ))}
    </div>
  );
}

export function PageHead({
  title,
  sub,
  actions,
}: {
  title: string;
  sub?: string;
  actions?: ReactNode;
}) {
  return (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        gap: 12,
        alignItems: "end",
        flexWrap: "wrap",
      }}
    >
      <div>
        <h1 className="ad-h1">{title}</h1>
        {sub ? <p className="ad-sub">{sub}</p> : null}
      </div>
      {actions ? <div className="ad-toolbar">{actions}</div> : null}
    </div>
  );
}

export function Pill({ kind, children }: { kind: string; children: ReactNode }) {
  return <span className={`pill ${kind}`}>{children}</span>;
}

export function Drawer({
  title,
  onClose,
  children,
  footer,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
}) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onClose]);
  return (
    <div
      className="ad-overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="ad-drawer" role="dialog" aria-modal="true" aria-label={title}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <h2 style={{ margin: 0, fontSize: 18 }}>{title}</h2>
          <button type="button" className="ad-ic" aria-label="Close" onClick={onClose}>
            <X size={18} />
          </button>
        </div>
        {children}
        {footer ? (
          <div
            style={{
              display: "flex",
              gap: 8,
              justifyContent: "flex-end",
              position: "sticky",
              bottom: -22,
              background: "var(--ad-card)",
              padding: "12px 0",
            }}
          >
            {footer}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onClose]);
  return (
    <div
      className="ad-overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="ad-modal" role="dialog" aria-modal="true" aria-label={title}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <h2 style={{ margin: 0, fontSize: 18 }}>{title}</h2>
          <button type="button" className="ad-ic" aria-label="Close" onClick={onClose}>
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Confirm({
  title,
  text,
  action,
  onYes,
  onNo,
}: {
  title: string;
  text: string;
  action: string;
  onYes: () => void;
  onNo: () => void;
}) {
  return (
    <Modal title={title} onClose={onNo}>
      <p className="ad-sub" style={{ margin: 0 }}>
        {text}
      </p>
      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
        <button type="button" className="ad-btn" onClick={onNo}>
          Cancel
        </button>
        <button
          type="button"
          className="ad-btn primary"
          style={{ background: "#dc2626" }}
          onClick={onYes}
        >
          {action}
        </button>
      </div>
    </Modal>
  );
}

export function F({
  label,
  error,
  children,
}: {
  label: string;
  error?: string | undefined;
  children: ReactNode;
}) {
  return (
    <label className="ad-field">
      <span>{label}</span>
      {children}
      {error ? (
        <span className="ad-err" role="alert">
          {error}
        </span>
      ) : null}
    </label>
  );
}

/** `art`: the drawing above the text; `null` for small panels. */
export function Empty({
  title,
  text,
  action,
  art = "empty-box",
}: {
  title: string;
  text: string;
  action?: ReactNode;
  art?: LottieName | null;
}) {
  return (
    <div className="ad-empty">
      {art === "error" ? <ErrorLottie /> : art ? <Lottie name={art} width={110} /> : null}
      <strong style={{ color: "var(--ad-text)" }}>{title}</strong>
      <span>{text}</span>
      {action}
    </div>
  );
}

export const orderStatuses = ["pending", "confirmed", "shipped", "delivered", "cancelled"] as const;
