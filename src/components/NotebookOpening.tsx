import { useEffect, useState } from "react";

const OPENED_KEY = "cnNotebookOpened";
/** Cover stays shut for a beat so the title can be read, then swings open. */
const HOLD_MS = 700;
const OPEN_MS = 1500;

type Phase = "closed" | "opening" | "done";

function shouldPlay(): boolean {
  try {
    if (sessionStorage.getItem(OPENED_KEY)) return false;
  } catch {
    // Storage blocked: just play the animation every time.
  }
  return !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function markPlayed() {
  try {
    sessionStorage.setItem(OPENED_KEY, "1");
  } catch {
    // Not critical.
  }
}

/**
 * A notebook cover that swings open to reveal the dashboard. It plays once each time CloudNotes
 * is opened in a browser tab (not on every reload), is skipped for people who prefer reduced
 * motion, and can be skipped with a click or key press.
 */
export function NotebookOpening({ name }: { name: string }) {
  const [phase, setPhase] = useState<Phase>(() => (shouldPlay() ? "closed" : "done"));

  useEffect(() => {
    if (phase === "done") return;
    markPlayed();
    const open = window.setTimeout(() => setPhase("opening"), HOLD_MS);
    const finish = window.setTimeout(() => setPhase("done"), HOLD_MS + OPEN_MS + 150);
    const skip = () => setPhase("done");
    window.addEventListener("keydown", skip);
    return () => {
      window.clearTimeout(open);
      window.clearTimeout(finish);
      window.removeEventListener("keydown", skip);
    };
  }, [phase === "done"]); // eslint-disable-line react-hooks/exhaustive-deps

  if (phase === "done") return null;

  return (
    <div
      className="nb-stage"
      data-phase={phase}
      data-testid="notebook-opening"
      role="presentation"
      onClick={() => setPhase("done")}
    >
      <div className="nb-cover">
        {/* Outside of the cover */}
        <div className="nb-face nb-front">
          <div className="nb-rings" aria-hidden="true" />
          <div className="nb-label">
            <p className="nb-hand nb-title">CloudNotes</p>
            <p className="nb-subject">Study Notes</p>
            <p className="nb-owner">
              <span>Name:</span>
              <span className="nb-hand nb-owner-name">{name}</span>
            </p>
          </div>
          <span className="nb-band" aria-hidden="true" />
        </div>
        {/* Inside of the cover, seen once it has swung past halfway */}
        <div className="nb-face nb-back" aria-hidden="true" />
        <div className="nb-shade" aria-hidden="true" />
      </div>
    </div>
  );
}
