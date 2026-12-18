import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type {
  CartLine,
  Customer,
  DesignConfig,
  Discount,
  Order,
  Product,
  Store,
} from "@/types/store";
import type { WizardData } from "@/lib/data/defaults";

interface StudioState {
  stores: Store[];
  draft: WizardData | null;
  carts: Record<string, CartLine[]>;
  wishlists: Record<string, string[]>;
  adminSessions: Record<string, boolean>;
  createStore: (store: Store) => void;
  updateStore: (id: string, updater: (store: Store) => Store) => void;
  deleteStore: (id: string) => void;
  duplicateStore: (id: string, copy: Store) => void;
  saveDraft: (draft: WizardData | null) => void;
  setCart: (storeId: string, lines: CartLine[]) => void;
  toggleWishlist: (storeId: string, productId: string) => void;
  addOrder: (storeId: string, order: Order, customer: Customer) => void;
  updateOrder: (storeId: string, orderId: string, changes: Partial<Order>) => void;
  saveProduct: (storeId: string, product: Product) => void;
  deleteProduct: (storeId: string, productId: string) => void;
  saveDesign: (storeId: string, design: DesignConfig) => void;
  saveDiscount: (storeId: string, discount: Discount) => void;
  setAdminSession: (storeId: string, value: boolean) => void;
  clearInitialPassword: (storeId: string) => void;
  resetDemo: () => void;
}

export const migrateStudioState = (state: unknown): Partial<StudioState> => {
  if (!state || typeof state !== "object")
    return { stores: [], carts: {}, wishlists: {}, adminSessions: {} };
  const value = state as Partial<StudioState>;
  return {
    ...value,
    stores: Array.isArray(value.stores) ? value.stores : [],
    carts: value.carts ?? {},
    wishlists: value.wishlists ?? {},
    adminSessions: value.adminSessions ?? {},
  };
};

const mapStore = (stores: Store[], id: string, change: (store: Store) => Store) =>
  stores.map((store) => (store.id === id ? change(store) : store));

export const useStudioStore = create<StudioState>()(
  persist(
    (set) => ({
      stores: [],
      draft: null,
      carts: {},
      wishlists: {},
      adminSessions: {},
      createStore: (store) =>
        set((state) => ({
          stores: [...state.stores.filter((item) => item.id !== store.id), store],
        })),
      updateStore: (id, updater) =>
        set((state) => ({ stores: mapStore(state.stores, id, updater) })),
      deleteStore: (id) =>
        set((state) => ({ stores: state.stores.filter((store) => store.id !== id) })),
      duplicateStore: (_id, copy) => set((state) => ({ stores: [...state.stores, copy] })),
      saveDraft: (draft) => set({ draft }),
      setCart: (storeId, lines) =>
        set((state) => ({ carts: { ...state.carts, [storeId]: lines } })),
      toggleWishlist: (storeId, productId) =>
        set((state) => {
          const current = state.wishlists[storeId] ?? [];
          const next = current.includes(productId)
            ? current.filter((id) => id !== productId)
            : [...current, productId];
          return { wishlists: { ...state.wishlists, [storeId]: next } };
        }),
      addOrder: (storeId, order, customer) =>
        set((state) => ({
          stores: mapStore(state.stores, storeId, (store) => ({
            ...store,
            orders: [order, ...store.orders],
            customers: store.customers.some((item) => item.email === customer.email)
              ? store.customers
              : [customer, ...store.customers],
            catalog: {
              ...store.catalog,
              products: store.catalog.products.map((product) => {
                const line = order.lines.find((item) => item.productId === product.id);
                return line
                  ? { ...product, stock: Math.max(0, product.stock - line.quantity) }
                  : product;
              }),
            },
          })),
        })),
      updateOrder: (storeId, orderId, changes) =>
        set((state) => ({
          stores: mapStore(state.stores, storeId, (store) => ({
            ...store,
            orders: store.orders.map((order) =>
              order.id === orderId ? { ...order, ...changes } : order,
            ),
          })),
        })),
      saveProduct: (storeId, product) =>
        set((state) => ({
          stores: mapStore(state.stores, storeId, (store) => {
            const exists = store.catalog.products.some((item) => item.id === product.id);
            const products = exists
              ? store.catalog.products.map((item) => (item.id === product.id ? product : item))
              : [product, ...store.catalog.products];
            return { ...store, catalog: { ...store.catalog, products } };
          }),
        })),
      deleteProduct: (storeId, productId) =>
        set((state) => ({
          stores: mapStore(state.stores, storeId, (store) => ({
            ...store,
            catalog: {
              ...store.catalog,
              products: store.catalog.products.filter((product) => product.id !== productId),
            },
          })),
        })),
      saveDesign: (storeId, design) =>
        set((state) => ({
          stores: mapStore(state.stores, storeId, (store) => ({ ...store, design })),
        })),
      saveDiscount: (storeId, discount) =>
        set((state) => ({
          stores: mapStore(state.stores, storeId, (store) => {
            const exists = store.settings.discounts.some((item) => item.id === discount.id);
            const discounts = exists
              ? store.settings.discounts.map((item) => (item.id === discount.id ? discount : item))
              : [...store.settings.discounts, discount];
            return { ...store, settings: { ...store.settings, discounts } };
          }),
        })),
      setAdminSession: (storeId, value) =>
        set((state) => ({ adminSessions: { ...state.adminSessions, [storeId]: value } })),
      clearInitialPassword: (storeId) =>
        set((state) => ({
          stores: mapStore(state.stores, storeId, (store) => ({
            ...store,
            admin: { ...store.admin, initialPasswordPlain: "" },
          })),
        })),
      resetDemo: () =>
        set({ stores: [], draft: null, carts: {}, wishlists: {}, adminSessions: {} }),
    }),
    {
      name: "storefront-studio-state",
      version: 1,
      storage: createJSONStorage(() => localStorage),
      skipHydration: true,
      migrate: (persisted) => migrateStudioState(persisted) as StudioState,
    },
  ),
);

export function useStore(storeId: string) {
  return useStudioStore((state) => state.stores.find((store) => store.id === storeId));
}
