import { useMemo, useState } from "react";
import { Download, Search } from "lucide-react";
import { toast } from "sonner";
import type { Order, OrderStatus } from "@/types/store";
import { useStudioStore } from "@/store/useStudioStore";
import { downloadBlob } from "@/lib/download";
import { artUrl } from "@/storefront/ctx";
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

export default function Orders({ store, storeId, go, sub }: PageProps & { sub: string }) {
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
      <div className="ad-card" style={{ display: "grid", gap: 14 }}>
        <div className="ad-toolbar">
          <div className="ad-seg" role="group" aria-label="Status">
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
            <Empty title="No orders match" text="Try clearing the filters." />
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
          storeId={storeId}
          onClose={() => go("orders")}
          setStat={setStat}
        />
      ) : id ? (
        <Drawer title="Order not found" onClose={() => go("orders")}>
          <Empty title="This order doesn’t exist" text="It may have been removed." />
        </Drawer>
      ) : null}
    </div>
  );
}

function OrderDrawer({
  order: o,
  store,
  storeId,
  onClose,
  setStat,
}: {
  order: Order;
  store: PageProps["store"];
  storeId: string;
  onClose: () => void;
  setStat: (o: Order, s: OrderStatus, note?: string) => void;
}) {
  const update = useStudioStore((s) => s.updateOrder);
  const [note, setNote] = useState(o.internalNote);
  const [tracking, setTracking] = useState(o.trackingNumber ?? "");
  const n = next[o.status];
  return (
    <Drawer
      title={`Order ${o.number}`}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="ad-btn" onClick={() => window.print()}>
            Print invoice
          </button>
          {o.status !== "cancelled" && o.status !== "delivered" ? (
            <button type="button" className="ad-btn danger" onClick={() => setStat(o, "cancelled")}>
              Cancel order
            </button>
          ) : null}
          {n ? (
            <button type="button" className="ad-btn primary" onClick={() => setStat(o, n)}>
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
              {p?.images[0] ? (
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
          onBlur={() => update(storeId, o.id, { trackingNumber: tracking })}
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
            update(storeId, o.id, { internalNote: note });
          }}
          placeholder="Only visible to your team"
        />
      </F>
    </Drawer>
  );
}
