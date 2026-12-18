import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createNativeSaveLifecycle } from "./native-save-lifecycle";
import { commitNativeEdit, redoNativeEdit, undoNativeEdit } from "./native-editing-session";
import { updateNativeEditorSession } from "./native-editor-transitions";
import { createPilotPattern, setNativeSwatch } from "./native-pattern";
import { NativeLibraryReadError, NativePatternConflict, saveNativePattern, type SavedNativePattern } from "./native-pattern-library";
import { legacyPilotPatternGeometry, pilotPatternGeometry } from "./pilot-pattern-geometry";
import type { NativePattern } from "../types/pattern";

const base = createPilotPattern("Pilot");
const record = (pattern: NativePattern, revision: string): SavedNativePattern => ({ pattern, version: 2, revision });

function fixture(initial: SavedNativePattern[] = []) {
  let library = initial;
  let unreadable = false;
  type WriteResult = Awaited<ReturnType<typeof saveNativePattern>>;
  type SaveOptions = Parameters<typeof saveNativePattern>[1];
  const requests: Array<{
    pattern: NativePattern;
    options: SaveOptions;
    succeed: (saved: SavedNativePattern, patterns: SavedNativePattern[]) => Promise<unknown>;
    fail: (error: Error) => Promise<unknown>;
  }> = [];
  const alarms: Array<() => void> = [];
  function deferWrite(pattern: NativePattern, options?: SaveOptions) {
    return new Promise<WriteResult>((resolve, reject) => {
      requests.push({
        pattern, options,
        succeed: async (saved, patterns) => { resolve({ saved, patterns }); },
        fail: async error => { reject(error); },
      });
    });
  }
  const lifecycle = createNativeSaveLifecycle({
    read: () => {
      if (unreadable) throw new Error("Unavailable");
      return library;
    },
    write: deferWrite,
    clock: {
      now: Date.now,
      after(delay, check) {
        alarms.push(check);
        const timer = setTimeout(check, delay);
        return () => clearTimeout(timer);
      },
    },
  });
  const unsubscribe = lifecycle.subscribe(() => {});
  const session = () => lifecycle.getSnapshot().editor!.session;
  const transition = (update: Parameters<typeof updateNativeEditorSession>[1]) =>
    lifecycle.transition(session().id, editor => updateNativeEditorSession(editor, update));
  if (initial.length) {
    lifecycle.select(initial[0].pattern.name);
    lifecycle.openSelected();
  } else lifecycle.createPattern(base);
  return {
    lifecycle, requests, session, transition, unsubscribe, alarms,
    edit: (hex = "#123456") => transition(value => commitNativeEdit(value, pattern => setNativeSwatch(pattern, "A", hex))),
    store: (patterns: SavedNativePattern[]) => { library = patterns; },
    setUnreadable: (value: boolean) => { unreadable = value; },
  };
}

describe("native Pattern save lifecycle", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("defers the first dirty deadline through a gesture and verifies an explicit clean Save after cancellation", async () => {
    const { lifecycle, requests, session, edit } = fixture([record(base, "original")]);
    edit();
    vi.advanceTimersByTime(20_000);
    edit("#abcdef");
    lifecycle.setGesture(session().id, "canvas", true);
    vi.advanceTimersByTime(15_000);
    expect(requests).toHaveLength(0);
    lifecycle.setGesture(session().id, "canvas", false);
    vi.advanceTimersByTime(0);
    expect(requests[0].pattern.swatches).toEqual({ A: "#abcdef" });
    const saved = record(requests[0].pattern, "saved");
    await requests[0].succeed(saved, [saved]);

    lifecycle.setGesture(session().id, "canvas", true);
    lifecycle.requestSave();
    expect(requests).toHaveLength(1);
    lifecycle.setGesture(session().id, "canvas", false);
    vi.advanceTimersByTime(0);
    expect(requests[1].options).toMatchObject({ replace: saved, verifyOnly: true });
  });

  it("starts a fresh deadline after Undo and checks overdue work once on visibility", () => {
    const { lifecycle, requests, transition, edit } = fixture([record(base, "original")]);
    edit();
    vi.advanceTimersByTime(20_000);
    transition(undoNativeEdit);
    vi.advanceTimersByTime(10_000);
    expect(requests).toHaveLength(0);
    transition(redoNativeEdit);
    vi.advanceTimersByTime(29_999);
    expect(requests).toHaveLength(0);
    vi.setSystemTime(Date.now() + 60_000);
    lifecycle.checkOverdue();
    lifecycle.checkOverdue();
    expect(requests).toHaveLength(1);
    expect(requests[0].pattern.swatches).toEqual({ A: "#123456" });
  });

  it("keeps Undo at risk during a write and coalesces repeated Save into one follow-up", async () => {
    const { lifecycle, requests, session, transition, edit } = fixture([record(base, "original")]);
    edit();
    lifecycle.requestSave();
    transition(undoNativeEdit);
    expect(lifecycle.getSnapshot().atRisk).toBe(true);
    lifecycle.requestSave();
    lifecycle.requestSave();
    vi.advanceTimersByTime(60_000);
    expect(requests).toHaveLength(1);
    const first = record(requests[0].pattern, "first");
    await requests[0].succeed(first, [first]);
    expect(session().saved).toEqual(first);
    expect(session().pattern.swatches).toEqual({});
    vi.advanceTimersByTime(0);
    expect(requests).toHaveLength(2);
    expect(requests[1].options).toEqual({ replace: first });
    expect(requests[1].pattern.swatches).toEqual({});
    const second = record(requests[1].pattern, "second");
    await requests[1].succeed(second, [second]);
    vi.advanceTimersByTime(31_000);
    expect(requests).toHaveLength(2);
    expect(lifecycle.getSnapshot().atRisk).toBe(false);
    transition(redoNativeEdit);
    expect(session().pattern.swatches).toEqual({ A: "#123456" });
  });

  it("preserves the deadline of a divergence from an in-flight capture", async () => {
    const { lifecycle, requests, transition, edit } = fixture([record(base, "original")]);
    edit();
    lifecycle.requestSave();
    vi.advanceTimersByTime(10_000);
    transition(undoNativeEdit);
    vi.advanceTimersByTime(15_000);
    const first = record(requests[0].pattern, "first");
    await requests[0].succeed(first, [first]);
    vi.advanceTimersByTime(14_999);
    expect(requests).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(requests[1].options).toEqual({ replace: first });
    expect(requests[1].pattern).toEqual(base);
  });

  it("requires an explicit first Save and explicit retry even for an untouched Pattern", async () => {
    const { lifecycle, requests, session, edit } = fixture();
    vi.advanceTimersByTime(60_000);
    expect(requests).toHaveLength(0);
    expect(lifecycle.getSnapshot().atRisk).toBe(false);
    lifecycle.requestSave();
    await requests[0].fail(new Error("Write rejected"));
    vi.advanceTimersByTime(60_000);
    expect(requests).toHaveLength(1);
    expect(session().saved).toBeUndefined();
    lifecycle.requestSave();
    const first = record(requests[1].pattern, "first");
    await requests[1].succeed(first, [first]);
    edit();
    vi.advanceTimersByTime(30_000);
    expect(requests[2].options).toEqual({ replace: first });
  });

  it("retries a dirty saved Pattern after read and write failures without inventing a conflict", async () => {
    const original = record(base, "original");
    const { lifecycle, requests, session, edit, setUnreadable } = fixture([original]);
    edit();
    setUnreadable(true);
    lifecycle.libraryChanged();
    vi.advanceTimersByTime(30_000);
    await requests[0].fail(new NativeLibraryReadError("Unreadable"));
    expect(lifecycle.getSnapshot().library.readFailed).toBe(true);
    expect(session().canSaveCopy).toBe(false);
    expect(session().saved).toEqual(original);
    setUnreadable(false);
    vi.advanceTimersByTime(30_000);
    await requests[1].fail(new Error("Write rejected"));
    expect(lifecycle.getSnapshot().library.readFailed).toBe(false);
    expect(session().saveFeedback?.error).toBe("write");
    expect(session().pattern.swatches).toEqual({ A: "#123456" });
    lifecycle.requestSave();
    const saved = record(requests[2].pattern, "recovered");
    await requests[2].succeed(saved, [saved]);
    expect(session().saved).toEqual(saved);
    expect(lifecycle.getSnapshot().revisionCurrent).toBe(true);
  });

  it("suspends autosave on conflict and adopts a successful copy with its captured baseline and history", async () => {
    const { lifecycle, requests, session, transition, edit, store } = fixture([record(base, "original")]);
    edit();
    lifecycle.requestSave();
    store([]);
    await requests[0].fail(new NativePatternConflict("Deleted"));
    expect(session().canSaveCopy).toBe(true);
    transition(undoNativeEdit);
    transition(redoNativeEdit);
    vi.advanceTimersByTime(90_000);
    expect(requests).toHaveLength(1);
    lifecycle.requestSave(true);
    await requests[1].fail(new Error("Write rejected"));
    vi.advanceTimersByTime(60_000);
    expect(requests).toHaveLength(2);
    expect(session().saveFeedback).toMatchObject({ copy: true, error: "write" });
    lifecycle.requestSave(true);
    edit("#abcdef");
    const copy = record({ ...requests[2].pattern, name: "Pilot (2)" }, "copy");
    await requests[2].succeed(copy, [copy]);
    expect(session().saved).toEqual(copy);
    expect(session().pattern).toMatchObject({ name: "Pilot (2)", swatches: { A: "#abcdef" } });
    transition(undoNativeEdit);
    expect(session().pattern).toEqual(copy.pattern);
    transition(redoNativeEdit);
    vi.advanceTimersByTime(30_000);
    expect(requests[3].options).toEqual({ replace: copy });
  });

  it.each([false, true])("reconciles a racing refresh and keeps a reselected name (confirmed conflict: %s)", async conflict => {
    const related = record(createPilotPattern("Other"), "other");
    const added = record(createPilotPattern("Added"), "added");
    const { lifecycle, requests, edit, session, store } = fixture([related]);
    lifecycle.createPattern(base);
    edit();
    lifecycle.requestSave();
    const saved = record(requests[0].pattern, "saved");
    const latest = [related, added, conflict ? record(base, "external") : saved];
    store(latest);
    lifecycle.libraryChanged();
    lifecycle.select("Added");
    lifecycle.select("Other");
    await requests[0].succeed(saved, [related, saved]);
    expect(lifecycle.getSnapshot().library.patterns).toEqual(latest);
    expect(lifecycle.getSnapshot().selectedName).toBe("Other");
    expect(lifecycle.getSnapshot().revisionCurrent).toBe(!conflict);
    expect(session().canSaveCopy).toBe(conflict);
  });

  it.each([false, true])("checks the observed revision against a delayed replacement (superseded: %s)", async superseded => {
    const original = record(base, "original");
    const { lifecycle, requests, edit, session, store } = fixture([original]);
    edit();
    lifecycle.requestSave();
    const capture = record(requests[0].pattern, "capture");
    const other = record(createPilotPattern("Other"), "other");
    const latest = [superseded ? record(base, "newer") : capture, other];
    store(latest);
    lifecycle.libraryChanged();
    expect(session().canSaveCopy).toBe(false);
    await requests[0].succeed(capture, [capture]);
    expect(session().saved).toEqual(capture);
    expect(session().canSaveCopy).toBe(superseded);
    expect(lifecycle.getSnapshot().library.patterns).toEqual(latest);
    expect(lifecycle.getSnapshot().revisionCurrent).toBe(!superseded);
  });

  it("ignores a retired timer and old gesture callbacks after session replacement", () => {
    const { lifecycle, requests, session, edit, alarms } = fixture([record(base, "original")]);
    edit();
    const oldId = session().id;
    const obsolete = alarms.at(-1)!;
    lifecycle.openSelected();
    edit("#abcdef");
    lifecycle.setGesture(oldId, "canvas", true);
    vi.setSystemTime(Date.now() + 30_000);
    obsolete();
    expect(requests).toHaveLength(0);
    lifecycle.checkOverdue();
    expect(requests[0].pattern.swatches).toEqual({ A: "#abcdef" });
  });

  it("pauses for Restore, guards replacement in flight, and keeps the reviewed revision", async () => {
    const original = record(base, "original");
    const { lifecycle, requests, session, edit, store } = fixture([original]);
    edit();
    lifecycle.beginRestore();
    vi.advanceTimersByTime(35_000);
    expect(requests).toHaveLength(0);
    const reviewed = lifecycle.getSnapshot().restoreLibrary![0];
    const latest = record(base, "external");
    store([latest]);
    lifecycle.libraryChanged();
    lifecycle.restorePattern(base, latest);
    expect(requests).toHaveLength(0);
    lifecycle.restorePattern(base, reviewed);
    expect(requests[0].options).toEqual({ replace: original });
    const id = session().id;
    lifecycle.createPattern(createPilotPattern("Blocked"));
    lifecycle.openSelected();
    lifecycle.cancelRestore();
    await requests[0].fail(new NativePatternConflict("Changed"));
    expect(lifecycle.getSnapshot().restoreLibrary).toEqual([latest]);
    expect(session().id).toBe(id);
    expect(session().pattern.swatches).toEqual({ A: "#123456" });
    expect(session().canSaveCopy).toBe(true);
    lifecycle.cancelRestore();
    vi.advanceTimersByTime(0);
    expect(requests).toHaveLength(1);
  });

  it("starts a fresh restored session and verifies it against the refreshed library", async () => {
    const original = record(base, "original");
    const { lifecycle, requests, session, edit, store } = fixture([original]);
    edit();
    const id = session().id;
    lifecycle.beginRestore();
    const restored = record(createPilotPattern("Backup"), "restored");
    lifecycle.restorePattern(restored.pattern);
    expect(requests[0].options).toEqual({ copy: true });
    const other = record(createPilotPattern("Other"), "other");
    store([original, other, restored]);
    lifecycle.libraryChanged();
    await requests[0].succeed(restored, [original, restored]);
    expect(lifecycle.getSnapshot().library.patterns).toEqual([original, other, restored]);
    expect(lifecycle.getSnapshot().selectedName).toBe("Backup");
    expect(lifecycle.getSnapshot().restoreLibrary).toBeUndefined();
    expect(session().id).not.toBe(id);
    expect(session().undo).toBeUndefined();
    expect(lifecycle.getSnapshot().revisionCurrent).toBe(true);
    vi.advanceTimersByTime(31_000);
    expect(requests).toHaveLength(1);
  });

  it("publishes an upgraded session against the latest library after a refresh", async () => {
    const legacy = { ...base, geometry: legacyPilotPatternGeometry };
    const original = { ...record(legacy, "legacy"), version: 1 } as const;
    const { lifecycle, requests, session, edit, store } = fixture([original]);
    edit();
    const id = session().id;
    lifecycle.upgradePattern();
    expect(requests[0].options).toEqual({ copy: true, upgradeFrom: original });
    await requests[0].fail(new Error("Write rejected"));
    expect(session().id).toBe(id);
    expect(session().undo).toBeDefined();
    lifecycle.upgradePattern();
    const upgraded = record({ ...requests[1].pattern, name: "Pilot (upgraded)", geometry: pilotPatternGeometry }, "upgraded");
    const other = record(createPilotPattern("Other"), "other");
    store([original, upgraded, other]);
    lifecycle.libraryChanged();
    lifecycle.select("Other");
    await requests[1].succeed(upgraded, [original, upgraded]);
    expect(lifecycle.getSnapshot().library.patterns).toEqual([original, upgraded, other]);
    expect(lifecycle.getSnapshot().selectedName).toBe("Other");
    expect(session().id).not.toBe(id);
    expect(session().undo).toBeUndefined();
    expect(lifecycle.getSnapshot().revisionCurrent).toBe(true);
  });
});
