import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { describeError, ApiError } from "@/api/client";
import {
  REFERENCE_LISTS,
  startImpersonation,
  useAdminDomains,
  useAdminJobs,
  useOverrides,
  usePlatformMore,
  useAdminActions,
  useAdminAudit,
  useAdminMetrics,
  useAdminStores,
  useAdminUsers,
  useFeatureFlags,
} from "@/api/platform";
import { Empty, PageHead, Pill, Skeleton, dateTimeFmt } from "@/admin/shared";
import "@/admin/admin.css";

type Tab = "overview" | "users" | "stores" | "jobs" | "domains" | "reference" | "audit" | "flags";
const when = (iso: string) => dateTimeFmt(new Date(iso).getTime());

/** `/admin-platform`: the people who run Storefront Studio. Every call is audited server-side; only role ADMIN gets data. */
export default function AdminPlatform() {
  const [tab, setTab] = useState<Tab>("overview");
  const metrics = useAdminMetrics();
  if (
    metrics.error instanceof ApiError &&
    (metrics.error.status === 403 || metrics.error.status === 401)
  ) {
    return (
      <div className="ad" data-theme="light" style={{ display: "block", minHeight: "100vh" }}>
        <div className="ad-page">
          <Empty
            title="Platform admins only"
            text="Your account does not have the ADMIN role. Admins are set by the ADMIN_EMAILS setting of the server."
          />
        </div>
      </div>
    );
  }
  const tabs: [Tab, string][] = [
    ["overview", "Overview"],
    ["users", "Users"],
    ["stores", "Stores"],
    ["jobs", "Jobs"],
    ["domains", "Domains"],
    ["reference", "Reference data"],
    ["audit", "Audit log"],
    ["flags", "Flags"],
  ];
  return (
    <div className="ad" data-theme="light" style={{ display: "block", minHeight: "100vh" }}>
      <div className="ad-page" style={{ maxWidth: 1100, margin: "0 auto" }}>
        <PageHead
          title="Platform admin"
          sub="Users, stores, jobs and settings across Storefront Studio."
        />
        <div className="ad-seg" role="tablist" aria-label="Platform admin">
          {tabs.map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              className={tab === id ? "on" : ""}
              onClick={() => setTab(id)}
            >
              {label}
            </button>
          ))}
        </div>
        {tab === "overview" ? (
          <Overview />
        ) : tab === "users" ? (
          <Users />
        ) : tab === "stores" ? (
          <Stores />
        ) : tab === "jobs" ? (
          <Jobs />
        ) : tab === "domains" ? (
          <Domains />
        ) : tab === "reference" ? (
          <Reference />
        ) : tab === "audit" ? (
          <Audit />
        ) : (
          <Flags />
        )}
      </div>
    </div>
  );
}

function Overview() {
  const m = useAdminMetrics();
  if (m.isLoading || !m.data) return <Skeleton rows={2} />;
  const d = m.data;
  const cards: [string, string][] = [
    ["Users", String(d.users)],
    ["Stores", String(d.stores)],
    ["Orders", String(d.orders)],
    ["GMV", d.gmv.toLocaleString()],
  ];
  return (
    <section style={{ display: "grid", gap: 12 }}>
      <div className="ad-grid g4">
        {cards.map(([l, v]) => (
          <div key={l} className="ad-card">
            <div className="ad-sub">{l}</div>
            <b style={{ fontSize: 24 }}>{v}</b>
          </div>
        ))}
      </div>
      <div className="ad-card">
        <b>Stores by status</b>
        <p style={{ margin: "6px 0 0" }}>
          {Object.entries(d.storesByStatus)
            .map(([s, n]) => `${s}: ${n}`)
            .join(" · ") || "—"}
        </p>
      </div>
    </section>
  );
}

function Users() {
  const [q, setQ] = useState("");
  const list = useAdminUsers(q);
  const act = useAdminActions();
  const fail = (e: unknown) => toast.error(describeError(e));
  return (
    <section className="ad-card" style={{ display: "grid", gap: 12 }}>
      <input
        className="ad-input"
        aria-label="Search users"
        placeholder="Search e-mail or name"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      {list.isLoading ? (
        <Skeleton rows={3} />
      ) : !list.data?.items.length ? (
        <Empty title="No users" text="Nothing matches." art="no-results" />
      ) : (
        <div className="ad-tablewrap">
          <table className="ad-table">
            <thead>
              <tr>
                <th>E-mail</th>
                <th>Role</th>
                <th>Stores</th>
                <th>Status</th>
                <th>Joined</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {list.data.items.map((u) => (
                <tr key={u.id}>
                  <td style={{ overflowWrap: "anywhere" }}>{u.email}</td>
                  <td>{u.role}</td>
                  <td>{u.storeCount}</td>
                  <td>
                    {!u.enabled ? (
                      <Pill kind="muted">disabled</Pill>
                    ) : u.locked ? (
                      <Pill kind="warn">locked</Pill>
                    ) : (
                      <Pill kind="ok">active</Pill>
                    )}
                  </td>
                  <td>{when(u.createdAt)}</td>
                  <td style={{ whiteSpace: "nowrap" }}>
                    <button
                      type="button"
                      className="ad-btn"
                      onClick={() =>
                        act.patchUser.mutate(
                          { id: u.id, patch: { enabled: !u.enabled } },
                          { onError: fail },
                        )
                      }
                    >
                      {u.enabled ? "Disable" : "Enable"}
                    </button>{" "}
                    {u.locked ? (
                      <button
                        type="button"
                        className="ad-btn"
                        onClick={() =>
                          act.patchUser.mutate(
                            { id: u.id, patch: { locked: false } },
                            { onError: fail },
                          )
                        }
                      >
                        Unlock
                      </button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function Stores() {
  const [q, setQ] = useState("");
  const list = useAdminStores(q);
  const act = useAdminActions();
  const navigate = useNavigate();
  const fail = (e: unknown) => toast.error(describeError(e));
  return (
    <section className="ad-card" style={{ display: "grid", gap: 12 }}>
      <input
        className="ad-input"
        aria-label="Search stores"
        placeholder="Search name, slug or owner"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      {list.isLoading ? (
        <Skeleton rows={3} />
      ) : !list.data?.items.length ? (
        <Empty title="No stores" text="Nothing matches." art="no-results" />
      ) : (
        <div className="ad-tablewrap">
          <table className="ad-table">
            <thead>
              <tr>
                <th>Store</th>
                <th>Owner</th>
                <th>Status</th>
                <th>Orders</th>
                <th>Revenue</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {list.data.items.map((s) => (
                <tr key={s.id}>
                  <td>
                    {s.name}
                    <br />
                    <span className="ad-sub">{s.domain ?? s.slug}</span>
                  </td>
                  <td style={{ overflowWrap: "anywhere" }}>{s.ownerEmail}</td>
                  <td>
                    <Pill kind={s.suspendedAt ? "warn" : s.status === "live" ? "ok" : "muted"}>
                      {s.suspendedAt ? "suspended" : s.status}
                    </Pill>
                  </td>
                  <td>{s.orders}</td>
                  <td>{s.revenue.toLocaleString()}</td>
                  <td style={{ whiteSpace: "nowrap" }}>
                    <button
                      type="button"
                      className="ad-btn"
                      title="Open this store's dashboard as its owner for 15 minutes (recorded in the audit log)"
                      onClick={() =>
                        void startImpersonation(s.id)
                          .then(() =>
                            navigate({
                              to: "/site/$storeId/$",
                              params: { storeId: s.id, _splat: "admin" },
                            }),
                          )
                          .catch(fail)
                      }
                    >
                      Open as owner
                    </button>{" "}
                    {s.suspendedAt ? (
                      <button
                        type="button"
                        className="ad-btn"
                        onClick={() => act.unsuspend.mutate(s.id, { onError: fail })}
                      >
                        Unsuspend
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="ad-btn"
                        onClick={() => {
                          const reason = window.prompt(
                            "Reason for suspending this store (it will be recorded):",
                          );
                          if (reason && reason.trim())
                            act.suspend.mutate(
                              { id: s.id, reason: reason.trim() },
                              { onError: fail },
                            );
                        }}
                      >
                        Suspend
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function Audit() {
  const list = useAdminAudit();
  return (
    <section className="ad-card">
      {list.isLoading ? (
        <Skeleton rows={3} />
      ) : !list.data?.items.length ? (
        <Empty title="Nothing yet" text="Admin actions are recorded here." />
      ) : (
        <div className="ad-tablewrap">
          <table className="ad-table">
            <thead>
              <tr>
                <th>When</th>
                <th>Action</th>
                <th>Actor</th>
                <th>Target</th>
              </tr>
            </thead>
            <tbody>
              {list.data.items.map((r) => (
                <tr key={r.id}>
                  <td>{when(r.at)}</td>
                  <td>{r.action}</td>
                  <td>{r.actorType ?? "user"}</td>
                  <td>
                    {r.targetType ? `${r.targetType}${r.targetId ? ` ${r.targetId}` : ""}` : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function Flags() {
  const flags = useFeatureFlags();
  const act = useAdminActions();
  if (flags.isLoading || !flags.data) return <Skeleton rows={2} />;
  return (
    <section className="ad-card" style={{ display: "grid", gap: 10 }}>
      {Object.entries(flags.data).map(([name, on]) => (
        <label key={name} style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <input
            type="checkbox"
            checked={on}
            onChange={(e) =>
              act.flag.mutate(
                { name, enabled: e.target.checked },
                { onError: (err) => toast.error(describeError(err)) },
              )
            }
          />
          <code>{name}</code>
        </label>
      ))}
    </section>
  );
}

function Jobs() {
  const [state, setState] = useState("");
  const list = useAdminJobs(state);
  const more = usePlatformMore();
  return (
    <section className="ad-card" style={{ display: "grid", gap: 12 }}>
      <select
        className="ad-input"
        aria-label="Job state"
        value={state}
        onChange={(e) => setState(e.target.value)}
      >
        {["", "queued", "running", "done", "failed", "cancelled"].map((v) => (
          <option key={v} value={v}>
            {v || "All states"}
          </option>
        ))}
      </select>
      {list.isLoading ? (
        <Skeleton rows={3} />
      ) : !list.data?.items.length ? (
        <Empty title="No jobs" text="Nothing matches." art="no-results" />
      ) : (
        <div className="ad-tablewrap">
          <table className="ad-table">
            <thead>
              <tr>
                <th>Type</th>
                <th>State</th>
                <th>Tries</th>
                <th>Error</th>
                <th>Created</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {list.data.items.map((j) => (
                <tr key={j.id}>
                  <td>{j.type}</td>
                  <td>
                    <Pill
                      kind={j.state === "done" ? "ok" : j.state === "failed" ? "warn" : "muted"}
                    >
                      {j.state}
                    </Pill>
                  </td>
                  <td>{j.attempts}</td>
                  <td style={{ overflowWrap: "anywhere" }}>{j.error ?? "—"}</td>
                  <td>{when(j.createdAt)}</td>
                  <td>
                    {j.state === "failed" || j.state === "cancelled" ? (
                      <button
                        type="button"
                        className="ad-btn"
                        onClick={() =>
                          more.retryJob.mutate(j.id, {
                            onError: (e) => toast.error(describeError(e)),
                          })
                        }
                      >
                        Retry
                      </button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function Domains() {
  const [q, setQ] = useState("");
  const list = useAdminDomains(q);
  return (
    <section className="ad-card" style={{ display: "grid", gap: 12 }}>
      <input
        className="ad-input"
        aria-label="Search domains"
        placeholder="Search a domain"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      {list.isLoading ? (
        <Skeleton rows={3} />
      ) : !list.data?.items.length ? (
        <Empty title="No domains" text="Nothing matches." art="no-results" />
      ) : (
        <div className="ad-tablewrap">
          <table className="ad-table">
            <thead>
              <tr>
                <th>Domain</th>
                <th>Mode</th>
                <th>DNS</th>
                <th>SSL</th>
                <th>Verified</th>
              </tr>
            </thead>
            <tbody>
              {list.data.items.map((d) => (
                <tr key={d.storeId}>
                  <td style={{ overflowWrap: "anywhere" }}>{d.domain}</td>
                  <td>{d.mode ?? "—"}</td>
                  <td>
                    <Pill kind={d.dnsStatus === "verified" ? "ok" : "muted"}>
                      {d.dnsStatus ?? "—"}
                    </Pill>
                  </td>
                  <td>
                    <Pill kind={d.sslStatus === "issued" ? "ok" : "muted"}>
                      {d.sslStatus ?? "—"}
                    </Pill>
                  </td>
                  <td>{d.verifiedAt ? when(d.verifiedAt) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

/** V-10: change or hide one item of a reference list (palettes, fonts, business types, registrars). */
function Reference() {
  const list = useOverrides();
  const more = usePlatformMore();
  const [f, setF] = useState<{ list: string; itemId: string; json: string }>({
    list: REFERENCE_LISTS[0],
    itemId: "",
    json: "",
  });
  const [error, setError] = useState("");
  const fail = (e: unknown) => setError(describeError(e));
  const save = (removed: boolean) => {
    setError("");
    let value: Record<string, unknown> | undefined;
    if (!removed) {
      try {
        value = JSON.parse(f.json) as Record<string, unknown>;
      } catch {
        return setError('The value must be valid JSON, for example {"name":"Sunset"}.');
      }
    }
    more.setOverride.mutate(
      { list: f.list, itemId: f.itemId.trim(), value, removed },
      { onError: fail, onSuccess: () => setF({ ...f, itemId: "", json: "" }) },
    );
  };
  return (
    <section style={{ display: "grid", gap: 12 }}>
      <div className="ad-card" style={{ display: "grid", gap: 8 }}>
        <select
          className="ad-input"
          aria-label="List"
          value={f.list}
          onChange={(e) => setF({ ...f, list: e.target.value })}
        >
          {REFERENCE_LISTS.map((l) => (
            <option key={l}>{l}</option>
          ))}
        </select>
        <input
          className="ad-input"
          aria-label="Item id"
          placeholder="Item id"
          value={f.itemId}
          onChange={(e) => setF({ ...f, itemId: e.target.value })}
        />
        <textarea
          className="ad-input"
          aria-label="Value (JSON)"
          rows={3}
          placeholder='{"name":"Sunset"}'
          value={f.json}
          onChange={(e) => setF({ ...f, json: e.target.value })}
        />
        {error ? (
          <span role="alert" style={{ color: "var(--ad-danger, #b42318)" }}>
            {error}
          </span>
        ) : null}
        <div className="ad-toolbar">
          <button
            type="button"
            className="ad-btn primary"
            disabled={!f.itemId.trim() || !f.json.trim()}
            onClick={() => save(false)}
          >
            Save override
          </button>
          <button
            type="button"
            className="ad-btn"
            disabled={!f.itemId.trim()}
            onClick={() => save(true)}
          >
            Hide item
          </button>
        </div>
      </div>
      {list.isLoading ? (
        <Skeleton rows={2} />
      ) : !list.data?.length ? (
        <Empty title="No overrides" text="The built-in lists are served as they are." />
      ) : (
        <div className="ad-card ad-tablewrap">
          <table className="ad-table">
            <thead>
              <tr>
                <th>List</th>
                <th>Item</th>
                <th>What</th>
                <th>Changed</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {list.data.map((o) => (
                <tr key={o.id}>
                  <td>{o.list}</td>
                  <td>{o.itemId}</td>
                  <td>{o.removed ? "hidden" : "changed"}</td>
                  <td>{when(o.changedAt)}</td>
                  <td>
                    <button
                      type="button"
                      className="ad-btn"
                      onClick={() =>
                        more.clearOverride.mutate(
                          { list: o.list, itemId: o.itemId },
                          { onError: (e) => toast.error(describeError(e)) },
                        )
                      }
                    >
                      Restore
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
