import { useState } from "react";
import { CheckCircle2, Copy, Loader2, RefreshCcw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { useStudioStore } from "@/store/useStudioStore";
import { apiEnabled } from "@/api/client";
import { hashPassword, passwordStrength, verifyPassword } from "@/lib/auth/password";
import { ENABLED_PAYMENT_METHODS, acceptedPayments, togglePayment } from "@/lib/data/payments";
import { dnsRecords } from "@/lib/domain/validators";
import { Confirm, F, PageHead, Pill, Skeleton, useLatency, type PageProps } from "./shared";
import { ApiSettingsPage } from "./SettingsApi";
import { ApiDomainPage } from "./DomainApi";

export function DomainPage(props: PageProps) {
  return apiEnabled() ? <ApiDomainPage {...props} /> : <LocalDomainPage {...props} />;
}

function LocalDomainPage({ store, storeId }: PageProps) {
  const ready = useLatency("domain");
  const update = useStudioStore((s) => s.updateStore);
  const [busy, setBusy] = useState(false);
  const d = store.domain;
  if (!ready)
    return (
      <div className="ad-page">
        <Skeleton rows={3} />
      </div>
    );
  const recheck = () => {
    setBusy(true);
    window.setTimeout(() => {
      setBusy(false);
      update(storeId, (s) => ({
        ...s,
        domain: { ...s.domain, dnsStatus: "verified", sslStatus: "issued" },
      }));
      toast.success("Domain verified");
    }, 1500);
  };
  const copy = (t: string) => {
    void navigator.clipboard?.writeText(t);
    toast.success("Copied");
  };
  return (
    <div className="ad-page">
      <PageHead title="Domain" sub="Where customers find your store." />
      <div className="ad-card" style={{ display: "grid", gap: 14 }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            gap: 10,
            flexWrap: "wrap",
            alignItems: "center",
          }}
        >
          <div>
            <b style={{ fontSize: 18 }}>{d.name}</b>
            <div className="ad-sub">
              {d.mode === "bought-elsewhere"
                ? `Connected from ${d.registrar ?? "your registrar"}`
                : "Registered through Storefront Studio"}
            </div>
          </div>
          <button type="button" className="ad-btn" disabled={busy} onClick={recheck}>
            {busy ? <Loader2 size={14} className="animate-spin" /> : <RefreshCcw size={14} />}
            Re-check DNS & SSL
          </button>
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <Pill kind={d.dnsStatus === "verified" ? "ok" : "warn"}>
            {d.dnsStatus === "verified" ? <CheckCircle2 size={12} /> : null}DNS {d.dnsStatus}
          </Pill>
          <Pill kind={d.sslStatus === "issued" ? "ok" : "warn"}>SSL {d.sslStatus}</Pill>
          <Pill kind="ok">www → apex redirect</Pill>
          <Pill kind="ok">http → https</Pill>
        </div>
      </div>
      <div className="ad-card">
        <h3>DNS records</h3>
        <div className="ad-tablewrap">
          <table className="ad-table">
            <thead>
              <tr>
                <th>Type</th>
                <th>Host</th>
                <th>Value</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {dnsRecords.map((r) => (
                <tr key={r.host}>
                  <td>
                    <b>{r.type}</b>
                  </td>
                  <td>
                    <code>{r.host}</code>
                  </td>
                  <td>
                    <code>{r.value}</code>
                  </td>
                  <td style={{ textAlign: "end" }}>
                    <button
                      type="button"
                      className="ad-ic"
                      aria-label={`Copy ${r.type} value`}
                      onClick={() => copy(r.value)}
                    >
                      <Copy size={14} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function SettingsPage(props: PageProps) {
  return apiEnabled() ? <ApiSettingsPage {...props} /> : <LocalSettingsPage {...props} />;
}

function LocalSettingsPage({ store, storeId, go }: PageProps) {
  const ready = useLatency("settings");
  const update = useStudioStore((s) => s.updateStore);
  const del = useStudioStore((s) => s.deleteStore);
  const [id, setId] = useState({
    name: store.identity.name,
    slogan: store.identity.slogan,
    description: store.identity.description,
    email: store.identity.email,
    phone: store.identity.phone,
  });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [s, setS] = useState(store.settings);
  const [pw, setPw] = useState({ cur: "", next: "", again: "" });
  const [pwErr, setPwErr] = useState("");
  const [confirmDel, setConfirmDel] = useState(false);
  if (!ready)
    return (
      <div className="ad-page">
        <Skeleton rows={4} />
      </div>
    );
  const saveGeneral = () => {
    const r = z
      .object({
        name: z.string().trim().min(2, "Enter a name").max(40),
        email: z.string().email("Enter a valid email"),
      })
      .safeParse(id);
    const e: Record<string, string> = {};
    if (!r.success) for (const i of r.error.issues) e[String(i.path[0])] ??= i.message;
    setErrs(e);
    if (Object.keys(e).length) return;
    update(storeId, (x) => ({ ...x, identity: { ...x.identity, ...id } }));
    toast.success("Settings saved");
  };
  const saveCommerce = () => {
    update(storeId, (x) => ({ ...x, settings: { ...x.settings, ...s } }));
    toast.success("Settings saved");
  };
  const changePw = async () => {
    setPwErr("");
    if (!(await verifyPassword(pw.cur, store.admin.passwordHash))) {
      setPwErr("Your current password is incorrect");
      return;
    }
    if (pw.next.length < 8) {
      setPwErr("Use at least 8 characters");
      return;
    }
    if (pw.next !== pw.again) {
      setPwErr("The new passwords do not match");
      return;
    }
    const hash = await hashPassword(pw.next);
    update(storeId, (x) => ({
      ...x,
      admin: { ...x.admin, passwordHash: hash, initialPasswordPlain: "" },
    }));
    setPw({ cur: "", next: "", again: "" });
    toast.success("Password changed");
  };
  const toggle = (list: string[], v: string) =>
    list.includes(v) ? list.filter((x) => x !== v) : [...list, v];
  const legalIds = ["privacy", "terms", "shipping", "returns"];
  return (
    <div className="ad-page">
      <PageHead title="Settings" />
      <div className="ad-card" style={{ display: "grid", gap: 14 }}>
        <h3>Store details</h3>
        <div className="ad-grid g2">
          <F label="Store name" error={errs["name"]}>
            <input
              className="ad-input"
              value={id.name}
              onChange={(e) => setId({ ...id, name: e.target.value })}
            />
          </F>
          <F label="Slogan">
            <input
              className="ad-input"
              value={id.slogan}
              onChange={(e) => setId({ ...id, slogan: e.target.value })}
            />
          </F>
          <F label="Contact email" error={errs["email"]}>
            <input
              className="ad-input"
              type="email"
              value={id.email}
              onChange={(e) => setId({ ...id, email: e.target.value })}
            />
          </F>
          <F label="Phone">
            <input
              className="ad-input"
              value={id.phone}
              onChange={(e) => setId({ ...id, phone: e.target.value })}
            />
          </F>
        </div>
        <F label="Description">
          <textarea
            className="ad-input"
            rows={3}
            value={id.description}
            onChange={(e) => setId({ ...id, description: e.target.value })}
          />
        </F>
        <div>
          <button type="button" className="ad-btn primary" onClick={saveGeneral}>
            Save details
          </button>
        </div>
      </div>
      <div className="ad-card" style={{ display: "grid", gap: 14 }}>
        <h3>Shipping, tax & payments</h3>
        <div className="ad-grid g4">
          <F label="Tax rate (%)">
            <input
              className="ad-input"
              type="number"
              min="0"
              max="40"
              value={s.taxRate}
              onChange={(e) => setS({ ...s, taxRate: Number(e.target.value) })}
            />
          </F>
          <F label="Flat shipping">
            <input
              className="ad-input"
              type="number"
              min="0"
              value={s.shippingFlatRate}
              onChange={(e) => setS({ ...s, shippingFlatRate: Number(e.target.value) })}
            />
          </F>
          <F label="Free shipping over">
            <input
              className="ad-input"
              type="number"
              min="0"
              value={s.freeShippingOver}
              onChange={(e) => setS({ ...s, freeShippingOver: Number(e.target.value) })}
            />
          </F>
          <F label="Notification email">
            <input
              className="ad-input"
              type="email"
              value={s.notificationEmail}
              onChange={(e) => setS({ ...s, notificationEmail: e.target.value })}
            />
          </F>
        </div>
        <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <input
            type="checkbox"
            checked={s.pickupEnabled}
            onChange={(e) => setS({ ...s, pickupEnabled: e.target.checked })}
          />
          Offer store pickup
        </label>
        <div className="ad-field">
          <span>Payment methods</span>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {ENABLED_PAYMENT_METHODS.map((m) => (
              <button
                key={m}
                type="button"
                className="ad-btn sm"
                aria-pressed={s.paymentMethods.includes(m)}
                style={
                  s.paymentMethods.includes(m)
                    ? { background: "var(--ad-accent)", color: "var(--ad-accent-fg)" }
                    : undefined
                }
                onClick={() =>
                  setS({
                    ...s,
                    paymentMethods: togglePayment(acceptedPayments(s.paymentMethods), m),
                  })
                }
              >
                {m}
              </button>
            ))}
          </div>
        </div>
        <div className="ad-field">
          <span>Checkout</span>
          <div className="ad-seg" style={{ justifySelf: "start" }}>
            {(["one-page", "three-step"] as const).map((c) => (
              <button
                key={c}
                type="button"
                aria-pressed={s.checkoutStyle === c}
                onClick={() => setS({ ...s, checkoutStyle: c })}
              >
                {c === "one-page" ? "One page" : "3 steps"}
              </button>
            ))}
          </div>
        </div>
        <div className="ad-field">
          <span>Pages shown in your footer</span>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {["About", "Contact", "Shipping", "Returns", "Privacy", "Terms", "FAQ"].map((m) => (
              <button
                key={m}
                type="button"
                className="ad-btn sm"
                aria-pressed={s.pages.includes(m)}
                style={
                  s.pages.includes(m)
                    ? { background: "var(--ad-accent)", color: "var(--ad-accent-fg)" }
                    : undefined
                }
                onClick={() => setS({ ...s, pages: toggle(s.pages, m) })}
              >
                {m}
              </button>
            ))}
          </div>
        </div>
        {legalIds.map((l) => (
          <F key={l} label={`${l[0]!.toUpperCase()}${l.slice(1)} page text`}>
            <textarea
              className="ad-input"
              rows={2}
              value={s.legal[l] ?? ""}
              onChange={(e) => setS({ ...s, legal: { ...s.legal, [l]: e.target.value } })}
            />
          </F>
        ))}
        <F label="Footer text">
          <input
            className="ad-input"
            value={s.footerText}
            onChange={(e) => setS({ ...s, footerText: e.target.value })}
          />
        </F>
        <div>
          <button type="button" className="ad-btn primary" onClick={saveCommerce}>
            Save settings
          </button>
        </div>
      </div>
      <div className="ad-card" style={{ display: "grid", gap: 12 }}>
        <h3>Team</h3>
        {s.team.map((t) => (
          <div
            key={t.id}
            style={{ display: "flex", justifyContent: "space-between", fontSize: 13, gap: 10 }}
          >
            <span>
              <b>{t.name}</b> <span className="ad-sub">{t.email}</span>
            </span>
            <Pill kind="ok">{t.role}</Pill>
          </div>
        ))}
        <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <input
            type="checkbox"
            checked={s.twoFactor}
            onChange={(e) => {
              setS({ ...s, twoFactor: e.target.checked });
              update(storeId, (x) => ({
                ...x,
                settings: { ...x.settings, twoFactor: e.target.checked },
              }));
              toast.success(
                e.target.checked ? "Two-factor enabled (simulated)" : "Two-factor disabled",
              );
            }}
          />
          Require two-factor sign-in (simulated)
        </label>
      </div>
      <div className="ad-card" style={{ display: "grid", gap: 12, maxWidth: 520 }}>
        <h3>Change password</h3>
        <F label="Current password">
          <input
            className="ad-input"
            type="password"
            autoComplete="current-password"
            value={pw.cur}
            onChange={(e) => setPw({ ...pw, cur: e.target.value })}
          />
        </F>
        <F label="New password">
          <input
            className="ad-input"
            type="password"
            autoComplete="new-password"
            value={pw.next}
            onChange={(e) => setPw({ ...pw, next: e.target.value })}
          />
        </F>
        <div style={{ display: "flex", gap: 4 }} aria-label="Strength">
          {[1, 2, 3, 4].map((n) => (
            <i
              key={n}
              style={{
                flex: 1,
                height: 5,
                borderRadius: 9,
                background: n <= passwordStrength(pw.next) ? "#22c55e" : "var(--ad-line)",
              }}
            />
          ))}
        </div>
        <F label="Repeat new password" error={pwErr}>
          <input
            className="ad-input"
            type="password"
            autoComplete="new-password"
            value={pw.again}
            onChange={(e) => setPw({ ...pw, again: e.target.value })}
          />
        </F>
        <div>
          <button type="button" className="ad-btn primary" onClick={() => void changePw()}>
            Update password
          </button>
        </div>
      </div>
      <div className="ad-card" style={{ display: "grid", gap: 10, borderColor: "#fca5a5" }}>
        <h3 style={{ color: "#dc2626" }}>Danger zone</h3>
        <span className="ad-sub">
          Deleting this store removes it, its orders and its customers from this browser.
        </span>
        <div>
          <button type="button" className="ad-btn danger" onClick={() => setConfirmDel(true)}>
            <Trash2 size={14} />
            Delete this store
          </button>
        </div>
      </div>
      {confirmDel ? (
        <Confirm
          title={`Delete ${store.identity.name}?`}
          text="This can’t be undone."
          action="Delete store"
          onNo={() => setConfirmDel(false)}
          onYes={() => {
            del(storeId);
            toast.success("Store deleted");
            window.location.assign("/stores");
          }}
        />
      ) : null}
      <span hidden>{go.length}</span>
    </div>
  );
}
