import { useEffect, useMemo, useState } from "react";
import { Download, Plus, Search } from "lucide-react";
import { toast } from "sonner";
import type { Order, OrderStatus } from "@/types/store";
import { useStudioStore } from "@/store/useStudioStore";
import { downloadBlob } from "@/lib/download";
import { apiEnabled, describeError } from "@/api/client";
import {
  orderApi,
  orderFromApi,
  useOrderDetail,
  useOrderList,
  useOrderMutation,
  useOrderStats,
  type OrderQuery,
} from "@/api/storefront";
import { artUrl } from "@/storefront/ctx";
import { extrasApi, useExtrasMutation } from "@/api/extras";
import { ManualOrderModal } from "./Extras";
import {
  Drawer,
  Empty,
  F,
  PageHead,
  Pill,
  Skeleton,
  dateFmt,
  dateTimeFmt,
  money,
  orderStatuses,
  useLatency,
  type PageProps,
} from "./shared";

const next: Record<OrderStatus, OrderStatus | null> = {
  pending: "confirmed",
  confirmed: "shipped",
  shipped: "delivered",
  delivered: null,
  cancelled: null,
};

export default function Orders(props: PageProps & { sub: string }) {
  return apiEnabled() ? <ApiOrders {...props} /> : <LocalOrders {...props} />;
}

function LocalOrders({ store, storeId, go, sub }: PageProps & { sub: string }) {
  const ready = useLatency("orders");
  const update = useStudioStore((s) => s.updateOrder);
  const [id, query] = sub.split("?");
  const initialStatus = new URLSearchParams(query ?? "").get("status") ?? "all";
  const [status, setStatus] = useState(initialStatus);
  const [q, setQ] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [sort, setSort] = useState<"date" | "total">("date");
  const [page, setPage] = useState(1);
  const [picked, setPicked] = useState<string[]>([]);
  const rows = useMemo(() => {
    const f = store.orders.filter(
      (o) =>
        (status === "all" || o.status === status) &&
        (!q ||
          `${o.number} ${o.customerName} ${o.email}`.toLowerCase().includes(q.toLowerCase())) &&
        (!from || o.createdAt >= new Date(from).getTime()) &&
        (!to || o.createdAt <= new Date(to).getTime() + 86400000),
    );
    return [...f].sort((a, b) => (sort === "date" ? b.createdAt - a.createdAt : b.total - a.total));
  }, [store.orders, status, q, from, to, sort]);
  const pageSize = 10;
  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  const cur = Math.min(page, pages);
  const shown = rows.slice((cur - 1) * pageSize, cur * pageSize);
  const active = id ? store.orders.find((o) => o.id === id) : undefined;
  const setStat = (o: Order, s: OrderStatus, note = "") => {
    update(storeId, o.id, {
      status: s,
      paymentStatus: s === "delivered" ? "paid" : o.paymentStatus,
      timeline: [
        ...o.timeline,
        { status: s, at: Date.now(), note: note || `Status changed to ${s}` },
      ],
    });
    toast.success(`${o.number} marked ${s}`);
  };
  const bulk = (s: OrderStatus) => {
    for (const oid of picked) {
      const o = store.orders.find((x) => x.id === oid);
      if (o) setStat(o, s);
    }
    setPicked([]);
  };
  const exportCsv = () => {
    const head = ["Number", "Date", "Customer", "Email", "Status", "Payment", "Total"];
    const lines = rows.map((o) =>
      [
        o.number,
        new Date(o.createdAt).toISOString(),
        o.customerName,
        o.email,
        o.status,
        o.paymentMethod,
        o.total,
      ]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(","),
    );
    downloadBlob(
      new Blob([[head.join(","), ...lines].join("\n")], { type: "text/csv" }),
      `${store.domain.name}-orders.csv`,
    );
    toast.success("Orders exported");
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
        title="Orders"
        sub={`${rows.length} orders`}
        actions={
          <button type="button" className="ad-btn" onClick={exportCsv}>
            <Download size={15} />
            Export CSV
          </button>
        }
      />
      <div className="ad-card" style={{ display: "grid", gap: 14, minWidth: 0 }}>
        <div className="ad-toolbar">
          <div
            className="ad-seg"
            role="group"
            aria-label="Status"
            style={{ maxWidth: "100%", overflowX: "auto" }}
          >
            {["all", ...orderStatuses].map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={status === s}
                onClick={() => {
                  setStatus(s);
                  setPage(1);
                }}
              >
                {s === "all" ? "All" : s[0]!.toUpperCase() + s.slice(1)}
              </button>
            ))}
          </div>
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
              placeholder="Search order, name or email"
              aria-label="Search orders"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <input
            className="ad-input"
            type="date"
            aria-label="From date"
            style={{ width: 150 }}
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />
          <input
            className="ad-input"
            type="date"
            aria-label="To date"
            style={{ width: 150 }}
            value={to}
            onChange={(e) => setTo(e.target.value)}
          />
        </div>
        {picked.length ? (
          <div
            className="ad-toolbar"
            style={{ background: "var(--ad-soft)", padding: 10, borderRadius: 10 }}
          >
            <b>{picked.length} selected</b>
            {(["confirmed", "shipped", "delivered", "cancelled"] as const).map((s) => (
              <button key={s} type="button" className="ad-btn sm" onClick={() => bulk(s)}>
                Mark {s}
              </button>
            ))}
          </div>
        ) : null}
        <div className="ad-tablewrap">
          <table className="ad-table">
            <thead>
              <tr>
                <th>
                  <input
                    type="checkbox"
                    aria-label="Select all"
                    checked={shown.length > 0 && shown.every((o) => picked.includes(o.id))}
                    onChange={(e) => setPicked(e.target.checked ? shown.map((o) => o.id) : [])}
                  />
                </th>
                <th>Order</th>
                <th>
                  <button
                    type="button"
                    style={{ background: "none", border: 0, font: "inherit", fontWeight: 600 }}
                    onClick={() => setSort("date")}
                  >
                    Date {sort === "date" ? "↓" : ""}
                  </button>
                </th>
                <th>Customer</th>
                <th>Payment</th>
                <th>Status</th>
                <th style={{ textAlign: "end" }}>
                  <button
                    type="button"
                    style={{ background: "none", border: 0, font: "inherit", fontWeight: 600 }}
                    onClick={() => setSort("total")}
                  >
                    Total {sort === "total" ? "↓" : ""}
                  </button>
                </th>
              </tr>
            </thead>
            <tbody>
              {shown.map((o) => (
                <tr key={o.id} data-click="true" onClick={() => go(`orders/${o.id}`)}>
                  <td onClick={(e) => e.stopPropagation()}>
                    <input
                      type="checkbox"
                      aria-label={`Select ${o.number}`}
                      checked={picked.includes(o.id)}
                      onChange={(e) =>
                        setPicked(
                          e.target.checked ? [...picked, o.id] : picked.filter((x) => x !== o.id),
                        )
                      }
                    />
                  </td>
                  <td>
                    <b>{o.number}</b>
                  </td>
                  <td>{dateFmt(o.createdAt)}</td>
                  <td>
                    {o.customerName}
                    <div className="ad-sub">{o.email}</div>
                  </td>
                  <td>
                    {o.paymentMethod}
                    <div>
                      <Pill kind={o.paymentStatus === "paid" ? "paid" : "pending"}>
                        {o.paymentStatus}
                      </Pill>
                    </div>
                  </td>
                  <td>
                    <Pill kind={o.status}>{o.status}</Pill>
                  </td>
                  <td style={{ textAlign: "end" }}>
                    <b>{money(store, o.total)}</b>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {shown.length === 0 ? (
            <Empty art="no-results" title="No orders match" text="Try clearing the filters." />
          ) : null}
        </div>
        <div className="ad-toolbar" style={{ justifyContent: "space-between" }}>
          <span className="ad-sub">
            Page {cur} of {pages}
          </span>
          <div className="ad-toolbar">
            <button
              type="button"
              className="ad-btn sm"
              disabled={cur <= 1}
              onClick={() => setPage(cur - 1)}
            >
              Previous
            </button>
            <button
              type="button"
              className="ad-btn sm"
              disabled={cur >= pages}
              onClick={() => setPage(cur + 1)}
            >
              Next
            </button>
          </div>
        </div>
      </div>
      {active ? (
        <OrderDrawer
          order={active}
          store={store}
          onClose={() => go("orders")}
          setStat={setStat}
          onTracking={(v) => update(storeId, active.id, { trackingNumber: v })}
          onNote={(v) => update(storeId, active.id, { internalNote: v })}
        />
      ) : id ? (
        <Drawer title="Order not found" onClose={() => go("orders")}>
          <Empty
            art="not-found"
            title="This order doesn’t exist"
            text="It may have been removed."
          />
        </Drawer>
      ) : null}
    </div>
  );
}

export function OrderDrawer({
  order: o,
  store,
  onClose,
  setStat,
  onTracking,
  onNote,
  onInvoice,
  onRefund,
  onResend,
  onDelete,
  busy = false,
}: {
  order: Order;
  store: PageProps["store"];
  onClose: () => void;
  setStat: (o: Order, s: OrderStatus, note?: string) => void;
  onTracking: (value: string) => void;
  onNote: (value: string) => void;
  onInvoice?: () => void;
  onRefund?: () => void;
  onResend?: () => void;
  onDelete?: () => void;
  busy?: boolean;
}) {
  const [note, setNote] = useState(o.internalNote);
  const [tracking, setTracking] = useState(o.trackingNumber ?? "");
  const n = next[o.status];
  return (
    <Drawer
      title={`Order ${o.number}`}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="ad-btn" onClick={onInvoice ?? (() => window.print())}>
            {onInvoice ? "Download invoice" : "Print invoice"}
          </button>
          {onResend ? (
            <button type="button" className="ad-btn" disabled={busy} onClick={onResend}>
              Resend confirmation
            </button>
          ) : null}
          {onDelete && o.status === "cancelled" ? (
            <button type="button" className="ad-btn danger" disabled={busy} onClick={onDelete}>
              Delete
            </button>
          ) : null}
          {onRefund && o.paymentStatus === "paid" ? (
            <button type="button" className="ad-btn" disabled={busy} onClick={onRefund}>
              Refund
            </button>
          ) : null}
          {o.status !== "cancelled" && o.status !== "delivered" ? (
            <button
              type="button"
              className="ad-btn danger"
              disabled={busy}
              onClick={() => setStat(o, "cancelled")}
            >
              Cancel order
            </button>
          ) : null}
          {n ? (
            <button
              type="button"
              className="ad-btn primary"
              disabled={busy}
              onClick={() => setStat(o, n)}
            >
              Mark as {n}
            </button>
          ) : null}
        </>
      }
    >
      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <Pill kind={o.status}>{o.status}</Pill>
        <Pill kind={o.paymentStatus === "paid" ? "paid" : "pending"}>{o.paymentStatus}</Pill>
        <span className="ad-sub">{dateTimeFmt(o.createdAt)}</span>
      </div>
      <div className="ad-card" style={{ display: "grid", gap: 4, fontSize: 13 }}>
        <b>{o.customerName}</b>
        <span>
          {o.email} · {o.phone}
        </span>
        <span className="ad-sub">
          {o.shippingAddress.address}, {o.shippingAddress.postalCode} {o.shippingAddress.city},{" "}
          {o.shippingAddress.country}
        </span>
      </div>
      <div className="ad-card" style={{ display: "grid", gap: 10 }}>
        {o.lines.map((l, i) => {
          const p = store.catalog.products.find((x) => x.id === l.productId);
          return (
            <div key={i} style={{ display: "flex", gap: 10, alignItems: "center", fontSize: 13 }}>
              {l.image ? (
                <img className="ad-thumb" alt="" src={l.image} />
              ) : p?.images[0] ? (
                <img className="ad-thumb" alt="" src={artUrl(p.images[0], store.design, 80)} />
              ) : (
                <i className="ad-thumb" />
              )}
              <div style={{ flex: 1, minWidth: 0 }}>
                <b>{l.title}</b>
                <div className="ad-sub">
                  {Object.values(l.selections).join(" · ")} × {l.quantity}
                </div>
              </div>
              <b>{money(store, l.price * l.quantity)}</b>
            </div>
          );
        })}
        <hr style={{ border: 0, borderTop: "1px solid var(--ad-line)", width: "100%" }} />
        {(
          [
            ["Subtotal", o.subtotal],
            ["Discount", -o.discount],
            ["Shipping", o.shipping],
            ["Tax", o.tax],
          ] as const
        ).map(([l, v]) => (
          <div key={l} style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}>
            <span className="ad-sub">
              {l}
              {l === "Discount" && o.coupon ? ` (${o.coupon})` : ""}
            </span>
            <span>{money(store, v)}</span>
          </div>
        ))}
        <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700 }}>
          <span>Total</span>
          <span>{money(store, o.total)}</span>
        </div>
      </div>
      <div className="ad-card">
        <h3>Timeline</h3>
        <div className="ad-timeline">
          {[...o.timeline].reverse().map((t, i) => (
            <div key={i}>
              <i />
              <div>
                <b style={{ textTransform: "capitalize" }}>{t.status}</b>{" "}
                <span className="ad-sub">{dateTimeFmt(t.at)}</span>
                <div className="ad-sub">{t.note}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
      <F label="Tracking number">
        <input
          className="ad-input"
          value={tracking}
          onChange={(e) => setTracking(e.target.value)}
          onBlur={() => {
            if (tracking !== (o.trackingNumber ?? "")) onTracking(tracking);
          }}
          placeholder="e.g. TN123456789"
        />
      </F>
      <F label="Internal note">
        <textarea
          className="ad-input"
          rows={3}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          onBlur={() => {
            if (note !== o.internalNote) onNote(note);
          }}
          placeholder="Only visible to your team"
        />
      </F>
    </Drawer>
  );
}

/* ---------- API mode: the order desk on L-01..L-13 ---------- */

const PAGE_SIZE = 10;
const bulkAction: Record<string, string> = {
  confirmed: "confirm",
  shipped: "ship",
  delivered: "deliver",
  cancelled: "cancel",
};

function useDebounced<T>(value: T, ms = 300): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const h = window.setTimeout(() => setV(value), ms);
    return () => window.clearTimeout(h);
  }, [value, ms]);
  return v;
}

function ApiOrders({ store, storeId, go, sub }: PageProps & { sub: string }) {
  const [id, query] = sub.split("?");
  const [status, setStatus] = useState(new URLSearchParams(query ?? "").get("status") ?? "all");
  const [q, setQ] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [sort, setSort] = useState<"date" | "total">("date");
  const [page, setPage] = useState(1);
  const [picked, setPicked] = useState<string[]>([]);
  const dq = useDebounced(q.trim());
  const filter: OrderQuery = {
    status,
    page,
    pageSize: PAGE_SIZE,
    sort,
    dir: "desc",
    ...(dq ? { q: dq } : {}),
    ...(from ? { from } : {}),
    ...(to ? { to } : {}),
  };
  const list = useOrderList(storeId, filter);
  const stats = useOrderStats(storeId);
  const detail = useOrderDetail(storeId, id);
  const change = useOrderMutation(
    storeId,
    (i: { id: string; status: OrderStatus; note?: string }) =>
      orderApi.status(storeId, i.id, i.status, i.note),
  );
  const patch = useOrderMutation(
    storeId,
    (i: { id: string; body: { trackingNumber?: string; internalNote?: string } }) =>
      orderApi.patch(storeId, i.id, i.body),
  );
  const bulkRun = useOrderMutation(storeId, (i: { action: string; ids: string[] }) =>
    orderApi.bulk(storeId, i.action, i.ids),
  );
  const refund = useOrderMutation(storeId, (i: { id: string }) =>
    orderApi.refund(storeId, i.id, "Refunded from the order desk", true),
  );
  const [manual, setManual] = useState(false);
  const del = useExtrasMutation(storeId, (oid: string) => extrasApi.orderDelete(storeId, oid));
  const resend = useExtrasMutation(storeId, (oid: string) => extrasApi.orderResend(storeId, oid));
  const rows = useMemo(() => (list.data?.items ?? []).map(orderFromApi), [list.data]);
  const total = list.data?.total ?? 0;
  const pages = Math.max(1, list.data?.totalPages ?? 1);
  const facets = list.data?.facets ?? {};
  const active = useMemo(
    () => (detail.data ? orderFromApi(detail.data) : undefined),
    [detail.data],
  );

  const fail = (err: unknown) => toast.error(describeError(err));
  const setStat = (o: Order, s: OrderStatus, note = "") => {
    change.mutate(
      { id: o.id, status: s, ...(note ? { note } : {}) },
      {
        onSuccess: () => toast.success(`${o.number} marked ${s}`),
        onError: (err) =>
          toast.error(
            err instanceof Error && "code" in err && err.code === "INVALID_TRANSITION"
              ? `${o.number} can’t go from ${o.status} to ${s}`
              : describeError(err),
          ),
      },
    );
  };
  const bulk = (s: OrderStatus) => {
    bulkRun.mutate(
      { action: bulkAction[s]!, ids: picked },
      {
        onSuccess: (res) => {
          setPicked([]);
          if (res.failed.length)
            toast.warning(
              `${res.succeeded.length} updated, ${res.failed.length} could not move to ${s}`,
            );
          else toast.success(`${res.succeeded.length} orders marked ${s}`);
        },
        onError: fail,
      },
    );
  };
  const exportCsv = () => {
    orderApi
      .exportCsv(storeId, { ...filter, page: 1 })
      .then((blob) => {
        downloadBlob(blob, `${store.domain.name}-orders.csv`);
        toast.success("Orders exported");
      })
      .catch(fail);
  };
  const invoice = (o: Order) => {
    orderApi
      .invoice(storeId, o.id)
      .then((blob) => downloadBlob(blob, `invoice-${o.number.replace("#", "")}.pdf`))
      .catch(fail);
  };
  const chip = (s: string) => (s === "all" ? undefined : facets[s]);
  return (
    <div className="ad-page">
      <PageHead
        title="Orders"
        sub={`${total} orders${stats.data?.unreadNew ? ` · ${stats.data.unreadNew} new` : ""}`}
        actions={
          <>
            <button type="button" className="ad-btn primary" onClick={() => setManual(true)}>
              <Plus size={15} />
              New order
            </button>
            <button type="button" className="ad-btn" onClick={exportCsv}>
              <Download size={15} />
              Export CSV
            </button>
          </>
        }
      />
      {manual ? (
        <ManualOrderModal
          store={store}
          storeId={storeId}
          onClose={() => setManual(false)}
          onCreated={(oid) => {
            setManual(false);
            go(`orders/${oid}`);
          }}
        />
      ) : null}
      <div className="ad-card" style={{ display: "grid", gap: 14, minWidth: 0 }}>
        <div className="ad-toolbar">
          <div
            className="ad-seg"
            role="group"
            aria-label="Status"
            style={{ maxWidth: "100%", overflowX: "auto" }}
          >
            {["all", ...orderStatuses].map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={status === s}
                onClick={() => {
                  setStatus(s);
                  setPage(1);
                  setPicked([]);
                }}
              >
                {s === "all" ? "All" : s[0]!.toUpperCase() + s.slice(1)}
                {chip(s) !== undefined ? ` ${chip(s)}` : ""}
              </button>
            ))}
          </div>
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
              placeholder="Search order, name or email"
              aria-label="Search orders"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <input
            className="ad-input"
            type="date"
            aria-label="From date"
            style={{ width: 150 }}
            value={from}
            onChange={(e) => {
              setFrom(e.target.value);
              setPage(1);
            }}
          />
          <input
            className="ad-input"
            type="date"
            aria-label="To date"
            style={{ width: 150 }}
            value={to}
            onChange={(e) => {
              setTo(e.target.value);
              setPage(1);
            }}
          />
        </div>
        {picked.length ? (
          <div
            className="ad-toolbar"
            style={{ background: "var(--ad-soft)", padding: 10, borderRadius: 10 }}
          >
            <b>{picked.length} selected</b>
            {(["confirmed", "shipped", "delivered", "cancelled"] as const).map((s) => (
              <button
                key={s}
                type="button"
                className="ad-btn sm"
                disabled={bulkRun.isPending}
                onClick={() => bulk(s)}
              >
                Mark {s}
              </button>
            ))}
          </div>
        ) : null}
        {list.isPending ? (
          <Skeleton />
        ) : list.isError ? (
          <Empty art="error" title="Couldn’t load orders" text={describeError(list.error)} />
        ) : (
          <div className="ad-tablewrap">
            <table className="ad-table">
              <thead>
                <tr>
                  <th>
                    <input
                      type="checkbox"
                      aria-label="Select all"
                      checked={rows.length > 0 && rows.every((o) => picked.includes(o.id))}
                      onChange={(e) => setPicked(e.target.checked ? rows.map((o) => o.id) : [])}
                    />
                  </th>
                  <th>Order</th>
                  <th>
                    <button
                      type="button"
                      style={{ background: "none", border: 0, font: "inherit", fontWeight: 600 }}
                      onClick={() => {
                        setSort("date");
                        setPage(1);
                      }}
                    >
                      Date {sort === "date" ? "↓" : ""}
                    </button>
                  </th>
                  <th>Customer</th>
                  <th>Payment</th>
                  <th>Status</th>
                  <th style={{ textAlign: "end" }}>
                    <button
                      type="button"
                      style={{ background: "none", border: 0, font: "inherit", fontWeight: 600 }}
                      onClick={() => {
                        setSort("total");
                        setPage(1);
                      }}
                    >
                      Total {sort === "total" ? "↓" : ""}
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((o, n) => (
                  <tr key={o.id} data-click="true" onClick={() => go(`orders/${o.id}`)}>
                    <td onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        aria-label={`Select ${o.number}`}
                        checked={picked.includes(o.id)}
                        onChange={(e) =>
                          setPicked(
                            e.target.checked ? [...picked, o.id] : picked.filter((x) => x !== o.id),
                          )
                        }
                      />
                    </td>
                    <td>
                      <b>{o.number}</b>
                      {list.data?.items[n]?.unread ? (
                        <span className="ad-sub" style={{ marginInlineStart: 6 }}>
                          new
                        </span>
                      ) : null}
                    </td>
                    <td>{dateFmt(o.createdAt)}</td>
                    <td>
                      {o.customerName}
                      <div className="ad-sub">{o.email}</div>
                    </td>
                    <td>
                      {o.paymentMethod}
                      <div>
                        <Pill kind={o.paymentStatus === "paid" ? "paid" : "pending"}>
                          {o.paymentStatus}
                        </Pill>
                      </div>
                    </td>
                    <td>
                      <Pill kind={o.status}>{o.status}</Pill>
                    </td>
                    <td style={{ textAlign: "end" }}>
                      <b>{money(store, o.total)}</b>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {rows.length === 0 ? (
              <Empty art="no-results" title="No orders match" text="Try clearing the filters." />
            ) : null}
          </div>
        )}
        <div className="ad-toolbar" style={{ justifyContent: "space-between" }}>
          <span className="ad-sub">
            Page {Math.min(page, pages)} of {pages}
          </span>
          <div className="ad-toolbar">
            <button
              type="button"
              className="ad-btn sm"
              disabled={page <= 1}
              onClick={() => setPage(page - 1)}
            >
              Previous
            </button>
            <button
              type="button"
              className="ad-btn sm"
              disabled={page >= pages}
              onClick={() => setPage(page + 1)}
            >
              Next
            </button>
          </div>
        </div>
      </div>
      {active ? (
        <OrderDrawer
          key={`${active.id}:${detail.data?.updatedAt ?? ""}`}
          order={active}
          store={store}
          onClose={() => go("orders")}
          setStat={setStat}
          busy={change.isPending || refund.isPending}
          onTracking={(v) =>
            patch.mutate(
              { id: active.id, body: { trackingNumber: v } },
              { onSuccess: () => toast.success("Tracking saved"), onError: fail },
            )
          }
          onNote={(v) =>
            patch.mutate(
              { id: active.id, body: { internalNote: v } },
              { onSuccess: () => toast.success("Note saved"), onError: fail },
            )
          }
          onInvoice={() => invoice(active)}
          onResend={() =>
            resend.mutate(active.id, {
              onSuccess: () => toast.success("Confirmation e-mail sent"),
              onError: fail,
            })
          }
          onDelete={() => {
            if (!window.confirm(`Delete ${active.number} for good? This can't be undone.`)) return;
            del.mutate(active.id, {
              onSuccess: () => {
                toast.success(`${active.number} deleted`);
                go("orders");
              },
              onError: fail,
            });
          }}
          onRefund={() => {
            if (!window.confirm(`Refund ${money(store, active.total)} for ${active.number}?`))
              return;
            refund.mutate(
              { id: active.id },
              { onSuccess: () => toast.success(`${active.number} refunded`), onError: fail },
            );
          }}
        />
      ) : id && detail.isPending ? null : id ? (
        <Drawer title="Order not found" onClose={() => go("orders")}>
          <Empty
            art="not-found"
            title="This order doesn’t exist"
            text="It may have been removed."
          />
        </Drawer>
      ) : null}
    </div>
  );
}
