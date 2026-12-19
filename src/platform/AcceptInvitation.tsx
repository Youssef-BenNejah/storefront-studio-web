import { useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { teamApi } from "@/api/admin";
import { describeError } from "@/api/client";
import { useAuth } from "@/lib/auth/session";
import { PlatformLogo } from "./chrome";
import "./platform.css";

/** `/accept-invitation?token=…`: the link in the team invitation e-mail (B-05). */
export default function AcceptInvitation({ token }: { token: string | undefined }) {
  const { ready, user } = useAuth();
  const navigate = useNavigate();
  const client = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(token ? "" : "This invitation link is incomplete.");

  const answer = async (accept: boolean) => {
    if (!token) return;
    setBusy(true);
    setError("");
    try {
      if (accept) await teamApi.accept(token);
      else await teamApi.decline(token);
      await client.invalidateQueries({ queryKey: ["stores"] });
      toast.success(accept ? "You joined the store." : "Invitation declined.");
      await navigate({ to: "/stores", replace: true });
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="au">
      <section className="au-card" aria-labelledby="au-title" aria-live="polite">
        <PlatformLogo />
        <h1 id="au-title" className="au-title">
          Join a store
        </h1>
        {!ready ? (
          <p className="muted">Loading…</p>
        ) : !user ? (
          <>
            <p className="muted" style={{ margin: 0 }}>
              Sign in (or create an account) with the email address that was invited, then open this
              link again.
            </p>
            <Link to="/" className="button button-primary button-md">
              Sign in
            </Link>
          </>
        ) : (
          <>
            <p className="muted" style={{ margin: 0 }}>
              You are signed in as {user.email}. Accept to get access to the store.
            </p>
            {error ? (
              <p role="alert" className="au-err" style={{ margin: 0 }}>
                {error}
              </p>
            ) : null}
            <div style={{ display: "flex", gap: 10 }}>
              <button
                type="button"
                className="button button-primary button-md"
                disabled={busy || !token}
                onClick={() => void answer(true)}
              >
                Accept invitation
              </button>
              <button
                type="button"
                className="button button-outline button-md"
                disabled={busy || !token}
                onClick={() => void answer(false)}
              >
                Decline
              </button>
            </div>
          </>
        )}
      </section>
    </main>
  );
}
