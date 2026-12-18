import { useStudioStore } from "@/store/useStudioStore";
import type { Store } from "@/types/store";

export const storeRepo = {
  list: () => useStudioStore.getState().stores,
  get: (id: string) => useStudioStore.getState().stores.find((store) => store.id === id),
  create: (store: Store) => useStudioStore.getState().createStore(store),
  update: (id: string, updater: (store: Store) => Store) =>
    useStudioStore.getState().updateStore(id, updater),
  delete: (id: string) => useStudioStore.getState().deleteStore(id),
};

export const orderRepo = {
  list: (storeId: string) => storeRepo.get(storeId)?.orders ?? [],
};

export function resolveStoreFromHost(host: string) {
  const match = host.match(/(?:^|\/)site\/([^/]+)/);
  return match?.[1] ? storeRepo.get(match[1]) : undefined;
}
