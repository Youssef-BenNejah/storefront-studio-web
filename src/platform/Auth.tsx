import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Eye, EyeOff } from "lucide-react";
import { PASSWORD_HINT, DEMO_ACCOUNT, useAuth, usingApi } from "@/lib/auth/session";
import { PlatformLogo } from "./chrome";
import "./platform.css";

type Mode = "signin" | "signup";

export default function Auth() {
  const { ready, user, signIn, signUp } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode>("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const api = usingApi();

  useEffect(() => {
    if (ready && user) void navigate({ to: "/stores", replace: true });
  }, [ready, user, navigate]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      if (mode === "signin") await signIn(email, password);
      else await signUp(email, password, name);
      await navigate({ to: "/stores", replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="au">
      <section className="au-card" aria-labelledby="au-title">
        <PlatformLogo />
        <div>
          <h1 id="au-title" className="au-title">
            {mode === "signin" ? "Welcome back" : "Create your account"}
          </h1>
          <p className="muted" style={{ margin: "6px 0 0" }}>
            {mode === "signin"
              ? "Sign in to manage your stores."
              : "One account for all your stores."}
          </p>
        </div>

        <div className="au-tabs" role="tablist" aria-label="Authentication">
          {(["signin", "signup"] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={mode === m}
              onClick={() => {
                setMode(m);
                setError("");
              }}
            >
              {m === "signin" ? "Sign in" : "Sign up"}
            </button>
          ))}
        </div>

        <form onSubmit={(e) => void submit(e)} className="au-form" noValidate={false}>
          {mode === "signup" ? (
            <label className="ui-field">
              <span>Full name</span>
              <input
                className="ui-input"
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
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
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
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
            {mode === "signup" ? <small className="muted">{PASSWORD_HINT}</small> : null}
          </label>
          {error ? (
            <p role="alert" className="au-err">
              {error}
            </p>
          ) : null}
          <button className="button button-primary button-md" type="submit" disabled={busy}>
            {busy ? "Please wait…" : mode === "signin" ? "Sign in" : "Create account"}
          </button>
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
                setMode("signin");
                setEmail(DEMO_ACCOUNT.email);
                setPassword(DEMO_ACCOUNT.password);
                setError("");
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
