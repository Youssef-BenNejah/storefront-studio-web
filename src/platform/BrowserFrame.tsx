import { useState, type ReactNode } from "react";
import { ExternalLink, Lock, Monitor, RotateCw, Smartphone, Tablet } from "lucide-react";
import "./platform.css";

export type Device = "desktop" | "tablet" | "mobile";

export function BrowserFrame({
  domain,
  path = "",
  title,
  favicon,
  children,
  height = "calc(100vh - 170px)",
  device: controlled,
  onDevice,
  toolbar = true,
  onFull,
  onReload,
  className = "",
}: {
  domain: string;
  path?: string;
  title: string;
  favicon?: string | null;
  children: ReactNode;
  height?: string | number;
  device?: Device;
  onDevice?: (d: Device) => void;
  toolbar?: boolean;
  onFull?: () => void;
  onReload?: () => void;
  className?: string;
}) {
  const [local, setLocal] = useState<Device>("desktop");
  const device = controlled ?? local;
  const set = (d: Device) => (onDevice ? onDevice(d) : setLocal(d));
  const clean = path.replace(/^\/+/, "");
  return (
    <div className={`bf ${className}`} style={{ height, minHeight: 360 }}>
      <div className="bf-bar">
        <div className="bf-tabs">
          <div className="bf-dots" aria-hidden="true">
            <i />
            <i />
            <i />
          </div>
          <div className="bf-tab">
            {favicon ? <img src={favicon} alt="" /> : null}
            <span>{title}</span>
          </div>
        </div>
        <div className="bf-addr">
          {onReload ? (
            <button type="button" className="bf-ibtn" aria-label="Reload" onClick={onReload}>
              <RotateCw size={15} />
            </button>
          ) : null}
          <div className="bf-url" aria-label="Address bar">
            <Lock size={13} aria-hidden="true" />
            <span>
              <b style={{ color: "#111" }}>https://{domain}</b>/{clean}
            </span>
          </div>
          {toolbar ? (
            <div className="bf-tools" role="group" aria-label="Preview size">
              {(
                [
                  ["desktop", Monitor],
                  ["tablet", Tablet],
                  ["mobile", Smartphone],
                ] as const
              ).map(([d, Icon]) => (
                <button
                  key={d}
                  type="button"
                  aria-pressed={device === d}
                  aria-label={d}
                  onClick={() => set(d)}
                >
                  <Icon size={15} />
                </button>
              ))}
            </div>
          ) : null}
          {onFull ? (
            <button
              type="button"
              className="bf-ibtn"
              aria-label="Open full screen"
              onClick={onFull}
            >
              <ExternalLink size={15} />
            </button>
          ) : null}
        </div>
      </div>
      <div className="bf-body" data-device={device}>
        <div className="bf-view">{children}</div>
      </div>
    </div>
  );
}
