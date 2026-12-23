import { platformApi, PRESIGN_THRESHOLD, useSimilarDesigns } from "@/api/platformExtras";
import { useApiStores } from "@/api/stores";
import type { DesignConfig } from "@/types/store";
import { useMemo, useRef, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Boxes, Download, ImagePlus, Link2, Mail, Plus, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiEnabled, describeError } from "@/api/client";
import { authApi, type ApiSession } from "@/api/auth";
import { catalogApi, useCustomerDetail, useProductList, type ApiProduct } from "@/api/catalog";
import {
  extrasApi,
  useAccount,
  useActivity,
  useAnalytics,
  useDiscountUsage,
  useExtrasMutation,
  useMediaList,
  useStockHistory,
  type CustomerBody,
  type ImportResult,
} from "@/api/extras";
import { downloadBlob } from "@/lib/download";
import { useCountries, useCurrencies, usePaymentMethods } from "@/api/reference";
import {
  Confirm,
  Empty,
  F,
  Modal,
  PageHead,
  Pill,
  Skeleton,
  dateTimeFmt,
  money,
  type PageProps,
} from "./shared";

const t = (iso: string | null | undefined) => (iso ? dateTimeFmt(new Date(iso).getTime()) : "—");

function Needs({ name }: { name: string }) {
  return (
    <div className="ad-page">
      <div className="ad-empty">
        <b style={{ fontSize: 18, color: "var(--ad-text)" }}>{name} needs the server</b>
        <span>Connect this app to the API to use it.</span>
      </div>
    </div>
  );
}

// ================================================================= stock

export function StockModal({
  storeId,
  product,
  onClose,
}: {
  storeId: string;
  product: { id: string; title: string; stock: number };
  onClose: () => void;
}) {
  const [mode, setMode] = useState<"delta" | "set">("delta");
  const [n, setN] = useState("0");
  const [reason, setReason] = useState("");
  const hist = useStockHistory(storeId, product.id);
  const save = useExtrasMutation(storeId, (b: { delta?: number; set?: number; reason?: string }) =>
    extrasApi.stock(storeId, product.id, b),
  );
  const value = Number(n);
  const valid = Number.isInteger(value) && (mode === "delta" ? value !== 0 : value >= 0);
  return (
    <Modal title={`Stock · ${product.title}`} onClose={onClose}>
      <div className="ad-sub">Current stock: {product.stock}</div>
      <div className="ad-seg" role="tablist" aria-label="Adjustment type">
        <button type="button" data-on={mode === "delta"} onClick={() => setMode("delta")}>
          Add / remove
        </button>
        <button type="button" data-on={mode === "set"} onClick={() => setMode("set")}>
          Set to
        </button>
      </div>
      <F label={mode === "delta" ? "Change (use a minus to remove)" : "New stock level"}>
        <input
          className="ad-input"
          type="number"
          value={n}
          onChange={(e) => setN(e.target.value)}
        />
      </F>
      <F label="Reason (optional)">
        <input
          className="ad-input"
          value={reason}
          maxLength={120}
          onChange={(e) => setReason(e.target.value)}
        />
      </F>
      <button
        type="button"
        className="ad-btn primary"
        disabled={!valid || save.isPending}
        onClick={() =>
          save
            .mutateAsync({ [mode]: value, ...(reason ? { reason } : {}) })
            .then((r) => {
              toast.success(`Stock is now ${r.after}`);
              onClose();
            })
            .catch((e) => toast.error(describeError(e)))
        }
      >
        {save.isPending ? "Saving…" : "Apply"}
      </button>
      <h3 style={{ margin: "8px 0 0" }}>History</h3>
      {hist.isPending ? (
        <Skeleton rows={3} />
      ) : (
        <div style={{ display: "grid", gap: 6, maxHeight: 220, overflow: "auto" }}>
          {(hist.data?.items ?? []).map((m) => (
            <div
              key={m.id}
              className="ad-sub"
              style={{ display: "flex", justifyContent: "space-between" }}
            >
              <span>
                {t(m.at)} · {m.reason ?? "adjustment"}
              </span>
              <b style={{ color: m.delta < 0 ? "#dc2626" : "#16a34a" }}>
                {m.delta > 0 ? "+" : ""}
                {m.delta} → {m.after}
              </b>
            </div>
          ))}
          {hist.data?.items.length === 0 ? <span className="ad-sub">No movements yet.</span> : null}
        </div>
      )}
    </Modal>
  );
}

// ================================================================= CSV import

const SAMPLE =
  "title,slug,sku,status,price,compareAtPrice,stock,category,tags,description\r\nSample product,,SAMPLE-1,draft,19.90,,10,Balls,new;gift,A short description\r\n";

export function ImportModal({ storeId, onClose }: { storeId: string; onClose: () => void }) {
  const file = useRef<HTMLInputElement>(null);
  const [f, setF] = useState<File | null>(null);
  const [res, setRes] = useState<ImportResult | null>(null);
  const [busy, setBusy] = useState(false);
  const run = (dryRun: boolean) => {
    if (!f) return;
    setBusy(true);
    extrasApi
      .importCsv(storeId, f, dryRun)
      .then((r) => {
        setRes(r);
        if (!dryRun) {
          void qc.invalidateQueries({ queryKey: ["catalog", storeId] });
          toast.success(`${r.created} product(s) imported`);
        }
      })
      .catch((e) => toast.error(describeError(e)))
      .finally(() => setBusy(false));
  };
  const qc = useQueryClient();
  return (
    <Modal title="Import products from CSV" onClose={onClose}>
      <p className="ad-sub" style={{ margin: 0 }}>
        Same columns as the export: title, slug, sku, status, price, compareAtPrice, stock, category
        (by name), tags (separated by ;), description. New products only; up to 500 rows.
      </p>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button type="button" className="ad-btn" onClick={() => file.current?.click()}>
          <Upload size={15} />
          {f ? f.name : "Choose a CSV file"}
        </button>
        <button
          type="button"
          className="ad-btn"
          onClick={() =>
            downloadBlob(new Blob([SAMPLE], { type: "text/csv" }), "products-template.csv")
          }
        >
          <Download size={15} />
          Template
        </button>
        <input
          ref={file}
          hidden
          type="file"
          accept=".csv,text/csv"
          onChange={(e) => {
            setF(e.target.files?.[0] ?? null);
            setRes(null);
          }}
        />
      </div>
      {res ? (
        <div className="ad-card" style={{ display: "grid", gap: 6 }}>
          <b>
            {res.dryRun ? "Check" : "Import"}: {res.created} of {res.rows} rows{" "}
            {res.dryRun ? "are valid" : "imported"}
          </b>
          {res.errors.slice(0, 8).map((e) => (
            <span key={e.row} className="ad-err">
              Row {e.row}: {e.message}
            </span>
          ))}
          {res.errors.length > 8 ? (
            <span className="ad-sub">…and {res.errors.length - 8} more</span>
          ) : null}
        </div>
      ) : null}
      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
        <button type="button" className="ad-btn" disabled={!f || busy} onClick={() => run(true)}>
          Check file
        </button>
        <button
          type="button"
          className="ad-btn primary"
          disabled={!f || busy}
          onClick={() => run(false)}
        >
          {busy ? "Working…" : "Import"}
        </button>
      </div>
    </Modal>
  );
}

// ================================================================= customers

export function CustomerFormModal({
  storeId,
  initial,
  id,
  onClose,
}: {
  storeId: string;
  initial?: CustomerBody;
  id?: string;
  onClose: () => void;
}) {
  const [b, setB] = useState<CustomerBody>({
    name: "",
    email: "",
    phone: "",
    address: "",
    notes: "",
    tags: [],
    marketingOptIn: false,
    ...initial,
  });
  const [err, setErr] = useState<Record<string, string>>({});
  const save = useExtrasMutation(storeId, (body: CustomerBody) =>
    id ? extrasApi.customerUpdate(storeId, id, body) : extrasApi.customerCreate(storeId, body),
  );
  const set = (p: Partial<CustomerBody>) => setB((x) => ({ ...x, ...p }));
  const submit = () => {
    const e: Record<string, string> = {};
    if (!b.name || b.name.trim().length < 2) e["name"] = "At least 2 characters";
    if (!b.email || !/^\S+@\S+\.\S+$/.test(b.email)) e["email"] = "Enter a valid e-mail";
    setErr(e);
    if (Object.keys(e).length) return;
    save
      .mutateAsync(b)
      .then(() => {
        toast.success(id ? "Customer saved" : "Customer added");
        onClose();
      })
      .catch((x) => toast.error(describeError(x)));
  };
  return (
    <Modal title={id ? "Edit customer" : "New customer"} onClose={onClose}>
      <F label="Name" error={err["name"]}>
        <input
          className="ad-input"
          value={b.name ?? ""}
          onChange={(e) => set({ name: e.target.value })}
        />
      </F>
      <F label="E-mail" error={err["email"]}>
        <input
          className="ad-input"
          type="email"
          value={b.email ?? ""}
          onChange={(e) => set({ email: e.target.value })}
        />
      </F>
      <F label="Phone">
        <input
          className="ad-input"
          value={b.phone ?? ""}
          onChange={(e) => set({ phone: e.target.value })}
        />
      </F>
      <F label="Address">
        <input
          className="ad-input"
          value={b.address ?? ""}
          onChange={(e) => set({ address: e.target.value })}
        />
      </F>
      <F label="Tags (comma separated)">
        <input
          className="ad-input"
          value={(b.tags ?? []).join(", ")}
          onChange={(e) =>
            set({
              tags: e.target.value
                .split(",")
                .map((x) => x.trim())
                .filter(Boolean),
            })
          }
        />
      </F>
      <F label="Internal notes">
        <textarea
          className="ad-input"
          rows={3}
          value={b.notes ?? ""}
          onChange={(e) => set({ notes: e.target.value })}
        />
      </F>
      <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13 }}>
        <input
          type="checkbox"
          checked={!!b.marketingOptIn}
          onChange={(e) => set({ marketingOptIn: e.target.checked })}
        />
        Agreed to marketing e-mails
      </label>
      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
        <button type="button" className="ad-btn" onClick={onClose}>
          Cancel
        </button>
        <button type="button" className="ad-btn primary" disabled={save.isPending} onClick={submit}>
          {save.isPending ? "Saving…" : "Save"}
        </button>
      </div>
    </Modal>
  );
}

export function CustomerEmailModal({
  storeId,
  id,
  to,
  onClose,
}: {
  storeId: string;
  id: string;
  to: string;
  onClose: () => void;
}) {
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const send = useExtrasMutation(storeId, (x: { subject: string; body: string }) =>
    extrasApi.customerEmail(storeId, id, x),
  );
  return (
    <Modal title={`E-mail ${to}`} onClose={onClose}>
      <F label="Subject">
        <input
          className="ad-input"
          value={subject}
          maxLength={150}
          onChange={(e) => setSubject(e.target.value)}
        />
      </F>
      <F label="Message">
        <textarea
          className="ad-input"
          rows={6}
          value={body}
          onChange={(e) => setBody(e.target.value)}
        />
      </F>
      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
        <button type="button" className="ad-btn" onClick={onClose}>
          Cancel
        </button>
        <button
          type="button"
          className="ad-btn primary"
          disabled={!subject.trim() || !body.trim() || send.isPending}
          onClick={() =>
            send
              .mutateAsync({ subject, body })
              .then(() => {
                toast.success("E-mail queued");
                onClose();
              })
              .catch((e) => toast.error(describeError(e)))
          }
        >
          <Mail size={15} />
          Send
        </button>
      </div>
    </Modal>
  );
}

/** Edit / e-mail / erase for the customer drawer (API mode). */
export function CustomerTools({
  storeId,
  customer,
  onErased,
}: {
  storeId: string;
  customer: { id: string; name: string; email: string; phone: string; address: string };
  onErased: () => void;
}) {
  const [mode, setMode] = useState<"edit" | "mail" | "erase" | null>(null);
  // the list row only carries the contact fields; the form must start from the full record or a save would wipe tags and notes
  const full = useCustomerDetail(storeId, mode === "edit" ? customer.id : undefined);
  const erase = useExtrasMutation(storeId, () => extrasApi.customerErase(storeId, customer.id));
  return (
    <>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button type="button" className="ad-btn" onClick={() => setMode("edit")}>
          Edit
        </button>
        <button type="button" className="ad-btn" onClick={() => setMode("mail")}>
          <Mail size={15} />
          E-mail
        </button>
        <button
          type="button"
          className="ad-btn"
          style={{ color: "#dc2626" }}
          onClick={() => setMode("erase")}
        >
          <Trash2 size={15} />
          Erase data
        </button>
      </div>
      {mode === "edit" && full.data ? (
        <CustomerFormModal
          storeId={storeId}
          id={customer.id}
          initial={{
            name: full.data.name,
            email: full.data.email,
            phone: full.data.phone ?? "",
            address: full.data.address ?? "",
            notes: full.data.notes ?? "",
            tags: full.data.tags,
            marketingOptIn: full.data.marketingOptIn,
          }}
          onClose={() => setMode(null)}
        />
      ) : null}
      {mode === "mail" ? (
        <CustomerEmailModal
          storeId={storeId}
          id={customer.id}
          to={customer.email}
          onClose={() => setMode(null)}
        />
      ) : null}
      {mode === "erase" ? (
        <Confirm
          title="Erase this customer's data?"
          text="Their personal details are anonymised (GDPR). Their orders stay for your accounts, without the personal details. This can't be undone."
          action="Erase"
          onNo={() => setMode(null)}
          onYes={() =>
            erase
              .mutateAsync(undefined)
              .then(() => {
                toast.success("Customer erased");
                setMode(null);
                onErased();
              })
              .catch((e) => toast.error(describeError(e)))
          }
        />
      ) : null}
    </>
  );
}

// ================================================================= discount usage

export function DiscountUsage({
  storeId,
  discountId,
  store,
}: {
  storeId: string;
  discountId: string;
  store: PageProps["store"];
}) {
  const q = useDiscountUsage(storeId, discountId);
  if (q.isPending) return <Skeleton rows={2} />;
  const rows = q.data?.items ?? [];
  return (
    <div className="ad-card">
      <h3>Orders that used this code ({q.data?.total ?? 0})</h3>
      <div style={{ display: "grid", gap: 6 }}>
        {rows.map((o) => (
          <div
            key={o.id}
            style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}
          >
            <span>
              {o.number} · {o.customerName} · {t(o.placedAt)}
            </span>
            <span>
              <Pill kind={o.status}>{o.status}</Pill> <b>{money(store, o.total)}</b>
            </span>
          </div>
        ))}
        {rows.length === 0 ? <span className="ad-sub">Not used yet.</span> : null}
      </div>
    </div>
  );
}

// ================================================================= manual order

export function ManualOrderModal({
  store,
  storeId,
  onClose,
  onCreated,
}: {
  store: PageProps["store"];
  storeId: string;
  onClose: () => void;
  onCreated: (id: string) => void;
}) {
  const products = useProductList(storeId, {
    status: "active",
    page: 1,
    pageSize: 100,
    sort: "title",
  });
  const list: ApiProduct[] = products.data?.items ?? [];
  const paymentMethods = usePaymentMethods().map((m) => m.id);
  const [f, setF] = useState({
    name: "",
    email: "",
    phone: "",
    address: "",
    city: "",
    postalCode: "",
    country: store.identity.country ?? "TN",
    payment: "Cash on delivery",
    delivery: "standard" as "standard" | "pickup",
  });
  const [lines, setLines] = useState<{ productId: string; quantity: number }[]>([
    { productId: "", quantity: 1 },
  ]);
  const [err, setErr] = useState<string | null>(null);
  const create = useExtrasMutation(storeId, () =>
    extrasApi.orderCreate(storeId, {
      ...f,
      acceptTerms: false,
      lines: lines.filter((l) => l.productId).map((l) => ({ ...l, selections: {} })),
    }),
  );
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));
  const valid = f.name.trim() && /^\S+@\S+\.\S+$/.test(f.email) && lines.some((l) => l.productId);
  return (
    <Modal title="New order (phone / walk-in)" onClose={onClose}>
      <F label="Customer name">
        <input
          className="ad-input"
          value={f.name}
          onChange={(e) => set({ name: e.target.value })}
        />
      </F>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
        <F label="E-mail">
          <input
            className="ad-input"
            type="email"
            value={f.email}
            onChange={(e) => set({ email: e.target.value })}
          />
        </F>
        <F label="Phone">
          <input
            className="ad-input"
            value={f.phone}
            onChange={(e) => set({ phone: e.target.value })}
          />
        </F>
      </div>
      <F label="Address">
        <input
          className="ad-input"
          value={f.address}
          onChange={(e) => set({ address: e.target.value })}
        />
      </F>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
        <F label="City">
          <input
            className="ad-input"
            value={f.city}
            onChange={(e) => set({ city: e.target.value })}
          />
        </F>
        <F label="Postal code">
          <input
            className="ad-input"
            value={f.postalCode}
            onChange={(e) => set({ postalCode: e.target.value })}
          />
        </F>
      </div>
      <div className="ad-field">
        <span>Products</span>
        {lines.map((l, i) => (
          <div key={i} style={{ display: "flex", gap: 8, marginBottom: 6 }}>
            <select
              className="ad-input"
              aria-label={`Product ${i + 1}`}
              value={l.productId}
              onChange={(e) =>
                setLines(lines.map((x, j) => (j === i ? { ...x, productId: e.target.value } : x)))
              }
            >
              <option value="">Choose a product…</option>
              {list.map((p) => (
                <option key={p.id} value={p.id} disabled={p.stock < 1}>
                  {p.title} · {money(store, p.price)} · {p.stock} in stock
                </option>
              ))}
            </select>
            <input
              className="ad-input"
              style={{ width: 70 }}
              type="number"
              min={1}
              aria-label="Quantity"
              value={l.quantity}
              onChange={(e) =>
                setLines(
                  lines.map((x, j) =>
                    j === i ? { ...x, quantity: Math.max(1, Number(e.target.value)) } : x,
                  ),
                )
              }
            />
            {lines.length > 1 ? (
              <button
                type="button"
                className="ad-ic"
                aria-label="Remove line"
                onClick={() => setLines(lines.filter((_, j) => j !== i))}
              >
                <Trash2 size={15} />
              </button>
            ) : null}
          </div>
        ))}
        <button
          type="button"
          className="ad-btn sm"
          onClick={() => setLines([...lines, { productId: "", quantity: 1 }])}
        >
          <Plus size={13} />
          Add line
        </button>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
        <F label="Payment">
          <select
            className="ad-input"
            value={f.payment}
            onChange={(e) => set({ payment: e.target.value })}
          >
            {paymentMethods.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </F>
        <F label="Delivery">
          <select
            className="ad-input"
            value={f.delivery}
            onChange={(e) => set({ delivery: e.target.value as "standard" | "pickup" })}
          >
            <option value="standard">Standard delivery</option>
            <option value="pickup">Store pickup</option>
          </select>
        </F>
      </div>
      {err ? (
        <span className="ad-err" role="alert">
          {err}
        </span>
      ) : null}
      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
        <button type="button" className="ad-btn" onClick={onClose}>
          Cancel
        </button>
        <button
          type="button"
          className="ad-btn primary"
          disabled={!valid || create.isPending}
          onClick={() =>
            create
              .mutateAsync(undefined)
              .then((r) => {
                toast.success(`Order ${r.number} created`);
                onCreated(r.orderId);
              })
              .catch((e) => setErr(describeError(e)))
          }
        >
          {create.isPending ? "Creating…" : "Create order"}
        </button>
      </div>
    </Modal>
  );
}

// ================================================================= media library

export function MediaPage({ storeId }: PageProps) {
  const [kind, setKind] = useState("");
  const q = useMediaList(storeId, kind || undefined);
  const file = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [rm, setRm] = useState<string | null>(null);
  const [edit, setEdit] = useState<{ id: string; alt: string } | null>(null);
  const m = useExtrasMutation(storeId, (fn: () => Promise<unknown>) => fn());
  const run = (fn: () => Promise<unknown>, ok: string) =>
    m
      .mutateAsync(fn)
      .then(() => toast.success(ok))
      .catch((e) => toast.error(describeError(e)));
  if (!apiEnabled()) return <Needs name="Media library" />;
  return (
    <div className="ad-page">
      <PageHead
        title="Media library"
        sub={`${q.data?.total ?? 0} images`}
        actions={
          <button
            type="button"
            className="ad-btn primary"
            disabled={busy}
            onClick={() => file.current?.click()}
          >
            <ImagePlus size={15} />
            Upload
          </button>
        }
      />
      <input
        ref={file}
        hidden
        type="file"
        accept="image/*"
        multiple
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = "";
          setBusy(true);
          void Promise.all(
            files.map((f) =>
              // J-02/J-03: big files skip the multipart limit with a signed PUT
              f.size > PRESIGN_THRESHOLD
                ? platformApi.uploadPresigned(storeId, f, kind || "other")
                : extrasApi.mediaUpload(storeId, f, kind || "other"),
            ),
          )
            .then(() => {
              toast.success(`${files.length} image(s) uploaded`);
              void q.refetch();
            })
            .catch((x) => toast.error(describeError(x)))
            .finally(() => setBusy(false));
        }}
      />
      <div className="ad-card" style={{ display: "grid", gap: 12 }}>
        <div className="ad-toolbar">
          <select
            className="ad-input"
            style={{ width: 160 }}
            aria-label="Kind"
            value={kind}
            onChange={(e) => setKind(e.target.value)}
          >
            <option value="">All kinds</option>
            {["product", "category", "logo", "hero", "other"].map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
          <input
            className="ad-input"
            style={{ flex: 1, minWidth: 200 }}
            placeholder="Import from an image URL (https://…)"
            aria-label="Image URL"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
          />
          <button
            type="button"
            className="ad-btn"
            disabled={!/^https:\/\//.test(url) || busy}
            onClick={() => {
              setBusy(true);
              void run(
                () => extrasApi.mediaFromUrl(storeId, url, kind || "other"),
                "Image imported",
              )
                .then(() => setUrl(""))
                .finally(() => setBusy(false));
            }}
          >
            <Link2 size={15} />
            Import
          </button>
        </div>
        {q.isPending ? (
          <Skeleton rows={3} />
        ) : (q.data?.items.length ?? 0) === 0 ? (
          <Empty title="No images yet" text="Upload product photos, logos and banners here." />
        ) : (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill,minmax(150px,1fr))",
              gap: 12,
            }}
          >
            {q.data?.items.map((a) => (
              <div key={a.id} className="ad-card" style={{ padding: 8, display: "grid", gap: 6 }}>
                <img
                  src={
                    a.url.startsWith("http")
                      ? a.url
                      : `${(import.meta.env["VITE_API_BASE_URL"] as string | undefined) ?? ""}${a.url}`
                  }
                  alt={a.alt ?? a.name}
                  style={{ width: "100%", aspectRatio: "1", objectFit: "cover", borderRadius: 8 }}
                />
                <div
                  className="ad-sub"
                  style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
                >
                  {a.name}
                </div>
                <div className="ad-sub">
                  {a.width}×{a.height} · {Math.round(a.bytes / 1024)} KB · {a.kind}
                </div>
                <div style={{ display: "flex", gap: 6 }}>
                  <button
                    type="button"
                    className="ad-btn sm"
                    onClick={() => setEdit({ id: a.id, alt: a.alt ?? "" })}
                  >
                    Alt text
                  </button>
                  <button
                    type="button"
                    className="ad-btn sm"
                    style={{ color: "#dc2626" }}
                    onClick={() => setRm(a.id)}
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      {edit ? (
        <Modal title="Alt text" onClose={() => setEdit(null)}>
          <F label="Describe the image (for screen readers and SEO)">
            <input
              className="ad-input"
              maxLength={200}
              value={edit.alt}
              onChange={(e) => setEdit({ ...edit, alt: e.target.value })}
            />
          </F>
          <button
            type="button"
            className="ad-btn primary"
            onClick={() =>
              void run(() => extrasApi.mediaAlt(edit.id, edit.alt), "Saved").then(() =>
                setEdit(null),
              )
            }
          >
            Save
          </button>
        </Modal>
      ) : null}
      {rm ? (
        <Confirm
          title="Delete this image?"
          text="Products that still use it will lose the picture."
          action="Delete"
          onNo={() => setRm(null)}
          onYes={() =>
            void run(() => extrasApi.mediaDelete(rm), "Image deleted").then(() => setRm(null))
          }
        />
      ) : null}
    </div>
  );
}

// ================================================================= analytics

interface Overview {
  kpis: Record<"revenue" | "orders" | "aov" | "visitors" | "conversion", number>;
  deltas: Record<string, number | null>;
}
interface Pt {
  date: string;
  revenue: number;
  orders: number;
}

export function AnalyticsPage({ store, storeId, go }: PageProps) {
  const [range, setRange] = useState("30d");
  const ov = useAnalytics<Overview>(storeId, "overview", range);
  const series = useAnalytics<Pt[]>(storeId, "revenue-series", range);
  const top = useAnalytics<{ productId: string; title: string; units: number; revenue: number }[]>(
    storeId,
    "top-products",
    range,
    "&limit=5",
  );
  const low = useAnalytics<{ id?: string; productId?: string; title: string; stock: number }[]>(
    storeId,
    "low-stock",
    range,
  );
  const pend = useAnalytics<{ id: string; number: string; total: number; customerName?: string }[]>(
    storeId,
    "pending-orders",
    range,
  );
  const traffic = useAnalytics<{
    visitors: number;
    sessions: number;
    topPages: { path: string; views: number }[];
    topReferrers: { host: string; visits: number }[];
    devices: Record<string, number>;
  }>(storeId, "traffic", range);
  const funnel = useAnalytics<{ steps: { step: string; count: number }[] }>(
    storeId,
    "conversion-funnel",
    range,
  );
  const cust = useAnalytics<{
    newCustomers: number;
    returningCustomers: number;
    averageLifetimeValue: number;
  }>(storeId, "customers", range);
  const [busy, setBusy] = useState(false);
  const days = useMemo(
    () => (series.data ?? []).map((d) => ({ ...d, label: d.date.slice(5) })),
    [series.data],
  );
  if (!apiEnabled()) return <Needs name="Analytics" />;
  const k = ov.data?.kpis;
  const kpi = (label: string, v: string, d?: number | null) => (
    <div className="ad-kpi" key={label}>
      <span className="ad-sub">{label}</span>
      <b style={{ fontSize: 22 }}>{v}</b>
      {d !== null && d !== undefined ? (
        <span className="ad-sub" style={{ color: d >= 0 ? "#16a34a" : "#dc2626" }}>
          {d >= 0 ? "+" : ""}
          {d.toFixed(1)}%
        </span>
      ) : null}
    </div>
  );
  return (
    <div className="ad-page">
      <PageHead
        title="Analytics"
        sub="Sales, traffic and customers"
        actions={
          <>
            <div className="ad-seg" role="tablist" aria-label="Range">
              {["7d", "30d", "90d"].map((r) => (
                <button key={r} type="button" data-on={range === r} onClick={() => setRange(r)}>
                  {r.replace("d", " days")}
                </button>
              ))}
            </div>
            {(["orders", "products", "customers"] as const).map((r) => (
              <button
                key={r}
                type="button"
                className="ad-btn"
                disabled={busy}
                onClick={() => {
                  setBusy(true);
                  void import("@/api/client")
                    .then((c) =>
                      c.requestBlob(
                        `/stores/${encodeURIComponent(storeId)}/analytics/export?report=${r}&range=${range}`,
                      ),
                    )
                    .then((b) => downloadBlob(b, `${r}-${range}.csv`))
                    .catch((e) => toast.error(describeError(e)))
                    .finally(() => setBusy(false));
                }}
              >
                <Download size={15} />
                {r}
              </button>
            ))}
          </>
        }
      />
      {ov.isPending ? (
        <Skeleton />
      ) : (
        <div
          className="ad-grid"
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))",
            gap: 12,
          }}
        >
          {kpi("Revenue", money(store, k?.revenue ?? 0), ov.data?.deltas["revenue"])}
          {kpi("Orders", String(k?.orders ?? 0), ov.data?.deltas["orders"])}
          {kpi("Average order", money(store, k?.aov ?? 0), ov.data?.deltas["aov"])}
          {kpi("Visitors", String(k?.visitors ?? 0), ov.data?.deltas["visitors"])}
          {kpi(
            "Conversion",
            `${((k?.conversion ?? 0) * (k && k.conversion <= 1 ? 100 : 1)).toFixed(1)}%`,
            ov.data?.deltas["conversion"],
          )}
        </div>
      )}
      <div
        className="ad-split"
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit,minmax(300px,1fr))",
          gap: 14,
        }}
      >
        <div className="ad-card">
          <h3>Revenue</h3>
          <div style={{ height: 220 }}>
            <ResponsiveContainer>
              <AreaChart data={days}>
                <CartesianGrid vertical={false} stroke="var(--ad-line)" />
                <XAxis
                  dataKey="label"
                  tickLine={false}
                  axisLine={false}
                  fontSize={11}
                  minTickGap={30}
                />
                <YAxis tickLine={false} axisLine={false} fontSize={11} width={44} />
                <Tooltip />
                <Area
                  dataKey="revenue"
                  stroke="var(--ad-accent)"
                  fill="var(--ad-accent)"
                  fillOpacity={0.2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="ad-card">
          <h3>Orders per day</h3>
          <div style={{ height: 220 }}>
            <ResponsiveContainer>
              <BarChart data={days}>
                <CartesianGrid vertical={false} stroke="var(--ad-line)" />
                <XAxis
                  dataKey="label"
                  tickLine={false}
                  axisLine={false}
                  fontSize={11}
                  minTickGap={30}
                />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  fontSize={11}
                  width={30}
                  allowDecimals={false}
                />
                <Tooltip />
                <Bar dataKey="orders" fill="var(--ad-accent)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
      <div
        className="ad-split"
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit,minmax(280px,1fr))",
          gap: 14,
        }}
      >
        <div className="ad-card">
          <h3>Top products</h3>
          {(top.data ?? []).map((p) => (
            <div
              key={p.productId}
              style={{
                display: "flex",
                justifyContent: "space-between",
                fontSize: 13,
                padding: "4px 0",
              }}
            >
              <span>{p.title}</span>
              <span>
                {p.units} sold · <b>{money(store, p.revenue)}</b>
              </span>
            </div>
          ))}
          {top.data?.length === 0 ? <span className="ad-sub">No sales in this period.</span> : null}
        </div>
        <div className="ad-card">
          <h3>Low stock</h3>
          {(low.data ?? []).map((p, i) => (
            <div
              key={p.id ?? p.productId ?? i}
              style={{
                display: "flex",
                justifyContent: "space-between",
                fontSize: 13,
                padding: "4px 0",
              }}
            >
              <span>{p.title}</span>
              <b style={{ color: p.stock === 0 ? "#dc2626" : "#d97706" }}>{p.stock} left</b>
            </div>
          ))}
          {low.data?.length === 0 ? (
            <span className="ad-sub">Everything is well stocked.</span>
          ) : null}
        </div>
        <div className="ad-card">
          <h3>Orders waiting</h3>
          {(pend.data ?? []).map((o) => (
            <button
              key={o.id}
              type="button"
              className="ad-btn"
              style={{ justifyContent: "space-between", width: "100%", marginBottom: 6 }}
              onClick={() => go(`orders/${o.id}`)}
            >
              <span>{o.number}</span>
              <b>{money(store, o.total)}</b>
            </button>
          ))}
          {pend.data?.length === 0 ? <span className="ad-sub">No pending orders.</span> : null}
        </div>
      </div>
      <div
        className="ad-split"
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit,minmax(280px,1fr))",
          gap: 14,
        }}
      >
        <div className="ad-card">
          <h3>Conversion funnel</h3>
          {(funnel.data?.steps ?? []).map((s, i, a) => (
            <div key={s.step} style={{ fontSize: 13, padding: "4px 0" }}>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span>{s.step}</span>
                <b>{s.count}</b>
              </div>
              <div style={{ height: 6, background: "var(--ad-line)", borderRadius: 4 }}>
                <div
                  style={{
                    height: 6,
                    borderRadius: 4,
                    background: "var(--ad-accent)",
                    width: `${a[0] && a[0].count ? Math.max(2, (s.count / a[0].count) * 100) : 0}%`,
                  }}
                />
              </div>
              {i === 0 ? null : null}
            </div>
          ))}
        </div>
        <div className="ad-card">
          <h3>Traffic</h3>
          <div className="ad-sub">
            {traffic.data?.visitors ?? 0} visitors · {traffic.data?.sessions ?? 0} sessions
          </div>
          <div className="ad-sub">
            Devices:{" "}
            {Object.entries(traffic.data?.devices ?? {})
              .map(([d, n]) => `${d} ${n}`)
              .join(" · ")}
          </div>
          <h3 style={{ marginTop: 10 }}>Top pages</h3>
          {(traffic.data?.topPages ?? []).slice(0, 5).map((p) => (
            <div
              key={p.path}
              className="ad-sub"
              style={{ display: "flex", justifyContent: "space-between" }}
            >
              <span>{p.path}</span>
              <b>{p.views}</b>
            </div>
          ))}
          <h3 style={{ marginTop: 10 }}>Referrers</h3>
          {(traffic.data?.topReferrers ?? []).slice(0, 5).map((p) => (
            <div
              key={p.host}
              className="ad-sub"
              style={{ display: "flex", justifyContent: "space-between" }}
            >
              <span>{p.host}</span>
              <b>{p.visits}</b>
            </div>
          ))}
        </div>
        <div className="ad-card">
          <h3>Customers</h3>
          <div style={{ fontSize: 13, display: "grid", gap: 4 }}>
            <span>
              New: <b>{cust.data?.newCustomers ?? 0}</b>
            </span>
            <span>
              Returning: <b>{cust.data?.returningCustomers ?? 0}</b>
            </span>
            <span>
              Average lifetime value: <b>{money(store, cust.data?.averageLifetimeValue ?? 0)}</b>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

// ================================================================= activity

export function ActivityPage({ storeId }: PageProps) {
  const q = useActivity(storeId);
  if (!apiEnabled()) return <Needs name="Activity" />;
  return (
    <div className="ad-page">
      <PageHead title="Activity" sub="What your team did recently" />
      <div className="ad-card">
        {q.isPending ? (
          <Skeleton />
        ) : (q.data?.length ?? 0) === 0 ? (
          <Empty title="Nothing yet" text="Changes made in this store will appear here." />
        ) : (
          <div className="ad-timeline" style={{ display: "grid", gap: 10 }}>
            {q.data?.map((a) => (
              <div
                key={a.id}
                style={{ display: "flex", justifyContent: "space-between", gap: 12, fontSize: 13 }}
              >
                <span>{a.summary}</span>
                <span className="ad-sub">{t(a.at)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ================================================================= account, sessions, recovery codes

function SessionsList() {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["extras", "sessions"],
    queryFn: authApi.sessions,
    enabled: apiEnabled(),
  });
  const revoke = (s: ApiSession) =>
    authApi
      .revokeSession(s.id)
      .then(() => qc.invalidateQueries({ queryKey: ["extras", "sessions"] }))
      .catch((e) => toast.error(describeError(e)));
  return (
    <div style={{ display: "grid", gap: 8 }}>
      <h3 style={{ margin: 0 }}>Devices signed in</h3>
      {(q.data ?? []).map((s) => (
        <div
          key={s.id}
          style={{
            display: "flex",
            justifyContent: "space-between",
            gap: 8,
            fontSize: 13,
            alignItems: "center",
          }}
        >
          <span>
            <b>{s.deviceLabel}</b> {s.current ? <Pill kind="active">this device</Pill> : null}
            <div className="ad-sub">
              {s.ip ?? "unknown IP"} · last used {t(s.lastUsedAt)}
            </div>
          </span>
          {s.current ? null : (
            <button type="button" className="ad-btn sm" onClick={() => void revoke(s)}>
              Sign out
            </button>
          )}
        </div>
      ))}
      {(q.data?.length ?? 0) > 1 ? (
        <button
          type="button"
          className="ad-btn"
          onClick={() =>
            void authApi
              .logoutOthers()
              .then(() => {
                toast.success("Signed out everywhere else");
                return qc.invalidateQueries({ queryKey: ["extras", "sessions"] });
              })
              .catch((e) => toast.error(describeError(e)))
          }
        >
          Sign out everywhere else
        </button>
      ) : null}
    </div>
  );
}

function RecoveryCodesCard({ enabled }: { enabled: boolean }) {
  const [code, setCode] = useState("");
  const [codes, setCodes] = useState<string[] | null>(null);
  if (!enabled) return null;
  return (
    <div style={{ display: "grid", gap: 8 }}>
      <h3 style={{ margin: 0 }}>Recovery codes</h3>
      <span className="ad-sub">
        Generate a new set (the old codes stop working). Enter a code from your authenticator app.
      </span>
      <div style={{ display: "flex", gap: 8 }}>
        <input
          className="ad-input"
          style={{ width: 140 }}
          inputMode="numeric"
          maxLength={6}
          placeholder="123456"
          aria-label="Authenticator code"
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
        />
        <button
          type="button"
          className="ad-btn"
          disabled={code.length !== 6}
          onClick={() =>
            void authApi
              .newRecoveryCodes({ code })
              .then((r) => {
                setCodes(r.recoveryCodes);
                setCode("");
              })
              .catch((e) => toast.error(describeError(e)))
          }
        >
          New recovery codes
        </button>
      </div>
      {codes ? (
        <div
          className="ad-card"
          style={{ fontFamily: "monospace", fontSize: 13, display: "grid", gap: 2 }}
        >
          {codes.map((c) => (
            <span key={c}>{c}</span>
          ))}
          <span className="ad-sub">Save these now. They are not shown again.</span>
        </div>
      ) : null}
    </div>
  );
}

/** Profile, sessions, recovery codes, data export and account deletion (B-01..B-03, B-07, A-sessions). */
export function AccountCard({ onDeleted }: { onDeleted?: () => void }) {
  const q = useAccount();
  const qc = useQueryClient();
  const [name, setName] = useState<string | null>(null);
  const [del, setDel] = useState(false);
  const [pw, setPw] = useState("");
  if (!apiEnabled()) return null;
  if (q.isPending) return <Skeleton rows={3} />;
  const a = q.data;
  if (!a) return null;
  return (
    <div className="ad-card" style={{ display: "grid", gap: 14 }}>
      <h3 style={{ margin: 0 }}>My account</h3>
      <F label="Full name">
        <div style={{ display: "flex", gap: 8 }}>
          <input
            className="ad-input"
            value={name ?? a.fullName}
            onChange={(e) => setName(e.target.value)}
          />
          <button
            type="button"
            className="ad-btn"
            disabled={name === null || name === a.fullName}
            onClick={() =>
              void extrasApi
                .accountRename(name ?? "")
                .then(() => {
                  toast.success("Name updated");
                  setName(null);
                  return qc.invalidateQueries({ queryKey: ["extras", "account"] });
                })
                .catch((e) => toast.error(describeError(e)))
            }
          >
            Save
          </button>
        </div>
      </F>
      <div className="ad-sub">
        {a.email} · member since {t(a.createdAt)} · {a.ownedStores} store(s)
      </div>
      {a.emailVerified ? (
        <Pill kind="active">E-mail verified</Pill>
      ) : (
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <Pill kind="draft">E-mail not verified</Pill>
          <button
            type="button"
            className="ad-btn sm"
            onClick={() =>
              void authApi
                .resendVerification()
                .then(() => toast.success("Verification e-mail sent"))
                .catch((e) => toast.error(describeError(e)))
            }
          >
            Resend verification e-mail
          </button>
        </div>
      )}
      <SessionsList />
      <RecoveryCodesCard enabled={a.twoFactorEnabled} />
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button
          type="button"
          className="ad-btn"
          onClick={() =>
            void extrasApi
              .accountExport()
              .then((d) =>
                downloadBlob(
                  new Blob([JSON.stringify(d, null, 2)], { type: "application/json" }),
                  "my-data.json",
                ),
              )
              .catch((e) => toast.error(describeError(e)))
          }
        >
          <Download size={15} />
          Download my data
        </button>
        <button
          type="button"
          className="ad-btn"
          style={{ color: "#dc2626" }}
          onClick={() => setDel(true)}
        >
          <Boxes size={15} />
          Delete my account
        </button>
      </div>
      {del ? (
        <Modal title="Delete your account" onClose={() => setDel(false)}>
          <p className="ad-sub" style={{ margin: 0 }}>
            This removes your sign-in and your access to every store. You must delete or transfer
            the stores you own first ({a.ownedStores} now). Enter your password to confirm.
          </p>
          <input
            className="ad-input"
            type="password"
            aria-label="Password"
            value={pw}
            onChange={(e) => setPw(e.target.value)}
          />
          <button
            type="button"
            className="ad-btn primary"
            style={{ background: "#dc2626" }}
            disabled={!pw}
            onClick={() =>
              void extrasApi
                .accountDelete(pw)
                .then(() => {
                  toast.success("Account deleted");
                  onDeleted?.();
                })
                .catch((e) => toast.error(describeError(e)))
            }
          >
            Delete forever
          </button>
        </Modal>
      ) : null}
    </div>
  );
}

// ================================================================= domain purchase

export function DomainPurchaseCard({ storeId, domain }: { storeId: string; domain: string }) {
  const [ask, setAsk] = useState(false);
  const qc = useQueryClient();
  const check = useQuery({
    queryKey: ["extras", storeId, "domain-availability", domain],
    queryFn: async () => {
      const { domainApi } = await import("@/api/provisioning");
      return domainApi.availability(domain);
    },
    enabled: apiEnabled() && !!domain,
  });
  const buy = useExtrasMutation(storeId, () => extrasApi.domainPurchase(storeId, true));
  const d = check.data;
  if (!apiEnabled() || !d) return null;
  // the store itself holds the name once it exists, so "taken" here means "already registered to this store":
  // the card would only show a dead, disabled button
  if (!d.available) return null;
  return (
    <div className="ad-card" style={{ display: "grid", gap: 8 }}>
      <h3 style={{ margin: 0 }}>Buy this domain</h3>
      <span className="ad-sub">
        {d.domain}:{" "}
        {d.available
          ? `available${d.price ? ` · ${d.price} per year` : ""}`
          : d.message || "not available"}
      </span>
      <button
        type="button"
        className="ad-btn primary"
        disabled={!d.available}
        onClick={() => setAsk(true)}
      >
        Purchase (simulated)
      </button>
      {ask ? (
        <Confirm
          title={`Buy ${d.domain}?`}
          text="Payment is simulated in this demo: no money moves. The domain is attached to your store."
          action="Buy"
          onNo={() => setAsk(false)}
          onYes={() =>
            buy
              .mutateAsync(undefined)
              .then((r) => {
                toast.success(`${r.domain} purchased`);
                setAsk(false);
                void qc.invalidateQueries();
              })
              .catch((e) => {
                toast.error(describeError(e));
                setAsk(false);
              })
          }
        />
      ) : null}
    </div>
  );
}

/* ---------- store summary, QR, language and storefront text (Settings) ---------- */

export function StoreOverviewCard({
  storeId,
  store,
}: {
  storeId: string;
  store: PageProps["store"];
}) {
  const q = useQuery({
    queryKey: ["extras", storeId, "summary"],
    queryFn: () => extrasApi.summary(storeId),
    enabled: apiEnabled(),
  });
  const qr = useQuery({
    queryKey: ["extras", storeId, "qr"],
    queryFn: async () => URL.createObjectURL(await extrasApi.qr(storeId)),
    enabled: apiEnabled(),
    staleTime: Infinity,
    retry: false,
  });
  if (!apiEnabled()) return null;
  const s = q.data;
  return (
    <div className="ad-card" style={{ display: "grid", gap: 12 }}>
      <h3 style={{ margin: 0 }}>Store at a glance</h3>
      {q.isPending ? (
        <Skeleton rows={2} />
      ) : s ? (
        <div style={{ display: "flex", gap: 20, flexWrap: "wrap", alignItems: "center" }}>
          <div className="ad-grid g4" style={{ flex: 1, minWidth: 260 }}>
            <div>
              <div className="ad-sub">Health</div>
              <Pill kind={s.health === "ok" || s.health === "healthy" ? "ok" : "muted"}>
                {s.health}
              </Pill>
            </div>
            <div>
              <div className="ad-sub">Revenue, 30 days</div>
              <b>{money(store, s.revenue30d)}</b>
            </div>
            <div>
              <div className="ad-sub">Last order</div>
              <b>{s.lastOrderAt ? dateTimeFmt(new Date(s.lastOrderAt).getTime()) : "None yet"}</b>
            </div>
            {Object.entries(s.counts).map(([k, v]) => (
              <div key={k}>
                <div className="ad-sub">{k}</div>
                <b>{v}</b>
              </div>
            ))}
          </div>
          {qr.data ? (
            <div style={{ textAlign: "center" }}>
              <img src={qr.data} alt="QR code of your store" width={96} height={96} />
              <div>
                <a className="ad-btn sm" href={qr.data} download="store-qr.svg">
                  <Download size={14} />
                  QR
                </a>
              </div>
            </div>
          ) : null}
        </div>
      ) : (
        <span className="ad-sub">Summary unavailable.</span>
      )}
    </div>
  );
}

export function LocaleCard({ storeId, store }: { storeId: string; store: PageProps["store"] }) {
  const qc = useQueryClient();
  const countries = useCountries();
  const currencies = useCurrencies();
  const [v, setV] = useState({
    language: store.identity.language as string,
    currency: store.identity.currency as string,
    country: store.identity.country as string,
  });
  const [busy, setBusy] = useState(false);
  if (!apiEnabled()) return null;
  const dirty =
    v.language !== store.identity.language ||
    v.currency !== store.identity.currency ||
    v.country !== store.identity.country;
  return (
    <div className="ad-card" style={{ display: "grid", gap: 14 }}>
      <h3 style={{ margin: 0 }}>Language and region</h3>
      <div className="ad-grid g4">
        <F label="Language">
          <select
            className="ad-input"
            value={v.language}
            onChange={(e) => setV({ ...v, language: e.target.value })}
          >
            <option value="en">English</option>
            <option value="fr">Français</option>
            <option value="ar">العربية</option>
          </select>
        </F>
        <F label="Country">
          <select
            className="ad-input"
            value={v.country}
            onChange={(e) => {
              const c = countries.find((x) => x.name === e.target.value);
              setV({ ...v, country: e.target.value, currency: c?.currency ?? v.currency });
            }}
          >
            {countries.map((c) => (
              <option key={c.name} value={c.name}>
                {c.flag} {c.name}
              </option>
            ))}
          </select>
        </F>
        <F label="Currency">
          <select
            className="ad-input"
            value={v.currency}
            onChange={(e) => setV({ ...v, currency: e.target.value })}
          >
            {currencies.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </F>
      </div>
      <div>
        <button
          type="button"
          className="ad-btn primary"
          disabled={!dirty || busy}
          onClick={() => {
            setBusy(true);
            extrasApi
              .locale(storeId, v)
              .then(() => {
                toast.success("Language and region saved");
                return qc.invalidateQueries();
              })
              .catch((err) => toast.error(describeError(err)))
              .finally(() => setBusy(false));
          }}
        >
          Save
        </button>
      </div>
    </div>
  );
}

export function StorefrontTextCard({
  storeId,
  store,
}: {
  storeId: string;
  store: PageProps["store"];
}) {
  const qc = useQueryClient();
  const c = store.design.content;
  const [v, setV] = useState({
    heroTitle: c.heroTitle ?? "",
    heroSubtitle: c.heroSubtitle ?? "",
    heroCta: c.heroCta ?? "",
    announcement: c.announcement ?? "",
  });
  const [busy, setBusy] = useState(false);
  if (!apiEnabled()) return null;
  const labels: [keyof typeof v, string][] = [
    ["heroTitle", "Homepage headline"],
    ["heroSubtitle", "Homepage subtitle"],
    ["heroCta", "Button text"],
    ["announcement", "Announcement bar"],
  ];
  return (
    <div className="ad-card" style={{ display: "grid", gap: 14 }}>
      <h3 style={{ margin: 0 }}>Storefront text</h3>
      <p className="ad-sub" style={{ margin: 0 }}>
        Quick edit of the words on your homepage. Saving publishes right away.
      </p>
      <div className="ad-grid g2">
        {labels.map(([k, label]) => (
          <F key={k} label={label}>
            <input
              className="ad-input"
              value={v[k]}
              onChange={(e) => setV({ ...v, [k]: e.target.value })}
            />
          </F>
        ))}
      </div>
      <div>
        <button
          type="button"
          className="ad-btn primary"
          disabled={busy}
          onClick={() => {
            setBusy(true);
            extrasApi
              .designContent(storeId, v)
              .then(() => {
                toast.success("Storefront text published");
                return qc.invalidateQueries();
              })
              .catch((err) => toast.error(describeError(err)))
              .finally(() => setBusy(false));
          }}
        >
          Publish text
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- Q-10, Q-11, E-06 (Appearance)

/**
 * "Publish now" shortcuts for the layout (Q-10) and the theme mode (Q-11): they go live at once
 * without publishing the rest of the draft. Also lists how alike the other stores' designs are (E-06).
 */
export function QuickPublishCard({
  storeId,
  sections,
  darkMode,
  onDone,
}: {
  storeId: string;
  sections: DesignConfig["sections"];
  darkMode: DesignConfig["darkMode"];
  /** Called after a quick publish so the editor can reload the published design and the draft's ETag. */
  onDone: () => Promise<void> | void;
}) {
  const [busy, setBusy] = useState<"" | "sections" | "theme">("");
  const similar = useSimilarDesigns(storeId);
  const stores = useApiStores();
  const nameOf = (id: string) => stores.data?.find((x) => x.id === id)?.identity.name ?? id;
  const run = async (what: "sections" | "theme", fn: () => Promise<unknown>, ok: string) => {
    setBusy(what);
    try {
      await fn();
      await onDone();
      toast.success(ok);
    } catch (e) {
      toast.error(describeError(e));
    } finally {
      setBusy("");
    }
  };
  const mine = (similar.data ?? []).filter((p) => p.a === storeId || p.b === storeId);
  return (
    <div style={{ display: "grid", gap: 10 }} data-testid="quick-publish">
      <h3 style={{ margin: 0, fontSize: 14 }}>Publish just this</h3>
      <span className="ad-sub">
        Push the section order or the theme mode live without publishing the rest of your draft.
      </span>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button
          type="button"
          className="ad-btn sm"
          disabled={busy !== ""}
          onClick={() =>
            void run(
              "sections",
              () => platformApi.sections(storeId, sections),
              "Section order is live.",
            )
          }
        >
          {busy === "sections" ? "Publishing…" : "Publish section order"}
        </button>
        <button
          type="button"
          className="ad-btn sm"
          disabled={busy !== ""}
          onClick={() =>
            void run(
              "theme",
              () => platformApi.themeMode(storeId, darkMode),
              `Theme mode "${darkMode}" is live.`,
            )
          }
        >
          {busy === "theme" ? "Publishing…" : `Publish theme mode (${darkMode})`}
        </button>
      </div>
      {mine.length > 0 ? (
        <div style={{ display: "grid", gap: 4 }}>
          <b style={{ fontSize: 13 }}>Closest to your other stores</b>
          {mine.slice(0, 3).map((p) => (
            <span key={p.a + p.b} className="ad-sub">
              {nameOf(p.a === storeId ? p.b : p.a)}: {p.similarity}% similar
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------- T-04 (wording overrides)

const WORDING_KEYS: [string, string][] = [
  ["checkout", "Checkout button"],
  ["viewCart", "View cart"],
  ["quickAdd", "Quick add"],
  ["loadMore", "Load more"],
  ["trackOrder", "Order status title"],
  ["outStock", "Sold out label"],
];

/** Changes a few storefront labels for the store's language; the storefront merges them over its built-in text. */
export function WordingCard({ storeId, store }: { storeId: string; store: PageProps["store"] }) {
  const lang = store.identity.language;
  const qc = useQueryClient();
  const current = useQuery({
    queryKey: ["public", storeId, "strings", lang],
    queryFn: () => platformApi.strings(storeId, lang),
    enabled: apiEnabled(),
  });
  const [draft, setDraft] = useState<Record<string, string> | null>(null);
  const [busy, setBusy] = useState(false);
  if (!apiEnabled()) return null;
  const values = draft ?? current.data?.strings ?? {};
  return (
    <div className="ad-card" style={{ display: "grid", gap: 14 }} data-testid="wording-card">
      <h3 style={{ margin: 0 }}>Storefront wording ({lang.toUpperCase()})</h3>
      <p className="ad-sub" style={{ margin: 0 }}>
        Leave a field empty to keep the standard wording.
      </p>
      <div className="ad-grid g2">
        {WORDING_KEYS.map(([k, label]) => (
          <F key={k} label={label}>
            <input
              className="ad-input"
              maxLength={200}
              value={values[k] ?? ""}
              onChange={(e) => setDraft({ ...values, [k]: e.target.value })}
            />
          </F>
        ))}
      </div>
      <div>
        <button
          type="button"
          className="ad-btn primary"
          disabled={busy || draft === null}
          onClick={async () => {
            setBusy(true);
            try {
              const clean = Object.fromEntries(
                Object.entries(values).filter(([, v]) => v.trim() !== ""),
              );
              await platformApi.putStrings(storeId, lang, clean);
              setDraft(null);
              await qc.invalidateQueries({ queryKey: ["public"] });
              toast.success("Wording saved.");
            } catch (e) {
              toast.error(describeError(e));
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? "Saving…" : "Save wording"}
        </button>
      </div>
    </div>
  );
}
