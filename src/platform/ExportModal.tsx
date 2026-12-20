import { useState } from "react";
import { Download, FileText, Loader2 } from "lucide-react";
import { toast } from "sonner";
import type { Store } from "@/types/store";
import { buildZip, type ExportResult } from "@/lib/export/zip";
import { downloadBlob } from "@/lib/download";
import { apiEnabled, describeError } from "@/api/client";
import { exportApi, jobApi } from "@/api/provisioning";
import { Switch } from "./ui";
import "./platform.css";

export function ExportModal({ store, onClose }: { store: Store; onClose: () => void }) {
  const [creds, setCreds] = useState(false);
  const [admin, setAdmin] = useState(true);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<ExportResult | null>(null);
  const [orders, setOrders] = useState(true);
  const [progress, setProgress] = useState("");
  const api = apiEnabled();
  /** API mode (I-06..I-08): the server builds the ZIP as a job; we poll it, then fetch the signed link. */
  const runApi = async () => {
    setBusy(true);
    setProgress("Starting…");
    try {
      const started = await exportApi.start(store.id, {
        includeAdmin: admin,
        includeCredentials: creds,
        includeOrders: orders,
      });
      for (let i = 0; ; i += 1) {
        const job = await jobApi.get(started.jobId);
        const steps = job.steps ?? [];
        if (steps.length)
          setProgress(
            `Building… ${steps.filter((s) => s.state === "done").length}/${steps.length}`,
          );
        if (job.state === "done") break;
        if (job.state === "failed" || job.state === "cancelled")
          throw new Error(job.error?.message ?? "The export did not finish");
        if (i > 240) throw new Error("The export is taking too long");
        await new Promise((r) => setTimeout(r, 500));
      }
      const view = await exportApi.get(store.id, started.exportId);
      if (view.state !== "done" || !view.downloadUrl)
        throw new Error(view.error ?? "No file was produced");
      setProgress("Downloading…");
      const blob = await exportApi.download(view.downloadUrl);
      const r: ExportResult = {
        blob,
        fileName: view.fileName ?? `${store.domain.name}-site.zip`,
        files: view.files,
        standalone: view.standalone,
      };
      setDone(r);
      downloadBlob(r.blob, r.fileName);
      toast.success("Your site was exported");
    } catch (e) {
      toast.error(`Export failed: ${describeError(e)}`);
    } finally {
      setBusy(false);
      setProgress("");
    }
  };
  const run = async () => {
    if (api) return runApi();
    setBusy(true);
    try {
      const r = await buildZip(store, { includeCredentials: creds, includeAdmin: admin });
      setDone(r);
      downloadBlob(r.blob, r.fileName);
      toast.success("Your site was exported");
      if (!r.standalone)
        toast.warning("Standalone build not found: the zip has the config and docs only.");
    } catch (e) {
      toast.error(`Export failed: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Download website"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 150,
        background: "rgb(10 10 10 / .5)",
        display: "grid",
        placeItems: "center",
        padding: 16,
      }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="ui-panel" style={{ width: "min(100%, 520px)", display: "grid", gap: 14 }}>
        <h2 className="display-font" style={{ margin: 0, fontSize: 26 }}>
          Download {store.domain.name}
        </h2>
        <p className="muted" style={{ margin: 0, fontSize: 14 }}>
          A static site you can host anywhere: the storefront, the admin dashboard, your config,
          redirects and DNS instructions.
        </p>
        <Switch label="Include the admin dashboard" checked={admin} onChange={setAdmin} />
        <Switch
          label={
            api
              ? "Include admin sign-in details (never the password)"
              : "Include admin credentials (ADMIN-CREDENTIALS.txt)"
          }
          checked={creds}
          onChange={setCreds}
        />
        {api ? <Switch label="Include orders" checked={orders} onChange={setOrders} /> : null}
        {done ? (
          <div
            className="lab-box"
            style={{ fontSize: 13, display: "grid", gap: 4, maxHeight: 180, overflow: "auto" }}
          >
            <b style={{ display: "flex", gap: 6, alignItems: "center" }}>
              <FileText size={14} />
              {done.fileName} · {(done.blob.size / 1024 / 1024).toFixed(1)} MB · {done.files.length}{" "}
              files
            </b>
            {done.files
              .filter((f) => !f.startsWith("assets/"))
              .map((f) => (
                <code key={f}>{f}</code>
              ))}
            <code>assets/ ({done.files.filter((f) => f.startsWith("assets/")).length} files)</code>
          </div>
        ) : null}
        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
          <button type="button" className="button button-outline button-md" onClick={onClose}>
            Close
          </button>
          <button
            type="button"
            className="button button-primary button-md"
            disabled={busy}
            onClick={() => void run()}
          >
            {busy ? (
              <>
                <Loader2 size={16} className="animate-spin" />
                {progress || "Building…"}
              </>
            ) : (
              <>
                <Download size={16} />
                {done ? "Download again" : "Build .zip"}
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
