import { ErrorLottie } from "@/components/lottie/Lottie";
import { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AlertTriangle, ArrowDownRight, ArrowUpRight } from "lucide-react";
import { apiEnabled, describeError } from "@/api/client";
import { useApiCategories } from "@/api/catalog";
import { orderFromApi, useOrderList, useOrderStats } from "@/api/storefront";
import { dayLabel, useCategorySales, useDashboard, type RangeKey } from "@/api/admin";
import type { Store } from "@/types/store";
import {
  Empty,
  PageHead,
  Pill,
  Skeleton,
  dateTimeFmt,
  money,
  useLatency,
  type PageProps,
} from "./shared";

interface ViewData {
  revenue: number;
  orders: number;
  aov: number;
  visitors: number;
  /** false once the storefront beacon feeds real numbers (Phase 6) */
  visitorsSimulated?: boolean;
  conv: number;
  dRev: number | null;
  dOrd: number | null;
  dAov: number | null;
  dVis: number | null;
  dConv: number | null;
  days: { label: string; revenue: number; orders: number }[];
  top: { title: string; qty: number; revenue: number }[];
  cats: { name: string; value: number }[];
}
interface LowItem {
  id: string;
  title: string;
  stock: number;
}
interface RecentItem {
  id: string;
  number: string;
  customerName: string;
  createdAt: number;
  status: string;
  total: number;
}

export default function Overview(props: PageProps) {
  return apiEnabled() ? <ApiOverview {...props} /> : <LocalOverview {...props} />;
}

/** API mode: everything below comes from K-00 (+ K-09 for the category split and L-01 for the latest orders). */
function ApiOverview({ store, storeId, go }: PageProps) {
  const [range, setRange] = useState<7 | 30 | 90>(30);
  const key = `${range}d` as RangeKey;
  const dash = useDashboard(storeId, key);
  const cats = useCategorySales(storeId, key);
  const categories = useApiCategories(storeId);
  const recent = useOrderList(storeId, { page: 1, pageSize: 6, sort: "date", dir: "desc" });
  const stats = useOrderStats(storeId);
  if (dash.isPending)
    return (
      <div className="ad-page">
        <Skeleton />
      </div>
    );
  if (dash.isError || !dash.data)
    return (
      <div className="ad-page">
        <div className="ad-empty">
          <ErrorLottie />
          <b style={{ fontSize: 18, color: "var(--ad-text)" }}>Could not load the overview</b>
          <span>{describeError(dash.error)}</span>
          <button type="button" className="ad-btn primary" onClick={() => void dash.refetch()}>
            Try again
          </button>
        </div>
      </div>
    );
  const d = dash.data;
  const name = (id: string) => categories.data?.find((c) => c.id === id)?.name ?? "Other";
  const data: ViewData = {
    revenue: d.overview.kpis.revenue,
    orders: d.overview.kpis.orders,
    aov: d.overview.kpis.aov,
    visitors: d.overview.kpis.visitors,
    visitorsSimulated: d.overview.visitorsSimulated,
    conv: d.overview.kpis.conversion,
    dRev: d.overview.deltas.revenue,
    dOrd: d.overview.deltas.orders,
    dAov: d.overview.deltas.aov,
    dVis: d.overview.deltas.visitors,
    dConv: d.overview.deltas.conversion,
    days: d.series.map((p) => ({ label: dayLabel(p.date), revenue: p.revenue, orders: p.orders })),
    top: d.topProducts.map((t) => ({ title: t.title, qty: t.units, revenue: t.revenue })),
    cats: (cats.data ?? [])
      .map((c) => ({ name: name(c.categoryId), value: c.revenue }))
      .slice(0, 6),
  };
  const low: LowItem[] = d.lowStock;
  const latest: RecentItem[] = (recent.data?.items ?? []).map(orderFromApi);
  return (
    <OverviewView
      store={store}
      go={go}
      range={range}
      setRange={setRange}
      data={data}
      low={low}
      pendingCount={stats.data?.pending ?? d.pending.length}
      recent={latest}
      refreshing={dash.isFetching}
    />
  );
}

const DAY = 86400000;
function LocalOverview({ store, go }: PageProps) {
  const ready = useLatency("overview");
  const [range, setRange] = useState<7 | 30 | 90>(30);
  const now = Date.now();
  const data = useMemo(() => {
    const live = store.orders.filter((o) => o.status !== "cancelled");
    const inRange = (from: number, to: number) =>
      live.filter((o) => o.createdAt >= from && o.createdAt < to);
    const cur = inRange(now - range * DAY, now + DAY);
    const prev = inRange(now - range * 2 * DAY, now - range * DAY);
    const sum = (l: typeof live) => l.reduce((a, o) => a + o.total, 0);
    const days = Array.from({ length: range }, (_, i) => {
      const d0 = now - (range - 1 - i) * DAY;
      const day = new Date(d0);
      day.setHours(0, 0, 0, 0);
      const s = day.getTime();
      const os = live.filter((o) => o.createdAt >= s && o.createdAt < s + DAY);
      return {
        label: day.toLocaleDateString("en-GB", { day: "2-digit", month: "short" }),
        revenue: Math.round(sum(os)),
        orders: os.length,
      };
    });
    const byProduct = new Map<string, { title: string; qty: number; revenue: number }>();
    for (const o of cur)
      for (const l of o.lines) {
        const e = byProduct.get(l.productId) ?? { title: l.title, qty: 0, revenue: 0 };
        e.qty += l.quantity;
        e.revenue += l.quantity * l.price;
        byProduct.set(l.productId, e);
      }
    const top = [...byProduct.values()].sort((a, b) => b.revenue - a.revenue).slice(0, 6);
    const catMap = new Map<string, number>();
    for (const o of cur)
      for (const l of o.lines) {
        const p = store.catalog.products.find((x) => x.id === l.productId);
        const c = store.catalog.categories.find((x) => x.id === p?.categoryId)?.name ?? "Other";
        catMap.set(c, (catMap.get(c) ?? 0) + l.price * l.quantity);
      }
    const cats = [...catMap.entries()]
      .map(([name, value]) => ({ name, value: Math.round(value) }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 6);
    const pct = (a: number, b: number) =>
      b === 0 ? (a > 0 ? 100 : 0) : Math.round(((a - b) / b) * 100);
    const visitors = Math.round(cur.length * 38 + range * 41);
    return {
      revenue: sum(cur),
      orders: cur.length,
      aov: cur.length ? sum(cur) / cur.length : 0,
      visitors,
      visitorsSimulated: true,
      conv: visitors ? (cur.length / visitors) * 100 : 0,
      dRev: pct(sum(cur), sum(prev)),
      dOrd: pct(cur.length, prev.length),
      dAov: null,
      dVis: null,
      dConv: null,
      days,
      top,
      cats,
    };
  }, [store.orders, store.catalog, range, now]);
  if (!ready)
    return (
      <div className="ad-page">
        <Skeleton />
      </div>
    );
  const low = store.catalog.products.filter((p) => p.stock <= 5 && p.status === "active");
  const pending = store.orders.filter((o) => o.status === "pending");
  return (
    <OverviewView
      store={store}
      go={go}
      range={range}
      setRange={setRange}
      data={data}
      low={low}
      pendingCount={pending.length}
      recent={store.orders.slice(0, 6)}
    />
  );
}

function OverviewView({
  store,
  go,
  range,
  setRange,
  data,
  low,
  pendingCount,
  recent,
  refreshing = false,
}: {
  store: Store;
  go: (p: string) => void;
  range: 7 | 30 | 90;
  setRange: (r: 7 | 30 | 90) => void;
  data: ViewData;
  low: LowItem[];
  pendingCount: number;
  recent: RecentItem[];
  refreshing?: boolean;
}) {
  const palette = ["var(--ad-accent)", "#22c55e", "#f59e0b", "#06b6d4", "#ec4899", "#8b5cf6"];
  const kpis = [
    { l: "Revenue", v: money(store, data.revenue), d: data.dRev },
    { l: "Orders", v: String(data.orders), d: data.dOrd },
    { l: "Avg. order value", v: money(store, data.aov), d: data.dAov },
    {
      l: data.visitorsSimulated ? "Visitors (simulated)" : "Visitors",
      v: data.visitors.toLocaleString(),
      d: data.dVis,
    },
    { l: "Conversion", v: `${data.conv.toFixed(1)}%`, d: data.dConv },
  ];
  return (
    <div className="ad-page">
      <PageHead
        title={`Welcome back${store.admin.fullName ? `, ${store.admin.fullName.split(" ")[0] ?? ""}` : ""}`}
        sub={`Here’s what’s happening at ${store.identity.name}.`}
        actions={
          <div
            className="ad-seg"
            role="group"
            aria-label="Date range"
            aria-busy={refreshing || undefined}
          >
            {([7, 30, 90] as const).map((r) => (
              <button key={r} type="button" aria-pressed={range === r} onClick={() => setRange(r)}>
                {r} days
              </button>
            ))}
          </div>
        }
      />
      <div className="ad-grid g4">
        {kpis.map((k) => (
          <div key={k.l} className="ad-card ad-kpi">
            <span>{k.l}</span>
            <b>{k.v}</b>
            {k.d !== null ? (
              <span className={`delta ${k.d >= 0 ? "up" : "down"}`}>
                {k.d >= 0 ? (
                  <ArrowUpRight size={13} style={{ display: "inline" }} />
                ) : (
                  <ArrowDownRight size={13} style={{ display: "inline" }} />
                )}{" "}
                {Math.round(Math.abs(k.d) * 10) / 10}% vs previous {range} days
              </span>
            ) : (
              <span>&nbsp;</span>
            )}
          </div>
        ))}
      </div>
      <div className="ad-grid g2">
        <div className="ad-card">
          <h3>Revenue</h3>
          <div style={{ height: 240 }}>
            <ResponsiveContainer>
              <AreaChart data={data.days}>
                <defs>
                  <linearGradient id="rv" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--ad-accent)" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="var(--ad-accent)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} stroke="var(--ad-line)" />
                <XAxis
                  dataKey="label"
                  tickLine={false}
                  axisLine={false}
                  fontSize={11}
                  interval="preserveStartEnd"
                  minTickGap={30}
                />
                <YAxis tickLine={false} axisLine={false} fontSize={11} width={44} />
                <Tooltip
                  contentStyle={{
                    borderRadius: 10,
                    border: "1px solid var(--ad-line)",
                    background: "var(--ad-card)",
                    color: "var(--ad-text)",
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="revenue"
                  stroke="var(--ad-accent)"
                  strokeWidth={2.2}
                  fill="url(#rv)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="ad-card">
          <h3>Orders per day</h3>
          <div style={{ height: 240 }}>
            <ResponsiveContainer>
              <BarChart data={data.days}>
                <CartesianGrid vertical={false} stroke="var(--ad-line)" />
                <XAxis
                  dataKey="label"
                  tickLine={false}
                  axisLine={false}
                  fontSize={11}
                  interval="preserveStartEnd"
                  minTickGap={30}
                />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  fontSize={11}
                  width={30}
                  allowDecimals={false}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: 10,
                    border: "1px solid var(--ad-line)",
                    background: "var(--ad-card)",
                    color: "var(--ad-text)",
                  }}
                />
                <Bar dataKey="orders" fill="var(--ad-accent)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
      <div className="ad-grid g2">
        <div className="ad-card">
          <h3>Sales by category</h3>
          {data.cats.length === 0 ? (
            <Empty art={null} title="No sales yet" text="Orders in this range will show here." />
          ) : (
            <div style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
              <div style={{ height: 180, width: 180 }}>
                <ResponsiveContainer>
                  <PieChart>
                    <Pie
                      data={data.cats}
                      dataKey="value"
                      innerRadius={48}
                      outerRadius={82}
                      paddingAngle={2}
                    >
                      {data.cats.map((c, i) => (
                        <Cell key={c.name} fill={palette[i % palette.length]!} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <ul
                style={{
                  listStyle: "none",
                  margin: 0,
                  padding: 0,
                  display: "grid",
                  gap: 6,
                  fontSize: 13,
                }}
              >
                {data.cats.map((c, i) => (
                  <li key={c.name} style={{ display: "flex", gap: 8, alignItems: "center" }}>
                    <i
                      style={{
                        width: 10,
                        height: 10,
                        borderRadius: 3,
                        background: palette[i % palette.length],
                      }}
                    />
                    {c.name}
                    <b style={{ marginInlineStart: "auto", paddingInlineStart: 14 }}>
                      {money(store, c.value)}
                    </b>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
        <div className="ad-card">
          <h3>Top products</h3>
          {data.top.length === 0 ? (
            <Empty art={null} title="No sales yet" text="Your best sellers will appear here." />
          ) : (
            <div style={{ display: "grid", gap: 8 }}>
              {data.top.map((t) => (
                <div
                  key={t.title}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    gap: 10,
                    fontSize: 13,
                  }}
                >
                  <span
                    style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
                  >
                    {t.title}
                  </span>
                  <span className="ad-sub" style={{ whiteSpace: "nowrap" }}>
                    {t.qty} sold ·{" "}
                    <b style={{ color: "var(--ad-text)" }}>{money(store, t.revenue)}</b>
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
      <div className="ad-grid g2">
        <div className="ad-card">
          <h3 style={{ display: "flex", justifyContent: "space-between" }}>
            Recent orders
            <button type="button" className="ad-btn sm" onClick={() => go("orders")}>
              View all
            </button>
          </h3>
          <div className="ad-tablewrap">
            <table className="ad-table">
              <tbody>
                {recent.map((o) => (
                  <tr key={o.id} data-click="true" onClick={() => go(`orders/${o.id}`)}>
                    <td>
                      <b>{o.number}</b>
                      <div className="ad-sub">{o.customerName}</div>
                    </td>
                    <td>{dateTimeFmt(o.createdAt)}</td>
                    <td>
                      <Pill kind={o.status}>{o.status}</Pill>
                    </td>
                    <td style={{ textAlign: "end" }}>
                      <b>{money(store, o.total)}</b>
                    </td>
                  </tr>
                ))}
                {recent.length === 0 ? (
                  <tr>
                    <td>
                      <Empty
                        title="No orders yet"
                        text="Place an order on your storefront to see it here."
                      />
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </div>
        <div className="ad-card">
          <h3>Needs attention</h3>
          <div style={{ display: "grid", gap: 10 }}>
            <button
              type="button"
              className="ad-btn"
              style={{ justifyContent: "space-between" }}
              onClick={() => go("orders?status=pending")}
            >
              <span>Pending orders</span>
              <Pill kind="pending">{pendingCount}</Pill>
            </button>
            <div style={{ display: "grid", gap: 6 }}>
              <span
                style={{
                  fontSize: 13,
                  fontWeight: 600,
                  display: "flex",
                  gap: 6,
                  alignItems: "center",
                }}
              >
                <AlertTriangle size={14} color="#f59e0b" />
                Low stock ({low.length})
              </span>
              {low.slice(0, 5).map((p) => (
                <button
                  type="button"
                  key={p.id}
                  className="ad-btn sm"
                  style={{ justifyContent: "space-between" }}
                  onClick={() => go("products")}
                >
                  <span>{p.title}</span>
                  <Pill kind={p.stock === 0 ? "bad" : "warn"}>{p.stock} left</Pill>
                </button>
              ))}
              {low.length === 0 ? (
                <span className="ad-sub">All products are well stocked.</span>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
