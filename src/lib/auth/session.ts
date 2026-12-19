import { useCallback, useEffect, useSyncExternalStore } from "react";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { authApi, isChallenge } from "@/api/auth";
import { useStudioStore } from "@/store/useStudioStore";
import {
  apiEnabled,
  getAccessToken as clientAccessToken,
  onSessionExpired,
  setAccessToken,
  type ApiUser,
} from "@/api/client";

/**
 * Platform sign-in for Storefront Studio.
 *
 * Two modes:
 *  - API mode: when VITE_API_BASE_URL is defined, credentials go to the backend (`/api/v1/auth/*`,
 *    see docs/BACKEND-API.md). The access token is kept in memory only; the refresh token is the
 *    backend's HttpOnly cookie. On start the app calls `/auth/refresh` then `/auth/me`, so a reload
 *    keeps the user signed in and nothing about the session is written to localStorage.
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
  /** API mode only. */
  id?: string;
  emailVerified?: boolean;
  twoFactorEnabled?: boolean;
}
interface AuthState {
  accounts: Account[];
  user: SessionUser | null;
}

const KEY = "storefront-studio-auth";
export const usingApi = apiEnabled;
export const getAccessToken = clientAccessToken;

const empty: AuthState = { accounts: [], user: null };
let state: AuthState = empty;
let ready = false;
let loaded = false;
let bootstrapping: Promise<void> | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  if (usingApi()) return; // API mode: the session comes from the refresh cookie, see `startSession`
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
  if (!usingApi()) {
    try {
      window.localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      /* storage unavailable */
    }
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

/** API mode: the local store cache belongs to one account, so it never survives a sign-in, sign-out or expiry. */
const accountListeners = new Set<() => void>();
/** Called whenever the signed-in account changes (sign-in, sign-out, expiry): drop anything cached per user. */
export function onAccountChange(listener: () => void): () => void {
  accountListeners.add(listener);
  return () => accountListeners.delete(listener);
}
const forgetLocalStores = () => {
  if (!usingApi()) return;
  useStudioStore.getState().resetDemo();
  accountListeners.forEach((l) => l());
};

const clean = (email: string) => email.trim().toLowerCase();

const toSessionUser = (user: ApiUser): SessionUser => ({
  id: user.id,
  email: user.email,
  name: user.fullName?.trim() || user.email.split("@")[0] || "",
  emailVerified: user.emailVerified ?? false,
  twoFactorEnabled: user.twoFactorEnabled ?? false,
});

let expiryHooked = false;
/**
 * API mode: restore the session once per page load (`/auth/refresh`, then `/auth/me`). `ready` turns true when
 * that is settled, whatever the outcome. Safe to call many times (React strict mode, several consumers).
 */
export function startSession(): Promise<void> {
  load();
  if (!usingApi()) return Promise.resolve();
  if (!expiryHooked) {
    expiryHooked = true;
    onSessionExpired(() => {
      forgetLocalStores();
      save({ ...state, user: null });
    });
  }
  bootstrapping ??= (async () => {
    try {
      if (await authApi.refresh()) {
        const me = await authApi.me();
        state = { ...state, user: toSessionUser(me) };
      }
    } catch {
      setAccessToken(null);
    } finally {
      ready = true;
      emit();
    }
  })();
  return bootstrapping;
}

/** Thrown by `signIn` when the account has two-factor authentication: finish with `signInWithTwoFactor`. */
export class TwoFactorRequiredError extends Error {
  readonly challengeToken: string;
  constructor(challengeToken: string) {
    super("Two-factor authentication required");
    this.name = "TwoFactorRequiredError";
    this.challengeToken = challengeToken;
  }
}

/** A-17: completes a sign-in that answered `twoFactorRequired`. */
export async function signInWithTwoFactor(
  challengeToken: string,
  proof: { code?: string; recoveryCode?: string },
): Promise<SessionUser> {
  const data = await authApi.loginTwoFactor(challengeToken, proof);
  forgetLocalStores();
  const user = toSessionUser(data.user);
  save({ ...state, user });
  return user;
}

/** Re-reads `/auth/me` (after the two-factor setting changed). */
export async function refreshUser(): Promise<void> {
  if (!usingApi() || !state.user) return;
  const me = await authApi.me();
  save({ ...state, user: toSessionUser(me) });
}

export async function signIn(emailInput: string, password: string): Promise<SessionUser> {
  const email = clean(emailInput);
  if (usingApi()) {
    const data = await authApi.login(email, password);
    if (isChallenge(data)) throw new TwoFactorRequiredError(data.challengeToken);
    forgetLocalStores();
    const user = toSessionUser(data.user);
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
    await authApi.register({ email, password, fullName: name.trim() || undefined });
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
      await authApi.logout();
    } catch {
      /* already signed out */
    }
  }
  setAccessToken(null);
  forgetLocalStores();
  save({ ...state, user: null });
}

/** Test helper: forget everything this module holds in memory. */
export function resetSessionForTests() {
  state = empty;
  ready = false;
  loaded = false;
  bootstrapping = null;
  setAccessToken(null);
}

/** `ready` is false until the stored session has been read (client only). */
export function useAuth() {
  const snap = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const isReady = useSyncExternalStore(
    subscribe,
    () => ready,
    () => false,
  );
  useEffect(() => {
    void startSession();
  }, []);
  const out = useCallback(() => signOut(), []);
  return { ready: isReady, user: snap.user, signIn, signUp, signOut: out };
}
