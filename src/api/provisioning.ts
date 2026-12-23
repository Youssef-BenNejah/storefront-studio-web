import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiEnabled, problemOf, request, requestBlob, requestRaw } from "./client";

/**
 * Phase 5 (BACKEND-API.md G, H, I): provisioning job + live stream, domain admin, success screen and export.
 * Everything here goes through the bearer-authenticated client; the SSE stream uses fetch (an `EventSource`
 * cannot send the Authorization header).
 */

// ---------------------------------------------------------------- G: provisioning

export type StepState = "pending" | "running" | "done" | "failed" | "skipped";

export interface ProvisioningStep {
  id: string;
  label: string;
  state: StepState;
  detail?: string | null;
}

export interface ProvisioningError {
  stepId: string;
  code: string;
  message: string;
}

export interface ProvisioningView {
  jobId: string;
  state: "queued" | "running" | "waiting" | "done" | "failed" | "cancelled";
  steps: ProvisioningStep[];
  logTail: { line: string; level: string; at: string }[];
  blueprint?: {
    pages: string[];
    sections: { id: string; enabled: boolean; variant: number }[];
    productCount: number;
    paletteSwatches: string[];
  };
  delayNotice?: boolean;
  error?: ProvisioningError;
  simulateDnsDelay: boolean;
}

export type ProvisioningEvent =
  | { id: number; type: "step"; data: { id: string; state: StepState; label: string } }
  | { id: number; type: "sub"; data: { id: string; line: string } }
  | { id: number; type: "log"; data: { level: string; at: string; line: string } }
  | { id: number; type: "delay-notice"; data: Record<string, unknown> }
  | { id: number; type: "done"; data: { storeId: string; status: string } }
  | { id: number; type: "error"; data: ProvisioningError };

const sid = (id: string) => encodeURIComponent(id);

export const provisioningApi = {
  /** G-01. */
  view: (storeId: string) => request<ProvisioningView>(`/stores/${sid(storeId)}/provisioning`),
  /** G-07 (demo only): the "simulate a DNS delay" checkbox. */
  options: (storeId: string, simulateDnsDelay: boolean) =>
    request<{ simulateDnsDelay: boolean }>(`/stores/${sid(storeId)}/provisioning/options`, {
      body: { simulateDnsDelay },
    }),
  /** G-03 (demo only): "Skip wait". */
  skipWait: (storeId: string) =>
    request<void>(`/stores/${sid(storeId)}/provisioning/skip-wait`, { body: {} }),
  /** G-04. */
  retry: (storeId: string) =>
    request<{ jobId: string }>(`/stores/${sid(storeId)}/provisioning/retry`, { body: {} }),
  /** G-05. */
  cancel: (storeId: string) =>
    request<{ jobId: string }>(`/stores/${sid(storeId)}/provisioning/cancel`, { body: {} }),
};

/** Parses one SSE block ("id:…\nevent:…\ndata:…") into an event, or null for comments / heartbeats. */
export function parseSseBlock(block: string): ProvisioningEvent | null {
  let id = 0;
  let type = "message";
  const data: string[] = [];
  for (const raw of block.split(/\r?\n/)) {
    if (!raw || raw.startsWith(":")) continue;
    const at = raw.indexOf(":");
    const field = at < 0 ? raw : raw.slice(0, at);
    const value = at < 0 ? "" : raw.slice(at + 1).replace(/^ /, "");
    if (field === "id") id = Number(value) || 0;
    else if (field === "event") type = value;
    else if (field === "data") data.push(value);
  }
  if (!data.length) return null;
  try {
    return { id, type, data: JSON.parse(data.join("\n")) } as ProvisioningEvent;
  } catch {
    return null;
  }
}

/**
 * G-02: follows the provisioning stream until the job ends or `signal` aborts. Resolves with the last event id
 * seen, so a caller that was cut off can reconnect with it (`Last-Event-ID`) and miss nothing.
 */
export async function followProvisioning(
  storeId: string,
  onEvent: (event: ProvisioningEvent) => void,
  opts: { lastEventId?: number; signal?: AbortSignal } = {},
): Promise<number> {
  let last = opts.lastEventId ?? 0;
  const res = await requestRaw(`/stores/${sid(storeId)}/provisioning/stream`, {
    headers: { Accept: "text/event-stream", ...(last ? { "Last-Event-ID": String(last) } : {}) },
    ...(opts.signal ? { signal: opts.signal } : {}),
  });
  if (!res.ok || !res.body) throw await problemOf(res);
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let cut = buffer.search(/\r?\n\r?\n/);
    while (cut >= 0) {
      const block = buffer.slice(0, cut);
      buffer = buffer.slice(cut).replace(/^\r?\n\r?\n/, "");
      const event = parseSseBlock(block);
      if (event) {
        last = Math.max(last, event.id);
        onEvent(event);
      }
      cut = buffer.search(/\r?\n\r?\n/);
    }
  }
  return last;
}

/** G-06. */
export interface JobView {
  id: string;
  type: string;
  state: "queued" | "running" | "waiting" | "done" | "failed" | "cancelled";
  steps?: ProvisioningStep[];
  result?: Record<string, unknown>;
  error?: ProvisioningError;
}
export const jobApi = {
  get: (jobId: string) => request<JobView>(`/jobs/${sid(jobId)}`),
};

// ---------------------------------------------------------------- H: domains

export interface DomainRecord {
  type: string;
  host: string;
  value: string;
  ttl: number;
  status: string;
}

export interface DomainStatus {
  name: string;
  mode: string;
  registrar?: string | null;
  dnsStatus: "pending" | "propagating" | "verified" | "failed";
  sslStatus: "pending" | "issuing" | "issued" | "failed";
  records: DomainRecord[];
  verifiedAt?: string | null;
  sslIssuedAt?: string | null;
  redirects: { wwwToApex: boolean; httpToHttps: boolean };
  purchased?: boolean;
  /** Served over HTTPS on its own domain: a real DNS check and a real certificate. */
  live?: boolean;
  /** What the last check found, in words. */
  detail?: string | null;
  checkedAt?: string | null;
  jobId?: string;
}

export interface DomainHealth {
  dns: string;
  tls: { valid: boolean; expiresAt?: string | null; issuer?: string | null };
  http: { status: number; ms: number };
  detail?: string | null;
  checkedAt: string;
}

export interface DomainAvailability {
  valid: boolean;
  available: boolean;
  domain: string;
  message: string;
  price?: number;
  currency?: string;
  suggestions?: string[];
}

export const domainKeys = {
  one: (storeId: string) => ["domain", storeId] as const,
  health: (storeId: string) => ["domain", storeId, "health"] as const,
};

export const domainApi = {
  /** H-02. */
  availability: (domain: string) =>
    request<DomainAvailability>("/domains/availability", { body: { domain } }),
  /** H-04. */
  get: (storeId: string) => request<DomainStatus>(`/stores/${sid(storeId)}/domain`),
  /** H-06. */
  change: (storeId: string, body: { name: string; mode?: string; registrar?: string }) =>
    request<DomainStatus>(`/stores/${sid(storeId)}/domain`, { method: "PUT", body }),
  /** H-03 (demo only). */
  purchase: (storeId: string) =>
    request<{ orderId: string; domain: string; amount: number; currency: string; status: string }>(
      `/stores/${sid(storeId)}/domain/purchase`,
      { body: { confirm: true } },
    ),
  /** H-07. */
  verify: (storeId: string) =>
    request<{ jobId: string }>(`/stores/${sid(storeId)}/domain/verify`, { body: {} }),
  /** H-08. */
  requestSsl: (storeId: string) =>
    request<{ jobId: string }>(`/stores/${sid(storeId)}/domain/ssl`, { body: {} }),
  /** H-09. */
  detach: (storeId: string) =>
    request<DomainStatus>(`/stores/${sid(storeId)}/domain`, { method: "DELETE" }),
  /** H-10. */
  redirects: (storeId: string, body: Partial<DomainStatus["redirects"]>) =>
    request<DomainStatus["redirects"]>(`/stores/${sid(storeId)}/domain/redirects`, {
      method: "PATCH",
      body,
    }),
  /** H-11. */
  health: (storeId: string) => request<DomainHealth>(`/stores/${sid(storeId)}/domain/health`),
};

/** H-04, refreshed while a verification or certificate job is under way. */
export function useDomainStatus(storeId: string, poll = false) {
  return useQuery({
    queryKey: domainKeys.one(storeId),
    queryFn: () => domainApi.get(storeId),
    enabled: apiEnabled() && !!storeId,
    refetchInterval: (query) => {
      const d = query.state.data;
      if (poll) return 2_000;
      // the server keeps checking a domain that is not connected yet, which can take hours
      return d && (d.dnsStatus !== "verified" || d.sslStatus !== "issued") ? 20_000 : false;
    },
  });
}

export function useDomainActions(storeId: string) {
  const client = useQueryClient();
  const refresh = () => client.invalidateQueries({ queryKey: domainKeys.one(storeId) });
  return {
    change: useMutation({
      mutationFn: (body: { name: string; mode?: string; registrar?: string }) =>
        domainApi.change(storeId, body),
      onSuccess: refresh,
    }),
    verify: useMutation({ mutationFn: () => domainApi.verify(storeId), onSuccess: refresh }),
    ssl: useMutation({ mutationFn: () => domainApi.requestSsl(storeId), onSuccess: refresh }),
    detach: useMutation({ mutationFn: () => domainApi.detach(storeId), onSuccess: refresh }),
    redirects: useMutation({
      mutationFn: (body: Partial<DomainStatus["redirects"]>) => domainApi.redirects(storeId, body),
      onSuccess: refresh,
    }),
    purchase: useMutation({ mutationFn: () => domainApi.purchase(storeId), onSuccess: refresh }),
  };
}

// ---------------------------------------------------------------- I: success, credentials, export

export interface SuccessView {
  storeUrl: string;
  adminUrl: string;
  status: string;
  qr: { svg: string; pngUrl: string };
  domain: DomainStatus;
  nextSteps: string[];
  credentials: { available: boolean; email: string; acknowledged: boolean };
}

export interface ExportView {
  exportId: string;
  jobId: string;
  state: "queued" | "running" | "waiting" | "done" | "failed" | "cancelled";
  bytes: number;
  files: string[];
  standalone: boolean;
  fileName?: string;
  downloadUrl?: string;
  expiresAt?: string;
  error?: string;
}

export interface ExportOptions {
  includeAdmin: boolean;
  includeCredentials: boolean;
  includeOrders: boolean;
}

export const successApi = {
  /** I-01. */
  get: (storeId: string) => request<SuccessView>(`/stores/${sid(storeId)}/success`),
  /** I-02: shown once; a second call answers 410 ALREADY_REVEALED. */
  reveal: (storeId: string) =>
    request<{ email: string; temporaryPassword: string }>(
      `/stores/${sid(storeId)}/credentials/reveal`,
      { body: {} },
    ),
  /** I-03: "I saved it". */
  acknowledge: (storeId: string) =>
    request<void>(`/stores/${sid(storeId)}/credentials/acknowledge`, { body: {} }),
  /** I-04. */
  emailAccess: (storeId: string) =>
    request<{ sentTo: string[] }>(`/stores/${sid(storeId)}/credentials/email`, { body: {} }),
  /** I-11. */
  shareLink: (storeId: string) =>
    request<{
      url: string;
      shortUrl?: string;
      title: string;
      description: string;
      ogImage: string;
    }>(`/stores/${sid(storeId)}/share-link`),
};

export const exportApi = {
  /** I-06. */
  start: (storeId: string, options: ExportOptions) =>
    request<{ exportId: string; jobId: string }>(`/stores/${sid(storeId)}/export`, {
      body: options,
    }),
  /** I-07. */
  get: (storeId: string, exportId: string) =>
    request<ExportView>(`/stores/${sid(storeId)}/export/${sid(exportId)}`),
  /** I-08: the signed link needs the bearer token too, so it is fetched, not opened. */
  download: (downloadUrl: string) => {
    const at = downloadUrl.indexOf("/api/v1");
    return requestBlob(at >= 0 ? downloadUrl.slice(at + "/api/v1".length) : downloadUrl);
  },
};

/** Same-origin-safe absolute URL of the QR image (I-10 is public, so an <img> can load it). */
export function qrImageUrl(pngUrl: string): string {
  return pngUrl;
}
