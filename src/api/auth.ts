import { request, setAccessToken, refreshSession, type ApiUser, type AuthPayload } from "./client";

/** `/api/v1/auth/*` (BACKEND-API.md section A). Login-style calls never trigger the silent-refresh retry. */
const noRefresh = { refresh: false, auth: false } as const;

export interface ApiSession {
  id: string;
  ip: string | null;
  userAgent: string | null;
  deviceLabel: string;
  createdAt: string | null;
  lastUsedAt: string | null;
  current: boolean;
}

/** A-02 answers this instead of tokens when the account has two-factor authentication on. */
export interface TwoFactorChallenge {
  twoFactorRequired: true;
  challengeToken: string;
}
export const isChallenge = (r: AuthPayload | TwoFactorChallenge): r is TwoFactorChallenge =>
  "twoFactorRequired" in r && r.twoFactorRequired === true;

export interface TwoFactorSetup {
  secret: string;
  otpauthUri: string;
  /** PNG, base64 */
  qrPngBase64: string;
}

export const authApi = {
  async login(email: string, password: string): Promise<AuthPayload | TwoFactorChallenge> {
    const data = await request<AuthPayload | TwoFactorChallenge>("/auth/login", {
      ...noRefresh,
      body: { email, password },
    });
    if (!isChallenge(data)) setAccessToken(data.accessToken);
    return data;
  },

  /** A-17: second step of a sign-in. Send either the 6-digit `code` or one `recoveryCode`. */
  async loginTwoFactor(
    challengeToken: string,
    proof: { code?: string; recoveryCode?: string },
  ): Promise<AuthPayload> {
    const data = await request<AuthPayload>("/auth/login/2fa", {
      ...noRefresh,
      body: { challengeToken, ...proof },
    });
    setAccessToken(data.accessToken);
    return data;
  },

  /** A-14: a new secret and QR code. Nothing changes until `enableTwoFactor` succeeds. */
  twoFactorSetup: () => request<TwoFactorSetup>("/auth/2fa/setup", { body: {} }),

  /** A-15: confirms the first code. The recovery codes are returned once. */
  enableTwoFactor: (code: string) =>
    request<{ recoveryCodes: string[] }>("/auth/2fa/enable", { body: { code } }),

  /** A-16: needs the password plus a code or a recovery code. */
  disableTwoFactor: (password: string, proof: { code?: string; recoveryCode?: string }) =>
    request("/auth/2fa/disable", { body: { password, ...proof } }),

  /** A-18: replaces the recovery codes. */
  newRecoveryCodes: (proof: { code?: string; recoveryCode?: string }) =>
    request<{ recoveryCodes: string[] }>("/auth/2fa/recovery-codes", { body: proof }),

  register(input: {
    email: string;
    password: string;
    fullName?: string | undefined;
  }): Promise<ApiUser> {
    return request<ApiUser>("/auth/register", { ...noRefresh, body: input });
  },

  /** A-03: silent sign-in from the refresh cookie. `null` when there is no valid session. */
  refresh: refreshSession,

  me: () => request<ApiUser>("/auth/me"),

  async logout(): Promise<void> {
    try {
      await request("/auth/logout", { refresh: false, body: {} });
    } finally {
      setAccessToken(null);
    }
  },

  forgotPassword: (email: string) =>
    request("/auth/forgot-password", { ...noRefresh, body: { email } }),

  resetPassword: (token: string, newPassword: string) =>
    request("/auth/reset-password", { ...noRefresh, body: { token, newPassword } }),

  changePassword: (currentPassword: string, newPassword: string) =>
    request("/auth/change-password", { body: { currentPassword, newPassword } }),

  verifyEmail: (token: string) => request("/auth/verify-email", { ...noRefresh, body: { token } }),

  resendVerification: () => request("/auth/resend-verification", { body: {} }),

  sessions: () => request<ApiSession[]>("/auth/sessions"),

  revokeSession: (id: string) =>
    request(`/auth/sessions/${encodeURIComponent(id)}`, { method: "DELETE" }),

  /** Signs out every other device; this one stays signed in. */
  logoutOthers: () => request("/auth/logout-all", { body: {} }),
};
