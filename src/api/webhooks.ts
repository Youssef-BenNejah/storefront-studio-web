import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { request } from "./client";
import type { PageOf } from "./stores";

/** R-30..R-32: outbound webhooks of a store. The secret is returned once, at creation. */
export interface WebhookEndpoint {
  id: string;
  url: string;
  events: string[];
  active: boolean;
  secretHint: string;
  createdAt: string;
  lastDeliveryAt: string | null;
  lastStatus: number | null;
}
export interface WebhookDelivery {
  id: string;
  event: string;
  state: "pending" | "succeeded" | "failed";
  attempts: number;
  lastStatus: number | null;
  lastError: string | null;
  createdAt: string;
}
const s = (id: string) => `/stores/${encodeURIComponent(id)}/integrations`;
const key = (id: string) => ["webhooks", id] as const;

export const useWebhooks = (id: string) =>
  useQuery({
    queryKey: key(id),
    queryFn: () => request<{ webhooks: WebhookEndpoint[]; events: string[] }>(s(id)),
  });
export const useDeliveries = (id: string, endpoint: string | null) =>
  useQuery({
    queryKey: [...key(id), endpoint, "deliveries"],
    queryFn: () =>
      request<PageOf<WebhookDelivery>>(`${s(id)}/webhooks/${endpoint}/deliveries?pageSize=20`),
    enabled: Boolean(endpoint),
  });
export function useWebhookActions(id: string) {
  const qc = useQueryClient();
  const done = () => qc.invalidateQueries({ queryKey: key(id) });
  return {
    create: useMutation({
      mutationFn: (body: { url: string; events: string[] }) =>
        request<{ endpoint: WebhookEndpoint; secret: string }>(`${s(id)}/webhooks`, { body }),
      onSuccess: done,
    }),
    remove: useMutation({
      mutationFn: (eid: string) => request(`${s(id)}/webhooks/${eid}`, { method: "DELETE" }),
      onSuccess: done,
    }),
  };
}
