import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { hasNativeWorkAtRisk, sameDesign, type NativeEditingSession } from "./lib/native-editing-session";

const interval = 30_000;

function warnBeforeExit(event: BeforeUnloadEvent) {
  event.preventDefault();
  event.returnValue = true;
}

type Schedule = {
  sessionId?: number;
  busy?: boolean;
  deadline?: number;
  manual?: "save" | "copy" | "follow-up";
};

export function useNativeAutosave(
  session: NativeEditingSession | undefined,
  paused: boolean,
  save: (copy: boolean) => Promise<boolean>,
) {
  const schedule = useRef<Schedule>({});
  const [pending, setPending] = useState<NativeEditingSession["pattern"]>();
  const [canvasActive, setCanvasActive] = useState(false);
  const [slider, setSlider] = useState<number>();
  const gesture = canvasActive || slider !== undefined;
  const atRisk = !!session && hasNativeWorkAtRisk(session, pending);

  useLayoutEffect(() => {
    if (!atRisk) return;
    window.addEventListener("beforeunload", warnBeforeExit);
    return () => window.removeEventListener("beforeunload", warnBeforeExit);
  }, [atRisk]);

  useEffect(() => {
    if (slider === undefined) return;
    function release(event: PointerEvent) {
      if (event.pointerId === slider) setSlider(undefined);
    }
    function cancel() { setSlider(undefined); }
    window.addEventListener("pointerup", release);
    window.addEventListener("pointercancel", release);
    window.addEventListener("blur", cancel);
    return () => {
      window.removeEventListener("pointerup", release);
      window.removeEventListener("pointercancel", release);
      window.removeEventListener("blur", cancel);
    };
  }, [slider]);

  function requestSave(copy = false) {
    if (!session || paused || (session.canSaveCopy && !copy)) return;
    const current = schedule.current;
    if (current.busy || gesture) {
      current.manual = copy ? "copy" : current.busy ? "follow-up" : "save";
      return;
    }
    current.manual = undefined;
    current.deadline = undefined;
    current.busy = true;
    setPending(session.pattern);
    void save(copy).then(success => {
      current.busy = false;
      if (!success) {
        current.manual = undefined;
        current.deadline = Date.now() + interval;
      }
      if (current === schedule.current) setPending(undefined);
    });
  }

  // Re-arm against the original absolute deadline after each committed render.
  // During a write, edits are measured against its capture, even Undo to the old baseline.
  useLayoutEffect(() => {
    if (schedule.current.sessionId !== session?.id) schedule.current = { sessionId: session?.id };
    if (!session) return;
    const current = schedule.current;
    const baseline = pending ?? session.saved?.pattern;
    const changed = baseline && !sameDesign(session.pattern, baseline);
    if (changed) current.deadline ??= Date.now() + interval;
    else current.deadline = undefined;
    if (pending || paused || gesture) return;
    if (session.saved && !changed && current.manual === "follow-up") current.manual = undefined;
    if (session.canSaveCopy && current.manual !== "copy") {
      current.manual = undefined;
      return;
    }
    const due = current.manual ? Date.now() : current.deadline;
    if (due === undefined) return;
    const check = () => {
      if (Date.now() >= due && !current.busy) requestSave(current.manual === "copy");
    };
    const timer = window.setTimeout(check, Math.max(0, due - Date.now()));
    document.addEventListener("visibilitychange", check);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", check);
    };
  });

  return { atRisk, requestSave, setCanvasActive, setSlider };
}
