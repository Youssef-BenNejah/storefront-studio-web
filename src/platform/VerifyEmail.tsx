import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { authApi } from "@/api/auth";
import { describeError } from "@/api/client";
import { PlatformLogo } from "./chrome";
import "./platform.css";

type Status = { state: "working" } | { state: "ok" } | { state: "failed"; message: string };

// A token is single use: React strict mode runs effects twice, and the second call would report a used link.
const attempts = new Map<string, Promise<void>>();
function verifyOnce(token: string) {
  let attempt = attempts.get(token);
  if (!attempt) {
    attempt = authApi.verifyEmail(token).then(() => undefined);
    attempts.set(token, attempt);
  }
  return attempt;
}

/** `/verify-email?token=…`: the target of the link in the verification e-mail (A-09). */
export default function VerifyEmail({ token }: { token: string | undefined }) {
  const [status, setStatus] = useState<Status>(
    token
      ? { state: "working" }
      : { state: "failed", message: "This verification link is incomplete." },
  );

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    verifyOnce(token).then(
      () => !cancelled && setStatus({ state: "ok" }),
      (err: unknown) => !cancelled && setStatus({ state: "failed", message: describeError(err) }),
    );
    return () => {
      cancelled = true;
    };
  }, [token]);

  return (
    <main className="au">
      <section className="au-card" aria-labelledby="au-title" aria-live="polite">
        <PlatformLogo />
        <div className="au-status">
          <h1 id="au-title" className="au-title">
            {status.state === "working"
              ? "Verifying your email…"
              : status.state === "ok"
                ? "Email verified"
                : "We could not verify your email"}
          </h1>
          {status.state === "failed" ? (
            <p role="alert" className="au-err" style={{ margin: 0 }}>
              {status.message}
            </p>
          ) : null}
          {status.state === "ok" ? (
            <p className="muted" style={{ margin: 0 }}>
              Thanks, your address is confirmed.
            </p>
          ) : null}
          {status.state !== "working" ? (
            <Link to="/stores" className="button button-primary button-md">
              Continue
            </Link>
          ) : null}
        </div>
      </section>
    </main>
  );
}
