import { useEffect, useState } from "react";
import { useStudioStore } from "@/store/useStudioStore";

/** True once the persisted studio state has been read from localStorage (client only). */
export function useHydrated() {
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    const off = useStudioStore.persist.onFinishHydration(() => setHydrated(true));
    if (useStudioStore.persist.hasHydrated()) setHydrated(true);
    return off;
  }, []);
  return hydrated;
}
