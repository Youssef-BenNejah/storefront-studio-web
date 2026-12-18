import { useMemo, useState } from "react";
import { Download, Plus, Search, Trash2 } from "lucide-react";
import { nanoid } from "nanoid";
import { toast } from "sonner";
import { z } from "zod";
import type { Category, Discount } from "@/types/store";
import { useStudioStore } from "@/store/useStudioStore";
import { artUrl } from "@/storefront/ctx";
import { downloadBlob } from "@/lib/download";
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

export function Categories({ store, storeId }: PageProps) {
  const ready = useLatency("categories");
  const update = useStudioStore((s) => s.updateStore);
  const [edit, setEdit] = useState<Category | "new" | null>(null);
  const [rm, setRm] = useState<Category | null>(null);
  const cats = store.catalog.categories;
  const move = (i: number, d: number) =>
    update(storeId, (s) => {
      const c = [...s.catalog.categories];
      const j = i + d;
      if (j < 0 || j >= c.length) return s;
      [c[i], c[j]] = [c[j]!, c[i]!];
      return { ...s, catalog: { ...s.catalog, categories: c } };
    });
  if (!ready)
    return (
      <div className="ad-page">
        <Skeleton rows={4} />
      </div>
    );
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
              <div className="ad-sub">
                {store.catalog.products.filter((p) => p.categoryId === c.id).length} products
              </div>
            </button>
            <button
              type="button"
              className="ad-ic"
              aria-label={`Move ${c.name} up`}
              disabled={i === 0}
              onClick={() => move(i, -1)}
            >
              ↑
            </button>
            <button
              type="button"
              className="ad-ic"
              aria-label={`Move ${c.name} down`}
              disabled={i === cats.length - 1}
              onClick={() => move(i, 1)}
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
          store={store}
          storeId={storeId}
          onClose={() => setEdit(null)}
        />
      ) : null}
      {rm ? (
        <Confirm
          title={`Delete ${rm.name}?`}
          text={`Its ${store.catalog.products.filter((p) => p.categoryId === rm.id).length} products will move to the first remaining category.`}
          action="Delete category"
          onNo={() => setRm(null)}
          onYes={() => {
            const fb = cats.find((c) => c.id !== rm.id)?.id ?? "";
            update(storeId, (s) => ({
              ...s,
              catalog: {
                categories: s.catalog.categories.filter((c) => c.id !== rm.id),
                products: s.catalog.products.map((p) =>
                  p.categoryId === rm.id ? { ...p, categoryId: fb } : p,
                ),
              },
            }));
            setRm(null);
            toast.success("Category deleted");
          }}
        />
      ) : null}
    </div>
  );
}
function CatForm({
  cat,
  store,
  storeId,
  onClose,
}: {
  cat: Category | null;
  store: PageProps["store"];
  storeId: string;
  onClose: () => void;
}) {
  const update = useStudioStore((s) => s.updateStore);
  const [name, setName] = useState(cat?.name ?? "");
  const [desc, setDesc] = useState(cat?.description ?? "");
  const [err, setErr] = useState("");
  const submit = () => {
    if (name.trim().length < 2) {
      setErr("Enter a category name");
      return;
    }
    const slug = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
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
        slug,
        name: name.trim(),
        description: desc,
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
    });
    toast.success("Category saved");
    onClose();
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
        <button type="button" className="ad-btn primary" onClick={submit}>
          Save
        </button>
      </div>
      <span hidden>{store.id}</span>
    </Modal>
  );
}

export function Customers({ store, go, sub }: PageProps & { sub: string }) {
  const ready = useLatency("customers");
  const [q, setQ] = useState("");
  const stats = useMemo(
    () =>
      store.customers
        .map((c) => {
          const os = store.orders.filter((o) => o.customerId === c.id || o.email === c.email);
          return {
            c,
            orders: os,
            spent: os.filter((o) => o.status !== "cancelled").reduce((a, o) => a + o.total, 0),
            last: os[0]?.createdAt,
          };
        })
        .filter((x) => !q || `${x.c.name} ${x.c.email}`.toLowerCase().includes(q.toLowerCase()))
        .sort((a, b) => b.spent - a.spent),
    [store.customers, store.orders, q],
  );
  const active = sub ? stats.find((x) => x.c.id === sub) : undefined;
  const csv = () => {
    const lines = stats.map((x) =>
      [x.c.name, x.c.email, x.c.phone, x.orders.length, x.spent]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(","),
    );
    downloadBlob(
      new Blob([["Name,Email,Phone,Orders,Spent", ...lines].join("\n")], { type: "text/csv" }),
      `${store.domain.name}-customers.csv`,
    );
  };
  if (!ready)
    return (
      <div className="ad-page">
        <Skeleton />
      </div>
    );
  return (
    <div className="ad-page">
      <PageHead
        title="Customers"
        sub={`${store.customers.length} customers`}
        actions={
          <button type="button" className="ad-btn" onClick={csv}>
            <Download size={15} />
            Export CSV
          </button>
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
              {stats.map((x) => (
                <tr key={x.c.id} data-click="true" onClick={() => go(`customers/${x.c.id}`)}>
                  <td>
                    <b>{x.c.name}</b>
                    <div className="ad-sub">{x.c.email}</div>
                  </td>
                  <td>{x.orders.length}</td>
                  <td>
                    <b>{money(store, x.spent)}</b>
                  </td>
                  <td>{x.last ? dateFmt(x.last) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {stats.length === 0 ? (
            <Empty title="No customers yet" text="Customers appear after their first order." />
          ) : null}
        </div>
      </div>
      {active ? (
        <Drawer title={active.c.name} onClose={() => go("customers")}>
          <div className="ad-card" style={{ fontSize: 13, display: "grid", gap: 4 }}>
            <span>{active.c.email}</span>
            <span>{active.c.phone}</span>
            <span className="ad-sub">{active.c.address}</span>
            <span className="ad-sub">Customer since {dateFmt(active.c.createdAt)}</span>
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
                  onClick={() => go(`orders/${o.id}`)}
                >
                  <span>
                    {o.number} · {dateTimeFmt(o.createdAt)}
                  </span>
                  <Pill kind={o.status}>{o.status}</Pill>
                </button>
              ))}
            </div>
          </div>
        </Drawer>
      ) : null}
    </div>
  );
}

const dschema = z.object({
  code: z
    .string()
    .trim()
    .min(3, "At least 3 characters")
    .regex(/^[A-Za-z0-9_-]+$/, "Letters and numbers only"),
  value: z.number().min(0, "Can’t be negative"),
});
export function Discounts({ store, storeId }: PageProps) {
  const ready = useLatency("discounts");
  const save = useStudioStore((s) => s.saveDiscount);
  const update = useStudioStore((s) => s.updateStore);
  const [edit, setEdit] = useState<Discount | "new" | null>(null);
  if (!ready)
    return (
      <div className="ad-page">
        <Skeleton rows={3} />
      </div>
    );
  const list = store.settings.discounts;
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
                      onChange={(e) => save(storeId, { ...d, active: e.target.checked })}
                    />
                  </td>
                  <td style={{ textAlign: "end" }}>
                    <button type="button" className="ad-btn sm" onClick={() => setEdit(d)}>
                      Edit
                    </button>
                    <button
                      type="button"
                      className="ad-ic"
                      aria-label={`Delete ${d.code}`}
                      onClick={() =>
                        update(storeId, (s) => ({
                          ...s,
                          settings: {
                            ...s.settings,
                            discounts: s.settings.discounts.filter((x) => x.id !== d.id),
                          },
                        }))
                      }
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
      {edit ? (
        <DiscountForm
          d={edit === "new" ? null : edit}
          existing={list}
          onClose={() => setEdit(null)}
          onSave={(d) => {
            save(storeId, d);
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
  onSave: (d: Discount) => void;
}) {
  const [v, setV] = useState<Discount>(
    d ?? {
      id: nanoid(6),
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
  const submit = () => {
    const r = dschema.safeParse({ code: v.code, value: v.value });
    const e: Record<string, string> = {};
    if (!r.success) for (const i of r.error.issues) e[String(i.path[0])] ??= i.message;
    if (v.type === "percentage" && v.value > 100) e["value"] = "Max 100%";
    if (existing.some((x) => x.code.toLowerCase() === v.code.toLowerCase() && x.id !== v.id))
      e["code"] = "This code already exists";
    setErr(e);
    if (Object.keys(e).length === 0) onSave({ ...v, code: v.code.toUpperCase() });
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
        <F label="Minimum order">
          <input
            className="ad-input"
            type="number"
            min="0"
            value={v.minimum}
            onChange={(e) => setV({ ...v, minimum: Number(e.target.value) })}
          />
        </F>
        <F label="Usage limit (0 = unlimited)">
          <input
            className="ad-input"
            type="number"
            min="0"
            value={v.usageLimit}
            onChange={(e) => setV({ ...v, usageLimit: Number(e.target.value) })}
          />
        </F>
      </div>
      <F label="Expires on">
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
        <button type="button" className="ad-btn primary" onClick={submit}>
          Save discount
        </button>
      </div>
    </Modal>
  );
}
