import { describe, expect, it, vi, beforeEach } from "vitest";

vi.mock("./client", async () => {
  const actual = await vi.importActual<typeof import("./client")>("./client");
  return { ...actual, requestRaw: vi.fn() };
});

import { requestRaw } from "./client";
import { followProvisioning, parseSseBlock, type ProvisioningEvent } from "./provisioning";

const encoder = new TextEncoder();
const streamOf = (chunks: string[]) =>
  new Response(
    new ReadableStream({
      start(controller) {
        for (const c of chunks) controller.enqueue(encoder.encode(c));
        controller.close();
      },
    }),
    { status: 200 },
  );

describe("provisioning stream", () => {
  beforeEach(() => vi.mocked(requestRaw).mockReset());

  it("parses an event block and ignores heartbeats", () => {
    expect(parseSseBlock(': keep-alive')).toBeNull();
    const e = parseSseBlock('id:7\nevent:step\ndata:{"id":"dns","state":"running","label":"DNS"}');
    expect(e).toEqual({ id: 7, type: "step", data: { id: "dns", state: "running", label: "DNS" } });
  });

  it("reassembles events split across chunks, in order, and returns the last id", async () => {
    vi.mocked(requestRaw).mockResolvedValue(
      streamOf([
        'id:1\nevent:step\ndata:{"id":"validate","state":"run',
        'ning","label":"x"}\n\nid:2\nevent:log\ndata:{"line":"hi","level":"info","at":"t"}\n\n: keep-alive\n\n',
        'id:3\nevent:done\ndata:{"storeId":"s1","status":"live"}\n\n',
      ]),
    );
    const seen: ProvisioningEvent[] = [];
    const last = await followProvisioning("s1", (e) => seen.push(e));
    expect(seen.map((e) => `${e.id}:${e.type}`)).toEqual(["1:step", "2:log", "3:done"]);
    expect(last).toBe(3);
  });

  it("resumes with Last-Event-ID", async () => {
    vi.mocked(requestRaw).mockResolvedValue(streamOf([]));
    await followProvisioning("s1", () => {}, { lastEventId: 41 });
    const opts = vi.mocked(requestRaw).mock.calls[0]![1]!;
    expect(opts.headers).toMatchObject({ Accept: "text/event-stream", "Last-Event-ID": "41" });
  });
});
