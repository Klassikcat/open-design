import { randomUUID } from "node:crypto";
import { isAbsolute } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import { resolveSidecarClientEndpoint, withSidecarLifecycleLock, type SidecarStamp } from "../src/index.js";

const stamp: SidecarStamp = {
  app: "daemon",
  channel: "prerelease",
  mode: "headless",
  namespace: "release-prerelease",
  source: "packaged",
};

describe("resolveSidecarClientEndpoint", () => {
  const originalTmpdir = process.env.TMPDIR;
  afterEach(() => {
    if (originalTmpdir == null) delete process.env.TMPDIR;
    else process.env.TMPDIR = originalTmpdir;
  });

  it.skipIf(process.platform !== "linux")("serializes the same owner across agent environments and releases on failure", async () => {
    const owner = { ...stamp, namespace: randomUUID() };
    await expect(withSidecarLifecycleLock([owner], async () => {
      process.env.TMPDIR = "/tmp/other-agent";
      await expect(withSidecarLifecycleLock([owner], async () => {}, { timeoutMs: 1 }))
        .rejects.toThrow("timed out waiting for sidecar lifecycle lock");
      await withSidecarLifecycleLock([{ ...owner, namespace: randomUUID() }], async () => {}, { timeoutMs: 1 });
      throw new Error("launcher failed");
    })).rejects.toThrow("launcher failed");
    await expect(withSidecarLifecycleLock([owner], async () => "ready", { timeoutMs: 1 })).resolves.toBe("ready");
  });

  it("distinguishes modes of the same namespace", () => {
    expect(resolveSidecarClientEndpoint(stamp)).not.toBe(resolveSidecarClientEndpoint({ ...stamp, mode: "runtime" }));
  });

  it.skipIf(process.platform === "win32")("shares the client endpoint across Linux TMPDIRs without changing macOS discovery", () => {
    process.env.TMPDIR = "/private/var/folders/od-endpoint-test/T";
    const endpoint = resolveSidecarClientEndpoint(stamp);
    expect(isAbsolute(endpoint)).toBe(true);
    process.env.TMPDIR = "/tmp";
    expect(resolveSidecarClientEndpoint(stamp) === endpoint).toBe(process.platform === "linux");
  });
});
