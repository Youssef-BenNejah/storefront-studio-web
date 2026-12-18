import { useEffect, type ReactNode } from "react";
import { useAuth } from "@/lib/auth/session";
import { Link, useNavigate } from "@tanstack/react-router";
import { LogOut } from "lucide-react";

export function PlatformLogo({
  compact = false,
  light = false,
}: {
  compact?: boolean;
  light?: boolean;
}) {
  return (
    <Link
      to="/"
      className="studio-logo"
      style={light ? { color: "#f8f7f1" } : undefined}
      aria-label="Storefront Studio home"
    >
      <span className="studio-logo-mark" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
      {compact ? null : (
        <span>
          storefront<span>studio</span>
        </span>
      )}
    </Link>
  );
}

export function PlatformNav({ light = false }: { light?: boolean }) {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const style = light ? { color: "#f8f7f1" } : undefined;
  return (
    <div className="container-studio platform-nav" style={style}>
      <PlatformLogo light={light} />
      <nav className="platform-nav-links" aria-label="Main">
        <Link to="/stores">My stores</Link>
      </nav>
      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
        {user ? (
          <span className="pl-hide-sm muted" style={{ fontSize: 13 }}>
            {user.email}
          </span>
        ) : null}
        <Link
          to="/create"
          className={`button button-sm ${light ? "button-secondary" : "button-primary"}`}
        >
          Create a store
        </Link>
        {user ? (
          <button
            type="button"
            className="button button-ghost button-sm"
            onClick={() => {
              void signOut().then(() => navigate({ to: "/", replace: true }));
            }}
          >
            <LogOut size={14} />
            <span className="pl-hide-sm">Sign out</span>
          </button>
        ) : null}
      </div>
    </div>
  );
}

/** Renders children only for a signed-in user; otherwise sends the visitor to the auth page. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { ready, user } = useAuth();
  const navigate = useNavigate();
  useEffect(() => {
    if (ready && !user) void navigate({ to: "/", replace: true });
  }, [ready, user, navigate]);
  if (!ready || !user)
    return <div className="min-h-screen grid place-items-center muted">Loading…</div>;
  return <>{children}</>;
}
