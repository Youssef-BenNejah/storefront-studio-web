import { useEffect, useState } from "react";
import { CheckCircle2, Copy, Loader2, Lock, RefreshCcw, Unlink } from "lucide-react";
import { toast } from "sonner";
import { useQuery } from "@tanstack/react-query";
import { describeError } from "@/api/client";
import { domainApi, domainKeys, useDomainActions, useDomainStatus } from "@/api/provisioning";
import { DOMAIN_BUYING } from "@/lib/domain/buying";
import { DomainPurchaseCard } from "./Extras";
import { F, PageHead, Pill, Skeleton, type PageProps } from "./shared";

/** The Domain page on the API (H-04..H-11): status, DNS records, verify, certificate, change, detach, redirects. */
export function ApiDomainPage({ storeId }: PageProps) {
  // `checkedAt` before a manual check; the check is over when the server reports a newer one
  const [checkFrom, setCheckFrom] = useState<string | null | undefined>(undefined);
  const status = useDomainStatus(storeId, checkFrom !== undefined);
  const checkedAt = status.data?.checkedAt ?? null;
  useEffect(() => {
    if (checkFrom === undefined) return;
    if (checkedAt !== checkFrom) return setCheckFrom(undefined);
    // a certificate can take a minute per host name; after that the background check takes over
    const t = window.setTimeout(() => setCheckFrom(undefined), 130_000);
    return () => window.clearTimeout(t);
  }, [checkFrom, checkedAt]);
  const act = useDomainActions(storeId);
  const [next, setNext] = useState("");
  const [nextError, setNextError] = useState("");
  const health = useQuery({
    queryKey: domainKeys.health(storeId),
    queryFn: () => domainApi.health(storeId),
    enabled: false,
  });

  if (status.isLoading || !status.data)
    return (
      <div className="ad-page">
        <Skeleton rows={3} />
      </div>
    );
  const d = status.data;
  const busy = checkFrom !== undefined || act.verify.isPending;
  const fail = (err: unknown) => toast.error(describeError(err));
  const copy = (t: string) => {
    void navigator.clipboard?.writeText(t);
    toast.success("Copied");
  };
  const changeDomain = () => {
    setNextError("");
    act.change.mutate(
      { name: next.trim().toLowerCase(), mode: "bought-elsewhere" },
      {
        onSuccess: () => {
          setNext("");
          toast.success("Domain updated. Point its DNS at the records below.");
        },
        onError: (err) => setNextError(describeError(err)),
      },
    );
  };

  return (
    <div className="ad-page">
      <PageHead title="Domain" sub="Where customers find your store." />
      {DOMAIN_BUYING && d.mode === "bought-through-platform" && d.name ? (
        <DomainPurchaseCard storeId={storeId} domain={d.name} />
      ) : null}
      <div className="ad-card" style={{ display: "grid", gap: 14 }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            gap: 10,
            flexWrap: "wrap",
            alignItems: "center",
          }}
        >
          <div>
            <b style={{ fontSize: 18 }}>
              {d.live ? (
                <a href={`https://${d.name}`} target="_blank" rel="noopener">
                  {d.name}
                </a>
              ) : (
                d.name
              )}
            </b>
            <div className="ad-sub">
              {d.mode === "bought-elsewhere"
                ? `Connected from ${d.registrar ?? "your registrar"}`
                : "Registered through Storefront Studio"}
            </div>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button
              type="button"
              className="ad-btn"
              disabled={busy}
              onClick={() =>
                act.verify.mutate(undefined, {
                  onSuccess: () => setCheckFrom(checkedAt),
                  onError: fail,
                })
              }
            >
              {busy ? <Loader2 size={14} className="animate-spin" /> : <RefreshCcw size={14} />}
              Re-check DNS
            </button>
            <button
              type="button"
              className="ad-btn"
              disabled={d.dnsStatus !== "verified" || d.sslStatus === "issued" || act.ssl.isPending}
              title={d.dnsStatus !== "verified" ? "Verify DNS first" : undefined}
              onClick={() => act.ssl.mutate(undefined, { onError: fail })}
            >
              <Lock size={14} />
              Issue HTTPS certificate
            </button>
          </div>
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <Pill
            kind={d.dnsStatus === "verified" ? "ok" : d.dnsStatus === "failed" ? "bad" : "warn"}
          >
            {d.dnsStatus === "verified" ? <CheckCircle2 size={12} /> : null}DNS {d.dnsStatus}
          </Pill>
          <Pill kind={d.sslStatus === "issued" ? "ok" : d.sslStatus === "failed" ? "bad" : "warn"}>
            SSL {d.sslStatus}
          </Pill>
          {d.verifiedAt ? (
            <Pill kind="ok">verified {new Date(d.verifiedAt).toLocaleString()}</Pill>
          ) : null}
        </div>
        {d.detail ? (
          <span className="ad-sub" role="status">
            {d.detail}
            {d.checkedAt ? ` Checked ${new Date(d.checkedAt).toLocaleString()}.` : ""}
          </span>
        ) : null}
        <span className="ad-sub">
          www.{d.name} and http:// addresses are sent to https://{d.name} automatically.
        </span>
      </div>

      <div className="ad-card">
        <h3>DNS records</h3>
        <div className="ad-tablewrap">
          <table className="ad-table">
            <thead>
              <tr>
                <th>Type</th>
                <th>Host</th>
                <th>Value</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {d.records.map((r) => (
                <tr key={`${r.type}-${r.host}`}>
                  <td>
                    <b>{r.type}</b>
                  </td>
                  <td>
                    <code>{r.host}</code>
                  </td>
                  <td>
                    <code>{r.value}</code>
                  </td>
                  <td>
                    <Pill kind={r.status === "ok" || r.status === "verified" ? "ok" : "warn"}>
                      {r.status}
                    </Pill>
                  </td>
                  <td style={{ textAlign: "end" }}>
                    <button
                      type="button"
                      className="ad-ic"
                      aria-label={`Copy the ${r.host} record value`}
                      onClick={() => copy(r.value)}
                    >
                      <Copy size={14} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="ad-card" style={{ display: "grid", gap: 10 }}>
        <h3>Health</h3>
        <div>
          <button
            type="button"
            className="ad-btn"
            disabled={health.isFetching}
            onClick={() => void health.refetch()}
          >
            {health.isFetching ? (
              <Loader2 size={14} className="animate-spin" />
            ) : (
              <RefreshCcw size={14} />
            )}
            Run health check
          </button>
        </div>
        {health.data ? (
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <Pill kind={health.data.dns === "ok" ? "ok" : "warn"}>DNS {health.data.dns}</Pill>
            <Pill kind={health.data.tls.valid ? "ok" : "warn"}>
              TLS {health.data.tls.valid ? "valid" : "not valid"}
            </Pill>
            <Pill kind={health.data.http.status === 200 ? "ok" : "warn"}>
              HTTP {health.data.http.status} · {health.data.http.ms} ms
            </Pill>
          </div>
        ) : null}
      </div>

      <div className="ad-card" style={{ display: "grid", gap: 12 }}>
        <h3>Change or disconnect</h3>
        <F label="Use another domain" error={nextError}>
          <input
            className="ad-input"
            value={next}
            placeholder="my-store.com"
            onChange={(e) => setNext(e.target.value)}
          />
        </F>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button
            type="button"
            className="ad-btn primary"
            disabled={!next.trim() || act.change.isPending || busy}
            onClick={changeDomain}
          >
            Switch domain
          </button>
          <button
            type="button"
            className="ad-btn"
            disabled={act.detach.isPending || busy}
            onClick={() =>
              act.detach.mutate(undefined, {
                onSuccess: () => toast.success("Custom domain disconnected"),
                onError: fail,
              })
            }
          >
            <Unlink size={14} />
            Disconnect
          </button>
        </div>
        <span className="ad-sub">
          Switching starts the DNS and HTTPS checks again. Your store keeps working on its preview
          link meanwhile.
        </span>
      </div>
    </div>
  );
}
