import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createDefaultEvent } from "./defaultEvent";
import {
  getSaveFailed,
  saveEventToStorage,
  subscribeToSaveStatus,
} from "./storage";

const setItem = vi.fn();

beforeEach(() => {
  setItem.mockReset();
  vi.stubGlobal("window", {});
  vi.stubGlobal("localStorage", { setItem });
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test("reports a failed save, and clears it once saving works again", () => {
  const listener = vi.fn();
  const unsubscribe = subscribeToSaveStatus(listener);

  setItem.mockImplementationOnce(() => {
    throw new Error("QuotaExceededError");
  });
  saveEventToStorage(createDefaultEvent());
  expect(getSaveFailed()).toBe(true);
  expect(listener).toHaveBeenCalledTimes(1);

  saveEventToStorage(createDefaultEvent());
  expect(getSaveFailed()).toBe(false);
  expect(listener).toHaveBeenCalledTimes(2);

  unsubscribe();
});
