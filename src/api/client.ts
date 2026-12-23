/**
 * HTTP client for the Storefront Studio backend (docs/BACKEND-API.md §7.2).
 *
 *  - base URL from `VITE_API_BASE_URL` (empty string = same origin, e.g. behind a Netlify proxy)
 *  - cookies are sent only to `/auth/*` and the shopper `/account/*` routes (`needsCookie`): the refresh tokens are HttpOnly cookies;
 *    every other call is bearer-only and goes with `credentials: "omit"` (the API answers CORS credentials for those paths only)
 *  - the access token lives in memory only, never in storage
 *  - a 401 triggers ONE shared `POST /auth/refresh` (single flight) and the request is retried once
 *  - success envelopes are unwrapped, RFC 7807 problems become `ApiError`
 *  - every request carries an `X-Request-Id`; money-relevant POSTs can carry an `Idempotency-Key`
 */

import { currentShopHost } from "@/lib/domain/shopHost";

export interface FieldIssue {
  field: string;
  message: string;
}

export interface ProblemBody {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  instance?: string;
  code?: string;
  errors?: FieldIssue[];
  requestId?: string;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly detail: string;
  readonly errors: FieldIssue[];
  readonly requestId: string | undefined;
  /** Seconds from the `Retry-After` header (423 / 429). */
  readonly retryAfter: number | undefined;
  /** Extra members of the problem body, e.g. `{ productId, available }` on OUT_OF_STOCK. */
  readonly extra: Record<string, unknown>;

  constructor(init: {
    status: number;
    code: string;
    detail: string;
    errors?: FieldIssue[] | undefined;
    requestId?: string | undefined;
    retryAfter?: number | undefined;
    extra?: Record<string, unknown> | undefined;
  }) {
    super(init.detail);
    this.name = "ApiError";
    this.status = init.status;
    this.code = init.code;
    this.detail = init.detail;
    this.errors = init.errors ?? [];
    this.requestId = init.requestId;
    this.retryAfter = init.retryAfter;
    this.extra = init.extra ?? {};
  }
}

/** The configured base URL without a trailing slash, or `null` when the app runs in local mode. */
export function apiBaseUrl(): string | null {
  const value = import.meta.env["VITE_API_BASE_URL"] as string | undefined;
  if (value === undefined) return null;
  // a client's own domain serves the API too: same origin, so no CORS list to maintain and first-party cookies
  return currentShopHost() ? "" : value.replace(/\/$/, "");
}

export const apiEnabled = () => apiBaseUrl() !== null;

// ---------------------------------------------------------------- access token (memory only)

let accessToken: string | null = null;
export const getAccessToken = () => accessToken;
export const setAccessToken = (token: string | null) => {
  accessToken = token;
};

const expiredListeners = new Set<() => void>();
/** Called when the session can no longer be refreshed (the UI should go back to sign in). */
export function onSessionExpired(listener: () => void): () => void {
  expiredListeners.add(listener);
  return () => expiredListeners.delete(listener);
}
const notifyExpired = () => expiredListeners.forEach((l) => l());

// ---------------------------------------------------------------- helpers

export const newRequestId = () => crypto.randomUUID();
/** Fresh key for a POST that must not be applied twice (store creation, checkout). Reuse it for retries. */
export const newIdempotencyKey = () => crypto.randomUUID();
/** The API sends ISO-8601 instants; most components still hold epoch milliseconds. */
export const toEpochMs = (iso: string | null | undefined): number | null => {
  if (!iso) return null;
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? null : ms;
};

function url(path: string): string {
  const base = apiBaseUrl();
  if (base === null) throw new Error("The API is not configured (VITE_API_BASE_URL is not set).");
  return `${base}/api/v1${path.startsWith("/") ? path : `/${path}`}`;
}

async function readJson(res: Response): Promise<unknown> {
  const text = await res.text().catch(() => "");
  if (!text) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

function toApiError(res: Response, body: unknown): ApiError {
  const problem = (body && typeof body === "object" ? body : {}) as ProblemBody & {
    message?: string;
  };
  const retry = Number(res.headers.get("Retry-After"));
  return new ApiError({
    status: res.status,
    code: problem.code ?? (res.status === 401 ? "UNAUTHENTICATED" : "HTTP_ERROR"),
    detail: problem.detail ?? problem.message ?? `Request failed (${res.status})`,
    errors: Array.isArray(problem.errors) ? problem.errors : [],
    requestId: problem.requestId ?? res.headers.get("X-Request-Id") ?? undefined,
    retryAfter: Number.isFinite(retry) && retry > 0 ? retry : undefined,
    extra: problem as Record<string, unknown>,
  });
}

// ---------------------------------------------------------------- refresh (single flight)

export interface AuthPayload {
  accessToken: string;
  user: ApiUser;
}
export interface ApiUser {
  id: string;
  email: string;
  fullName?: string | null;
  role: string;
  emailVerified?: boolean;
  twoFactorEnabled?: boolean;
  createdAt?: string | null;
  stores?: { storeId: string; name: string; role: string }[];
}

let refreshInFlight: Promise<AuthPayload | null> | null = null;

/**
 * Exchanges the refresh cookie for a new access token. Concurrent callers share one request, so a burst of 401s
 * (or React strict mode mounting twice) rotates the token once. Resolves `null` instead of throwing.
 */
export function refreshSession(): Promise<AuthPayload | null> {
  if (refreshInFlight) return refreshInFlight;
  refreshInFlight = (async () => {
    try {
      const res = await fetch(url("/auth/refresh"), {
        method: "POST",
        credentials: "include",
        headers: { "X-Request-Id": newRequestId() },
      });
      if (!res.ok) {
        accessToken = null;
        return null;
      }
      const body = (await readJson(res)) as { data?: AuthPayload } | null;
      if (!body?.data?.accessToken) {
        accessToken = null;
        return null;
      }
      accessToken = body.data.accessToken;
      return body.data;
    } catch {
      return null;
    } finally {
      refreshInFlight = null;
    }
  })();
  return refreshInFlight;
}

// ---------------------------------------------------------------- request

export interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  /** Send the bearer token when there is one (default true). */
  auth?: boolean;
  /** Retry once after a silent refresh when the API answers 401 (default true). Off for login-style calls. */
  refresh?: boolean;
  /** `true` generates a key; a string reuses one (for retrying the same operation). */
  idempotencyKey?: boolean | string;
  headers?: Record<string, string>;
  signal?: AbortSignal;
  /** Multipart upload; the browser sets the boundary. Use instead of `body`. */
  form?: FormData;
}

/** `/auth/*` (platform refresh cookie) and `/public/stores/{key}/account/*` (shopper `sf_refresh` cookie). */
export const needsCookie = (path: string): boolean =>
  path.startsWith("/auth/") || /^\/public\/stores\/[^/]+\/account\//.test(path);

async function send(path: string, opts: RequestOptions): Promise<Response> {
  const headers: Record<string, string> = {
    Accept: "application/json",
    "X-Request-Id": newRequestId(),
    ...opts.headers,
  };
  if (opts.body !== undefined && !opts.form) headers["Content-Type"] = "application/json";
  if (opts.auth !== false && accessToken) headers["Authorization"] = `Bearer ${accessToken}`;
  if (opts.idempotencyKey) {
    headers["Idempotency-Key"] =
      typeof opts.idempotencyKey === "string" ? opts.idempotencyKey : newIdempotencyKey();
  }
  try {
    return await fetch(url(path), {
      method: opts.method ?? (opts.body === undefined && !opts.form ? "GET" : "POST"),
      // only the two refresh-cookie families get credentials; every other call is bearer-only (the API's CORS
      // answers `Allow-Credentials` for exactly these paths)
      credentials: needsCookie(path) ? "include" : "omit",
      headers,
      ...(opts.form
        ? { body: opts.form }
        : opts.body === undefined
          ? {}
          : { body: JSON.stringify(opts.body) }),
      ...(opts.signal ? { signal: opts.signal } : {}),
    });
  } catch (cause) {
    if (cause instanceof DOMException && cause.name === "AbortError") throw cause;
    throw new ApiError({
      status: 0,
      code: "NETWORK_ERROR",
      detail: "Can't reach the server. Check your connection and try again.",
    });
  }
}

/** Sends the request, retrying once after a silent refresh on 401. Returns the raw response. */
async function exchange(path: string, opts: RequestOptions): Promise<Response> {
  // a generated key must survive the retry, otherwise the retry would be a second operation
  const stable: RequestOptions =
    opts.idempotencyKey === true ? { ...opts, idempotencyKey: newIdempotencyKey() } : opts;
  let res = await send(path, stable);

  if (res.status === 401 && opts.refresh !== false) {
    const renewed = await refreshSession();
    if (renewed) {
      res = await send(path, stable);
    } else {
      accessToken = null;
      notifyExpired();
    }
  }

  return res;
}

/** The raw response (streams, downloads), after the same silent refresh as `request`. Does not throw on 4xx/5xx. */
export async function requestRaw(path: string, opts: RequestOptions = {}): Promise<Response> {
  return exchange(path, opts);
}

/** Turns a failed raw response into the usual `ApiError`. */
export async function problemOf(res: Response): Promise<ApiError> {
  return toApiError(res, await readJson(res));
}

/** Downloads a file (CSV export...) with the bearer token. Throws `ApiError` on a problem response. */
export async function requestBlob(path: string, opts: RequestOptions = {}): Promise<Blob> {
  const res = await exchange(path, opts);
  if (!res.ok) throw toApiError(res, await readJson(res));
  return res.blob();
}

/** Calls `/api/v1{path}` and returns the unwrapped `data` (or `undefined` for 204). */
export async function request<T = void>(path: string, opts: RequestOptions = {}): Promise<T> {
  const res = await exchange(path, opts);
  if (res.status === 204 || res.status === 205) return undefined as T;
  const body = await readJson(res);
  if (!res.ok) throw toApiError(res, body);
  const envelope = body as { data?: T } | null;
  return (envelope && "data" in envelope ? envelope.data : body) as T;
}

/** Like `request`, but also hands back the response headers (ETag on draft saves). */
export async function requestWithHeaders<T = void>(
  path: string,
  opts: RequestOptions = {},
): Promise<{ data: T; headers: Headers; status: number }> {
  const res = await exchange(path, opts);
  if (res.status === 204 || res.status === 205)
    return { data: undefined as T, headers: res.headers, status: res.status };
  const body = await readJson(res);
  if (!res.ok) throw toApiError(res, body);
  const envelope = body as { data?: T } | null;
  return {
    data: (envelope && "data" in envelope ? envelope.data : body) as T,
    headers: res.headers,
    status: res.status,
  };
}

// ---------------------------------------------------------------- messages for the UI

function wait(seconds: number): string {
  if (seconds < 90) return `${seconds} second${seconds === 1 ? "" : "s"}`;
  const minutes = Math.ceil(seconds / 60);
  return `${minutes} minute${minutes === 1 ? "" : "s"}`;
}

/** A sentence a person can act on. Switches on `code`, never on the server's wording. */
export function describeError(err: unknown): string {
  if (!(err instanceof ApiError))
    return err instanceof Error ? err.message : "Something went wrong.";
  const retry = err.retryAfter ? ` Try again in ${wait(err.retryAfter)}.` : "";
  switch (err.code) {
    case "BAD_CREDENTIALS":
      return "Wrong email or password.";
    case "ACCOUNT_LOCKED":
      return `This account is locked after too many failed attempts.${retry}`;
    case "ACCOUNT_DISABLED":
      return "This account has been disabled.";
    case "RATE_LIMITED":
      return `Too many attempts.${retry || " Please wait a moment."}`;
    case "EMAIL_TAKEN":
      return "An account with this email already exists.";
    case "TOKEN_EXPIRED":
      return "This link has expired. Request a new one.";
    case "TOKEN_INVALID":
      return "This link is invalid or was already used.";
    case "DOMAIN_TAKEN":
      return "This domain is already connected to another store.";
    case "DOMAIN_INVALID":
    case "DOMAIN_BLOCKED":
    case "SLUG_TAKEN":
    case "CONTRAST_FAILED":
    case "CURRENCY_LOCKED":
      return err.errors[0]?.message ?? err.detail;
    case "STALE_VERSION":
      return "This store changed in the meantime. Reload and try again.";
    case "IDEMPOTENCY_KEY_REUSED":
      return "That request was already sent with different content. Try again.";
    case "STORE_SUSPENDED":
      return "This store is suspended.";
    case "NETWORK_ERROR":
      return err.detail;
    case "VALIDATION_FAILED":
      return err.errors[0]?.message ?? err.detail;
    default:
      return err.status >= 500 ? "The server had a problem. Please try again." : err.detail;
  }
}

/** `errors[]` of a 400 as `{ field: message }`, for inline form errors. */
export function fieldErrors(err: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (err instanceof ApiError) for (const issue of err.errors) out[issue.field] ??= issue.message;
  return out;
}
