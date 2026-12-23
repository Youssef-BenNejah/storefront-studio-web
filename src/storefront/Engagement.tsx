import { Lottie } from "@/components/lottie/Lottie";
import { useEffect, useState, type FormEvent } from "react";
import { Star } from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { shopperApi, engagementApi, shopperMessage, useProductReviews } from "@/api/shopper";
import { downloadBlob } from "@/lib/download";
import { useSf } from "./ctx";
import { SecHead } from "./sections";
import { ProductGrid } from "./cards";
import type { Product } from "@/types/store";

const EMAIL = /^\S+@\S+\.\S+$/;

function Empty({ title, text }: { title: string; text?: string }) {
  return (
    <div className="sf-empty">
      <Lottie name="empty-box" width={130} />
      <strong className="sf-h" style={{ color: "var(--store-text)", fontSize: "1.4em" }}>
        {title}
      </strong>
      {text ? <p>{text}</p> : null}
    </div>
  );
}

/** The shopper's account on the API (U-01..U-13): own session, own cookie, never the platform's. */
export function LiveAccount({ query }: { query: URLSearchParams }) {
  const { store, t, account, setAccount, go, wishlist, money, products } = useSf();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [erase, setErase] = useState<string | null>(null);
  const tab = query.get("tab") ?? "orders";
  const orders = useQuery({
    queryKey: ["shopper-orders", store.id, account?.email],
    queryFn: () => shopperApi.orders(store.id),
    enabled: Boolean(account),
  });

  if (!account) {
    const submit = async (e: FormEvent) => {
      e.preventDefault();
      setError("");
      setNote("");
      if (!EMAIL.test(form.email)) return setError(t.invalidEmail);
      if (mode === "register" && form.name.trim().length < 2) return setError(t.required);
      setBusy(true);
      try {
        if (mode === "register") {
          await shopperApi.register(store.id, {
            name: form.name.trim(),
            email: form.email.trim(),
            password: form.password,
          });
        }
        const me = await shopperApi.login(store.id, {
          email: form.email.trim(),
          password: form.password,
        });
        setAccount({ name: me.name, email: me.email });
        setForm({ name: "", email: "", password: "" });
      } catch (err) {
        setError(shopperMessage(err, t));
      } finally {
        setBusy(false);
      }
    };
    return (
      <div className="sf-wrap sf-page" style={{ maxWidth: 480 }}>
        <SecHead title={mode === "login" ? t.login : t.register} />
        <form className="sf-panel sf-form" noValidate onSubmit={submit}>
          {mode === "register" ? (
            <label className="sf-field">
              <span>{t.fullName}</span>
              <input
                className="sf-input"
                autoComplete="name"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </label>
          ) : null}
          <label className="sf-field">
            <span>{t.email}</span>
            <input
              className="sf-input"
              type="email"
              autoComplete="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </label>
          <label className="sf-field">
            <span>{t.password}</span>
            <input
              className="sf-input"
              type="password"
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
            />
            {mode === "register" ? (
              <span className="sf-muted" style={{ fontSize: ".8em" }}>
                {t.passwordHint}
              </span>
            ) : null}
          </label>
          {error ? (
            <span className="sf-error" role="alert">
              {error}
            </span>
          ) : null}
          {note ? <span role="status">{note}</span> : null}
          <button type="submit" className="sf-btn" disabled={busy}>
            {mode === "login" ? t.login : t.register}
          </button>
          <button
            type="button"
            className="sf-link"
            onClick={() => {
              setError("");
              setMode(mode === "login" ? "register" : "login");
            }}
          >
            {mode === "login" ? t.register : t.login}
          </button>
          {mode === "login" ? (
            <button
              type="button"
              className="sf-link"
              onClick={() => {
                setError("");
                if (!EMAIL.test(form.email)) return setError(t.invalidEmail);
                // U-07: the answer is the same whether or not the address has an account
                shopperApi
                  .forgot(store.id, form.email.trim())
                  .then(() => setNote(t.forgotSent))
                  .catch((err) => setError(shopperMessage(err, t)));
              }}
            >
              {t.forgot}
            </button>
          ) : null}
        </form>
      </div>
    );
  }

  const saved = wishlist
    .map((id) => products.find((p) => p.id === id))
    .filter((p): p is Product => Boolean(p));
  const openOrder = (number: string) => {
    const n = number.replace("#", "");
    try {
      sessionStorage.setItem(`sf-order-${store.id}-${n}`, account.email);
    } catch {
      /* storage unavailable: the order page asks for the e-mail */
    }
    go(`order/${n}`);
  };
  const download = async () => {
    const data = await shopperApi.export(store.id);
    downloadBlob(
      new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
      "my-data.json",
    );
  };
  const eraseNow = async () => {
    try {
      await shopperApi.erase(store.id, erase ?? "");
      setAccount(null);
      go("");
    } catch (err) {
      setError(shopperMessage(err, t));
    }
  };
  return (
    <div className="sf-wrap sf-page">
      <SecHead
        title={account.name}
        text={account.email}
        action={
          <button type="button" className="sf-btn sf-btn-alt" onClick={() => setAccount(null)}>
            {t.logout}
          </button>
        }
      />
      <div className="sf-tabs">
        {(["orders", "wishlist", "profile"] as const).map((k) => (
          <button
            key={k}
            type="button"
            className={`sf-chip${tab === k ? " on" : ""}`}
            onClick={() => go(`account?tab=${k}`)}
          >
            {k === "orders"
              ? t.myOrders
              : k === "wishlist"
                ? `${t.wishlist} (${saved.length})`
                : t.account}
          </button>
        ))}
      </div>
      {tab === "wishlist" ? (
        saved.length ? (
          <ProductGrid items={saved} layout="uniform" />
        ) : (
          <Empty title={t.wishlist} text={t.wishlistEmpty} />
        )
      ) : tab === "profile" ? (
        <div style={{ display: "grid", gap: 16, maxWidth: 520 }}>
          <ProfileForm />
          <PasswordForm />
          <AddressBook />
          <div className="sf-panel sf-form">
            <button type="button" className="sf-btn sf-btn-alt" onClick={() => void download()}>
              {t.downloadData}
            </button>
            {erase === null ? (
              <button type="button" className="sf-btn sf-btn-alt" onClick={() => setErase("")}>
                {t.deleteAccount}
              </button>
            ) : (
              <>
                <p>{t.deleteConfirm}</p>
                <input
                  className="sf-input"
                  type="password"
                  aria-label={t.password}
                  autoComplete="current-password"
                  value={erase}
                  onChange={(e) => setErase(e.target.value)}
                />
                {error ? (
                  <span className="sf-error" role="alert">
                    {error}
                  </span>
                ) : null}
                <button
                  type="button"
                  className="sf-btn"
                  disabled={!erase}
                  onClick={() => void eraseNow()}
                >
                  {t.deleteAccount}
                </button>
              </>
            )}
          </div>
        </div>
      ) : orders.data?.length ? (
        <div style={{ display: "grid", gap: 12 }}>
          {orders.data.map((o) => (
            <button
              key={o.number}
              type="button"
              className="sf-panel"
              style={{
                textAlign: "start",
                display: "flex",
                justifyContent: "space-between",
                gap: 12,
                color: "inherit",
              }}
              onClick={() => openOrder(o.number)}
            >
              <span>
                <strong>{o.number}</strong>
                <br />
                <span className="sf-muted">
                  {new Date(o.placedAt).toLocaleDateString()} · {o.status}
                </span>
              </span>
              <strong>{money(o.total)}</strong>
            </button>
          ))}
        </div>
      ) : (
        <Empty title={t.myOrders} text={t.noOrders} />
      )}
    </div>
  );
}

/** Approved reviews of a product (T-54) and the form to write one (T-53). Nothing is shown before the store approves it. */
export function LiveReviews({ product }: { product: Product }) {
  const { store, t, account } = useSf();
  const qc = useQueryClient();
  const reviews = useProductReviews(store.id, product.slug);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: account?.name ?? "", rating: 5, title: "", body: "" });
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    if (form.body.trim().length < 10 || form.name.trim().length < 2) return setError(t.required);
    try {
      await engagementApi.submitReview(store.id, product.slug, { ...form, name: form.name.trim() });
      setMsg(t.reviewSent);
      setOpen(false);
      void qc.invalidateQueries({ queryKey: ["reviews", store.id, product.slug] });
    } catch (err) {
      setError(shopperMessage(err, t));
    }
  };
  const h = reviews.data?.histogram;
  return (
    <section style={{ marginTop: 72 }}>
      <SecHead
        title={t.reviewsTitle}
        text={h && h.count ? `${h.average.toFixed(1)} / 5 · ${h.count}` : ""}
        action={
          !open ? (
            <button
              type="button"
              className="sf-btn sf-btn-alt"
              onClick={() => {
                setMsg("");
                setOpen(true);
              }}
            >
              {t.writeReview}
            </button>
          ) : undefined
        }
      />
      {msg ? (
        <p role="status" style={{ color: "var(--store-success)", fontWeight: 600 }}>
          {msg}
        </p>
      ) : null}
      {open ? (
        <form
          className="sf-panel sf-form"
          noValidate
          onSubmit={submit}
          style={{ maxWidth: 560, marginBottom: 24 }}
        >
          <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
            <legend>{t.yourRating}</legend>
            <div style={{ display: "flex", gap: 4 }}>
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  aria-label={`${n} / 5`}
                  aria-pressed={form.rating === n}
                  onClick={() => setForm({ ...form, rating: n })}
                  style={{ background: "none", border: 0, padding: 4, color: "inherit" }}
                >
                  <Star size={22} fill={n <= form.rating ? "currentColor" : "none"} />
                </button>
              ))}
            </div>
          </fieldset>
          <label className="sf-field">
            <span>{t.fullName}</span>
            <input
              className="sf-input"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </label>
          <label className="sf-field">
            <span>{t.reviewTitleLabel}</span>
            <input
              className="sf-input"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
            />
          </label>
          <label className="sf-field">
            <span>{t.message}</span>
            <textarea
              className="sf-input"
              rows={4}
              value={form.body}
              onChange={(e) => setForm({ ...form, body: e.target.value })}
            />
          </label>
          {error ? (
            <span className="sf-error" role="alert">
              {error}
            </span>
          ) : null}
          <button type="submit" className="sf-btn">
            {t.send}
          </button>
        </form>
      ) : null}
      {reviews.data?.items.length ? (
        reviews.data.items.map((r) => (
          <div key={r.id} className="sf-review">
            <span aria-label={`${r.rating} / 5`} style={{ display: "inline-flex", gap: 2 }}>
              {[1, 2, 3, 4, 5].map((n) => (
                <Star key={n} size={14} fill={n <= r.rating ? "currentColor" : "none"} />
              ))}
            </span>
            {r.title ? <strong style={{ display: "block" }}>{r.title}</strong> : null}
            <p>{r.body}</p>
            <span className="sf-muted">
              {r.name}
              {r.verifiedPurchase ? ` · ${t.verified}` : ""}
            </span>
          </div>
        ))
      ) : reviews.isSuccess ? (
        <p className="sf-muted">{t.noReviews}</p>
      ) : null}
    </section>
  );
}

/** T-55: leave an e-mail for a sold-out product. One mail when it is back, nothing else. */
export function StockAlert({ product }: { product: Product }) {
  const { store, t, account } = useSf();
  const [email, setEmail] = useState(account?.email ?? "");
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!EMAIL.test(email)) return setError(t.invalidEmail);
    try {
      await engagementApi.stockAlert(store.id, product.slug, email.trim());
      setError("");
      setDone(true);
    } catch (err) {
      setError(shopperMessage(err, t));
    }
  };
  if (done)
    return (
      <p role="status" style={{ color: "var(--store-success)", fontWeight: 600 }}>
        {t.notifySent}
      </p>
    );
  return (
    <form onSubmit={submit} noValidate style={{ display: "grid", gap: 6, marginTop: 12 }}>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <input
          className="sf-input"
          type="email"
          aria-label={t.email}
          placeholder={t.email}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          style={{ flex: 1, minWidth: 180 }}
        />
        <button className="sf-btn sf-btn-alt" type="submit">
          {t.notifyMe}
        </button>
      </div>
      {error ? (
        <span className="sf-error" role="alert">
          {error}
        </span>
      ) : null}
    </form>
  );
}

/** U-05/U-06: name, phone and the marketing choice. */
function ProfileForm() {
  const { store, t, setAccount } = useSf();
  const qc = useQueryClient();
  const me = useQuery({
    queryKey: ["shopper-me", store.id],
    queryFn: () => shopperApi.me(store.id),
  });
  const [form, setForm] = useState<{ name: string; phone: string; marketingOptIn: boolean } | null>(
    null,
  );
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const v =
    form ??
    (me.data
      ? { name: me.data.name, phone: me.data.phone ?? "", marketingOptIn: me.data.marketingOptIn }
      : null);
  if (!v) return null;
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setMsg("");
    if (v.name.trim().length < 2) return setError(t.required);
    try {
      const next = await shopperApi.patchMe(store.id, {
        name: v.name.trim(),
        phone: v.phone.trim(),
        marketingOptIn: v.marketingOptIn,
      });
      setAccount({ name: next.name, email: next.email });
      void qc.invalidateQueries({ queryKey: ["shopper-me", store.id] });
      setForm(null);
      setMsg(t.saved);
    } catch (err) {
      setError(shopperMessage(err, t));
    }
  };
  return (
    <form className="sf-panel sf-form" noValidate onSubmit={submit}>
      <label className="sf-field">
        <span>{t.fullName}</span>
        <input
          className="sf-input"
          autoComplete="name"
          value={v.name}
          onChange={(e) => setForm({ ...v, name: e.target.value })}
        />
      </label>
      <label className="sf-field">
        <span>{t.phone}</span>
        <input
          className="sf-input"
          type="tel"
          autoComplete="tel"
          value={v.phone}
          onChange={(e) => setForm({ ...v, phone: e.target.value })}
        />
      </label>
      <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <input
          type="checkbox"
          checked={v.marketingOptIn}
          onChange={(e) => setForm({ ...v, marketingOptIn: e.target.checked })}
        />
        <span>{t.marketingOptIn}</span>
      </label>
      {error ? (
        <span className="sf-error" role="alert">
          {error}
        </span>
      ) : null}
      {msg ? (
        <span role="status" style={{ color: "var(--store-success)" }}>
          {msg}
        </span>
      ) : null}
      <button type="submit" className="sf-btn">
        {t.saveChanges}
      </button>
    </form>
  );
}

/** U-08. */
function PasswordForm() {
  const { store, t } = useSf();
  const [f, setF] = useState({ current: "", next: "" });
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setMsg("");
    try {
      await shopperApi.changePassword(store.id, f.current, f.next);
      setF({ current: "", next: "" });
      setMsg(t.saved);
    } catch (err) {
      setError(shopperMessage(err, t));
    }
  };
  return (
    <form className="sf-panel sf-form" noValidate onSubmit={submit}>
      <strong>{t.changePassword}</strong>
      <label className="sf-field">
        <span>{t.currentPassword}</span>
        <input
          className="sf-input"
          type="password"
          autoComplete="current-password"
          value={f.current}
          onChange={(e) => setF({ ...f, current: e.target.value })}
        />
      </label>
      <label className="sf-field">
        <span>{t.newPassword}</span>
        <input
          className="sf-input"
          type="password"
          autoComplete="new-password"
          value={f.next}
          onChange={(e) => setF({ ...f, next: e.target.value })}
        />
        <span className="sf-muted" style={{ fontSize: ".8em" }}>
          {t.passwordHint}
        </span>
      </label>
      {error ? (
        <span className="sf-error" role="alert">
          {error}
        </span>
      ) : null}
      {msg ? (
        <span role="status" style={{ color: "var(--store-success)" }}>
          {msg}
        </span>
      ) : null}
      <button type="submit" className="sf-btn sf-btn-alt" disabled={!f.current || !f.next}>
        {t.changePassword}
      </button>
    </form>
  );
}

/** U-11: the address book that pre-fills checkout. */
function AddressBook() {
  const { store, t } = useSf();
  const qc = useQueryClient();
  const list = useQuery({
    queryKey: ["shopper-addresses", store.id],
    queryFn: () => shopperApi.addresses(store.id),
  });
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [f, setF] = useState({ name: "", address: "", city: "", postalCode: "" });
  const [error, setError] = useState("");
  const refresh = () => qc.invalidateQueries({ queryKey: ["shopper-addresses", store.id] });
  const fail = (err: unknown) => setError(shopperMessage(err, t));
  const add = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    if (!f.name.trim() || !f.address.trim() || !f.city.trim()) return setError(t.required);
    try {
      if (editing)
        await shopperApi.updateAddress(store.id, editing, {
          ...f,
          country: store.identity.country,
        });
      else
        await shopperApi.addAddress(store.id, {
          ...f,
          country: store.identity.country,
          default: !(list.data ?? []).length,
        });
      setF({ name: "", address: "", city: "", postalCode: "" });
      setEditing(null);
      setOpen(false);
      void refresh();
    } catch (err) {
      fail(err);
    }
  };
  return (
    <div className="sf-panel sf-form">
      <strong>{t.addresses}</strong>
      {(list.data ?? []).map((a) => (
        <div
          key={a.id}
          style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}
        >
          <span style={{ overflowWrap: "anywhere" }}>
            {a.name}, {a.address}, {a.city} {a.postalCode ?? ""}{" "}
            {a.default ? <em>· {t.defaultTag}</em> : null}
          </span>
          <span style={{ display: "flex", gap: 8 }}>
            {!a.default ? (
              <button
                type="button"
                className="sf-link"
                onClick={() =>
                  void shopperApi.setDefaultAddress(store.id, a.id).then(refresh).catch(fail)
                }
              >
                {t.makeDefault}
              </button>
            ) : null}
            <button
              type="button"
              className="sf-link"
              onClick={() => {
                setF({
                  name: a.name,
                  address: a.address,
                  city: a.city,
                  postalCode: a.postalCode ?? "",
                });
                setEditing(a.id);
                setOpen(true);
              }}
            >
              {t.editAddress}
            </button>
            <button
              type="button"
              className="sf-link"
              onClick={() =>
                void shopperApi.deleteAddress(store.id, a.id).then(refresh).catch(fail)
              }
            >
              {t.remove}
            </button>
          </span>
        </div>
      ))}
      {open ? (
        <form noValidate onSubmit={add} style={{ display: "grid", gap: 8 }}>
          {(
            [
              ["name", t.fullName],
              ["address", t.addressLine],
              ["city", t.city],
              ["postalCode", t.postalCode],
            ] as const
          ).map(([k, label]) => (
            <label key={k} className="sf-field">
              <span>{label}</span>
              <input
                className="sf-input"
                value={f[k]}
                onChange={(e) => setF({ ...f, [k]: e.target.value })}
              />
            </label>
          ))}
          <button type="submit" className="sf-btn">
            {t.saveChanges}
          </button>
        </form>
      ) : (
        <button type="button" className="sf-btn sf-btn-alt" onClick={() => setOpen(true)}>
          {t.addAddress}
        </button>
      )}
      {error ? (
        <span className="sf-error" role="alert">
          {error}
        </span>
      ) : null}
    </div>
  );
}

/** The page behind the link in the reset e-mail: `/account/reset?token=`. */
export function ResetPassword({ query }: { query: URLSearchParams }) {
  const { store, t, go } = useSf();
  const token = query.get("token") ?? "";
  const [pw, setPw] = useState("");
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    try {
      await shopperApi.reset(store.id, token, pw);
      setDone(true);
    } catch (err) {
      setError(shopperMessage(err, t));
    }
  };
  return (
    <div className="sf-wrap sf-page" style={{ maxWidth: 480 }}>
      <SecHead title={t.newPassword} />
      {done ? (
        <div className="sf-panel sf-form">
          <p role="status">{t.resetDone}</p>
          <button type="button" className="sf-btn" onClick={() => go("account")}>
            {t.login}
          </button>
        </div>
      ) : !token ? (
        <p className="sf-error" role="alert">
          {t.linkBad}
        </p>
      ) : (
        <form className="sf-panel sf-form" noValidate onSubmit={submit}>
          <label className="sf-field">
            <span>{t.newPassword}</span>
            <input
              className="sf-input"
              type="password"
              autoComplete="new-password"
              value={pw}
              onChange={(e) => setPw(e.target.value)}
            />
            <span className="sf-muted" style={{ fontSize: ".8em" }}>
              {t.passwordHint}
            </span>
          </label>
          {error ? (
            <span className="sf-error" role="alert">
              {error}
            </span>
          ) : null}
          <button type="submit" className="sf-btn" disabled={!pw}>
            {t.saveChanges}
          </button>
        </form>
      )}
    </div>
  );
}

/** `/newsletter/confirm?token=` and `/newsletter/unsubscribe?token=`: the links in the e-mails (T-51). */
export function NewsletterLanding({
  action,
  query,
}: {
  action: string | undefined;
  query: URLSearchParams;
}) {
  const { store, t } = useSf();
  const token = query.get("token") ?? "";
  const unsubscribing = action === "unsubscribe";
  const result = useQuery({
    queryKey: ["newsletter-link", store.id, action, token],
    queryFn: () =>
      unsubscribing
        ? engagementApi.unsubscribeNewsletter(store.id, token)
        : engagementApi.confirmNewsletter(store.id, token),
    enabled: Boolean(token) && (action === "confirm" || unsubscribing),
    retry: false,
    staleTime: Infinity,
  });
  return (
    <div className="sf-wrap sf-page" style={{ maxWidth: 560, textAlign: "center" }}>
      <SecHead title={t.newsletter} />
      {result.isSuccess ? (
        <p role="status">{unsubscribing ? t.unsubscribedNews : t.confirmedNews}</p>
      ) : result.isError || !token ? (
        <p className="sf-error" role="alert">
          {t.linkBad}
        </p>
      ) : (
        <p className="sf-muted">…</p>
      )}
    </div>
  );
}

/** T-57: copies (or hands to the phone's share sheet) the short link of a product page. */
export function ShareButton({ product }: { product: { slug: string; title: string } }) {
  const { store, t } = useSf();
  const [done, setDone] = useState(false);
  const [shown, setShown] = useState("");
  const [error, setError] = useState("");
  const click = async () => {
    setError("");
    setShown("");
    try {
      const { url } = await engagementApi.share(store.id, product.slug);
      try {
        if (typeof navigator.share === "function")
          await navigator.share({ title: product.title, url });
        else await navigator.clipboard.writeText(url);
        setDone(true);
        window.setTimeout(() => setDone(false), 2500);
      } catch {
        // no share sheet or clipboard here (or the shopper closed the sheet): show the link to copy by hand
        setShown(url);
      }
    } catch (err) {
      setError(shopperMessage(err, t));
    }
  };
  return (
    <span style={{ display: "inline-flex", gap: 8, alignItems: "center" }}>
      <button type="button" className="sf-btn sf-btn-alt" onClick={() => void click()}>
        {t.share}
      </button>
      {done ? (
        <span role="status" className="sf-muted">
          {t.linkCopied}
        </span>
      ) : null}
      {shown ? (
        <input
          className="sf-input"
          readOnly
          aria-label={t.share}
          value={shown}
          onFocus={(e) => e.currentTarget.select()}
          style={{ maxWidth: 320 }}
        />
      ) : null}
      {error ? (
        <span role="alert" className="sf-error">
          {error}
        </span>
      ) : null}
    </span>
  );
}

/** `/s/{code}`: a shared link; replaces itself with the product page. */
export function ShareRedirect({ code }: { code: string }) {
  const { store, t, go } = useSf();
  const result = useQuery({
    queryKey: ["share", store.id, code],
    queryFn: () => engagementApi.resolveShare(store.id, code),
    retry: false,
    staleTime: Infinity,
  });
  useEffect(() => {
    if (result.data) go(result.data.path);
  }, [result.data, go]);
  return (
    <div className="sf-wrap sf-page" style={{ textAlign: "center" }}>
      {result.isError ? (
        <p className="sf-error" role="alert">
          {t.linkBad}
        </p>
      ) : (
        <p className="sf-muted">…</p>
      )}
    </div>
  );
}
