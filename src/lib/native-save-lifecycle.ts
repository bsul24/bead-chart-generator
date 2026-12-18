import type { NativePattern } from "../types/pattern";
import {
  beginNativeSave, completeNativeSave, createNativeEditingSession, hasNativeWorkAtRisk,
  isNativeSessionDirty, sameDesign, verifyNativeRevision,
} from "./native-editing-session";
import { createNativeEditorState, updateNativeEditorSession, type NativeEditorState, type NativeEditorTransition } from "./native-editor-transitions";
import {
  findSavedNativePattern, NativeLibraryReadError, NativePatternConflict, type SavedNativePattern, type saveNativePattern,
} from "./native-pattern-library";
import { isLegacyPilotGeometry } from "./pilot-pattern-geometry";

const saveInterval = 30_000;
type WriteKind = "save" | "restore" | "upgrade";
type SaveIntent = "save" | "copy" | "follow-up";
type Gesture = "canvas" | "slider";
type Library = { patterns: SavedNativePattern[]; readFailed: boolean; stale?: boolean };
type WriteResult = Awaited<ReturnType<typeof saveNativePattern>>;
type WriteFailure = { reason: "read" | "conflict" | "write"; detail?: string };
type Snapshot = Readonly<{
  editor?: NativeEditorState;
  library: Library;
  selectedName: string;
  creatingAnother: boolean;
  restoreLibrary?: SavedNativePattern[];
  writing?: WriteKind;
  atRisk: boolean;
  revisionCurrent: boolean;
  message: string;
}>;
type Dependencies = {
  read: () => SavedNativePattern[];
  write: typeof saveNativePattern;
  clock: {
    now: () => number;
    after: (delay: number, check: () => void) => () => void;
  };
};

export function createNativeSaveLifecycle({ read, write, clock }: Dependencies) {
  let state: Snapshot = {
    library: readLibrary(), selectedName: "", creatingAnother: false, atRisk: false, revisionCurrent: false, message: "",
  };
  let nextSessionId = 0;
  let selectionVersion = 0;
  let refreshVersion = 0;
  let activeWrite: { kind: WriteKind; capture?: NativePattern } | undefined;
  let deadline: number | undefined;
  let intent: SaveIntent | undefined;
  let timer: { due: number; cancel: () => void } | undefined;
  const gestures = new Set<Gesture>();
  const listeners = new Set<() => void>();

  function readLibrary(): Library {
    try {
      return { patterns: read(), readFailed: false };
    } catch {
      return { patterns: [], readFailed: true };
    }
  }

  function refresh() {
    refreshVersion++;
    const latest = readLibrary();
    state = { ...state, library: latest.readFailed ? { ...state.library, readFailed: true } : latest };
    const editor = state.editor;
    if (editor && !latest.readFailed) {
      state = { ...state, editor: updateNativeEditorSession(editor, session =>
        verifyNativeRevision(session, findSavedNativePattern(latest.patterns, session.pattern.name))) };
    }
    return latest;
  }

  function publish() {
    const { editor, library } = state;
    const session = editor?.session;
    const baseline = activeWrite?.capture ?? session?.saved?.pattern;
    if (session && baseline && !sameDesign(session.pattern, baseline)) deadline ??= clock.now() + saveInterval;
    else deadline = undefined;
    state = {
      ...state,
      writing: activeWrite?.kind,
      atRisk: !!session && hasNativeWorkAtRisk(session, activeWrite?.capture),
      revisionCurrent: !!session?.saved && !session.canSaveCopy && !library.stale && !library.readFailed &&
        findSavedNativePattern(library.patterns, session.pattern.name)?.revision === session.saved.revision,
    };
    armTimer();
    for (const listener of listeners) listener();
  }

  function cancelTimer() {
    const previous = timer;
    timer = undefined;
    previous?.cancel();
  }

  function reconcileSaveSchedule() {
    const session = state.editor?.session;
    if (!listeners.size || !session || activeWrite || gestures.size || state.creatingAnother || state.restoreLibrary) return;
    if (session.canSaveCopy && intent !== "copy") {
      intent = undefined;
      return;
    }
    if (intent === "follow-up" && session.saved && !isNativeSessionDirty(session)) intent = undefined;
    return intent ? clock.now() : deadline;
  }

  function armTimer() {
    const due = reconcileSaveSchedule();
    if (timer && timer.due === due) return;
    cancelTimer();
    if (due === undefined) return;
    const scheduled = { due, cancel: () => {} };
    timer = scheduled;
    scheduled.cancel = clock.after(Math.max(0, due - clock.now()), () => {
      if (timer !== scheduled) return;
      timer = undefined;
      checkOverdue();
    });
  }

  function checkOverdue() {
    const due = reconcileSaveSchedule();
    if (due !== undefined && clock.now() >= due) startSave(intent === "copy");
    else armTimer();
  }

  function startSession(pattern: NativePattern, saved?: SavedNativePattern) {
    cancelTimer();
    deadline = undefined;
    intent = undefined;
    gestures.clear();
    state = {
      ...state, editor: createNativeEditorState(createNativeEditingSession(++nextSessionId, pattern, saved)),
      creatingAnother: false, restoreLibrary: undefined, message: "",
    };
  }

  async function runWrite(
    kind: WriteKind, pattern: NativePattern, options: Parameters<typeof saveNativePattern>[1],
    settle: (result: WriteResult | WriteFailure) => void,
  ) {
    const owner = { kind, capture: kind === "save" ? pattern : undefined };
    const sessionId = state.editor?.session.id;
    const selectionAtStart = selectionVersion;
    const refreshAtStart = refreshVersion;
    activeWrite = owner;
    publish();
    let result: WriteResult | WriteFailure;
    try {
      result = await write(pattern, options);
    } catch (error) {
      result = error instanceof NativeLibraryReadError ? { reason: "read" }
        : error instanceof NativePatternConflict ? { reason: "conflict", detail: error.message }
        : { reason: "write" };
    }
    if (activeWrite !== owner || state.editor?.session.id !== sessionId) return;

    activeWrite = undefined;
    if ("saved" in result) {
      if (selectionAtStart === selectionVersion && (kind !== "save" || options?.copy || !state.editor?.session.saved)) {
        state = { ...state, selectedName: result.saved.pattern.name };
      }
      // Verify against the accepted revision or replacement session after a racing refresh.
      settle(result);
      if (refreshAtStart !== refreshVersion) refresh();
      else state = { ...state, library: { patterns: result.patterns, readFailed: false } };
    } else {
      if (result.reason === "read") state = { ...state, library: { ...state.library, readFailed: true } };
      else if (result.reason === "conflict" || (kind === "save" && state.library.readFailed)) refresh();
      settle(result);
    }
    publish();
  }

  function startSave(copy: boolean) {
    const editor = state.editor;
    if (!editor) return;
    const [saving, request] = beginNativeSave(editor.session, copy);
    const options = request.copy ? { copy: true } as const
      : request.replace && !isNativeSessionDirty(editor.session) ? { replace: request.replace, verifyOnly: true } as const
      : { replace: request.replace };
    intent = undefined;
    deadline = undefined;
    state = { ...state, editor: updateNativeEditorSession(editor, () => saving), message: "" };
    void runWrite("save", request.pattern, options, result => {
      const current = state.editor!;
      if ("reason" in result) {
        intent = undefined;
        // Only a failed ordinary save of an eligible dirty saved Pattern has a timed retry.
        // A copy failure retains the previous baseline and conflict.
        deadline = !copy && current.session.saved ? clock.now() + saveInterval : undefined;
      }
      state = { ...state, editor: updateNativeEditorSession(current, session =>
        completeNativeSave(session, request, "saved" in result ? { saved: result.saved } : { error: result.reason })) };
    });
  }

  function requestSave(copy = false) {
    const session = state.editor?.session;
    if (!session || state.creatingAnother || state.restoreLibrary || (session.canSaveCopy && !copy)) return;
    if (activeWrite && activeWrite.kind !== "save") return;
    if (activeWrite || gestures.size) {
      intent = copy ? "copy" : activeWrite ? "follow-up" : "save";
      return;
    }
    startSave(copy);
  }

  function restorePattern(pattern: NativePattern, replace?: SavedNativePattern) {
    if (activeWrite || !state.restoreLibrary) return;
    const reviewed = replace && findSavedNativePattern(state.restoreLibrary, pattern.name);
    if (replace && reviewed?.revision !== replace.revision) return;
    void runWrite("restore", pattern, reviewed ? { replace: reviewed } : { copy: true }, result => {
      if ("saved" in result) {
        startSession(result.saved.pattern, result.saved);
      } else if (result.reason === "conflict") {
        state = {
          ...state, restoreLibrary: state.library.readFailed ? state.restoreLibrary : state.library.patterns,
          message: "The saved Pattern changed. Review the current restore options and try again.",
        };
      } else {
        state = { ...state, message: result.reason === "read"
          ? "Could not verify the saved revision. Check browser storage and retry Restore."
          : "Could not restore the Pattern. Check that browser storage is available, then try restoring again." };
      }
    });
  }

  function upgradePattern() {
    const session = state.editor?.session;
    if (activeWrite || state.creatingAnother || state.restoreLibrary || !session?.saved ||
        !isLegacyPilotGeometry(session.saved.pattern.geometry)) return;
    state = { ...state, message: "" };
    void runWrite("upgrade", session.pattern, { copy: true, upgradeFrom: session.saved }, result => {
      if ("saved" in result) startSession(result.saved.pattern, result.saved);
      else if (result.reason !== "read") {
        state = { ...state, message: result.reason === "conflict" ? result.detail ?? ""
          : "Could not save the upgraded copy. Your edits are still open. Check browser storage, then try Upgrade as a copy again." };
      }
    });
  }

  return {
    getSnapshot: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      armTimer();
      return () => {
        listeners.delete(listener);
        if (!listeners.size) cancelTimer();
      };
    },
    transition(sessionId: number | undefined, transitionEditor: NativeEditorTransition) {
      const editor = state.editor;
      if (!editor || editor.session.id !== sessionId) return;
      const updated = transitionEditor(editor);
      if (updated === editor) return;
      state = { ...state, editor: updated };
      publish();
    },
    setGesture(sessionId: number | undefined, gesture: Gesture, active: boolean) {
      if (sessionId === undefined || sessionId !== state.editor?.session.id) return;
      if (active) gestures.add(gesture);
      else gestures.delete(gesture);
      // Let the release event commit a stroke or the final slider value before saving.
      armTimer();
    },
    checkOverdue,
    requestSave,
    refreshLibrary() {
      const latest = refresh();
      publish();
      return latest;
    },
    libraryChanged() {
      if (state.editor?.session.saved) refresh();
      else {
        refreshVersion++;
        state = { ...state, library: { ...state.library, stale: true } };
      }
      publish();
    },
    select(name: string) {
      selectionVersion++;
      state = { ...state, selectedName: name };
      publish();
    },
    openSelected() {
      if (activeWrite || !state.selectedName) return;
      const latest = refresh();
      if (!latest.readFailed) {
        const saved = findSavedNativePattern(latest.patterns, state.selectedName);
        if (saved) startSession(saved.pattern, saved);
        else state = { ...state, message: "This Pattern is no longer in the library. Choose another saved Pattern." };
      }
      publish();
    },
    setCreatingAnother(creatingAnother: boolean) {
      if (activeWrite) return;
      state = { ...state, creatingAnother };
      publish();
    },
    createPattern(pattern: NativePattern) {
      if (activeWrite || state.restoreLibrary) return;
      startSession(pattern);
      publish();
    },
    beginRestore() {
      if (activeWrite) return;
      const latest = refresh();
      state = { ...state, message: "", restoreLibrary: latest.readFailed ? undefined : latest.patterns };
      publish();
    },
    cancelRestore() {
      if (activeWrite) return;
      state = { ...state, message: "", restoreLibrary: undefined };
      publish();
    },
    clearMessage() {
      state = { ...state, message: "" };
      publish();
    },
    restorePattern,
    upgradePattern,
  };
}
