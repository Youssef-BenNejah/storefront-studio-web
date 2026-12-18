import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Eye, EyeOff } from "lucide-react";
import { PASSWORD_HINT, DEMO_ACCOUNT, useAuth, usingApi } from "@/lib/auth/session";
import { authApi } from "@/api/auth";
import { describeError, fieldErrors } from "@/api/client";
import { PlatformLogo } from "./chrome";
import "./platform.css";

type Mode = "signin" | "signup" | "forgot";

export default function Auth() {
  const { ready, user, signIn, signUp } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode>("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [fields, setFields] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const api = usingApi();

  useEffect(() => {
    if (ready && user) void navigate({ to: "/stores", replace: true });
  }, [ready, user, navigate]);

  const switchMode = (next: Mode) => {
    setMode(next);
    setError("");
    setFields({});
    setNotice("");
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setFields({});
    setNotice("");
    setBusy(true);
    try {
      if (mode === "forgot") {
        await authApi.forgotPassword(email.trim().toLowerCase());
        // same answer whether or not the address has an account
        setNotice("If an account exists for this email, a reset link is on its way.");
        return;
      }
      if (mode === "signin") await signIn(email, password);
      else await signUp(email, password, name);
      await navigate({ to: "/stores", replace: true });
    } catch (err) {
      const inline = fieldErrors(err);
      setFields(inline);
      // a message under each field is enough when the server only complained about fields
      setError(Object.keys(inline).length > 0 ? "" : describeError(err));
    } finally {
      setBusy(false);
    }
  };

  const title =
    mode === "signin" ? "Welcome back" : mode === "signup" ? "Create your account" : "Reset your password";
  const lead =
    mode === "signin"
      ? "Sign in to manage your stores."
      : mode === "signup"
        ? "One account for all your stores."
        : "Enter your email and we will send you a reset link.";

  return (
    <main className="au">
      <section className="au-card" aria-labelledby="au-title">
        <PlatformLogo />
        <div>
          <h1 id="au-title" className="au-title">
            {title}
          </h1>
          <p className="muted" style={{ margin: "6px 0 0" }}>
            {lead}
          </p>
        </div>

        {mode !== "forgot" ? (
          <div className="au-tabs" role="tablist" aria-label="Authentication">
            {(["signin", "signup"] as const).map((m) => (
              <button
                key={m}
                type="button"
                role="tab"
                aria-selected={mode === m}
                onClick={() => switchMode(m)}
              >
                {m === "signin" ? "Sign in" : "Sign up"}
              </button>
            ))}
          </div>
        ) : null}

        <form onSubmit={(e) => void submit(e)} className="au-form" noValidate={false}>
          {mode === "signup" ? (
            <label className="ui-field">
              <span>Full name</span>
              <input
                className="ui-input"
                autoComplete="name"
                value={name}
                aria-invalid={fields["fullName"] ? true : undefined}
                onChange={(e) => setName(e.target.value)}
              />
              {fields["fullName"] ? <small className="au-err">{fields["fullName"]}</small> : null}
            </label>
          ) : null}
          <label className="ui-field">
            <span>Email</span>
            <input
              className="ui-input"
              type="email"
              autoComplete="username"
              required
              value={email}
              aria-invalid={fields["email"] ? true : undefined}
              onChange={(e) => setEmail(e.target.value)}
            />
            {fields["email"] ? <small className="au-err">{fields["email"]}</small> : null}
          </label>
          {mode === "forgot" ? null : (
          <label className="ui-field">
            <span>Password</span>
            <span className="au-pw">
              <input
                className="ui-input"
                type={show ? "text" : "password"}
                autoComplete={mode === "signin" ? "current-password" : "new-password"}
                required
                value={password}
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
            {fields["password"] ? <small className="au-err">{fields["password"]}</small> : null}
            {mode === "signup" ? <small className="muted">{PASSWORD_HINT}</small> : null}
          </label>
          )}
          {mode === "signin" && api ? (
            <button type="button" className="au-link" onClick={() => switchMode("forgot")}>
              Forgot password?
            </button>
          ) : null}
          {error ? (
            <p role="alert" className="au-err">
              {error}
            </p>
          ) : null}
          {notice ? (
            <p role="status" className="au-ok">
              {notice}
            </p>
          ) : null}
          <button className="button button-primary button-md" type="submit" disabled={busy}>
            {busy
              ? "Please wait…"
              : mode === "signin"
                ? "Sign in"
                : mode === "signup"
                  ? "Create account"
                  : "Send reset link"}
          </button>
          {mode === "forgot" ? (
            <button type="button" className="au-link" onClick={() => switchMode("signin")}>
              Back to sign in
            </button>
          ) : null}
        </form>

        {!api ? (
          <div className="au-demo" role="note">
            <strong>Demo access</strong>
            <span>
              {DEMO_ACCOUNT.email} · {DEMO_ACCOUNT.password}
            </span>
            <button
              type="button"
              className="button button-outline button-sm"
              onClick={() => {
                switchMode("signin");
                setEmail(DEMO_ACCOUNT.email);
                setPassword(DEMO_ACCOUNT.password);
              }}
            >
              Fill demo credentials
            </button>
          </div>
        ) : null}
      </section>
    </main>
  );
}
