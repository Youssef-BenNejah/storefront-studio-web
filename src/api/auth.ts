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

export const authApi = {
  async login(email: string, password: string): Promise<AuthPayload> {
    const data = await request<AuthPayload>("/auth/login", {
      ...noRefresh,
      body: { email, password },
    });
    setAccessToken(data.accessToken);
    return data;
  },

  register(input: { email: string; password: string; fullName?: string | undefined }): Promise<ApiUser> {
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
