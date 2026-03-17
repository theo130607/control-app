import React, { useEffect, useMemo, useState } from "react";
import { ACTIONS } from "../app/reducer";
import { openEvents, formatCompactDate, formatCompactTime } from "../app/selectors";

const RESOLVE_MS = 120;

export default function OpenSessionsScreen({ state, dispatch }) {
  const unresolved = useMemo(() => {
    return openEvents(state.events)
      .slice()
      .sort((a, b) => (a.startTs || 0) - (b.startTs || 0));
  }, [state.events]);

  const count = unresolved.length;

  const active = count > 0 ? unresolved[0] : null;
  const nextCard = count > 1 ? unresolved[1] : null;

  const statusLabel =
    active && active.exitType === "early_exit" ? "EARLY EXIT" : "FULL SESSION";

  const nextStatusLabel =
    nextCard && nextCard.exitType === "early_exit" ? "EARLY EXIT" : "FULL SESSION";

  const [now, setNow] = useState(() => Date.now());
  const [flashType, setFlashType] = useState(null);
  const [isResolving, setIsResolving] = useState(false);

  useEffect(() => {
    if (!active) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [active?.id]);

  useEffect(() => {
    setFlashType(null);
    setIsResolving(false);
  }, [active?.id]);

  const locked =
    !!active &&
    typeof active.reportAvailableAt === "number" &&
    now < active.reportAvailableAt;

  const lockInfo = useMemo(() => {
    if (!locked || !active || typeof active.reportAvailableAt !== "number") {
      return { label: null, time: null };
    }

    const remaining = Math.max(0, active.reportAvailableAt - now);
    const min = Math.floor(remaining / 60000);
    const sec = Math.floor((remaining % 60000) / 1000);

    const mm = String(min).padStart(2, "0");
    const ss = String(sec).padStart(2, "0");

    return { label: "REPORT LOCKED ·", time: `${mm}:${ss}` };
  }, [locked, active, now]);

  function handleResolve(outcome) {
    if (!active || locked || isResolving) return;

    setIsResolving(true);
    setFlashType(outcome);

    window.setTimeout(() => {
      dispatch({
        type: ACTIONS.RESOLVE_EVENT,
        payload: { id: active.id, outcome },
      });
    }, RESOLVE_MS);
  }

  const stackClassName = [
    "eventStackInner",
    count >= 2 ? "hasNext" : "",
    count >= 3 ? "hasEdge2" : "",
    count >= 4 ? "hasEdge3" : "",
    isResolving ? "isResolving" : "",
    flashType === "held" ? "isHeld" : "",
    flashType === "lost" ? "isLost" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className="screen openSessionsScreen">
      <div className="analysisHeader">
        <div className="analysisTitle">OPEN</div>
        <div className="analysisPeriod">{count}</div>
      </div>

      {count === 0 ? (
        <div className="analysisEmpty">NO OPEN SESSIONS.</div>
      ) : (
        <div className="eventStackContainer" aria-label="Open sessions stack">
          <div className={stackClassName}>
            {count >= 4 && <div className="edge3" aria-hidden="true" />}
            {count >= 3 && <div className="edge2" aria-hidden="true" />}

            {nextCard && (
              <div className="openCard openCardNext" aria-hidden="true">
                <div className="openPrimary">
                  {formatCompactDate(nextCard.startTs)} · {formatCompactTime(nextCard.startTs)}
                </div>

                <div className="openMeta">{nextStatusLabel}</div>
              </div>
            )}

            <div className="openCard openCardTop" role="group" aria-label="Active open session">
              <div className="openPrimary">
                {formatCompactDate(active.startTs)} · {formatCompactTime(active.startTs)}
              </div>

              <div className="openMeta">{statusLabel}</div>

              {locked && lockInfo.label && (
                <div className="openLock" aria-live="polite">
                  <span className="openLockLabel">{lockInfo.label}</span>{" "}
                  <span className="openLockTime">{lockInfo.time}</span>
                </div>
              )}

              <div className="openActions" aria-label="Resolve outcome" data-no-swipe>
                <button
                  type="button"
                  className="openAction openActionHold"
                  disabled={locked || isResolving}
                  onClick={() => handleResolve("held")}
                >
                  RESISTED
                </button>

                <span className="openSep" aria-hidden="true">
                  |
                </span>

                <button
                  type="button"
                  className="openAction openActionLose"
                  disabled={locked || isResolving}
                  onClick={() => handleResolve("lost")}
                >
                  GAVE IN
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}