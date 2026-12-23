import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Boxes,
  Copy,
  Download,
  FileUp,
  ImagePlus,
  Plus,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import { nanoid } from "nanoid";
import { toast } from "sonner";
import { z } from "zod";
import type { ArtDescriptor, Category, Product, Variant } from "@/types/store";
import { useStudioStore } from "@/store/useStudioStore";
import { artUrl } from "@/storefront/ctx";
import { downloadBlob } from "@/lib/download";
import { apiEnabled, describeError, fieldErrors } from "@/api/client";
import {
  catalogApi,
  categoryFromApi,
  fallbackArt,
  productFromApi,
  productToRequest,
  useApiCategories,
  useCatalogMutation,
  useProductList,
  type ProductQuery,
} from "@/api/catalog";
import { extrasApi, useTags } from "@/api/extras";
import { ImportModal, StockModal } from "./Extras";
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
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
const schema = z.object({
  title: z.string().trim().min(2, "Enter a product title"),
  price: z.number({ message: "Enter a price" }).positive("Price must be above 0"),
  stock: z.number().int().min(0, "Stock can’t be negative"),
  sku: z.string().trim().min(1, "Enter a SKU"),
});

const PAGE_SIZE = 20;
const SORTS: { value: string; label: string }[] = [
  { value: "-createdAt", label: "Newest first" },
  { value: "title", label: "Title A to Z" },
  { value: "price", label: "Price: low to high" },
  { value: "-price", label: "Price: high to low" },
  { value: "stock", label: "Stock: low to high" },
];

/** What the table and the drawer need, whichever place the data lives in (browser state or the API). */
interface ProductsSource {
  ready: boolean;
  error: string | null;
  retry: () => void;
  rows: Product[];
  total: number;
  page: number;
  totalPages: number;
  setPage: (p: number) => void;
  categories: Category[];
  /** Resolves when saved; rejects with an `ApiError` the form turns into field errors. */
  save: (p: Product, isNew: boolean) => Promise<void>;
  setStatus: (p: Product, status: Product["status"]) => Promise<void>;
  remove: (ids: string[]) => Promise<void>;
  duplicate: (p: Product) => Promise<void>;
  unpublish: (ids: string[]) => Promise<void>;
  exportCsv: () => Promise<void>;
  /** API mode only: uploads one image and returns the art the product keeps. */
  upload?: (file: File) => Promise<ArtDescriptor>;
  /** Unknown to the table until the server answers, so the count line says "products" either way. */
  totalAll: number;
}

interface Filters {
  q: string;
  cat: string;
  st: string;
  stock: string;
  sort: string;
}

function useDebounced<T>(value: T, ms = 300): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = window.setTimeout(() => setV(value), ms);
    return () => window.clearTimeout(t);
  }, [value, ms]);
  return v;
}

// ---------------------------------------------------------------- local (browser-only) data source

function useLocalSource({ store, storeId }: PageProps, f: Filters): ProductsSource {
  const ready = useLatency("products");
  const save = useStudioStore((s) => s.saveProduct);
  const del = useStudioStore((s) => s.deleteProduct);
  const [page, setPage] = useState(1);
  const all = store.catalog.products;
  const rows = useMemo(() => {
    const filtered = all.filter(
      (p) =>
        (f.cat === "all" || p.categoryId === f.cat) &&
        (f.st === "all" || p.status === f.st) &&
        (f.stock === "all" ||
          (f.stock === "out"
            ? p.stock === 0
            : f.stock === "low"
              ? p.stock > 0 && p.stock <= 5
              : p.stock > 0)) &&
        (!f.q || `${p.title} ${p.sku}`.toLowerCase().includes(f.q.toLowerCase())),
    );
    const key = f.sort.replace(/^-/, "") as "title" | "price" | "stock" | "createdAt";
    const dir = f.sort.startsWith("-") ? -1 : 1;
    if (key === "createdAt") return f.sort.startsWith("-") ? filtered : [...filtered].reverse();
    return [...filtered].sort((a, b) =>
      key === "title" ? dir * a.title.localeCompare(b.title) : dir * (a[key] - b[key]),
    );
  }, [all, f]);
  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const current = Math.min(page, totalPages);
  return {
    ready,
    error: null,
    retry: () => undefined,
    rows: rows.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE),
    total: rows.length,
    totalAll: all.length,
    page: current,
    totalPages,
    setPage,
    categories: store.catalog.categories,
    save: async (p) => {
      save(storeId, p);
    },
    setStatus: async (p, status) => {
      save(storeId, { ...p, status });
    },
    remove: async (ids) => {
      ids.forEach((id) => del(storeId, id));
    },
    duplicate: async (p) => {
      save(storeId, {
        ...p,
        id: nanoid(8),
        slug: `${p.slug}-copy`,
        title: `${p.title} (copy)`,
        sku: `${p.sku}-C`,
        status: "draft",
      });
    },
    unpublish: async (ids) => {
      ids.forEach((id) => {
        const p = all.find((x) => x.id === id);
        if (p) save(storeId, { ...p, status: "draft" });
      });
    },
    exportCsv: async () => {
      const lines = all.map((p) =>
        [p.sku, p.title, p.price, p.stock, p.status]
          .map((v) => `"${String(v).replace(/"/g, '""')}"`)
          .join(","),
      );
      downloadBlob(
        new Blob([["SKU,Title,Price,Stock,Status", ...lines].join("\n")], { type: "text/csv" }),
        `${store.domain.name}-products.csv`,
      );
    },
  };
}

// ---------------------------------------------------------------- API data source

function useApiSource({ store, storeId }: PageProps, f: Filters): ProductsSource {
  const [page, setPage] = useState(1);
  const q = useDebounced(f.q);
  // a new filter always starts on the first page
  useEffect(() => setPage(1), [q, f.cat, f.st, f.stock, f.sort]);
  const params: ProductQuery = {
    q,
    categoryId: f.cat,
    status: f.st,
    stock: f.stock === "all" ? "" : (f.stock as ProductQuery["stock"]),
    sort: f.sort,
    page,
    pageSize: PAGE_SIZE,
  };
  const list = useProductList(storeId, params);
  const cats = useApiCategories(storeId);
  const palette = [
    store.design.palette.primary,
    store.design.palette.accent,
    store.design.palette.surfaceAlt,
  ];
  const fallback = fallbackArt(store.identity.businessType, palette);
  const categories = useMemo(
    () => (cats.data ?? []).map((c) => categoryFromApi(c, fallback)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cats.data, store.design.palette],
  );
  const create = useCatalogMutation(storeId, (p: Product) =>
    catalogApi.products.create(storeId, productToRequest(p)),
  );
  const replace = useCatalogMutation(storeId, (p: Product) =>
    catalogApi.products.replace(storeId, p.id, productToRequest(p)),
  );
  const patch = useCatalogMutation(storeId, (i: { id: string; body: Record<string, unknown> }) =>
    catalogApi.products.patch(storeId, i.id, i.body),
  );
  const dup = useCatalogMutation(storeId, (id: string) =>
    catalogApi.products.duplicate(storeId, id),
  );
  const bulk = useCatalogMutation(storeId, (i: { ids: string[]; action: string }) =>
    catalogApi.products.bulk(storeId, i.ids, i.action),
  );
  const rows = useMemo(
    () => (list.data?.items ?? []).map((p) => productFromApi(p, fallback)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [list.data, store.design.palette],
  );
  const reportBulk = (r: { succeeded: string[]; failed: { message: string }[] }) => {
    if (r.failed.length) {
      throw new Error(
        `${r.succeeded.length} done, ${r.failed.length} failed: ${r.failed[0]?.message ?? ""}`,
      );
    }
  };
  return {
    ready: !list.isPending,
    error: list.error ? describeError(list.error) : null,
    retry: () => void list.refetch(),
    rows,
    total: list.data?.total ?? 0,
    totalAll: list.data?.total ?? 0,
    page,
    totalPages: Math.max(1, list.data?.totalPages ?? 1),
    setPage,
    categories,
    save: async (p, isNew) => {
      await (isNew ? create.mutateAsync(p) : replace.mutateAsync(p));
    },
    setStatus: async (p, status) => {
      await patch.mutateAsync({ id: p.id, body: { status } });
    },
    remove: async (ids) => reportBulk(await bulk.mutateAsync({ ids, action: "delete" })),
    duplicate: async (p) => {
      await dup.mutateAsync(p.id);
    },
    unpublish: async (ids) => reportBulk(await bulk.mutateAsync({ ids, action: "unpublish" })),
    exportCsv: async () => {
      downloadBlob(
        await catalogApi.products.export(storeId, params),
        `${store.domain.name}-products.csv`,
      );
    },
    upload: async (file) => {
      const asset = await catalogApi.media.upload(storeId, file, "product");
      return { ...fallback, src: asset.url, assetId: asset.id };
    },
  };
}

const useProductsSource = apiEnabled() ? useApiSource : useLocalSource;

// ---------------------------------------------------------------- page

export default function Products(props: PageProps) {
  const { store } = props;
  const [filters, setFilters] = useState<Filters>({
    q: "",
    cat: "all",
    st: "all",
    stock: "all",
    sort: "-createdAt",
  });
  const patch = (p: Partial<Filters>) => setFilters((f) => ({ ...f, ...p }));
  const src = useProductsSource(props, filters);
  const [edit, setEdit] = useState<Product | "new" | null>(null);
  const [rm, setRm] = useState<Product | null>(null);
  const [stockFor, setStockFor] = useState<Product | null>(null);
  const [importing, setImporting] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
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
  const catName = (id: string) => src.categories.find((c) => c.id === id)?.name;
  if (!src.ready)
    return (
      <div className="ad-page">
        <Skeleton />
      </div>
    );
  if (src.error)
    return (
      <div className="ad-page">
        <Empty
          art="error"
          title="Couldn’t load products"
          text={src.error}
          action={
            <button type="button" className="ad-btn primary" onClick={src.retry}>
              Try again
            </button>
          }
        />
      </div>
    );
  const filtered =
    filters.q || filters.cat !== "all" || filters.st !== "all" || filters.stock !== "all";
  return (
    <div className="ad-page">
      <PageHead
        title="Products"
        sub={`${src.totalAll} products`}
        actions={
          <>
            <button
              type="button"
              className="ad-btn"
              disabled={busy}
              onClick={() => void run(src.exportCsv)}
            >
              <Download size={15} />
              Export CSV
            </button>
            {apiEnabled() ? (
              <button type="button" className="ad-btn" onClick={() => setImporting(true)}>
                <FileUp size={15} />
                Import CSV
              </button>
            ) : null}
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
              value={filters.q}
              onChange={(e) => patch({ q: e.target.value })}
            />
          </div>
          <select
            className="ad-input"
            style={{ width: 170 }}
            aria-label="Category"
            value={filters.cat}
            onChange={(e) => patch({ cat: e.target.value })}
          >
            <option value="all">All categories</option>
            {src.categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <select
            className="ad-input"
            style={{ width: 130 }}
            aria-label="Status"
            value={filters.st}
            onChange={(e) => patch({ st: e.target.value })}
          >
            <option value="all">Any status</option>
            <option value="active">Active</option>
            <option value="draft">Draft</option>
          </select>
          <select
            className="ad-input"
            style={{ width: 130 }}
            aria-label="Stock"
            value={filters.stock}
            onChange={(e) => patch({ stock: e.target.value })}
          >
            <option value="all">Any stock</option>
            <option value="in">In stock</option>
            <option value="low">Low stock</option>
            <option value="out">Out of stock</option>
          </select>
          <select
            className="ad-input"
            style={{ width: 160 }}
            aria-label="Sort"
            value={filters.sort}
            onChange={(e) => patch({ sort: e.target.value })}
          >
            {SORTS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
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
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  await src.unpublish(picked);
                  setPicked([]);
                })
              }
            >
              Set to draft
            </button>
            <button
              type="button"
              className="ad-btn sm danger"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  await src.remove(picked);
                  setPicked([]);
                }, "Products deleted")
              }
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
              {src.rows.map((p) => (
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
                  <td>{catName(p.categoryId)}</td>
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
                      disabled={busy}
                      onClick={() =>
                        void run(() => src.setStatus(p, p.status === "active" ? "draft" : "active"))
                      }
                    >
                      <Pill kind={p.status === "active" ? "active" : "draft"}>{p.status}</Pill>
                    </button>
                  </td>
                  <td style={{ textAlign: "end", whiteSpace: "nowrap" }}>
                    {apiEnabled() ? (
                      <button
                        type="button"
                        className="ad-ic"
                        aria-label={`Adjust stock of ${p.title}`}
                        onClick={() => setStockFor(p)}
                      >
                        <Boxes size={15} />
                      </button>
                    ) : null}
                    <button
                      type="button"
                      className="ad-ic"
                      aria-label={`Duplicate ${p.title}`}
                      disabled={busy}
                      onClick={() =>
                        void run(() => src.duplicate(p), "Product duplicated as draft")
                      }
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
          {src.rows.length === 0 ? (
            <Empty
              art={!filtered && src.totalAll === 0 ? "empty-box" : "no-results"}
              title={
                !filtered && src.totalAll === 0 ? "Your catalog is empty" : "No products match"
              }
              text={
                !filtered && src.totalAll === 0
                  ? "Add your first product to start selling."
                  : "Try different filters."
              }
              action={
                !filtered && src.totalAll === 0 ? (
                  <button type="button" className="ad-btn primary" onClick={() => setEdit("new")}>
                    <Plus size={15} />
                    Add product
                  </button>
                ) : undefined
              }
            />
          ) : null}
        </div>
        {src.totalPages > 1 ? (
          <div className="ad-toolbar" style={{ justifyContent: "space-between" }}>
            <span className="ad-sub">
              Page {src.page} of {src.totalPages} · {src.total} products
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
      {edit ? (
        <ProductForm
          store={store}
          source={src}
          product={edit === "new" ? null : edit}
          onClose={() => setEdit(null)}
        />
      ) : null}
      {stockFor ? (
        <StockModal storeId={props.storeId} product={stockFor} onClose={() => setStockFor(null)} />
      ) : null}
      {importing ? (
        <ImportModal storeId={props.storeId} onClose={() => setImporting(false)} />
      ) : null}
      {rm ? (
        <Confirm
          title={`Delete ${rm.title}?`}
          text="This product will be removed from your storefront. This can’t be undone."
          action="Delete product"
          onNo={() => setRm(null)}
          onYes={() => {
            const target = rm;
            setRm(null);
            void run(() => src.remove([target.id]), "Product deleted");
          }}
        />
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------- drawer form

/** The server's field names as the form's own keys. */
const FORM_FIELD: Record<string, string> = { compareAtPrice: "compare" };

function ProductForm({
  store,
  source,
  product,
  onClose,
}: {
  store: PageProps["store"];
  source: ProductsSource;
  product: Product | null;
  onClose: () => void;
}) {
  const kind = store.identity.businessType;
  const categories = source.categories;
  const [p, setP] = useState<Product>(
    () =>
      product ?? {
        id: apiEnabled() ? "" : nanoid(8),
        slug: "",
        title: "",
        description: "",
        price: 0,
        compareAtPrice: null,
        stock: 10,
        sku: `SKU-${Math.floor(1000 + Math.random() * 9000)}`,
        categoryId: categories[0]?.id ?? "",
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
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const [tag, setTag] = useState("");
  const set = (patch: Partial<Product>) => setP((x) => ({ ...x, ...patch }));
  const upload = async (f?: File) => {
    if (!f) return;
    if (source.upload) {
      if (f.size > 5 * 1024 * 1024) {
        toast.error("Image must be under 5 MB");
        return;
      }
      setUploading(true);
      try {
        const art = await source.upload(f);
        setP((x) => ({ ...x, images: [...x.images, art] }));
      } catch (err) {
        toast.error(describeError(err));
      } finally {
        setUploading(false);
      }
      return;
    }
    if (f.size > 1.5 * 1024 * 1024) {
      toast.error("Image must be under 1.5 MB");
      return;
    }
    const r = new FileReader();
    r.onload = () => set({ images: [...p.images, { ...p.images[0]!, src: String(r.result) }] });
    r.readAsDataURL(f);
  };
  const submit = async () => {
    const r = schema.safeParse({ title: p.title, price: p.price, stock: p.stock, sku: p.sku });
    const e: Record<string, string> = {};
    if (!r.success) for (const i of r.error.issues) e[String(i.path[0])] ??= i.message;
    if (!apiEnabled() && store.catalog.products.some((x) => x.sku === p.sku && x.id !== p.id))
      e["sku"] = "This SKU is already used";
    if (p.compareAtPrice !== null && p.compareAtPrice <= p.price)
      e["compare"] = "Must be higher than the price";
    setErrors(e);
    if (Object.keys(e).length) return;
    setSaving(true);
    try {
      await source.save(
        {
          ...p,
          // the server derives (and de-duplicates) the slug of an API product
          slug: p.slug || (apiEnabled() ? "" : slugify(p.title)),
          seoTitle: p.seoTitle || p.title,
          seoDescription: p.seoDescription || p.description.slice(0, 150),
        },
        !product,
      );
      toast.success(product ? "Product saved" : "Product added");
      onClose();
    } catch (err) {
      // 400/409 carry errors[] naming the fields; show them next to the inputs, keep the drawer open
      const server = fieldErrors(err);
      const mapped: Record<string, string> = {};
      for (const [k, v] of Object.entries(server))
        mapped[FORM_FIELD[k] ?? k.split(/[.[]/)[0]!] ??= v;
      if (Object.keys(mapped).length) setErrors(mapped);
      else toast.error(describeError(err));
    } finally {
      setSaving(false);
    }
  };
  const tagsQ = useTags(store.id);
  const [skuTaken, setSkuTaken] = useState(false);
  useEffect(() => {
    if (!apiEnabled() || !p.sku.trim()) return undefined;
    const h = window.setTimeout(() => {
      extrasApi
        .skuAvailable(store.id, p.sku.trim(), product?.id || undefined)
        .then((r) => setSkuTaken(!r.available))
        .catch(() => setSkuTaken(false));
    }, 400);
    return () => window.clearTimeout(h);
  }, [p.sku, product?.id, store.id]);
  const [slugTaken, setSlugTaken] = useState(false);
  useEffect(() => {
    if (!apiEnabled() || !p.slug.trim()) {
      setSlugTaken(false);
      return undefined;
    }
    const h = window.setTimeout(() => {
      extrasApi
        .slugAvailable(store.id, p.slug.trim(), product?.id || undefined)
        .then((r) => setSlugTaken(!r.available))
        .catch(() => setSlugTaken(false));
    }, 400);
    return () => window.clearTimeout(h);
  }, [p.slug, product?.id, store.id]);
  const moveImage = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= p.images.length) return;
    const next = [...p.images];
    [next[i], next[j]] = [next[j]!, next[i]!];
    set({ images: next });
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
          <button
            type="button"
            className="ad-btn primary"
            disabled={saving || uploading}
            onClick={() => void submit()}
          >
            {saving ? "Saving…" : "Save product"}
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
        <F label="SKU" error={errors["sku"] ?? (skuTaken ? "This SKU is already used" : undefined)}>
          <input
            className="ad-input"
            value={p.sku}
            onChange={(e) => set({ sku: e.target.value })}
          />
        </F>
      </div>
      {errors["slug"] || apiEnabled() ? (
        <F
          label="Slug (web address, optional)"
          error={errors["slug"] ?? (slugTaken ? "This slug is already used" : undefined)}
        >
          <input
            className="ad-input"
            value={p.slug}
            onChange={(e) => set({ slug: e.target.value })}
          />
        </F>
      ) : null}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
        <F label="Category" error={errors["categoryId"]}>
          <select
            className="ad-input"
            value={p.categoryId}
            onChange={(e) => set({ categoryId: e.target.value })}
          >
            {categories.map((c) => (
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
                <div style={{ display: "flex", justifyContent: "center", gap: 2 }}>
                  <button
                    type="button"
                    className="ad-ic"
                    aria-label={`Move image ${i + 1} earlier`}
                    disabled={i === 0}
                    onClick={() => moveImage(i, -1)}
                  >
                    <ArrowLeft size={12} />
                  </button>
                  <button
                    type="button"
                    className="ad-ic"
                    aria-label={`Move image ${i + 1} later`}
                    disabled={i === p.images.length - 1}
                    onClick={() => moveImage(i, 1)}
                  >
                    <ArrowRight size={12} />
                  </button>
                </div>
              ) : null}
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
            disabled={uploading}
            onClick={() => file.current?.click()}
          >
            {uploading ? "…" : <ImagePlus size={20} />}
          </button>
          <input
            ref={file}
            hidden
            type="file"
            accept="image/*"
            onChange={(e) => {
              void upload(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </div>
        {errors["images"] ? <span className="ad-err">{errors["images"]}</span> : null}
        <span className="ad-sub">
          <Upload size={11} style={{ display: "inline" }} />{" "}
          {source.upload
            ? "Uploads are optimised and stored on the server. Max 5 MB."
            : "Uploads are stored in your browser. Max 1.5 MB."}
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
        {errors["variants"] ? <span className="ad-err">{errors["variants"]}</span> : null}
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
            list="product-tags"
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
      <datalist id="product-tags">
        {(tagsQ.data ?? []).map((x) => (
          <option key={x} value={x} />
        ))}
      </datalist>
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
