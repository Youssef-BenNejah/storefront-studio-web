import { Suspense, lazy, useState } from "react";
import { UserRound } from "lucide-react";
import { useNavigate } from "@tanstack/react-router";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { useAuth } from "@/lib/auth/session";
import "@/admin/admin.css";

const AccountCard = lazy(() => import("@/admin/Extras").then((m) => ({ default: m.AccountCard })));

/** My account: profile, devices, recovery codes, data export, delete (B-01..B-03, B-07, sessions). */
export function AccountDialog() {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const { signOut } = useAuth();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button type="button" className="button button-ghost button-sm">
          <UserRound size={14} />
          <span className="pl-hide-sm">Account</span>
        </button>
      </DialogTrigger>
      <DialogContent style={{ maxHeight: "88vh", overflow: "auto" }}>
        <DialogHeader>
          <DialogTitle>My account</DialogTitle>
          <DialogDescription>Your profile, signed-in devices and data.</DialogDescription>
        </DialogHeader>
        <div className="ad" style={{ display: "block", height: "auto", background: "transparent" }}>
          {open ? (
            <Suspense fallback={<span className="muted">Loading…</span>}>
              <AccountCard
                onDeleted={() => {
                  setOpen(false);
                  void signOut().then(() => navigate({ to: "/", replace: true }));
                }}
              />
            </Suspense>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}
