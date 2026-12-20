import { useState, type FormEvent } from "react";
import { KeyRound } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { PASSWORD_HINT, PASSWORD_RULE } from "@/lib/auth/session";
import { authApi } from "@/api/auth";
import { describeError, fieldErrors } from "@/api/client";
import "./platform.css";

/** Change password (A-08). Other devices are signed out by the server; this one stays signed in. */
export function ChangePasswordDialog() {
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [fields, setFields] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const reset = () => {
    setCurrent("");
    setNext("");
    setConfirm("");
    setFields({});
    setError("");
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setFields({});
    setError("");
    if (!PASSWORD_RULE.test(next)) return setFields({ newPassword: PASSWORD_HINT });
    if (next !== confirm) return setFields({ confirm: "The two passwords do not match." });
    setBusy(true);
    try {
      await authApi.changePassword(current, next);
      toast.success("Password changed. Your other devices were signed out.");
      setOpen(false);
      reset();
    } catch (err) {
      const inline = fieldErrors(err);
      setFields(inline);
      setError(Object.keys(inline).length > 0 ? "" : describeError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        setOpen(value);
        if (!value) reset();
      }}
    >
      <DialogTrigger asChild>
        <button
          type="button"
          className="button button-ghost button-sm"
          aria-label="Change password"
        >
          <KeyRound size={14} />
          <span className="pl-hide-sm">Change password</span>
        </button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Change password</DialogTitle>
          <DialogDescription>
            You stay signed in here. Every other device is signed out.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={(e) => void submit(e)} className="au-form" noValidate>
          <label className="ui-field">
            <span>Current password</span>
            <input
              className="ui-input"
              type="password"
              autoComplete="current-password"
              required
              value={current}
              aria-invalid={fields["currentPassword"] ? true : undefined}
              onChange={(e) => setCurrent(e.target.value)}
            />
            {fields["currentPassword"] ? (
              <small className="au-err">{fields["currentPassword"]}</small>
            ) : null}
          </label>
          <label className="ui-field">
            <span>New password</span>
            <input
              className="ui-input"
              type="password"
              autoComplete="new-password"
              required
              value={next}
              aria-invalid={fields["newPassword"] ? true : undefined}
              onChange={(e) => setNext(e.target.value)}
            />
            {fields["newPassword"] ? (
              <small className="au-err">{fields["newPassword"]}</small>
            ) : (
              <small className="muted">{PASSWORD_HINT}</small>
            )}
          </label>
          <label className="ui-field">
            <span>Confirm new password</span>
            <input
              className="ui-input"
              type="password"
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
            {busy ? "Please wait…" : "Change password"}
          </button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
