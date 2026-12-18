import { useState, type FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import { Eye, EyeOff } from "lucide-react";
import { PASSWORD_HINT, PASSWORD_RULE } from "@/lib/auth/session";
import { authApi } from "@/api/auth";
import { ApiError, describeError, fieldErrors } from "@/api/client";
import { PlatformLogo } from "./chrome";
import "./platform.css";

/** `/reset-password?token=…`: the target of the link in the reset e-mail (A-07). */
export default function ResetPassword({ token }: { token: string | undefined }) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [fields, setFields] = useState<Record<string, string>>({});
  const [linkDead, setLinkDead] = useState(false);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setFields({});
    if (!token) return;
    if (!PASSWORD_RULE.test(password)) {
      setFields({ newPassword: PASSWORD_HINT });
      return;
    }
    if (password !== confirm) {
      setFields({ confirm: "The two passwords do not match." });
      return;
    }
    setBusy(true);
    try {
      await authApi.resetPassword(token, password);
      setDone(true);
    } catch (err) {
      const inline = fieldErrors(err);
      setFields(inline);
      if (err instanceof ApiError && (err.code === "TOKEN_EXPIRED" || err.code === "TOKEN_INVALID"))
        setLinkDead(true);
      setError(Object.keys(inline).length > 0 ? "" : describeError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="au">
      <section className="au-card" aria-labelledby="au-title">
        <PlatformLogo />
        {done ? (
          <div className="au-status">
            <h1 id="au-title" className="au-title">
              Password updated
            </h1>
            <p className="muted" role="status" style={{ margin: 0 }}>
              Every device was signed out. Sign in with your new password.
            </p>
            <Link to="/" className="button button-primary button-md">
              Go to sign in
            </Link>
          </div>
        ) : !token || linkDead ? (
          <div className="au-status">
            <h1 id="au-title" className="au-title">
              {linkDead ? "This link no longer works" : "Reset link missing"}
            </h1>
            <p className="muted" role={linkDead ? "alert" : undefined} style={{ margin: 0 }}>
              {linkDead
                ? error || "This link is invalid, expired or was already used."
                : "Open the link from your reset e-mail, or request a new one."}
            </p>
            <Link to="/" className="button button-primary button-md">
              Request a new link
            </Link>
          </div>
        ) : (
          <>
            <div>
              <h1 id="au-title" className="au-title">
                Choose a new password
              </h1>
              <p className="muted" style={{ margin: "6px 0 0" }}>
                You will be signed out everywhere.
              </p>
            </div>
            <form onSubmit={(e) => void submit(e)} className="au-form" noValidate>
              <label className="ui-field">
                <span>New password</span>
                <span className="au-pw">
                  <input
                    className="ui-input"
                    type={show ? "text" : "password"}
                    autoComplete="new-password"
                    required
                    value={password}
                    aria-invalid={fields["newPassword"] ? true : undefined}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                  <button
                    type="button"
                    className="au-eye"
                    aria-label={show ? "Hide password" : "Show password"}
                    onClick={() => setShow((v) => !v)}
                  >
                    {show ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </span>
                {fields["newPassword"] ? (
                  <small className="au-err">{fields["newPassword"]}</small>
                ) : (
                  <small className="muted">{PASSWORD_HINT}</small>
                )}
              </label>
              <label className="ui-field">
                <span>Confirm password</span>
                <input
                  className="ui-input"
                  type={show ? "text" : "password"}
                  autoComplete="new-password"
                  required
                  value={confirm}
                  aria-invalid={fields["confirm"] ? true : undefined}
                  onChange={(e) => setConfirm(e.target.value)}
                />
                {fields["confirm"] ? <small className="au-err">{fields["confirm"]}</small> : null}
              </label>
              {error ? (
                <p role="alert" className="au-err">
                  {error}
                </p>
              ) : null}
              <button className="button button-primary button-md" type="submit" disabled={busy}>
                {busy ? "Please wait…" : "Update password"}
              </button>
            </form>
          </>
        )}
      </section>
    </main>
  );
}
