import { beforeEach, expect, test, vi } from "vitest";
import { createDefaultEvent } from "./defaultEvent";

const readRecord = vi.fn();
const writeRecord = vi.fn();
vi.mock("./eventDb", () => ({ readRecord, writeRecord }));

const getItem = vi.fn();
let storage: typeof import("./storage");

const named = (name: string) => ({ ...createDefaultEvent(), name });

beforeEach(async () => {
  vi.resetModules();
  readRecord.mockReset().mockResolvedValue(undefined);
  writeRecord.mockReset().mockResolvedValue(undefined);
  getItem.mockReset().mockReturnValue(null);
  vi.stubGlobal("localStorage", { getItem });
  vi.spyOn(console, "error").mockImplementation(() => {});
  storage = await import("./storage");
});

test("reports a failed save, and clears it once saving works again", async () => {
  const listener = vi.fn();
  storage.subscribeToSaveStatus(listener);

  writeRecord.mockRejectedValueOnce(new Error("QuotaExceededError"));
  await storage.saveEventToStorage(named("a"));
  expect(storage.getSaveStatus()).toBe("save-failed");

  await storage.saveEventToStorage(named("b"));
  expect(storage.getSaveStatus()).toBe("ok");
  expect(listener).toHaveBeenCalledTimes(2);
});

test("combines changes made during a write and always stores the last one", async () => {
  const saving = storage.saveEventToStorage(named("a"));
  storage.saveEventToStorage(named("b"));
  storage.saveEventToStorage(named("c"));
  await saving;
  expect(writeRecord.mock.calls.map(([, event]) => event.name)).toEqual([
    "a",
    "c",
  ]);
});

test("opens an event saved by an older version in localStorage", async () => {
  getItem.mockReturnValue(
    JSON.stringify({ name: "Old", players: [{ id: "1", handle: "Ace" }] }),
  );
  const event = await storage.loadEventFromStorage();
  expect(event?.name).toBe("Old");
  expect(event?.players[0].values.handle).toBe("Ace");
});

test("prefers the current event over the old localStorage copy", async () => {
  readRecord.mockResolvedValue(named("New"));
  getItem.mockReturnValue(JSON.stringify(named("Old")));
  expect((await storage.loadEventFromStorage())?.name).toBe("New");
});

test("does not overwrite a saved event that could not be read", async () => {
  readRecord.mockRejectedValue(new Error("read failed"));
  await storage.loadEventFromStorage();
  await storage.saveEventToStorage(named("default"));
  expect(storage.getSaveStatus()).toBe("load-failed");
  expect(writeRecord).not.toHaveBeenCalled();
});

test("keeps a copy of a damaged event", async () => {
  const damaged = { version: 1, players: [null] };
  readRecord.mockResolvedValue(damaged);
  expect(await storage.loadEventFromStorage()).toBeNull();
  expect(writeRecord).toHaveBeenCalledWith(
    expect.stringMatching(/^damaged-event-/),
    damaged,
  );
});

test("knows about unsaved changes while writing and after a failure", async () => {
  expect(storage.hasUnsavedChanges()).toBe(false);

  const saving = storage.saveEventToStorage(named("a"));
  expect(storage.hasUnsavedChanges()).toBe(true);
  await saving;
  expect(storage.hasUnsavedChanges()).toBe(false);

  writeRecord.mockRejectedValueOnce(new Error("QuotaExceededError"));
  await storage.saveEventToStorage(named("b"));
  expect(storage.hasUnsavedChanges()).toBe(true);
});
