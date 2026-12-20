import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { request } from "./client";
import type { PageOf } from "./stores";

/** The three inboxes of a store (reviews moderation, newsletter, contact). OWNER/MANAGER only. */
export interface AdminReview {
  id: string;
  productId: string;
  productTitle: string | null;
  productSlug: string | null;
  name: string;
  rating: number;
  title: string | null;
  body: string;
  status: "pending" | "approved" | "rejected";
  verifiedPurchase: boolean;
  hasAccount: boolean;
  createdAt: string;
}
export interface Subscriber {
  id: string;
  email: string;
  status: "pending" | "confirmed" | "unsubscribed" | "bounced";
  source: string | null;
  confirmedAt: string | null;
  createdAt: string;
}
export interface ContactMessage {
  id: string;
  name: string;
  email: string;
  message: string;
  status: string;
  createdAt: string;
}
export interface InboxSummary {
  pendingReviews: number;
  newMessages: number;
  subscribers: number;
}

const s = (id: string) => `/stores/${encodeURIComponent(id)}`;
export const inboxKeys = {
  all: (id: string) => ["inbox", id] as const,
  summary: (id: string) => ["inbox", id, "summary"] as const,
  reviews: (id: string, status: string) => ["inbox", id, "reviews", status] as const,
  subs: (id: string, status: string) => ["inbox", id, "subs", status] as const,
  msgs: (id: string, status: string) => ["inbox", id, "msgs", status] as const,
};

const q = (status: string) =>
  status ? `?status=${encodeURIComponent(status)}&pageSize=50` : "?pageSize=50";

export const useInboxSummary = (id: string) =>
  useQuery({
    queryKey: inboxKeys.summary(id),
    queryFn: () => request<InboxSummary>(`${s(id)}/inbox/summary`),
    refetchInterval: 60_000,
  });
export const useAdminReviews = (id: string, status: string) =>
  useQuery({
    queryKey: inboxKeys.reviews(id, status),
    queryFn: () => request<PageOf<AdminReview>>(`${s(id)}/reviews${q(status)}`),
  });
export const useSubscribers = (id: string, status: string) =>
  useQuery({
    queryKey: inboxKeys.subs(id, status),
    queryFn: () => request<PageOf<Subscriber>>(`${s(id)}/newsletter/subscribers${q(status)}`),
  });
export const useMessages = (id: string, status: string) =>
  useQuery({
    queryKey: inboxKeys.msgs(id, status),
    queryFn: () => request<PageOf<ContactMessage>>(`${s(id)}/contact-messages${q(status)}`),
  });

export function useInboxActions(id: string) {
  const qc = useQueryClient();
  const done = () => qc.invalidateQueries({ queryKey: inboxKeys.all(id) });
  return {
    moderate: useMutation({
      mutationFn: (v: { id: string; status: "approved" | "rejected" | "pending" }) =>
        request(`${s(id)}/reviews/${v.id}`, { method: "PATCH", body: { status: v.status } }),
      onSuccess: done,
    }),
    deleteReview: useMutation({
      mutationFn: (rid: string) => request(`${s(id)}/reviews/${rid}`, { method: "DELETE" }),
      onSuccess: done,
    }),
    deleteSubscriber: useMutation({
      mutationFn: (sid: string) =>
        request(`${s(id)}/newsletter/subscribers/${sid}`, { method: "DELETE" }),
      onSuccess: done,
    }),
    setMessage: useMutation({
      mutationFn: (v: { id: string; status: string }) =>
        request(`${s(id)}/contact-messages/${v.id}`, {
          method: "PATCH",
          body: { status: v.status },
        }),
      onSuccess: done,
    }),
    deleteMessage: useMutation({
      mutationFn: (mid: string) =>
        request(`${s(id)}/contact-messages/${mid}`, { method: "DELETE" }),
      onSuccess: done,
    }),
  };
}
