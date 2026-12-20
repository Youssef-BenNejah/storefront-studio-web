import { useEffect, useState } from "react";
import { currentImpersonation, stopImpersonation } from "@/api/platform";

/** Shown on every page while a platform admin is acting as a store owner (V-06, 15 minutes, audited). */
export function ImpersonationBanner() {
  // read after mount: the server render never knows about this browser's sessionStorage
  const [imp, setImp] = useState<ReturnType<typeof currentImpersonation>>(null);
  useEffect(() => {
    setImp(currentImpersonation());
    const t = window.setInterval(() => setImp(currentImpersonation()), 5000);
    return () => window.clearInterval(t);
  }, []);
  if (!imp) return null;
  return (
    <div
      role="status"
      style={{
        position: "fixed",
        insetInline: 0,
        bottom: 0,
        zIndex: 9999,
        background: "#7a2e0e",
        color: "#fff",
        padding: "8px 14px",
        display: "flex",
        gap: 12,
        alignItems: "center",
        justifyContent: "center",
        flexWrap: "wrap",
      }}
    >
      <span>
        Acting as this store&apos;s owner until {new Date(imp.expiresAt).toLocaleTimeString()}.
        Everything you do is recorded.
      </span>
      <button
        type="button"
        onClick={stopImpersonation}
        style={{
          background: "#fff",
          color: "#7a2e0e",
          border: 0,
          borderRadius: 6,
          padding: "4px 12px",
          fontWeight: 600,
        }}
      >
        Exit
      </button>
    </div>
  );
}
