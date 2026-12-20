import { useState } from "react";
import { Check, Download, Star, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { describeError } from "@/api/client";
import { extrasApi } from "@/api/extras";
import { downloadBlob } from "@/lib/download";
import {
  useAdminReviews,
  useInboxActions,
  useInboxSummary,
  useMessages,
  useSubscribers,
} from "@/api/inbox";
import { Empty, PageHead, Pill, Skeleton, dateTimeFmt, type PageProps } from "./shared";

type Tab = "reviews" | "newsletter" | "messages";
const when = (iso: string) => dateTimeFmt(new Date(iso).getTime());

/** Reviews moderation (T-53/T-54), newsletter subscribers (T-50/T-51) and the contact inbox (T-52), on the API. */
export default function Inbox({ storeId }: PageProps) {
  const [tab, setTab] = useState<Tab>("reviews");
  const summary = useInboxSummary(storeId);
  const tabs: { id: Tab; label: string; n?: number }[] = [
    { id: "reviews", label: "Reviews", n: summary.data?.pendingReviews },
    { id: "newsletter", label: "Newsletter", n: summary.data?.subscribers },
    { id: "messages", label: "Messages", n: summary.data?.newMessages },
  ];
  return (
    <div className="ad-page">
      <PageHead
        title="Inbox"
        sub="What your shoppers send you: reviews to approve, subscribers and messages."
      />
      <div className="ad-seg" role="tablist" aria-label="Inbox">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            className={tab === t.id ? "on" : ""}
            onClick={() => setTab(t.id)}
          >
            {t.label}
            {t.n ? (
              <b className="count" style={{ marginLeft: 6 }}>
                {t.n}
              </b>
            ) : null}
          </button>
        ))}
      </div>
      {tab === "reviews" ? (
        <Reviews storeId={storeId} />
      ) : tab === "newsletter" ? (
        <Subscribers storeId={storeId} />
      ) : (
        <Messages storeId={storeId} />
      )}
    </div>
  );
}

function Reviews({ storeId }: { storeId: string }) {
  const [status, setStatus] = useState("pending");
  const list = useAdminReviews(storeId, status);
  const act = useInboxActions(storeId);
  const fail = (e: unknown) => toast.error(describeError(e));
  return (
    <section className="ad-card" style={{ display: "grid", gap: 12 }}>
      <div className="ad-seg" aria-label="Review status">
        {["pending", "approved", "rejected"].map((s) => (
          <button
            key={s}
            type="button"
            className={status === s ? "on" : ""}
            aria-pressed={status === s}
            onClick={() => setStatus(s)}
          >
            {s[0]!.toUpperCase() + s.slice(1)}
          </button>
        ))}
      </div>
      {list.isLoading ? (
        <Skeleton rows={3} />
      ) : !list.data?.items.length ? (
        <Empty
          title={status === "pending" ? "Nothing to moderate" : `No ${status} reviews`}
          text="New reviews wait here until you approve them."
        />
      ) : (
        <ul style={{ display: "grid", gap: 10, listStyle: "none", margin: 0, padding: 0 }}>
          {list.data.items.map((r) => (
            <li key={r.id} className="ad-card" style={{ display: "grid", gap: 6 }}>
              <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                <span
                  aria-label={`${r.rating} out of 5`}
                  style={{ display: "inline-flex", gap: 2 }}
                >
                  {[1, 2, 3, 4, 5].map((n) => (
                    <Star key={n} size={14} fill={n <= r.rating ? "currentColor" : "none"} />
                  ))}
                </span>
                <b>{r.title || "Review"}</b>
                {r.verifiedPurchase ? <Pill kind="ok">Verified purchase</Pill> : null}
                <span className="ad-sub">
                  {r.name} · {r.productTitle ?? "Product"} · {when(r.createdAt)}
                </span>
              </div>
              <p style={{ margin: 0, overflowWrap: "anywhere" }}>{r.body}</p>
              <div className="ad-toolbar">
                {r.status !== "approved" ? (
                  <button
                    type="button"
                    className="ad-btn primary"
                    onClick={() =>
                      act.moderate.mutate({ id: r.id, status: "approved" }, { onError: fail })
                    }
                  >
                    <Check size={14} /> Approve
                  </button>
                ) : null}
                {r.status !== "rejected" ? (
                  <button
                    type="button"
                    className="ad-btn"
                    onClick={() =>
                      act.moderate.mutate({ id: r.id, status: "rejected" }, { onError: fail })
                    }
                  >
                    <X size={14} /> Reject
                  </button>
                ) : null}
                <button
                  type="button"
                  className="ad-btn"
                  aria-label="Delete review"
                  onClick={() => act.deleteReview.mutate(r.id, { onError: fail })}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Subscribers({ storeId }: { storeId: string }) {
  const [status, setStatus] = useState("");
  const list = useSubscribers(storeId, status);
  const act = useInboxActions(storeId);
  return (
    <section className="ad-card" style={{ display: "grid", gap: 12 }}>
      <div className="ad-toolbar">
        <select
          className="ad-input"
          aria-label="Status"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          <option value="">All</option>
          <option value="confirmed">Confirmed</option>
          <option value="pending">Waiting for confirmation</option>
          <option value="unsubscribed">Unsubscribed</option>
        </select>
        <button
          type="button"
          className="ad-btn"
          onClick={() =>
            extrasApi
              .subscribersExport(storeId)
              .then((b) => downloadBlob(b, "subscribers.csv"))
              .catch((err) => toast.error(describeError(err)))
          }
        >
          <Download size={15} />
          Export CSV
        </button>
      </div>
      {list.isLoading ? (
        <Skeleton rows={3} />
      ) : !list.data?.items.length ? (
        <Empty
          title="No subscribers yet"
          text="People who sign up in your footer appear here once they confirm by e-mail."
        />
      ) : (
        <div className="ad-tablewrap">
          <table className="ad-table">
            <thead>
              <tr>
                <th>E-mail</th>
                <th>Status</th>
                <th>Source</th>
                <th>Joined</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {list.data.items.map((s) => (
                <tr key={s.id}>
                  <td style={{ overflowWrap: "anywhere" }}>{s.email}</td>
                  <td>
                    <Pill kind={s.status === "confirmed" ? "ok" : "muted"}>{s.status}</Pill>
                  </td>
                  <td>{s.source ?? "—"}</td>
                  <td>{when(s.createdAt)}</td>
                  <td>
                    <button
                      type="button"
                      className="ad-btn"
                      aria-label={`Remove ${s.email}`}
                      onClick={() =>
                        act.deleteSubscriber.mutate(s.id, {
                          onError: (e) => toast.error(describeError(e)),
                        })
                      }
                    >
                      <Trash2 size={14} />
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

function Messages({ storeId }: { storeId: string }) {
  const [status, setStatus] = useState("");
  const list = useMessages(storeId, status);
  const act = useInboxActions(storeId);
  const fail = (e: unknown) => toast.error(describeError(e));
  return (
    <section className="ad-card" style={{ display: "grid", gap: 12 }}>
      <div className="ad-seg" aria-label="Message status">
        {[
          ["", "All"],
          ["new", "New"],
          ["read", "Read"],
          ["archived", "Archived"],
        ].map(([v, l]) => (
          <button
            key={v}
            type="button"
            className={status === v ? "on" : ""}
            aria-pressed={status === v}
            onClick={() => setStatus(v!)}
          >
            {l}
          </button>
        ))}
      </div>
      {list.isLoading ? (
        <Skeleton rows={3} />
      ) : !list.data?.items.length ? (
        <Empty title="No messages" text="Messages from your contact page land here." />
      ) : (
        <ul style={{ display: "grid", gap: 10, listStyle: "none", margin: 0, padding: 0 }}>
          {list.data.items.map((m) => (
            <li key={m.id} className="ad-card" style={{ display: "grid", gap: 6 }}>
              <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                <b>{m.name}</b>
                <a href={`mailto:${m.email}`} className="ad-sub">
                  {m.email}
                </a>
                <Pill kind={m.status === "new" ? "warn" : "muted"}>{m.status}</Pill>
                <span className="ad-sub">{when(m.createdAt)}</span>
              </div>
              <p style={{ margin: 0, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
                {m.message}
              </p>
              <div className="ad-toolbar">
                {m.status === "new" ? (
                  <button
                    type="button"
                    className="ad-btn"
                    onClick={() =>
                      act.setMessage.mutate({ id: m.id, status: "read" }, { onError: fail })
                    }
                  >
                    Mark as read
                  </button>
                ) : null}
                {m.status !== "archived" ? (
                  <button
                    type="button"
                    className="ad-btn"
                    onClick={() =>
                      act.setMessage.mutate({ id: m.id, status: "archived" }, { onError: fail })
                    }
                  >
                    Archive
                  </button>
                ) : null}
                <button
                  type="button"
                  className="ad-btn"
                  aria-label="Delete message"
                  onClick={() => act.deleteMessage.mutate(m.id, { onError: fail })}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
