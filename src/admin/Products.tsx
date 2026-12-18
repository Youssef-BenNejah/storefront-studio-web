import { useMemo, useRef, useState } from "react";
import { Copy, Download, ImagePlus, Plus, Search, Trash2, Upload } from "lucide-react";
import { nanoid } from "nanoid";
import { toast } from "sonner";
import { z } from "zod";
import type { Product, Variant } from "@/types/store";
import { useStudioStore } from "@/store/useStudioStore";
import { artUrl } from "@/storefront/ctx";
import { downloadBlob } from "@/lib/download";
import {
  Confirm,
  Drawer,
  Empty,
  F,
  PageHead,
  Pill,
  Skeleton,
  money,
  useLatency,
  type PageProps,
} from "./shared";

const slugify = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
const schema = z.object({
  title: z.string().trim().min(2, "Enter a product title"),
  price: z.number({ message: "Enter a price" }).positive("Price must be above 0"),
  stock: z.number().int().min(0, "Stock can’t be negative"),
  sku: z.string().trim().min(1, "Enter a SKU"),
});

export default function Products({ store, storeId }: PageProps) {
  const ready = useLatency("products");
  const save = useStudioStore((s) => s.saveProduct);
  const del = useStudioStore((s) => s.deleteProduct);
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("all");
  const [st, setSt] = useState("all");
  const [edit, setEdit] = useState<Product | "new" | null>(null);
  const [rm, setRm] = useState<Product | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const rows = useMemo(
    () =>
      store.catalog.products.filter(
        (p) =>
          (cat === "all" || p.categoryId === cat) &&
          (st === "all" || p.status === st) &&
          (!q || `${p.title} ${p.sku}`.toLowerCase().includes(q.toLowerCase())),
      ),
    [store.catalog.products, q, cat, st],
  );
  const toggleStatus = (p: Product) =>
    save(storeId, { ...p, status: p.status === "active" ? "draft" : "active" });
  const csv = () => {
    const lines = store.catalog.products.map((p) =>
      [p.sku, p.title, p.price, p.stock, p.status]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(","),
    );
    downloadBlob(
      new Blob([["SKU,Title,Price,Stock,Status", ...lines].join("\n")], { type: "text/csv" }),
      `${store.domain.name}-products.csv`,
    );
  };
  const dup = (p: Product) => {
    save(storeId, {
      ...p,
      id: nanoid(8),
      slug: `${p.slug}-copy`,
      title: `${p.title} (copy)`,
      sku: `${p.sku}-C`,
      status: "draft",
    });
    toast.success("Product duplicated as draft");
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
        title="Products"
        sub={`${store.catalog.products.length} products`}
        actions={
          <>
            <button type="button" className="ad-btn" onClick={csv}>
              <Download size={15} />
              Export CSV
            </button>
            <button type="button" className="ad-btn primary" onClick={() => setEdit("new")}>
              <Plus size={15} />
              Add product
            </button>
          </>
        }
      />
      <div className="ad-card" style={{ display: "grid", gap: 14 }}>
        <div className="ad-toolbar">
          <div style={{ position: "relative", flex: 1, minWidth: 180 }}>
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
              placeholder="Search by title or SKU"
              aria-label="Search products"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
          <select
            className="ad-input"
            style={{ width: 170 }}
            aria-label="Category"
            value={cat}
            onChange={(e) => setCat(e.target.value)}
          >
            <option value="all">All categories</option>
            {store.catalog.categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <select
            className="ad-input"
            style={{ width: 130 }}
            aria-label="Status"
            value={st}
            onChange={(e) => setSt(e.target.value)}
          >
            <option value="all">Any status</option>
            <option value="active">Active</option>
            <option value="draft">Draft</option>
          </select>
        </div>
        {picked.length ? (
          <div
            className="ad-toolbar"
            style={{ background: "var(--ad-soft)", padding: 10, borderRadius: 10 }}
          >
            <b>{picked.length} selected</b>
            <button
              type="button"
              className="ad-btn sm"
              onClick={() => {
                picked.forEach((id) => {
                  const p = store.catalog.products.find((x) => x.id === id);
                  if (p) save(storeId, { ...p, status: "draft" });
                });
                setPicked([]);
              }}
            >
              Set to draft
            </button>
            <button
              type="button"
              className="ad-btn sm danger"
              onClick={() => {
                picked.forEach((id) => del(storeId, id));
                setPicked([]);
                toast.success("Products deleted");
              }}
            >
              Delete
            </button>
          </div>
        ) : null}
        <div className="ad-tablewrap">
          <table className="ad-table">
            <thead>
              <tr>
                <th />
                <th>Product</th>
                <th>Category</th>
                <th>Price</th>
                <th>Stock</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.id}>
                  <td>
                    <input
                      type="checkbox"
                      aria-label={`Select ${p.title}`}
                      checked={picked.includes(p.id)}
                      onChange={(e) =>
                        setPicked(
                          e.target.checked ? [...picked, p.id] : picked.filter((x) => x !== p.id),
                        )
                      }
                    />
                  </td>
                  <td>
                    <button
                      type="button"
                      style={{
                        display: "flex",
                        gap: 10,
                        alignItems: "center",
                        background: "none",
                        border: 0,
                        textAlign: "start",
                      }}
                      onClick={() => setEdit(p)}
                    >
                      {p.images[0] ? (
                        <img
                          className="ad-thumb"
                          alt=""
                          src={artUrl(p.images[0], store.design, 80)}
                        />
                      ) : null}
                      <span>
                        <b>{p.title}</b>
                        <div className="ad-sub">{p.sku}</div>
                      </span>
                    </button>
                  </td>
                  <td>{store.catalog.categories.find((c) => c.id === p.categoryId)?.name}</td>
                  <td>
                    {money(store, p.price)}
                    {p.compareAtPrice ? (
                      <div className="ad-sub" style={{ textDecoration: "line-through" }}>
                        {money(store, p.compareAtPrice)}
                      </div>
                    ) : null}
                  </td>
                  <td>
                    <Pill kind={p.stock === 0 ? "bad" : p.stock <= 5 ? "warn" : "ok"}>
                      {p.stock === 0 ? "Out of stock" : p.stock}
                    </Pill>
                  </td>
                  <td>
                    <button
                      type="button"
                      style={{ background: "none", border: 0 }}
                      aria-label={`Toggle status of ${p.title}`}
                      onClick={() => toggleStatus(p)}
                    >
                      <Pill kind={p.status === "active" ? "active" : "draft"}>{p.status}</Pill>
                    </button>
                  </td>
                  <td style={{ textAlign: "end", whiteSpace: "nowrap" }}>
                    <button
                      type="button"
                      className="ad-ic"
                      aria-label={`Duplicate ${p.title}`}
                      onClick={() => dup(p)}
                    >
                      <Copy size={15} />
                    </button>
                    <button
                      type="button"
                      className="ad-ic"
                      aria-label={`Delete ${p.title}`}
                      onClick={() => setRm(p)}
                    >
                      <Trash2 size={15} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length === 0 ? (
            <Empty
              title={
                store.catalog.products.length === 0 ? "Your catalog is empty" : "No products match"
              }
              text={
                store.catalog.products.length === 0
                  ? "Add your first product to start selling."
                  : "Try different filters."
              }
              action={
                store.catalog.products.length === 0 ? (
                  <button type="button" className="ad-btn primary" onClick={() => setEdit("new")}>
                    <Plus size={15} />
                    Add product
                  </button>
                ) : undefined
              }
            />
          ) : null}
        </div>
      </div>
      {edit ? (
        <ProductForm
          store={store}
          storeId={storeId}
          product={edit === "new" ? null : edit}
          onClose={() => setEdit(null)}
        />
      ) : null}
      {rm ? (
        <Confirm
          title={`Delete ${rm.title}?`}
          text="This product will be removed from your storefront. This can’t be undone."
          action="Delete product"
          onNo={() => setRm(null)}
          onYes={() => {
            del(storeId, rm.id);
            toast.success("Product deleted");
            setRm(null);
          }}
        />
      ) : null}
    </div>
  );
}

function ProductForm({
  store,
  storeId,
  product,
  onClose,
}: {
  store: PageProps["store"];
  storeId: string;
  product: Product | null;
  onClose: () => void;
}) {
  const save = useStudioStore((s) => s.saveProduct);
  const kind = store.identity.businessType;
  const [p, setP] = useState<Product>(
    () =>
      product ?? {
        id: nanoid(8),
        slug: "",
        title: "",
        description: "",
        price: 0,
        compareAtPrice: null,
        stock: 10,
        sku: `SKU-${Math.floor(1000 + Math.random() * 9000)}`,
        categoryId: store.catalog.categories[0]?.id ?? "",
        images: [
          {
            kind,
            variant: Math.floor(Math.random() * 6),
            view: 0,
            colors: [
              store.design.palette.primary,
              store.design.palette.accent,
              store.design.palette.surfaceAlt,
            ],
          },
        ],
        tags: [],
        rating: 4.6,
        reviewCount: 0,
        variants: [],
        status: "active",
        seoTitle: "",
        seoDescription: "",
      },
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const file = useRef<HTMLInputElement>(null);
  const [tag, setTag] = useState("");
  const set = (patch: Partial<Product>) => setP((x) => ({ ...x, ...patch }));
  const upload = (f?: File) => {
    if (!f) return;
    if (f.size > 1.5 * 1024 * 1024) {
      toast.error("Image must be under 1.5 MB");
      return;
    }
    const r = new FileReader();
    r.onload = () => set({ images: [...p.images, { ...p.images[0]!, src: String(r.result) }] });
    r.readAsDataURL(f);
  };
  const submit = () => {
    const r = schema.safeParse({ title: p.title, price: p.price, stock: p.stock, sku: p.sku });
    const e: Record<string, string> = {};
    if (!r.success) for (const i of r.error.issues) e[String(i.path[0])] ??= i.message;
    if (store.catalog.products.some((x) => x.sku === p.sku && x.id !== p.id))
      e["sku"] = "This SKU is already used";
    if (p.compareAtPrice !== null && p.compareAtPrice <= p.price)
      e["compare"] = "Must be higher than the price";
    setErrors(e);
    if (Object.keys(e).length) return;
    save(storeId, {
      ...p,
      slug: p.slug || slugify(p.title),
      seoTitle: p.seoTitle || p.title,
      seoDescription: p.seoDescription || p.description.slice(0, 150),
    });
    toast.success(product ? "Product saved" : "Product added");
    onClose();
  };
  const setVariant = (i: number, v: Variant) =>
    set({ variants: p.variants.map((x, j) => (j === i ? v : x)) });
  return (
    <Drawer
      title={product ? "Edit product" : "Add product"}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="ad-btn" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="ad-btn primary" onClick={submit}>
            Save product
          </button>
        </>
      }
    >
      <F label="Title" error={errors["title"]}>
        <input
          className="ad-input"
          value={p.title}
          onChange={(e) => set({ title: e.target.value })}
        />
      </F>
      <F label="Description">
        <textarea
          className="ad-input"
          rows={4}
          value={p.description}
          onChange={(e) => set({ description: e.target.value })}
        />
      </F>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
        <F label={`Price (${store.identity.currency})`} error={errors["price"]}>
          <input
            className="ad-input"
            type="number"
            min="0"
            step="0.01"
            value={p.price || ""}
            onChange={(e) => set({ price: Number(e.target.value) })}
          />
        </F>
        <F label="Compare-at price" error={errors["compare"]}>
          <input
            className="ad-input"
            type="number"
            min="0"
            step="0.01"
            value={p.compareAtPrice ?? ""}
            onChange={(e) =>
              set({ compareAtPrice: e.target.value === "" ? null : Number(e.target.value) })
            }
          />
        </F>
        <F label="Stock" error={errors["stock"]}>
          <input
            className="ad-input"
            type="number"
            min="0"
            value={p.stock}
            onChange={(e) => set({ stock: Number(e.target.value) })}
          />
        </F>
        <F label="SKU" error={errors["sku"]}>
          <input
            className="ad-input"
            value={p.sku}
            onChange={(e) => set({ sku: e.target.value })}
          />
        </F>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
        <F label="Category">
          <select
            className="ad-input"
            value={p.categoryId}
            onChange={(e) => set({ categoryId: e.target.value })}
          >
            {store.catalog.categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </F>
        <F label="Status">
          <select
            className="ad-input"
            value={p.status}
            onChange={(e) => set({ status: e.target.value as Product["status"] })}
          >
            <option value="active">Active</option>
            <option value="draft">Draft</option>
          </select>
        </F>
      </div>
      <div className="ad-field">
        <span>Images</span>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {p.images.map((img, i) => (
            <div key={i} style={{ position: "relative" }}>
              <img
                className="ad-thumb"
                style={{ width: 64, height: 64 }}
                alt={`Image ${i + 1}`}
                src={artUrl(img, store.design, 128)}
              />
              {p.images.length > 1 ? (
                <button
                  type="button"
                  aria-label={`Remove image ${i + 1}`}
                  className="ad-ic"
                  style={{
                    position: "absolute",
                    top: -8,
                    insetInlineEnd: -8,
                    width: 22,
                    height: 22,
                    background: "var(--ad-card)",
                    border: "1px solid var(--ad-line)",
                    borderRadius: 99,
                  }}
                  onClick={() => set({ images: p.images.filter((_, j) => j !== i) })}
                >
                  ×
                </button>
              ) : null}
            </div>
          ))}
          <button
            type="button"
            className="ad-drop"
            style={{
              width: 64,
              height: 64,
              padding: 0,
              display: "grid",
              placeItems: "center",
              background: "none",
            }}
            aria-label="Upload image"
            onClick={() => file.current?.click()}
          >
            <ImagePlus size={20} />
          </button>
          <input
            ref={file}
            hidden
            type="file"
            accept="image/*"
            onChange={(e) => upload(e.target.files?.[0])}
          />
        </div>
        <span className="ad-sub">
          <Upload size={11} style={{ display: "inline" }} /> Uploads are stored in your browser. Max
          1.5 MB.
        </span>
      </div>
      <div className="ad-field">
        <span>Variants</span>
        {p.variants.map((v, i) => (
          <div
            key={v.id}
            style={{ display: "grid", gridTemplateColumns: "110px 1fr auto", gap: 8 }}
          >
            <input
              className="ad-input"
              aria-label="Variant name"
              placeholder="Size"
              value={v.name}
              onChange={(e) => setVariant(i, { ...v, name: e.target.value })}
            />
            <input
              className="ad-input"
              aria-label="Options, comma separated"
              placeholder="S, M, L"
              value={v.options.join(", ")}
              onChange={(e) =>
                setVariant(i, {
                  ...v,
                  options: e.target.value
                    .split(",")
                    .map((x) => x.trim())
                    .filter(Boolean),
                })
              }
            />
            <button
              type="button"
              className="ad-ic"
              aria-label="Remove variant"
              onClick={() => set({ variants: p.variants.filter((_, j) => j !== i) })}
            >
              <Trash2 size={15} />
            </button>
          </div>
        ))}
        <button
          type="button"
          className="ad-btn sm"
          style={{ justifySelf: "start" }}
          onClick={() =>
            set({ variants: [...p.variants, { id: nanoid(5), name: "", options: [] }] })
          }
        >
          <Plus size={13} />
          Add variant
        </button>
      </div>
      <div className="ad-field">
        <span>Tags</span>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {p.tags.map((t) => (
            <button
              key={t}
              type="button"
              className="pill"
              onClick={() => set({ tags: p.tags.filter((x) => x !== t) })}
            >
              {t} ×
            </button>
          ))}
          <input
            className="ad-input"
            style={{ width: 140 }}
            placeholder="Add a tag"
            aria-label="Add a tag"
            value={tag}
            onChange={(e) => setTag(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && tag.trim()) {
                e.preventDefault();
                set({ tags: [...p.tags, tag.trim()] });
                setTag("");
              }
            }}
          />
        </div>
      </div>
      <F label="SEO title">
        <input
          className="ad-input"
          value={p.seoTitle}
          placeholder={p.title}
          onChange={(e) => set({ seoTitle: e.target.value })}
        />
      </F>
      <F label="SEO description">
        <textarea
          className="ad-input"
          rows={2}
          value={p.seoDescription}
          onChange={(e) => set({ seoDescription: e.target.value })}
        />
      </F>
    </Drawer>
  );
}
