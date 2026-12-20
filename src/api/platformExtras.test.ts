import { afterEach, describe, expect, it, vi } from "vitest";
import { localUploadUrl, platformApi, PRESIGN_THRESHOLD } from "./platformExtras";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("platform extras", () => {
  it("points the signed upload url at the configured API base", () => {
    vi.stubEnv("VITE_API_BASE_URL", "http://localhost:8090/");
    expect(localUploadUrl("http://other.host/api/v1/media/uploads/abc?token=t.s")).toBe(
      "http://localhost:8090/api/v1/media/uploads/abc?token=t.s",
    );
  });

  it("keeps big files off the multipart path", () => {
    expect(PRESIGN_THRESHOLD).toBeGreaterThanOrEqual(1_000_000);
  });

  it("builds the manifest link of a store", () => {
    vi.stubEnv("VITE_API_BASE_URL", "http://localhost:8090");
    expect(platformApi.manifestUrl("a b")).toBe(
      "http://localhost:8090/api/v1/public/stores/a%20b/manifest.webmanifest",
    );
  });

  it("uploads in three steps: presign, PUT without a token, confirm", async () => {
    vi.stubEnv("VITE_API_BASE_URL", "http://localhost:8090");
    const calls: { url: string; method: string; auth: string | null }[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init: RequestInit) => {
        const headers = new Headers(init.headers);
        calls.push({ url, method: init.method ?? "GET", auth: headers.get("Authorization") });
        if (url.endsWith("/media/presign"))
          return new Response(
            JSON.stringify({
              data: {
                assetId: "a1",
                uploadUrl: "http://x/api/v1/media/uploads/a1?token=t",
                method: "PUT",
                headers: { "Content-Type": "image/png" },
                expiresAt: "2030-01-01T00:00:00Z",
              },
            }),
            { status: 200 },
          );
        if (url.includes("/media/uploads/")) return new Response(null, { status: 204 });
        return new Response(JSON.stringify({ data: { id: "a1" } }), { status: 201 });
      }),
    );
    const file = new File([new Uint8Array(10)], "logo.png", { type: "image/png" });
    const out = await platformApi.uploadPresigned("s1", file, "logo");
    expect(out.id).toBe("a1");
    expect(calls.map((c) => `${c.method} ${c.url.replace("http://localhost:8090", "")}`)).toEqual([
      "POST /api/v1/media/presign",
      "PUT /api/v1/media/uploads/a1?token=t",
      "POST /api/v1/media/a1/confirm",
    ]);
    expect(calls[1]?.auth).toBeNull();
  });
});
