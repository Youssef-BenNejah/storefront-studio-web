import { platformApi } from "@/api/platformExtras";
import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { authApi, type TwoFactorSetup } from "@/api/auth";
import { describeError, fieldErrors } from "@/api/client";
import { useAuth, refreshUser, PASSWORD_HINT, PASSWORD_RULE } from "@/lib/auth/session";
import { passwordStrength } from "@/lib/auth/password";
import { useApiStores, useDeleteStore } from "@/api/stores";
import { usePaymentMethods } from "@/api/reference";
import { CASH_ONLY_NOTE, acceptedPayments, togglePayment } from "@/lib/data/payments";
import {
  settingsApi,
  teamApi,
  useAuditLog,
  useSecurity,
  useSettings,
  useSettingsMutation,
  useStaticPages,
  useTeam,
  useTeamMutation,
  type ApiPage,
  type Role,
  type TeamMember,
} from "@/api/admin";
import {
  AccountCard,
  LocaleCard,
  StoreOverviewCard,
  StorefrontTextCard,
  WordingCard,
} from "./Extras";
import { F, Modal, Pill, Skeleton, dateTimeFmt, type PageProps } from "./shared";

const toggle = (list: string[], v: string) =>
  list.includes(v) ? list.filter((x) => x !== v) : [...list, v];

const num = (v: string) => (v.trim() === "" ? 0 : Number(v));

/** R-01..R-06, R-10..R-14, R-20/R-21, A-08 and A-14..A-18 on one page. Sections a role may not use are not shown. */
export function ApiSettingsPage({ store, storeId }: PageProps) {
  const settings = useSettings(storeId);
  const stores = useApiStores();
  const role = stores.data?.find((s) => s.id === storeId)?.role;
  if (settings.isPending || stores.isPending)
    return (
      <div className="ad-page">
        <Skeleton rows={4} />
      </div>
    );
  if (settings.isError || !settings.data)
    return (
      <div className="ad-page">
        <div className="ad-empty">
          <b style={{ fontSize: 18, color: "var(--ad-text)" }}>Could not load the settings</b>
          <span>{describeError(settings.error)}</span>
          <button type="button" className="ad-btn primary" onClick={() => void settings.refetch()}>
            Try again
          </button>
        </div>
      </div>
    );
  const canEdit = role === "OWNER" || role === "MANAGER";
  const isOwner = role === "OWNER";
  return (
    <div className="ad-page">
      <h1 className="ad-h1">Settings</h1>
      {!canEdit ? (
        <div className="ad-card ad-sub" role="note">
          You have read-only access to this store ({role?.toLowerCase() ?? "support"}).
        </div>
      ) : null}
      <StoreOverviewCard storeId={storeId} store={store} />
      <DetailsCard storeId={storeId} initial={settings.data.identity} canEdit={canEdit} />
      {canEdit ? <LocaleCard storeId={storeId} store={store} /> : null}
      {canEdit ? <StorefrontTextCard storeId={storeId} store={store} /> : null}
      {canEdit ? <WordingCard storeId={storeId} store={store} /> : null}
      <CommerceCard storeId={storeId} initial={settings.data.settings} canEdit={canEdit} />
      <PagesCard
        storeId={storeId}
        footerText={settings.data.settings.footerText ?? ""}
        notificationEmail={settings.data.settings.notificationEmail ?? ""}
        canEdit={canEdit}
      />
      {isOwner ? <TeamCard storeId={storeId} /> : null}
      <SecurityCard storeId={storeId} isOwner={isOwner} />
      {isOwner ? <AuditCard storeId={storeId} /> : null}
      {isOwner ? <DangerCard storeId={storeId} name={store.identity.name} /> : null}
    </div>
  );
}

// ---------------------------------------------------------------- store details (F-04)

function DetailsCard({
  storeId,
  initial,
  canEdit,
}: {
  storeId: string;
  initial: { name: string; slogan: string; email: string; phone: string };
  canEdit: boolean;
}) {
  const [v, setV] = useState({
    name: initial.name,
    slogan: initial.slogan ?? "",
    email: initial.email ?? "",
    phone: initial.phone ?? "",
  });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const save = useSettingsMutation(storeId, (body: typeof v) =>
    settingsApi.identity(storeId, body),
  );
  return (
    <div className="ad-card" style={{ display: "grid", gap: 14 }}>
      <h3>Store details</h3>
      <div className="ad-grid g2">
        <F label="Store name" error={errs["name"]}>
          <input
            className="ad-input"
            value={v.name}
            disabled={!canEdit}
            onChange={(e) => setV({ ...v, name: e.target.value })}
          />
        </F>
        <F label="Slogan" error={errs["slogan"]}>
          <input
            className="ad-input"
            value={v.slogan}
            disabled={!canEdit}
            onChange={(e) => setV({ ...v, slogan: e.target.value })}
          />
        </F>
        <F label="Contact email" error={errs["email"]}>
          <input
            className="ad-input"
            type="email"
            value={v.email}
            disabled={!canEdit}
            onChange={(e) => setV({ ...v, email: e.target.value })}
          />
        </F>
        <F label="Phone" error={errs["phone"]}>
          <input
            className="ad-input"
            value={v.phone}
            disabled={!canEdit}
            onChange={(e) => setV({ ...v, phone: e.target.value })}
          />
        </F>
      </div>
      {canEdit ? (
        <div>
          <button
            type="button"
            className="ad-btn primary"
            disabled={save.isPending}
            onClick={() => {
              setErrs({});
              save.mutate(v, {
                onSuccess: () => toast.success("Store details saved"),
                onError: (err) => {
                  setErrs(fieldErrors(err));
                  toast.error(describeError(err));
                },
              });
            }}
          >
            Save details
          </button>
        </div>
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------- shipping, tax, payments (R-03)

function CommerceCard({
  storeId,
  initial,
  canEdit,
}: {
  storeId: string;
  initial: {
    taxRate: number;
    shippingFlatRate: number;
    freeShippingOver: number;
    pickupEnabled: boolean;
    paymentMethods: string[];
    checkoutStyle: "one-page" | "three-step";
  };
  canEdit: boolean;
}) {
  const paymentMethodRefs = usePaymentMethods();
  const paymentMethods = paymentMethodRefs.map((m) => m.id);
  const [v, setV] = useState(initial);
  // stores saved before online payment was switched off may still list Card
  const accepted = acceptedPayments(v.paymentMethods, paymentMethods);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const save = useSettingsMutation(storeId, () =>
    settingsApi.commerce(storeId, {
      taxRate: v.taxRate,
      shippingFlatRate: v.shippingFlatRate,
      freeShippingOver: v.freeShippingOver,
      pickupEnabled: v.pickupEnabled,
      paymentMethods: accepted,
      checkoutStyle: v.checkoutStyle,
    }),
  );
  return (
    <div className="ad-card" style={{ display: "grid", gap: 14 }}>
      <h3>Shipping, tax & payments</h3>
      <div className="ad-grid g4">
        <F label="Tax rate (%)" error={errs["taxRate"]}>
          <input
            className="ad-input"
            type="number"
            min="0"
            max="40"
            step="0.5"
            value={v.taxRate}
            disabled={!canEdit}
            onChange={(e) => setV({ ...v, taxRate: num(e.target.value) })}
          />
        </F>
        <F label="Flat shipping" error={errs["shippingFlatRate"]}>
          <input
            className="ad-input"
            type="number"
            min="0"
            value={v.shippingFlatRate}
            disabled={!canEdit}
            onChange={(e) => setV({ ...v, shippingFlatRate: num(e.target.value) })}
          />
        </F>
        <F label="Free shipping over" error={errs["freeShippingOver"]}>
          <input
            className="ad-input"
            type="number"
            min="0"
            value={v.freeShippingOver}
            disabled={!canEdit}
            onChange={(e) => setV({ ...v, freeShippingOver: num(e.target.value) })}
          />
        </F>
      </div>
      <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <input
          type="checkbox"
          checked={v.pickupEnabled}
          disabled={!canEdit}
          onChange={(e) => setV({ ...v, pickupEnabled: e.target.checked })}
        />
        Offer store pickup
      </label>
      <div className="ad-field">
        <span>Payment methods</span>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {paymentMethods.map((m) => (
            <button
              key={m}
              type="button"
              className="ad-btn sm"
              aria-pressed={accepted.includes(m)}
              disabled={!canEdit}
              style={
                accepted.includes(m)
                  ? { background: "var(--ad-accent)", color: "var(--ad-accent-fg)" }
                  : undefined
              }
              onClick={() => setV({ ...v, paymentMethods: togglePayment(accepted, m) })}
            >
              {m}
            </button>
          ))}
        </div>
        {paymentMethodRefs.some((m) => m.online) ? null : (
          <span className="ad-sub">{CASH_ONLY_NOTE}</span>
        )}
        {errs["paymentMethods"] ? (
          <span className="ad-err" role="alert">
            {errs["paymentMethods"]}
          </span>
        ) : null}
      </div>
      <div className="ad-field">
        <span>Checkout</span>
        <div className="ad-seg" style={{ justifySelf: "start" }}>
          {(["one-page", "three-step"] as const).map((c) => (
            <button
              key={c}
              type="button"
              aria-pressed={v.checkoutStyle === c}
              disabled={!canEdit}
              onClick={() => setV({ ...v, checkoutStyle: c })}
            >
              {c === "one-page" ? "One page" : "3 steps"}
            </button>
          ))}
        </div>
      </div>
      {canEdit ? (
        <div>
          <button
            type="button"
            className="ad-btn primary"
            disabled={save.isPending}
            onClick={() => {
              setErrs({});
              save.mutate(undefined, {
                onSuccess: () => toast.success("Settings saved. Checkout uses them right away."),
                onError: (err) => {
                  setErrs(fieldErrors(err));
                  toast.error(describeError(err));
                },
              });
            }}
          >
            Save settings
          </button>
        </div>
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------- footer, pages (R-02, R-04..R-06)

function PagesCard({
  storeId,
  footerText,
  notificationEmail,
  canEdit,
}: {
  storeId: string;
  footerText: string;
  notificationEmail: string;
  canEdit: boolean;
}) {
  const pages = useStaticPages(storeId);
  const [general, setGeneral] = useState({ footerText, notificationEmail });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const saveGeneral = useSettingsMutation(storeId, () => settingsApi.general(storeId, general));
  const saveOrder = useSettingsMutation(storeId, (ids: string[]) =>
    settingsApi.order(storeId, ids),
  );
  const [editing, setEditing] = useState<ApiPage | null>(null);
  const list = pages.data ?? [];
  const visibleIds = list.filter((p) => p.visible).map((p) => p.id);
  const move = (id: string, delta: number) => {
    const ids = [...visibleIds];
    const i = ids.indexOf(id);
    const j = i + delta;
    if (i < 0 || j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j]!, ids[i]!];
    saveOrder.mutate(ids, { onError: (err) => toast.error(describeError(err)) });
  };
  return (
    <div className="ad-card" style={{ display: "grid", gap: 14 }}>
      <h3>Footer & pages</h3>
      <div className="ad-grid g2">
        <F label="Footer text" error={errs["footerText"]}>
          <input
            className="ad-input"
            value={general.footerText}
            disabled={!canEdit}
            onChange={(e) => setGeneral({ ...general, footerText: e.target.value })}
          />
        </F>
        <F label="Notification email" error={errs["notificationEmail"]}>
          <input
            className="ad-input"
            type="email"
            value={general.notificationEmail}
            disabled={!canEdit}
            onChange={(e) => setGeneral({ ...general, notificationEmail: e.target.value })}
          />
        </F>
      </div>
      {canEdit ? (
        <div>
          <button
            type="button"
            className="ad-btn"
            disabled={saveGeneral.isPending}
            onClick={() => {
              setErrs({});
              saveGeneral.mutate(undefined, {
                onSuccess: () => toast.success("Saved"),
                onError: (err) => {
                  setErrs(fieldErrors(err));
                  toast.error(describeError(err));
                },
              });
            }}
          >
            Save footer
          </button>
        </div>
      ) : null}
      <div className="ad-field">
        <span>Pages shown in your footer (first = first in the footer)</span>
        {pages.isPending ? <span className="ad-sub">Loading…</span> : null}
        <div style={{ display: "grid", gap: 6 }}>
          {list.map((p) => (
            <div key={p.id} style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13 }}>
              <label style={{ display: "flex", gap: 8, alignItems: "center", flex: 1 }}>
                <input
                  type="checkbox"
                  checked={p.visible}
                  disabled={!canEdit}
                  aria-label={`Show ${p.title}`}
                  onChange={() =>
                    saveOrder.mutate(
                      p.visible ? visibleIds.filter((x) => x !== p.id) : [...visibleIds, p.id],
                      { onError: (err) => toast.error(describeError(err)) },
                    )
                  }
                />
                <b>{p.title}</b>
                {p.title !== p.name ? <span className="ad-sub">({p.name})</span> : null}
              </label>
              {canEdit && p.visible ? (
                <>
                  <button
                    type="button"
                    className="ad-ic"
                    aria-label={`Move ${p.title} up`}
                    onClick={() => move(p.id, -1)}
                  >
                    <ArrowUp size={14} />
                  </button>
                  <button
                    type="button"
                    className="ad-ic"
                    aria-label={`Move ${p.title} down`}
                    onClick={() => move(p.id, 1)}
                  >
                    <ArrowDown size={14} />
                  </button>
                </>
              ) : null}
              <button type="button" className="ad-btn sm" onClick={() => setEditing(p)}>
                {canEdit ? "Edit" : "View"}
              </button>
            </div>
          ))}
        </div>
      </div>
      {editing ? (
        <PageEditor
          storeId={storeId}
          page={editing}
          canEdit={canEdit}
          onClose={() => setEditing(null)}
        />
      ) : null}
    </div>
  );
}

function PageEditor({
  storeId,
  page,
  canEdit,
  onClose,
}: {
  storeId: string;
  page: ApiPage;
  canEdit: boolean;
  onClose: () => void;
}) {
  const [title, setTitle] = useState(page.title);
  const [content, setContent] = useState(page.content ?? "");
  const [err, setErr] = useState("");
  const save = useSettingsMutation(storeId, () =>
    settingsApi.savePage(storeId, page.id, { title, content }),
  );
  return (
    <Modal title={`${page.name} page`} onClose={onClose}>
      <F label="Title" error={err}>
        <input
          className="ad-input"
          value={title}
          disabled={!canEdit}
          onChange={(e) => setTitle(e.target.value)}
        />
      </F>
      <F label="Content (basic HTML: headings, paragraphs, lists, links)">
        <textarea
          className="ad-input"
          rows={8}
          value={content}
          disabled={!canEdit}
          onChange={(e) => setContent(e.target.value)}
        />
      </F>
      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
        <button type="button" className="ad-btn" onClick={onClose}>
          Close
        </button>
        {canEdit ? (
          <button
            type="button"
            className="ad-btn primary"
            disabled={save.isPending}
            onClick={() =>
              save.mutate(undefined, {
                onSuccess: () => {
                  toast.success("Page saved");
                  onClose();
                },
                onError: (e) => setErr(describeError(e)),
              })
            }
          >
            Save page
          </button>
        ) : null}
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------- team (R-10..R-14) + R-21

const roleLabel = (r: Role) => r[0] + r.slice(1).toLowerCase();

function TeamCard({ storeId }: { storeId: string }) {
  const team = useTeam(storeId);
  const security = useSecurity(storeId);
  const invite = useTeamMutation(storeId, (i: { email: string; role: "MANAGER" | "SUPPORT" }) =>
    teamApi.invite(storeId, i.email, i.role),
  );
  const setRole = useTeamMutation(storeId, (i: { id: string; role: Role }) =>
    teamApi.setRole(storeId, i.id, i.role),
  );
  const remove = useTeamMutation(storeId, (id: string) => teamApi.remove(storeId, id));
  const resend = useTeamMutation(storeId, (id: string) => teamApi.resend(storeId, id));
  const requireTwoFactor = useTeamMutation(storeId, (required: boolean) =>
    teamApi.requireTwoFactor(storeId, required),
  );
  const [email, setEmail] = useState("");
  const [role, setNewRole] = useState<"MANAGER" | "SUPPORT">("SUPPORT");
  const [err, setErr] = useState("");
  const [removing, setRemoving] = useState<TeamMember | null>(null);
  return (
    <div className="ad-card" style={{ display: "grid", gap: 12 }} data-testid="team-card">
      <h3>Team</h3>
      {team.isPending ? <span className="ad-sub">Loading…</span> : null}
      {(team.data ?? []).map((m) => (
        <div
          key={m.id}
          style={{
            display: "flex",
            justifyContent: "space-between",
            fontSize: 13,
            gap: 10,
            flexWrap: "wrap",
            alignItems: "center",
          }}
        >
          <span>
            <b>{m.name || m.email}</b> <span className="ad-sub">{m.email}</span>
            {m.status === "invited" ? (
              <>
                {" "}
                <Pill kind="warn">invited</Pill>
              </>
            ) : null}
          </span>
          <span style={{ display: "flex", gap: 6, alignItems: "center" }}>
            {m.status === "active" && m.role !== "OWNER" ? (
              <select
                className="ad-input"
                aria-label={`Role of ${m.email}`}
                value={m.role}
                onChange={(e) =>
                  setRole.mutate(
                    { id: m.id, role: e.target.value as Role },
                    {
                      onSuccess: () => toast.success("Role updated"),
                      onError: (er) => toast.error(describeError(er)),
                    },
                  )
                }
              >
                {(["MANAGER", "SUPPORT"] as const).map((r) => (
                  <option key={r} value={r}>
                    {roleLabel(r)}
                  </option>
                ))}
              </select>
            ) : (
              <Pill kind="ok">{roleLabel(m.role)}</Pill>
            )}
            {m.status === "invited" ? (
              <button
                type="button"
                className="ad-btn sm"
                onClick={() =>
                  resend.mutate(m.id, {
                    onSuccess: () => toast.success("Invitation sent again"),
                    onError: (er) => toast.error(describeError(er)),
                  })
                }
              >
                Resend
              </button>
            ) : null}
            {m.role !== "OWNER" ? (
              <button
                type="button"
                className="ad-ic"
                aria-label={`Remove ${m.email}`}
                onClick={() => setRemoving(m)}
              >
                <Trash2 size={14} />
              </button>
            ) : null}
          </span>
        </div>
      ))}
      <form
        style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "end" }}
        onSubmit={(e) => {
          e.preventDefault();
          setErr("");
          invite.mutate(
            { email: email.trim(), role },
            {
              onSuccess: () => {
                toast.success(`Invitation sent to ${email.trim()}`);
                setEmail("");
              },
              onError: (er) => setErr(fieldErrors(er)["email"] ?? describeError(er)),
            },
          );
        }}
      >
        <F label="Invite by email" error={err}>
          <input
            className="ad-input"
            type="email"
            required
            value={email}
            placeholder="name@example.com"
            onChange={(e) => setEmail(e.target.value)}
          />
        </F>
        <F label="Role">
          <select
            className="ad-input"
            value={role}
            onChange={(e) => setNewRole(e.target.value as "MANAGER" | "SUPPORT")}
          >
            <option value="MANAGER">Manager</option>
            <option value="SUPPORT">Support</option>
          </select>
        </F>
        <button type="submit" className="ad-btn primary" disabled={invite.isPending}>
          Send invitation
        </button>
      </form>
      <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <input
          type="checkbox"
          checked={security.data?.twoFactorRequired ?? false}
          disabled={requireTwoFactor.isPending || !security.data}
          onChange={(e) =>
            requireTwoFactor.mutate(e.target.checked, {
              onSuccess: () => toast.success("Saved"),
              onError: (er) => toast.error(describeError(er)),
            })
          }
        />
        Require two-factor sign-in for this store
        {security.data && !security.data.ownerTwoFactorEnabled ? (
          <span className="ad-sub">(turn it on for your own account first)</span>
        ) : null}
      </label>
      {removing ? (
        <Modal title={`Remove ${removing.email}?`} onClose={() => setRemoving(null)}>
          <p className="ad-sub" style={{ margin: 0 }}>
            {removing.status === "invited"
              ? "The invitation is cancelled."
              : "They lose access to this store right away."}
          </p>
          <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
            <button type="button" className="ad-btn" onClick={() => setRemoving(null)}>
              Cancel
            </button>
            <button
              type="button"
              className="ad-btn primary"
              style={{ background: "#dc2626" }}
              onClick={() =>
                remove.mutate(removing.id, {
                  onSuccess: () => {
                    toast.success("Removed");
                    setRemoving(null);
                  },
                  onError: (er) => {
                    toast.error(describeError(er));
                    setRemoving(null);
                  },
                })
              }
            >
              Remove
            </button>
          </div>
        </Modal>
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------- security: 2FA + password

function SecurityCard({ storeId, isOwner }: { storeId: string; isOwner: boolean }) {
  const { user } = useAuth();
  const security = useSecurity(storeId, isOwner);
  const enabled = user?.twoFactorEnabled ?? false;
  const [setup, setSetup] = useState<TwoFactorSetup | null>(null);
  const [code, setCode] = useState("");
  const [codes, setCodes] = useState<string[] | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [disabling, setDisabling] = useState(false);
  const start = async () => {
    setBusy(true);
    setErr("");
    try {
      setSetup(await authApi.twoFactorSetup());
      setCode("");
    } catch (e) {
      toast.error(describeError(e));
    } finally {
      setBusy(false);
    }
  };
  const enable = async () => {
    setBusy(true);
    setErr("");
    try {
      const res = await authApi.enableTwoFactor(code.replace(/\s/g, ""));
      setCodes(res.recoveryCodes);
      setSetup(null);
      await refreshUser();
      toast.success("Two-factor authentication is on");
    } catch (e) {
      setErr(describeError(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <div className="ad-card" style={{ display: "grid", gap: 12 }} data-testid="security-card">
        <h3>Two-factor authentication</h3>
        <span className="ad-sub">
          {enabled
            ? "Your account asks for a code from your authenticator app at sign-in."
            : "Add a second step at sign-in with an authenticator app (Google Authenticator, 1Password, Authy…)."}
        </span>
        {enabled ? (
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            <Pill kind="ok">On</Pill>
            <button type="button" className="ad-btn" onClick={() => setDisabling(true)}>
              Turn off
            </button>
          </div>
        ) : !setup ? (
          <div>
            <button
              type="button"
              className="ad-btn primary"
              disabled={busy}
              onClick={() => void start()}
            >
              Set up two-factor
            </button>
          </div>
        ) : (
          <div style={{ display: "grid", gap: 10, maxWidth: 360 }}>
            <img
              alt="Two-factor QR code"
              width={180}
              height={180}
              style={{ background: "#fff", padding: 6, borderRadius: 8 }}
              src={`data:image/png;base64,${setup.qrPngBase64}`}
            />
            <span className="ad-sub">
              Can’t scan? Enter this key by hand: <code>{setup.secret}</code>
            </span>
            <F label="6-digit code from the app" error={err}>
              <input
                className="ad-input"
                inputMode="numeric"
                autoComplete="one-time-code"
                value={code}
                onChange={(e) => setCode(e.target.value)}
              />
            </F>
            <div style={{ display: "flex", gap: 8 }}>
              <button
                type="button"
                className="ad-btn primary"
                disabled={busy || code.replace(/\s/g, "").length < 6}
                onClick={() => void enable()}
              >
                Turn on
              </button>
              <button type="button" className="ad-btn" onClick={() => setSetup(null)}>
                Cancel
              </button>
            </div>
          </div>
        )}
        {isOwner && security.data ? (
          <div className="ad-sub">
            Active sessions: {security.data.sessions.length}.{" "}
            {security.data.sessions.map((s) => s.deviceLabel).join(", ")}
          </div>
        ) : null}
      </div>
      <PasswordCard storeId={storeId} />
      <AccountCard />
      {codes ? <RecoveryCodes codes={codes} onClose={() => setCodes(null)} /> : null}
      {disabling ? (
        <DisableTwoFactor
          onClose={() => setDisabling(false)}
          onDone={() => {
            setDisabling(false);
            void refreshUser();
          }}
        />
      ) : null}
    </>
  );
}

function RecoveryCodes({ codes, onClose }: { codes: string[]; onClose: () => void }) {
  const [saved, setSaved] = useState(false);
  return (
    <Modal title="Save your recovery codes" onClose={() => (saved ? onClose() : undefined)}>
      <p className="ad-sub" style={{ margin: 0 }}>
        Each code works once if you lose your phone. They are shown only now, so store them
        somewhere safe.
      </p>
      <ul
        data-testid="recovery-codes"
        style={{
          listStyle: "none",
          margin: 0,
          padding: 0,
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: 6,
          fontFamily: "monospace",
        }}
      >
        {codes.map((c) => (
          <li key={c}>{c}</li>
        ))}
      </ul>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button
          type="button"
          className="ad-btn"
          onClick={() => {
            void navigator.clipboard?.writeText(codes.join("\n"));
            toast.success("Copied");
          }}
        >
          Copy
        </button>
      </div>
      <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <input type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} />I
        saved them
      </label>
      <div style={{ display: "flex", justifyContent: "flex-end" }}>
        <button type="button" className="ad-btn primary" disabled={!saved} onClick={onClose}>
          Done
        </button>
      </div>
    </Modal>
  );
}

function DisableTwoFactor({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [recovery, setRecovery] = useState(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <Modal title="Turn off two-factor?" onClose={onClose}>
      <F label="Your password">
        <input
          className="ad-input"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </F>
      <F label={recovery ? "Recovery code" : "Code from your app"} error={err}>
        <input
          className="ad-input"
          autoComplete="one-time-code"
          value={code}
          onChange={(e) => setCode(e.target.value)}
        />
      </F>
      <button
        type="button"
        style={{ background: "none", border: 0, color: "var(--ad-accent)", justifySelf: "start" }}
        onClick={() => {
          setRecovery(!recovery);
          setCode("");
        }}
      >
        {recovery ? "Use an app code" : "Use a recovery code"}
      </button>
      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
        <button type="button" className="ad-btn" onClick={onClose}>
          Cancel
        </button>
        <button
          type="button"
          className="ad-btn primary"
          disabled={busy || !password || !code}
          onClick={async () => {
            setBusy(true);
            setErr("");
            try {
              await authApi.disableTwoFactor(
                password,
                recovery ? { recoveryCode: code.trim() } : { code: code.replace(/\s/g, "") },
              );
              toast.success("Two-factor authentication is off");
              onDone();
            } catch (e) {
              setErr(describeError(e));
            } finally {
              setBusy(false);
            }
          }}
        >
          Turn off
        </button>
      </div>
    </Modal>
  );
}

function PasswordCard({ storeId }: { storeId: string }) {
  const [pw, setPw] = useState({ cur: "", next: "", again: "" });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  return (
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
      <F label="Repeat new password" error={err}>
        <input
          className="ad-input"
          type="password"
          autoComplete="new-password"
          value={pw.again}
          onChange={(e) => setPw({ ...pw, again: e.target.value })}
        />
      </F>
      <div>
        <button
          type="button"
          className="ad-btn primary"
          disabled={busy}
          onClick={async () => {
            setErr("");
            if (!PASSWORD_RULE.test(pw.next)) return setErr(PASSWORD_HINT);
            if (pw.next !== pw.again) return setErr("The new passwords do not match");
            setBusy(true);
            try {
              await platformApi.changePassword(storeId, pw.cur, pw.next); // R-22, the store-scoped A-08
              setPw({ cur: "", next: "", again: "" });
              toast.success("Password changed. Your other devices were signed out.");
            } catch (e) {
              setErr(fieldErrors(e)["newPassword"] ?? describeError(e));
            } finally {
              setBusy(false);
            }
          }}
        >
          Update password
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- audit log (S-06)

function AuditCard({ storeId }: { storeId: string }) {
  const [page, setPage] = useState(1);
  const log = useAuditLog(storeId, true, page);
  useEffect(() => setPage(1), [storeId]);
  const d = log.data;
  return (
    <div className="ad-card" style={{ display: "grid", gap: 10 }}>
      <h3>Audit log</h3>
      {log.isPending ? <span className="ad-sub">Loading…</span> : null}
      {d && d.items.length === 0 ? <span className="ad-sub">Nothing recorded yet.</span> : null}
      <div className="ad-tablewrap">
        <table className="ad-table">
          <tbody>
            {(d?.items ?? []).map((e) => (
              <tr key={e.id}>
                <td>
                  <b>{e.action.replace(/_/g, " ").toLowerCase()}</b>
                  <div className="ad-sub">{e.actorName ?? e.actorEmail ?? "system"}</div>
                </td>
                <td>{dateTimeFmt(Date.parse(e.at))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {d && d.totalPages > 1 ? (
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <button
            type="button"
            className="ad-btn sm"
            disabled={page <= 1}
            onClick={() => setPage(page - 1)}
          >
            Previous
          </button>
          <span className="ad-sub">
            Page {d.page} of {d.totalPages}
          </span>
          <button
            type="button"
            className="ad-btn sm"
            disabled={page >= d.totalPages}
            onClick={() => setPage(page + 1)}
          >
            Next
          </button>
        </div>
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------- danger zone (F-07)

function DangerCard({ storeId, name }: { storeId: string; name: string }) {
  const remove = useDeleteStore();
  const [open, setOpen] = useState(false);
  const [confirmName, setConfirmName] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  return (
    <div className="ad-card" style={{ display: "grid", gap: 10, borderColor: "#fca5a5" }}>
      <h3 style={{ color: "#dc2626" }}>Danger zone</h3>
      <span className="ad-sub">
        Deleting this store removes it, its products, orders and customers.
      </span>
      <div>
        <button type="button" className="ad-btn danger" onClick={() => setOpen(true)}>
          <Trash2 size={14} />
          Delete this store
        </button>
      </div>
      {open ? (
        <Modal title={`Delete ${name}?`} onClose={() => setOpen(false)}>
          <p className="ad-sub" style={{ margin: 0 }}>
            Type the store name and your password. This can’t be undone.
          </p>
          <F label="Store name">
            <input
              className="ad-input"
              placeholder={name}
              value={confirmName}
              onChange={(e) => setConfirmName(e.target.value)}
            />
          </F>
          <F label="Your password" error={err}>
            <input
              className="ad-input"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </F>
          <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
            <button type="button" className="ad-btn" onClick={() => setOpen(false)}>
              Cancel
            </button>
            <button
              type="button"
              className="ad-btn primary"
              style={{ background: "#dc2626" }}
              disabled={confirmName !== name || !password || remove.isPending}
              onClick={() =>
                remove.mutate(
                  { id: storeId, confirmName, password },
                  {
                    onSuccess: () => {
                      toast.success("Store deleted");
                      window.location.assign("/stores");
                    },
                    onError: (e) => setErr(describeError(e)),
                  },
                )
              }
            >
              Delete store
            </button>
          </div>
        </Modal>
      ) : null}
    </div>
  );
}
