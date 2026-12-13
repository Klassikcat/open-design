import { afterEach, expect, it, vi } from "vitest";
import { createBackgroundIdleTimer } from "../src/managed-headless.js";

afterEach(() => { vi.useRealTimers(); });

it("waits for both a hidden window and an idle daemon, retrying unknown activity", async () => {
  vi.useFakeTimers();
  const stop = vi.fn();
  const idle = vi.fn().mockRejectedValueOnce(new Error("restarting")).mockResolvedValueOnce(0)
    .mockResolvedValueOnce(60_000).mockResolvedValue(120_000);
  const background = createBackgroundIdleTimer(idle, stop, 120_000);
  background(true);
  await vi.advanceTimersByTimeAsync(119_999);
  expect(idle).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(180_000);
  expect(stop).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(stop).toHaveBeenCalledOnce();
});

it("cancels even an in-flight idle check when the user reopens the window", async () => {
  vi.useFakeTimers();
  const stop = vi.fn();
  const pending = Promise.withResolvers<number>();
  const background = createBackgroundIdleTimer(() => pending.promise, stop, 60_000);
  background(true);
  await vi.advanceTimersByTimeAsync(60_000);
  background(false);
  pending.resolve(120_000);
  await vi.advanceTimersByTimeAsync(120_000);
  expect(stop).not.toHaveBeenCalled();
  expect(vi.getTimerCount()).toBe(0);
});
