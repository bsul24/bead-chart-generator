import type { NativePattern } from "../types/pattern";
import { readNativeArtworkSettings, sameNativeArtworkSettings } from "./native-artwork-settings";
import type { SavedNativePattern } from "./native-pattern-library";

type HistoryEntry = {
  pattern: NativePattern;
  previous?: HistoryEntry;
  group?: { id: symbol; saveRequest: number; priorRedo?: HistoryEntry };
};

export type NativeEditingSession = Readonly<{
  id: number;
  initial: NativePattern;
  pattern: NativePattern;
  beadAssignmentRevision: number;
  saved?: SavedNativePattern;
  undo?: HistoryEntry;
  redo?: HistoryEntry;
  saveIdentity: symbol;
  lastSaveRequest: number;
  acceptedSave: number;
  pendingReplacement?: { observedRevision?: string };
  saveFeedback?: { request: number; copy: boolean; error?: "conflict" | "write" };
  canSaveCopy: boolean;
}>;

export function createNativeEditingSession(id: number, pattern: NativePattern, saved?: SavedNativePattern): NativeEditingSession {
  return { id, initial: pattern, pattern, beadAssignmentRevision: 0, saved, saveIdentity: Symbol(), lastSaveRequest: 0, acceptedSave: 0, canSaveCopy: false };
}

function sameAssignments(a: NativePattern["swatches"], b: NativePattern["swatches"]) {
  if (a === b) return true;
  for (const key in a) {
    if (!Object.hasOwn(b, key) || a[key] !== b[key]) return false;
  }
  for (const key in b) {
    if (!Object.hasOwn(a, key)) return false;
  }
  return true;
}

function sameBeadAssignments(a: NativePattern, b: NativePattern) {
  return a.indicatorBeadLetter === b.indicatorBeadLetter && sameAssignments(a.paint, b.paint);
}

function sameDesignSettings(a: NativePattern, b: NativePattern) {
  return a.geometry === b.geometry &&
    a.showFirstRowMarker === b.showFirstRowMarker &&
    sameNativeArtworkSettings(a.artworkSettings, b.artworkSettings) &&
    sameAssignments(a.swatches, b.swatches);
}

export function sameDesign(a: NativePattern, b: NativePattern) {
  return a === b || (sameDesignSettings(a, b) && sameBeadAssignments(a, b));
}

function committedPatternFields(
  session: NativeEditingSession,
  pattern: NativePattern,
  sameBeads = sameBeadAssignments(session.pattern, pattern),
) {
  return {
    saveFeedback: feedbackForDesign(session, pattern),
    pattern,
    // Undo and Redo also advance this revision, so old selections cannot reappear.
    beadAssignmentRevision: session.beadAssignmentRevision + Number(!sameBeads),
  };
}

function feedbackForDesign(session: NativeEditingSession, pattern: NativePattern) {
  if (session.saveFeedback?.error === "write" && !session.canSaveCopy &&
    session.saved && sameDesign(pattern, session.saved.pattern)) {
    // Keep the request order so an older completion cannot restore stale feedback.
    return { ...session.saveFeedback, error: undefined };
  }
  return session.saveFeedback;
}

export function verifyNativeRevision(session: NativeEditingSession, stored?: SavedNativePattern): NativeEditingSession {
  if (!session.saved || session.canSaveCopy || stored?.revision === session.saved.revision) return session;
  // A refresh can see the write before its result identifies the new revision.
  // Deletion or two different new revisions cannot be explained by this one write.
  const pending = session.pendingReplacement;
  if (pending && stored && (!pending.observedRevision || pending.observedRevision === stored.revision)) {
    return { ...session, pendingReplacement: { observedRevision: stored.revision } };
  }
  return {
    ...session, canSaveCopy: true,
    saveFeedback: { request: session.lastSaveRequest, copy: false, error: "conflict" },
  };
}

export function hasNativeWorkAtRisk({ pattern, saved, initial }: NativeEditingSession, pending?: NativePattern) {
  return !sameDesign(pattern, saved?.pattern ?? initial) || Boolean(pending && !sameDesign(pattern, pending));
}

export function isNativeSessionDirty({ pattern, saved }: NativeEditingSession) {
  return !saved || !sameDesign(pattern, saved.pattern);
}

export function commitNativeEdit(session: NativeEditingSession, edit: (pattern: NativePattern) => NativePattern, group?: symbol): NativeEditingSession {
  const edited = withName(edit(session.pattern), session.pattern.name);
  if (edited === session.pattern) return session;
  let pattern = edited;
  const previousSettings = session.pattern.artworkSettings;
  const nextSettings = edited.artworkSettings;
  if (nextSettings !== previousSettings) {
    const validated = readNativeArtworkSettings(nextSettings);
    pattern = { ...edited, artworkSettings: {
      ...validated,
      visualPreview: nextSettings.visualPreview === previousSettings.visualPreview ? previousSettings.visualPreview : validated.visualPreview,
      chartLayout: nextSettings.chartLayout === previousSettings.chartLayout ? previousSettings.chartLayout : validated.chartLayout,
      sectionSettings: nextSettings.sectionSettings === previousSettings.sectionSettings ? previousSettings.sectionSettings : validated.sectionSettings,
    } };
  }
  const sameBeads = sameBeadAssignments(session.pattern, pattern);
  if (sameBeads && sameDesignSettings(session.pattern, pattern)) return session;
  const currentUndo = session.undo;
  const activeGroup = currentUndo?.group;
  const continuing = group !== undefined && activeGroup?.id === group && activeGroup.saveRequest === session.lastSaveRequest
    ? currentUndo : undefined;
  const fields = committedPatternFields(session, pattern, sameBeads);
  if (continuing && sameDesign(pattern, continuing.pattern)) {
    return { ...session, ...fields, undo: continuing.previous, redo: continuing.group?.priorRedo };
  }
  // Once another edit starts, the preceding drag can no longer return to its start.
  const previous = currentUndo && activeGroup ? { pattern: currentUndo.pattern, previous: currentUndo.previous } : currentUndo;
  return {
    ...session,
    ...fields,
    undo: continuing ?? {
      pattern: session.pattern, previous,
      group: group === undefined ? undefined : { id: group, saveRequest: session.lastSaveRequest, priorRedo: session.redo },
    },
    redo: undefined,
  };
}

function withName(pattern: NativePattern, name: string) {
  return pattern.name === name ? pattern : { ...pattern, name };
}

export function undoNativeEdit(session: NativeEditingSession): NativeEditingSession {
  if (!session.undo) return session;
  return {
    ...session,
    ...committedPatternFields(session, withName(session.undo.pattern, session.pattern.name)),
    undo: session.undo.previous,
    redo: { pattern: session.pattern, previous: session.redo },
  };
}

export function redoNativeEdit(session: NativeEditingSession): NativeEditingSession {
  if (!session.redo) return session;
  return {
    ...session,
    ...committedPatternFields(session, withName(session.redo.pattern, session.pattern.name)),
    undo: { pattern: session.pattern, previous: session.undo },
    redo: session.redo.previous,
  };
}

type NativeSaveRequest = Readonly<{
  identity: symbol;
  order: number;
  pattern: NativePattern;
  replace?: SavedNativePattern;
  copy: boolean;
}>;

type NativeSaveResult = { saved: SavedNativePattern } | { error: "conflict" | "write" | "read" };

export function beginNativeSave(session: NativeEditingSession, copy = false): [NativeEditingSession, NativeSaveRequest] {
  const order = session.lastSaveRequest + 1;
  return [
    { ...session, lastSaveRequest: order, pendingReplacement: !copy && session.saved && isNativeSessionDirty(session) ? {} : undefined },
    { identity: session.saveIdentity, order, pattern: session.pattern, replace: copy ? undefined : session.saved, copy },
  ];
}

export function completeNativeSave(
  session: NativeEditingSession,
  request: NativeSaveRequest,
  result: NativeSaveResult,
): NativeEditingSession {
  if (request.identity !== session.saveIdentity) return session;
  const pending = request.order === session.lastSaveRequest ? session.pendingReplacement : undefined;
  const observed = pending?.observedRevision;
  const mismatch = observed !== undefined && (!("saved" in result) || observed !== result.saved.revision);
  const error = mismatch ? "conflict" : "error" in result ? result.error : undefined;
  let updated = pending ? { ...session, pendingReplacement: undefined } : session;

  // A newer failure controls feedback but does not supersede a successful write.
  if ("saved" in result && request.order > session.acceptedSave) {
    const name = request.copy ? result.saved.pattern.name : request.pattern.name;
    updated = {
      ...updated,
      pattern: withName(session.pattern, name),
      saved: { ...result.saved, pattern: withName(request.pattern, name) },
      acceptedSave: request.order,
      saveIdentity: request.copy ? Symbol() : session.saveIdentity,
    };
  }
  if (error !== "read" && request.order > (session.saveFeedback?.request ?? 0)) {
    updated = {
      ...updated,
      saveFeedback: { request: request.order, copy: request.copy, error },
      canSaveCopy: error === "conflict" || (error === "write" && session.canSaveCopy),
    };
  }
  const feedback = feedbackForDesign(updated, updated.pattern);
  return feedback === updated.saveFeedback ? updated : { ...updated, saveFeedback: feedback };
}
