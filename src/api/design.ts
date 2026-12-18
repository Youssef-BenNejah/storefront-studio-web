import { useQuery } from "@tanstack/react-query";
import { apiEnabled, request } from "./client";
import type { DesignConfig } from "@/types/store";

/** `/api/v1/design/*` (BACKEND-API.md E-01..E-03). "Surprise me" and the live meter stay local; E-02 is authoritative. */
export interface UniquenessResult {
  score: number;
  breakdown: { factor: string; weight: number; delta: number }[];
  mostSimilar: { storeId: string; name: string; similarity: number } | null;
  warnings: string[];
}

export const designApi = {
  /** E-02. `compareWithStoreIds` lists the caller's own stores to compare against. */
  uniqueness: (design: DesignConfig, compareWithStoreIds: string[] = []) =>
    request<UniquenessResult>("/design/uniqueness", {
      body: { design, compareWithStoreIds },
    }),
};

export function useServerUniqueness(
  design: DesignConfig,
  compareWithStoreIds: string[],
  enabled: boolean,
) {
  return useQuery({
    queryKey: ["design", "uniqueness", JSON.stringify(design), compareWithStoreIds.join(",")],
    queryFn: () => designApi.uniqueness(design, compareWithStoreIds),
    enabled: enabled && apiEnabled(),
    staleTime: 60_000,
    retry: false,
  });
}
