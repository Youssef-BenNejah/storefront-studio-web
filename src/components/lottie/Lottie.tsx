import { useEffect, useRef, useSyncExternalStore } from "react";
import "./lottie.css";

/** Each animation is its own chunk, fetched the first time it is shown. Credits: ./README.md */
const sources = {
  spinner: () => import("./animations/spinner.json"),
  dots: () => import("./animations/dots.json"),
  "not-found": () => import("./animations/not-found.json"),
  "no-results": () => import("./animations/no-results.json"),
  "empty-box": () => import("./animations/empty-box.json"),
  "empty-cart": () => import("./animations/empty-cart.json"),
  share: () => import("./animations/share.json"),
  success: () => import("./animations/success.json"),
  "payment-success": () => import("./animations/payment-success.json"),
  error: () => import("./animations/error.json"),
  offline: () => import("./animations/offline.json"),
};
export type LottieName = keyof typeof sources;

/** Width / height of the drawing, so its space is reserved before it loads. */
const ratios: Partial<Record<LottieName, number>> = {
  dots: 520 / 200,
  "not-found": 700 / 400,
  "no-results": 426 / 290,
};

/** Loaders repeat, take the text colour, and are cropped to the drawing (the originals have wide margins). */
const loaders: Partial<Record<LottieName, { viewBox: string; still: number }>> = {
  spinner: { viewBox: "108 33 84 84", still: 0.3 },
  dots: { viewBox: "700 440 520 200", still: 0.3 },
};

const load = (name: LottieName) =>
  Promise.all([import("lottie-web/build/player/lottie_light"), sources[name]()]);

/** Fetches animations ahead of time: the offline one can't be downloaded once the connection is gone. */
export function preloadLottie(...names: LottieName[]) {
  void Promise.all(names.map(load)).catch(() => undefined);
}

/**
 * A decorative animation: hidden from screen readers, so keep the message in text next to it.
 * Loaders repeat; the others play once and rest on their last frame. With reduced motion a still frame is shown.
 */
export function Lottie({ name, width = 120 }: { name: LottieName; width?: number }) {
  const box = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let alive = true;
    let stop: (() => void) | undefined;
    load(name)
      .then(([player, source]) => {
        if (!alive || !box.current) return;
        const loader = loaders[name];
        const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        const animation = player.default.loadAnimation({
          container: box.current,
          renderer: "svg",
          loop: !!loader,
          autoplay: !still,
          // the player writes into the data it is given
          animationData: structuredClone(source.default),
          rendererSettings: loader ? { viewBoxSize: loader.viewBox } : {},
        });
        stop = () => animation.destroy();
        if (still)
          animation.goToAndStop(
            loader ? loader.still * animation.totalFrames : animation.totalFrames - 1,
            true,
          );
      })
      // decorative: without it the text still says everything
      .catch(() => undefined);
    return () => {
      alive = false;
      stop?.();
    };
  }, [name]);
  return (
    <span
      ref={box}
      aria-hidden="true"
      className={loaders[name] ? "lottie lottie-ink" : "lottie"}
      style={{
        display: "block",
        width,
        maxWidth: "100%",
        aspectRatio: ratios[name] ?? 1,
        overflow: "hidden",
      }}
    />
  );
}

function onConnectionChange(notify: () => void) {
  window.addEventListener("online", notify);
  window.addEventListener("offline", notify);
  return () => {
    window.removeEventListener("online", notify);
    window.removeEventListener("offline", notify);
  };
}
const useOffline = () =>
  useSyncExternalStore(
    onConnectionChange,
    () => navigator.onLine === false,
    () => false,
  );

/** For failed requests: the "no connection" drawing when the browser is offline, else the error one. */
export function ErrorLottie() {
  return useOffline() ? <Lottie name="offline" width={180} /> : <Lottie name="error" width={96} />;
}

/** Centred loading state for a whole page or pane. Queries wait while offline, so say so instead of spinning. */
export function PageLoader({
  label = "Loading…",
  className = "min-h-screen",
}: {
  label?: string;
  className?: string;
}) {
  const offline = useOffline();
  return (
    <div
      role="status"
      className={`${className} grid place-content-center justify-items-center gap-3 px-6 text-center muted`}
    >
      {offline ? (
        <>
          <Lottie name="offline" width={200} />
          You’re offline. This will load when the connection is back.
        </>
      ) : (
        <>
          <span style={{ color: "var(--primary)" }}>
            <Lottie name="spinner" width={48} />
          </span>
          {label}
        </>
      )}
    </div>
  );
}
