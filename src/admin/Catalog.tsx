import { useEffect, useMemo, useState } from "react";
import { Download, Plus, Search, Trash2 } from "lucide-react";
import { nanoid } from "nanoid";
import { toast } from "sonner";
import { z } from "zod";
import type { Category, Discount } from "@/types/store";
import { useStudioStore } from "@/store/useStudioStore";
import { artUrl } from "@/storefront/ctx";
import { downloadBlob } from "@/lib/download";
import { apiEnabled, describeError, fieldErrors } from "@/api/client";
import {
  catalogApi,
  categoryFromApi,
  customerFromApi,
  discountFromApi,
  discountToRequest,
  fallbackArt,
  useApiCategories,
  useApiDiscounts,
  useCatalogMutation,
  useCustomerDetail,
  useCustomerList,
  useCustomerOrders,
} from "@/api/catalog";
import { toEpochMs } from "@/api/client";
import { CustomerFormModal, CustomerTools, DiscountUsage } from "./Extras";
import {
  Confirm,
  Drawer,
  Empty,
  F,
  Modal,
  PageHead,
  Pill,
  Skeleton,
  dateFmt,
  dateTimeFmt,
  money,
  useLatency,
  type PageProps,
} from "./shared";

const slugOf = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

function Failed({ message, retry }: { message: string; retry: () => void }) {
  return (
    <div className="ad-page">
      <Empty
        art="error"
        title="Couldn’t load this page"
        text={message}
        action={
          <button type="button" className="ad-btn primary" onClick={retry}>
            Try again
          </button>
        }
      />
    </div>
  );
}

// ================================================================= categories

interface CategoriesSource {
  ready: boolean;
  error: string | null;
  retry: () => void;
  cats: Category[];
  countOf: (id: string) => number;
  move: (i: number, d: number) => Promise<void>;
  save: (input: { cat: Category | null; name: string; description: string }) => Promise<void>;
  remove: (cat: Category, moveTo: string) => Promise<void>;
}

function useLocalCategories({ store, storeId }: PageProps): CategoriesSource {
  const ready = useLatency("categories");
  const update = useStudioStore((s) => s.updateStore);
  return {
    ready,
    error: null,
    retry: () => undefined,
    cats: store.catalog.categories,
    countOf: (id) => store.catalog.products.filter((p) => p.categoryId === id).length,
    move: async (i, d) =>
      update(storeId, (s) => {
        const c = [...s.catalog.categories];
        const j = i + d;
        if (j < 0 || j >= c.length) return s;
        [c[i], c[j]] = [c[j]!, c[i]!];
        return { ...s, catalog: { ...s.catalog, categories: c } };
      }),
    save: async ({ cat, name, description }) =>
      update(storeId, (s) => {
        const art = cat?.art ?? {
          kind: s.identity.businessType,
          variant: s.catalog.categories.length % 6,
          view: 0,
          colors: [
            s.design.palette.primary,
            s.design.palette.accent,
            s.design.palette.surfaceAlt,
          ] as [string, string, string],
        };
        const next: Category = {
          id: cat?.id ?? nanoid(6),
          slug: slugOf(name),
          name: name.trim(),
          description,
          art,
        };
        return {
          ...s,
          catalog: {
            ...s.catalog,
            categories: cat
              ? s.catalog.categories.map((c) => (c.id === cat.id ? next : c))
              : [...s.catalog.categories, next],
          },
        };
      }),
    remove: async (cat, fb) =>
      update(storeId, (s) => ({
        ...s,
        catalog: {
          categories: s.catalog.categories.filter((c) => c.id !== cat.id),
          products: s.catalog.products.map((p) =>
            p.categoryId === cat.id ? { ...p, categoryId: fb } : p,
          ),
        },
      })),
  };
}

function useApiCategorySource({ store, storeId }: PageProps): CategoriesSource {
  const q = useApiCategories(storeId);
  const palette = [
    store.design.palette.primary,
    store.design.palette.accent,
    store.design.palette.surfaceAlt,
  ];
  const fallback = fallbackArt(store.identity.businessType, palette);
  const cats = useMemo(
    () => (q.data ?? []).map((c) => categoryFromApi(c, fallback)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [q.data, store.design.palette],
  );
  const reorder = useCatalogMutation(storeId, (ids: string[]) =>
    catalogApi.categories.reorder(storeId, ids),
  );
  const create = useCatalogMutation(storeId, (b: Record<string, unknown>) =>
    catalogApi.categories.create(storeId, b),
  );
  const update = useCatalogMutation(storeId, (i: { id: string; body: Record<string, unknown> }) =>
    catalogApi.categories.update(storeId, i.id, i.body),
  );
  const del = useCatalogMutation(storeId, (i: { id: string; moveTo: string }) =>
    catalogApi.categories.remove(storeId, i.id, i.moveTo || undefined),
  );
  return {
    ready: !q.isPending,
    error: q.error ? describeError(q.error) : null,
    retry: () => void q.refetch(),
    cats,
    countOf: (id) => cats.find((c) => c.id === id)?.productCount ?? 0,
    move: async (i, d) => {
      const ids = cats.map((c) => c.id);
      const j = i + d;
      if (j < 0 || j >= ids.length) return;
      [ids[i], ids[j]] = [ids[j]!, ids[i]!];
      await reorder.mutateAsync(ids);
    },
    save: async ({ cat, name, description }) => {
      const base = {
        name: name.trim(),
        description,
        visible: cat?.visible ?? true,
      };
      if (cat) {
        const { src: _src, assetId, alt: _alt, ...art } = cat.art;
        await update.mutateAsync({
          id: cat.id,
          body: { ...base, slug: cat.slug, art, ...(assetId ? { imageAssetId: assetId } : {}) },
        });
      } else {
        await create.mutateAsync({ ...base, art: { ...fallback, variant: cats.length % 6 } });
      }
    },
    remove: async (cat, moveTo) => {
      await del.mutateAsync({ id: cat.id, moveTo: countOfCat(cat) > 0 ? moveTo : "" });
    },
  };
}
const countOfCat = (c: Category) => c.productCount ?? 0;

const useCategoriesSource = apiEnabled() ? useApiCategorySource : useLocalCategories;

export function Categories(props: PageProps) {
  const src = useCategoriesSource(props);
  const [edit, setEdit] = useState<Category | "new" | null>(null);
  const [rm, setRm] = useState<Category | null>(null);
  const [busy, setBusy] = useState(false);
  const { store } = props;
  const cats = src.cats;
  const run = async (job: () => Promise<void>, ok?: string) => {
    setBusy(true);
    try {
      await job();
      if (ok) toast.success(ok);
    } catch (err) {
      toast.error(describeError(err));
    } finally {
      setBusy(false);
    }
  };
  if (!src.ready)
    return (
      <div className="ad-page">
        <Skeleton rows={4} />
      </div>
    );
  if (src.error) return <Failed message={src.error} retry={src.retry} />;
  return (
    <div className="ad-page">
      <PageHead
        title="Categories"
        sub="Drag-free ordering: use the arrows. Order controls the storefront."
        actions={
          <button type="button" className="ad-btn primary" onClick={() => setEdit("new")}>
            <Plus size={15} />
            Add category
          </button>
        }
      />
      <div className="ad-card" style={{ display: "grid", gap: 10 }}>
        {cats.map((c, i) => (
          <div
            key={c.id}
            style={{
              display: "flex",
              gap: 12,
              alignItems: "center",
              padding: 8,
              borderRadius: 10,
              border: "1px solid var(--ad-line)",
            }}
          >
            <img className="ad-thumb" alt="" src={artUrl(c.art, store.design, 80)} />
            <button
              type="button"
              style={{ flex: 1, textAlign: "start", background: "none", border: 0, minWidth: 0 }}
              onClick={() => setEdit(c)}
            >
              <b>{c.name}</b>
              <div className="ad-sub">{src.countOf(c.id)} products</div>
            </button>
            <button
              type="button"
              className="ad-ic"
              aria-label={`Move ${c.name} up`}
              disabled={i === 0 || busy}
              onClick={() => void run(() => src.move(i, -1))}
            >
              ↑
            </button>
            <button
              type="button"
              className="ad-ic"
              aria-label={`Move ${c.name} down`}
              disabled={i === cats.length - 1 || busy}
              onClick={() => void run(() => src.move(i, 1))}
            >
              ↓
            </button>
            <button
              type="button"
              className="ad-ic"
              aria-label={`Delete ${c.name}`}
              onClick={() => setRm(c)}
            >
              <Trash2 size={15} />
            </button>
          </div>
        ))}
        {cats.length === 0 ? (
          <Empty title="No categories" text="Add a category to organize your products." />
        ) : null}
      </div>
      {edit ? (
        <CatForm
          cat={edit === "new" ? null : edit}
          onSave={src.save}
          onClose={() => setEdit(null)}
        />
      ) : null}
      {rm ? (
        <Confirm
          title={`Delete ${rm.name}?`}
          text={`Its ${src.countOf(rm.id)} products will move to the first remaining category.`}
          action="Delete category"
          onNo={() => setRm(null)}
          onYes={() => {
            const target = rm;
            setRm(null);
            const fb = cats.find((c) => c.id !== target.id)?.id ?? "";
            void run(() => src.remove(target, fb), "Category deleted");
          }}
        />
      ) : null}
    </div>
  );
}

function CatForm({
  cat,
  onSave,
  onClose,
}: {
  cat: Category | null;
  onSave: CategoriesSource["save"];
  onClose: () => void;
}) {
  const [name, setName] = useState(cat?.name ?? "");
  const [desc, setDesc] = useState(cat?.description ?? "");
  const [err, setErr] = useState("");
  const [saving, setSaving] = useState(false);
  const submit = async () => {
    if (name.trim().length < 2) {
      setErr("Enter a category name");
      return;
    }
    setSaving(true);
    try {
      await onSave({ cat, name, description: desc });
      toast.success("Category saved");
      onClose();
    } catch (e) {
      setErr(fieldErrors(e)["name"] ?? describeError(e));
    } finally {
      setSaving(false);
    }
  };
  return (
    <Modal title={cat ? "Edit category" : "Add category"} onClose={onClose}>
      <F label="Name" error={err}>
        <input
          className="ad-input"
          value={name}
          onChange={(e) => setName(e.target.value)}
          autoFocus
        />
      </F>
      <F label="Description">
        <textarea
          className="ad-input"
          rows={3}
          value={desc}
          onChange={(e) => setDesc(e.target.value)}
        />
      </F>
      <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
        <button type="button" className="ad-btn" onClick={onClose}>
          Cancel
        </button>
        <button
          type="button"
          className="ad-btn primary"
          disabled={saving}
          onClick={() => void submit()}
        >
          {saving ? "Saving…" : "Save"}
        </button>
      </div>
    </Modal>
  );
}

// ================================================================= customers

interface CustRow {
  id: string;
  name: string;
  email: string;
  phone: string;
  address: string;
  createdAt: number;
  orders: number;
  spent: number;
  last: number | undefined;
}
interface CustOrder {
  id: string;
  number: string;
  at: number;
  status: string;
  total: number;
}
interface CustomersSource {
  ready: boolean;
  error: string | null;
  retry: () => void;
  rows: CustRow[];
  total: number;
  page: number;
  totalPages: number;
  setPage: (p: number) => void;
  /** The customer named by the URL and their orders. */
  active: { row: CustRow; orders: CustOrder[]; spent: number } | null;
  /** API orders belong to phase 3 pages; their detail view is not wired yet. */
  ordersLinked: boolean;
  exportCsv: () => Promise<void>;
}

function useLocalCustomers({ store }: PageProps, q: string, sub: string): CustomersSource {
  const ready = useLatency("customers");
  const stats = useMemo(
    () =>
      store.customers
        .map((c) => {
          const os = store.orders.filter((o) => o.customerId === c.id || o.email === c.email);
          return {
            row: {
              ...c,
              orders: os.length,
              spent: os.filter((o) => o.status !== "cancelled").reduce((a, o) => a + o.total, 0),
              last: os[0]?.createdAt,
            } as CustRow,
            os,
          };
        })
        .filter((x) => !q || `${x.row.name} ${x.row.email}`.toLowerCase().includes(q.toLowerCase()))
        .sort((a, b) => b.row.spent - a.row.spent),
    [store.customers, store.orders, q],
  );
  const found = sub ? stats.find((x) => x.row.id === sub) : undefined;
  return {
    ready,
    error: null,
    retry: () => undefined,
    rows: stats.map((x) => x.row),
    total: stats.length,
    page: 1,
    totalPages: 1,
    setPage: () => undefined,
    active: found
      ? {
          row: found.row,
          spent: found.row.spent,
          orders: found.os.map((o) => ({
            id: o.id,
            number: o.number,
            at: o.createdAt,
            status: o.status,
            total: o.total,
          })),
        }
      : null,
    ordersLinked: true,
    exportCsv: async () => {
      const lines = stats.map((x) =>
        [x.row.name, x.row.email, x.row.phone, x.row.orders, x.row.spent]
          .map((v) => `"${String(v).replace(/"/g, '""')}"`)
          .join(","),
      );
      downloadBlob(
        new Blob([["Name,Email,Phone,Orders,Spent", ...lines].join("\n")], { type: "text/csv" }),
        `${store.domain.name}-customers.csv`,
      );
    },
  };
}

function useApiCustomers({ store, storeId }: PageProps, q: string, sub: string): CustomersSource {
  const [page, setPage] = useState(1);
  const [term, setTerm] = useState(q);
  useEffect(() => {
    const t = window.setTimeout(() => setTerm(q), 300);
    return () => window.clearTimeout(t);
  }, [q]);
  useEffect(() => setPage(1), [term]);
  const list = useCustomerList(storeId, { q: term, sort: "-totalSpent", page, pageSize: 20 });
  const detail = useCustomerDetail(storeId, sub || undefined);
  const orders = useCustomerOrders(storeId, sub || undefined);
  const toRow = (c: NonNullable<typeof detail.data>): CustRow => ({
    ...customerFromApi(c),
    orders: c.ordersCount,
    spent: Number(c.totalSpent),
    last: toEpochMs(c.lastOrderAt) ?? undefined,
  });
  const rows = (list.data?.items ?? []).map(toRow);
  return {
    ready: !list.isPending,
    error: list.error ? describeError(list.error) : null,
    retry: () => void list.refetch(),
    rows,
    total: list.data?.total ?? 0,
    page,
    totalPages: Math.max(1, list.data?.totalPages ?? 1),
    setPage,
    active: detail.data
      ? {
          row: toRow(detail.data),
          spent: Number(detail.data.totalSpent),
          orders: (orders.data?.items ?? []).map((o) => ({
            id: o.id,
            number: o.number,
            at: toEpochMs(o.placedAt) ?? 0,
            status: o.status,
            total: Number(o.total),
          })),
        }
      : null,
    ordersLinked: false,
    exportCsv: async () =>
      downloadBlob(
        await catalogApi.customers.export(storeId, term),
        `${store.domain.name}-customers.csv`,
      ),
  };
}

const useCustomersSource = apiEnabled() ? useApiCustomers : useLocalCustomers;

export function Customers(props: PageProps & { sub: string }) {
  const { store, go, sub } = props;
  const [q, setQ] = useState("");
  const src = useCustomersSource(props, q, sub);
  const [busy, setBusy] = useState(false);
  const [newCust, setNewCust] = useState(false);
  if (!src.ready)
    return (
      <div className="ad-page">
        <Skeleton />
      </div>
    );
  if (src.error) return <Failed message={src.error} retry={src.retry} />;
  const active = src.active;
  return (
    <div className="ad-page">
      <PageHead
        title="Customers"
        sub={`${src.total} customers`}
        actions={
          <>
            {apiEnabled() ? (
              <button type="button" className="ad-btn primary" onClick={() => setNewCust(true)}>
                <Plus size={15} />
                New customer
              </button>
            ) : null}
            <button
              type="button"
              className="ad-btn"
              disabled={busy}
              onClick={() => {
                setBusy(true);
                src
                  .exportCsv()
                  .catch((err) => toast.error(describeError(err)))
                  .finally(() => setBusy(false));
              }}
            >
              <Download size={15} />
              Export CSV
            </button>
          </>
        }
      />
      <div className="ad-card" style={{ display: "grid", gap: 14 }}>
        <div style={{ position: "relative", maxWidth: 360 }}>
          <Search
            size={14}
            style={{
              position: "absolute",
              insetInlineStart: 11,
              top: 12,
              color: "var(--ad-muted)",
            }}
          />
          <input
            className="ad-input"
            style={{ paddingInlineStart: 32 }}
            placeholder="Search customers"
            aria-label="Search customers"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <div className="ad-tablewrap">
          <table className="ad-table">
            <thead>
              <tr>
                <th>Customer</th>
                <th>Orders</th>
                <th>Total spent</th>
                <th>Last order</th>
              </tr>
            </thead>
            <tbody>
              {src.rows.map((c) => (
                <tr key={c.id} data-click="true" onClick={() => go(`customers/${c.id}`)}>
                  <td>
                    <b>{c.name}</b>
                    <div className="ad-sub">{c.email}</div>
                  </td>
                  <td>{c.orders}</td>
                  <td>
                    <b>{money(store, c.spent)}</b>
                  </td>
                  <td>{c.last ? dateFmt(c.last) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {src.rows.length === 0 ? (
            <Empty
              art={q ? "no-results" : "empty-box"}
              title={q ? "No customers match" : "No customers yet"}
              text={q ? "Try a different search." : "Customers appear after their first order."}
            />
          ) : null}
        </div>
        {src.totalPages > 1 ? (
          <div className="ad-toolbar" style={{ justifyContent: "space-between" }}>
            <span className="ad-sub">
              Page {src.page} of {src.totalPages}
            </span>
            <span style={{ display: "flex", gap: 8 }}>
              <button
                type="button"
                className="ad-btn sm"
                disabled={src.page <= 1}
                onClick={() => src.setPage(src.page - 1)}
              >
                Previous
              </button>
              <button
                type="button"
                className="ad-btn sm"
                disabled={src.page >= src.totalPages}
                onClick={() => src.setPage(src.page + 1)}
              >
                Next
              </button>
            </span>
          </div>
        ) : null}
      </div>
      {newCust ? (
        <CustomerFormModal storeId={props.storeId} onClose={() => setNewCust(false)} />
      ) : null}
      {sub && active ? (
        <Drawer title={active.row.name} onClose={() => go("customers")}>
          {apiEnabled() ? (
            <CustomerTools
              storeId={props.storeId}
              customer={active.row}
              onErased={() => go("customers")}
            />
          ) : null}
          <div className="ad-card" style={{ fontSize: 13, display: "grid", gap: 4 }}>
            <span>{active.row.email}</span>
            <span>{active.row.phone}</span>
            <span className="ad-sub">{active.row.address}</span>
            <span className="ad-sub">Customer since {dateFmt(active.row.createdAt)}</span>
          </div>
          <div className="ad-card">
            <h3>
              Orders ({active.orders.length}) · {money(store, active.spent)}
            </h3>
            <div style={{ display: "grid", gap: 8 }}>
              {active.orders.map((o) => (
                <button
                  key={o.id}
                  type="button"
                  className="ad-btn"
                  style={{ justifyContent: "space-between" }}
                  disabled={!src.ordersLinked}
                  onClick={() => go(`orders/${o.id}`)}
                >
                  <span>
                    {o.number} · {dateTimeFmt(o.at)}
                  </span>
                  <Pill kind={o.status}>{o.status}</Pill>
                </button>
              ))}
              {active.orders.length === 0 ? <span className="ad-sub">No orders yet.</span> : null}
            </div>
          </div>
        </Drawer>
      ) : null}
    </div>
  );
}

// ================================================================= discounts

const dschema = z.object({
  code: z
    .string()
    .trim()
    .min(3, "At least 3 characters")
    .regex(/^[A-Za-z0-9_-]+$/, "Letters and numbers only"),
  value: z.number().min(0, "Can’t be negative"),
});

interface DiscountsSource {
  ready: boolean;
  error: string | null;
  retry: () => void;
  list: Discount[];
  save: (d: Discount, isNew: boolean) => Promise<void>;
  setActive: (d: Discount, active: boolean) => Promise<void>;
  remove: (d: Discount) => Promise<void>;
}

function useLocalDiscounts({ store, storeId }: PageProps): DiscountsSource {
  const ready = useLatency("discounts");
  const save = useStudioStore((s) => s.saveDiscount);
  const update = useStudioStore((s) => s.updateStore);
  return {
    ready,
    error: null,
    retry: () => undefined,
    list: store.settings.discounts,
    save: async (d) => save(storeId, d),
    setActive: async (d, active) => save(storeId, { ...d, active }),
    remove: async (d) =>
      update(storeId, (s) => ({
        ...s,
        settings: { ...s.settings, discounts: s.settings.discounts.filter((x) => x.id !== d.id) },
      })),
  };
}

function useApiDiscountSource({ storeId }: PageProps): DiscountsSource {
  const q = useApiDiscounts(storeId);
  const list = useMemo(() => (q.data ?? []).map(discountFromApi), [q.data]);
  const create = useCatalogMutation(storeId, (d: Discount) =>
    catalogApi.discounts.create(storeId, discountToRequest(d)),
  );
  const replace = useCatalogMutation(storeId, (d: Discount) =>
    catalogApi.discounts.update(storeId, d.id, discountToRequest(d)),
  );
  const toggle = useCatalogMutation(storeId, (i: { id: string; active: boolean }) =>
    catalogApi.discounts.setActive(storeId, i.id, i.active),
  );
  const del = useCatalogMutation(storeId, (id: string) => catalogApi.discounts.remove(storeId, id));
  return {
    ready: !q.isPending,
    error: q.error ? describeError(q.error) : null,
    retry: () => void q.refetch(),
    list,
    save: async (d, isNew) => {
      await (isNew ? create.mutateAsync(d) : replace.mutateAsync(d));
    },
    setActive: async (d, active) => {
      await toggle.mutateAsync({ id: d.id, active });
    },
    remove: async (d) => {
      await del.mutateAsync(d.id);
    },
  };
}

const useDiscountsSource = apiEnabled() ? useApiDiscountSource : useLocalDiscounts;

export function Discounts(props: PageProps) {
  const { store } = props;
  const src = useDiscountsSource(props);
  const [edit, setEdit] = useState<Discount | "new" | null>(null);
  const [usage, setUsage] = useState<Discount | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async (job: () => Promise<void>, ok?: string) => {
    setBusy(true);
    try {
      await job();
      if (ok) toast.success(ok);
    } catch (err) {
      toast.error(describeError(err));
    } finally {
      setBusy(false);
    }
  };
  if (!src.ready)
    return (
      <div className="ad-page">
        <Skeleton rows={3} />
      </div>
    );
  if (src.error) return <Failed message={src.error} retry={src.retry} />;
  const list = src.list;
  return (
    <div className="ad-page">
      <PageHead
        title="Discounts"
        sub="Codes customers can apply at checkout."
        actions={
          <button type="button" className="ad-btn primary" onClick={() => setEdit("new")}>
            <Plus size={15} />
            Create code
          </button>
        }
      />
      <div className="ad-card">
        <div className="ad-tablewrap">
          <table className="ad-table">
            <thead>
              <tr>
                <th>Code</th>
                <th>Type</th>
                <th>Value</th>
                <th>Usage</th>
                <th>Expires</th>
                <th>Active</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {list.map((d) => (
                <tr key={d.id}>
                  <td>
                    <b className="ad-code">{d.code}</b>
                  </td>
                  <td>{d.type}</td>
                  <td>
                    {d.type === "percentage"
                      ? `${d.value}%`
                      : d.type === "shipping"
                        ? "Free shipping"
                        : money(store, d.value)}
                    {d.minimum ? <div className="ad-sub">min {money(store, d.minimum)}</div> : null}
                  </td>
                  <td>
                    {d.used} / {d.usageLimit || "∞"}
                  </td>
                  <td>{d.expiresAt ? dateFmt(d.expiresAt) : "Never"}</td>
                  <td>
                    <input
                      type="checkbox"
                      aria-label={`Activate ${d.code}`}
                      checked={d.active}
                      disabled={busy}
                      onChange={(e) => void run(() => src.setActive(d, e.target.checked))}
                    />
                  </td>
                  <td style={{ textAlign: "end" }}>
                    {apiEnabled() ? (
                      <button type="button" className="ad-btn sm" onClick={() => setUsage(d)}>
                        Usage
                      </button>
                    ) : null}
                    <button type="button" className="ad-btn sm" onClick={() => setEdit(d)}>
                      Edit
                    </button>
                    <button
                      type="button"
                      className="ad-ic"
                      aria-label={`Delete ${d.code}`}
                      disabled={busy}
                      onClick={() => void run(() => src.remove(d), "Discount deleted")}
                    >
                      <Trash2 size={15} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {list.length === 0 ? (
            <Empty title="No discount codes" text="Create a code to run a promotion." />
          ) : null}
        </div>
      </div>
      {usage ? (
        <Drawer title={`Code ${usage.code}`} onClose={() => setUsage(null)}>
          <DiscountUsage storeId={props.storeId} discountId={usage.id} store={store} />
        </Drawer>
      ) : null}
      {edit ? (
        <DiscountForm
          d={edit === "new" ? null : edit}
          existing={list}
          onClose={() => setEdit(null)}
          onSave={async (d) => {
            await src.save(d, edit === "new");
            toast.success("Discount saved");
            setEdit(null);
          }}
        />
      ) : null}
    </div>
  );
}

function DiscountForm({
  d,
  existing,
  onClose,
  onSave,
}: {
  d: Discount | null;
  existing: Discount[];
  onClose: () => void;
  onSave: (d: Discount) => Promise<void>;
}) {
  const [v, setV] = useState<Discount>(
    d ?? {
      id: apiEnabled() ? "" : nanoid(6),
      code: "",
      type: "percentage",
      value: 10,
      minimum: 0,
      expiresAt: null,
      usageLimit: 0,
      used: 0,
      active: true,
    },
  );
  const [err, setErr] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const submit = async () => {
    const r = dschema.safeParse({ code: v.code, value: v.value });
    const e: Record<string, string> = {};
    if (!r.success) for (const i of r.error.issues) e[String(i.path[0])] ??= i.message;
    if (v.type === "percentage" && v.value > 100) e["value"] = "Max 100%";
    if (existing.some((x) => x.code.toLowerCase() === v.code.toLowerCase() && x.id !== v.id))
      e["code"] = "This code already exists";
    setErr(e);
    if (Object.keys(e).length) return;
    setSaving(true);
    try {
      await onSave({ ...v, code: v.code.toUpperCase() });
    } catch (error) {
      const server = fieldErrors(error);
      if (Object.keys(server).length) setErr(server);
      else toast.error(describeError(error));
    } finally {
      setSaving(false);
    }
  };
  return (
    <Modal title={d ? "Edit discount" : "Create discount"} onClose={onClose}>
      <F label="Code" error={err["code"]}>
        <input
          className="ad-input"
          value={v.code}
          onChange={(e) => setV({ ...v, code: e.target.value.toUpperCase() })}
          placeholder="SUMMER20"
          autoFocus
        />
      </F>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
        <F label="Type">
          <select
            className="ad-input"
            value={v.type}
            onChange={(e) => setV({ ...v, type: e.target.value as Discount["type"] })}
          >
            <option value="percentage">Percentage</option>
            <option value="fixed">Fixed amount</option>
            <option value="shipping">Free shipping</option>
          </select>
        </F>
        <F label="Value" error={err["value"]}>
          <input
            className="ad-input"
            type="number"
            min="0"
            disabled={v.type === "shipping"}
            value={v.value}
            onChange={(e) => setV({ ...v, value: Number(e.target.value) })}
          />
        </F>
        <F label="Minimum order" error={err["minimum"]}>
          <input
            className="ad-input"
            type="number"
            min="0"
            value={v.minimum}
            onChange={(e) => setV({ ...v, minimum: Number(e.target.value) })}
          />
        </F>
        <F label="Usage limit (0 = unlimited)" error={err["usageLimit"]}>
          <input
            className="ad-input"
            type="number"
            min="0"
            value={v.usageLimit}
            onChange={(e) => setV({ ...v, usageLimit: Number(e.target.value) })}
          />
        </F>
      </div>
      <F label="Expires on" error={err["expiresAt"]}>
        <input
          className="ad-input"
          type="date"
          value={v.expiresAt ? new Date(v.expiresAt).toISOString().slice(0, 10) : ""}
          onChange={(e) =>
            setV({ ...v, expiresAt: e.target.value ? new Date(e.target.value).getTime() : null })
          }
        />
      </F>
      <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
        <button type="button" className="ad-btn" onClick={onClose}>
          Cancel
        </button>
        <button
          type="button"
          className="ad-btn primary"
          disabled={saving}
          onClick={() => void submit()}
        >
          {saving ? "Saving…" : "Save discount"}
        </button>
      </div>
    </Modal>
  );
}
