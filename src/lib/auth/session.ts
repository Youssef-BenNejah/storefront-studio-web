import { useCallback, useSyncExternalStore } from "react";
import { hashPassword, verifyPassword } from "@/lib/auth/password";

/**
 * Platform sign-in for Storefront Studio.
 *
 * Two modes:
 *  - API mode: when VITE_API_BASE_URL is defined, credentials go to the backend (`/api/v1/auth/*`,
 *    see docs/BACKEND-API.md). The access token is kept in memory only; the refresh token is the
 *    backend's HttpOnly cookie.
 *  - Local mode (default): accounts live in this browser (salted hash, Web Crypto). A public demo
 *    account is always available.
 */
export const DEMO_ACCOUNT = { email: "admin@demo.store", password: "Demo-Admin-2026" };
export const PASSWORD_RULE = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[\W_]).{8,}$/;
export const PASSWORD_HINT =
  "At least 8 characters with an uppercase letter, a lowercase letter, a digit and a symbol.";

interface Account {
  email: string;
  name: string;
  hash: string;
}
export interface SessionUser {
  email: string;
  name: string;
}
interface AuthState {
  accounts: Account[];
  user: SessionUser | null;
}

const KEY = "storefront-studio-auth";
const apiBase = (): string | null => {
  const value = import.meta.env["VITE_API_BASE_URL"] as string | undefined;
  return value === undefined ? null : value.replace(/\/$/, "");
};
export const usingApi = () => apiBase() !== null;

let accessToken: string | null = null;
export const getAccessToken = () => accessToken;

const empty: AuthState = { accounts: [], user: null };
let state: AuthState = empty;
let ready = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

function load() {
  if (ready || typeof window === "undefined") return;
  ready = true;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AuthState>;
      state = {
        accounts: Array.isArray(parsed.accounts) ? parsed.accounts : [],
        user: parsed.user ?? null,
      };
    }
  } catch {
    state = empty;
  }
}
function save(next: AuthState) {
  state = next;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* storage unavailable */
  }
  emit();
}

const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => listeners.delete(cb);
};
const getSnapshot = () => {
  load();
  return state;
};
const getServerSnapshot = () => empty;

const clean = (email: string) => email.trim().toLowerCase();

async function api<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${apiBase()}/api/v1/auth/${path}`, {
    method: body === undefined ? "GET" : "POST",
    credentials: "include",
    headers: {
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const json = (await res.json().catch(() => null)) as {
    data?: T;
    detail?: string;
    message?: string;
  } | null;
  if (!res.ok) throw new Error(json?.detail ?? json?.message ?? `Request failed (${res.status})`);
  return json?.data as T;
}

export async function signIn(emailInput: string, password: string): Promise<SessionUser> {
  const email = clean(emailInput);
  if (usingApi()) {
    const data = await api<{ accessToken: string; user: { email: string } }>("login", {
      email,
      password,
    });
    accessToken = data.accessToken;
    const user = { email: data.user.email, name: data.user.email.split("@")[0] ?? "" };
    save({ ...state, user });
    return user;
  }
  if (email === DEMO_ACCOUNT.email && password === DEMO_ACCOUNT.password) {
    const user = { email, name: "Demo admin" };
    save({ ...state, user });
    return user;
  }
  const account = state.accounts.find((a) => a.email === email);
  if (!account || !(await verifyPassword(password, account.hash)))
    throw new Error("Wrong email or password.");
  const user = { email: account.email, name: account.name };
  save({ ...state, user });
  return user;
}

export async function signUp(
  emailInput: string,
  password: string,
  name: string,
): Promise<SessionUser> {
  const email = clean(emailInput);
  if (!PASSWORD_RULE.test(password)) throw new Error(PASSWORD_HINT);
  if (usingApi()) {
    await api("register", { email, password });
    return signIn(email, password);
  }
  if (email === DEMO_ACCOUNT.email || state.accounts.some((a) => a.email === email))
    throw new Error("An account with this email already exists.");
  const account = { email, name: name.trim() || email.split("@")[0] || "", hash: "" };
  account.hash = await hashPassword(password);
  const user = { email, name: account.name };
  save({ accounts: [...state.accounts, account], user });
  return user;
}

export async function signOut() {
  if (usingApi()) {
    try {
      await api("logout", {});
    } catch {
      /* already signed out */
    }
  }
  accessToken = null;
  save({ ...state, user: null });
}

/** `ready` is false until the stored session has been read (client only). */
export function useAuth() {
  const snap = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const isReady = useSyncExternalStore(
    subscribe,
    () => ready,
    () => false,
  );
  const out = useCallback(() => signOut(), []);
  return { ready: isReady, user: snap.user, signIn, signUp, signOut: out };
}
