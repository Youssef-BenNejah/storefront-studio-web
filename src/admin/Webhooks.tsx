import { useState } from "react";
import { Copy, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { describeError, fieldErrors } from "@/api/client";
import { useDeliveries, useWebhookActions, useWebhooks } from "@/api/webhooks";
import { Empty, PageHead, Pill, Skeleton, dateTimeFmt, type PageProps } from "./shared";

const when = (iso: string) => dateTimeFmt(new Date(iso).getTime());

/** Webhooks (R-30..R-32): tell another system when something happens in this store. */
export default function Webhooks({ storeId }: PageProps) {
  const list = useWebhooks(storeId);
  const act = useWebhookActions(storeId);
  const [url, setUrl] = useState("");
  const [events, setEvents] = useState<string[]>(["order.created"]);
  const [error, setError] = useState("");
  const [secret, setSecret] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const deliveries = useDeliveries(storeId, open);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!events.length) return setError("Pick at least one event.");
    act.create.mutate(
      { url: url.trim(), events },
      {
        onSuccess: (r) => {
          setSecret(r.secret);
          setUrl("");
        },
        onError: (err) => setError(fieldErrors(err)["url"] ?? describeError(err)),
      },
    );
  };
  const toggle = (ev: string) =>
    setEvents((cur) => (cur.includes(ev) ? cur.filter((x) => x !== ev) : [...cur, ev]));

  return (
    <div className="ad-page">
      <PageHead
        title="Webhooks"
        sub="Get a signed HTTPS call when an order, product or design changes. Failed calls are retried with a growing delay."
      />
      {secret ? (
        <div className="ad-card" role="status" style={{ display: "grid", gap: 8 }}>
          <b>Signing secret (shown once)</b>
          <code style={{ overflowWrap: "anywhere" }}>{secret}</code>
          <p className="ad-sub" style={{ margin: 0 }}>
            Each call has an <code>X-Signature</code> header: <code>sha256=</code> + HMAC-SHA256 of{" "}
            <code>timestamp + "." + body</code> with this secret.
          </p>
          <div className="ad-toolbar">
            <button
              type="button"
              className="ad-btn"
              onClick={() => {
                void navigator.clipboard?.writeText(secret);
                toast.success("Copied");
              }}
            >
              <Copy size={14} /> Copy
            </button>
            <button type="button" className="ad-btn primary" onClick={() => setSecret(null)}>
              I saved it
            </button>
          </div>
        </div>
      ) : null}
      <form className="ad-card" onSubmit={submit} noValidate style={{ display: "grid", gap: 10 }}>
        <label className="ad-field">
          <span>Endpoint URL</span>
          <input
            className="ad-input"
            type="url"
            placeholder="https://example.com/hooks/storefront"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
          />
        </label>
        <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="ad-sub">Events</legend>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
            {(list.data?.events ?? []).map((ev) => (
              <label key={ev} style={{ display: "flex", gap: 6, alignItems: "center" }}>
                <input type="checkbox" checked={events.includes(ev)} onChange={() => toggle(ev)} />
                <code>{ev}</code>
              </label>
            ))}
          </div>
        </fieldset>
        {error ? (
          <span role="alert" style={{ color: "var(--ad-danger, #b42318)" }}>
            {error}
          </span>
        ) : null}
        <div>
          <button
            type="submit"
            className="ad-btn primary"
            disabled={!url.trim() || act.create.isPending}
          >
            Add endpoint
          </button>
        </div>
      </form>
      {list.isLoading ? (
        <Skeleton rows={2} />
      ) : !list.data?.webhooks.length ? (
        <Empty title="No endpoints yet" text="Add one above to start receiving events." />
      ) : (
        <div style={{ display: "grid", gap: 10 }}>
          {list.data.webhooks.map((w) => (
            <div key={w.id} className="ad-card" style={{ display: "grid", gap: 6 }}>
              <div
                style={{
                  display: "flex",
                  gap: 8,
                  justifyContent: "space-between",
                  flexWrap: "wrap",
                }}
              >
                <b style={{ overflowWrap: "anywhere" }}>{w.url}</b>
                <span className="ad-toolbar">
                  <button
                    type="button"
                    className="ad-btn"
                    aria-expanded={open === w.id}
                    onClick={() => setOpen(open === w.id ? null : w.id)}
                  >
                    Deliveries
                  </button>
                  <button
                    type="button"
                    className="ad-btn"
                    aria-label={`Delete ${w.url}`}
                    onClick={() =>
                      act.remove.mutate(w.id, { onError: (e) => toast.error(describeError(e)) })
                    }
                  >
                    <Trash2 size={14} />
                  </button>
                </span>
              </div>
              <span className="ad-sub">
                {w.events.join(", ")} · secret {w.secretHint}
                {w.lastDeliveryAt
                  ? ` · last call ${when(w.lastDeliveryAt)} (${w.lastStatus ?? "no answer"})`
                  : ""}
              </span>
              {open === w.id ? (
                deliveries.isLoading ? (
                  <Skeleton rows={1} />
                ) : !deliveries.data?.items.length ? (
                  <span className="ad-sub">No deliveries yet.</span>
                ) : (
                  <div className="ad-tablewrap">
                    <table className="ad-table">
                      <thead>
                        <tr>
                          <th>Event</th>
                          <th>State</th>
                          <th>Tries</th>
                          <th>Answer</th>
                          <th>When</th>
                        </tr>
                      </thead>
                      <tbody>
                        {deliveries.data.items.map((d) => (
                          <tr key={d.id}>
                            <td>{d.event}</td>
                            <td>
                              <Pill
                                kind={
                                  d.state === "succeeded"
                                    ? "ok"
                                    : d.state === "failed"
                                      ? "warn"
                                      : "muted"
                                }
                              >
                                {d.state}
                              </Pill>
                            </td>
                            <td>{d.attempts}</td>
                            <td>{d.lastStatus ?? d.lastError ?? "—"}</td>
                            <td>{when(d.createdAt)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )
              ) : null}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
