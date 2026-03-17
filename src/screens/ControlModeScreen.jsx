import React, { useEffect, useRef, useState } from "react";
import { ACTIONS } from "../app/reducer";
import { DURATIONS } from "../app/constants";
import { Haptics, ImpactStyle } from "@capacitor/haptics";
import { Capacitor } from "@capacitor/core";

export default function ControlModeScreen({ state, dispatch }) {
  const a = state.active;

  const DURATION_MS = (DURATIONS?.CONTROL_SEC ?? 60) * 1000;

  const [proceedEnabled, setProceedEnabled] = useState(false);
  const timeoutRef = useRef(null);
  const intervalRef = useRef(null);

  useEffect(() => {
    // Always clear timers on effect re-run
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    if (intervalRef.current) clearInterval(intervalRef.current);
    timeoutRef.current = null;
    intervalRef.current = null;

    // If no active session, ensure button is off and exit
    if (!a) {
      setProceedEnabled(false);
      return;
    }

    setProceedEnabled(false);

    const startTs =
      typeof a.controlStartTs === "number" && a.controlStartTs > 0
        ? a.controlStartTs
        : Date.now();

    const tick = () => {
      if (Date.now() - startTs >= DURATION_MS) setProceedEnabled(true);
    };

    const remaining = Math.max(0, DURATION_MS - (Date.now() - startTs));
    timeoutRef.current = setTimeout(() => setProceedEnabled(true), remaining);

    intervalRef.current = setInterval(tick, 250);
    tick();

    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      if (intervalRef.current) clearInterval(intervalRef.current);
      timeoutRef.current = null;
      intervalRef.current = null;
    };
  }, [a?.controlStartTs, DURATION_MS, !!a]);

  useEffect(() => {
    if (!proceedEnabled) return;
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  }, [proceedEnabled]);

const onProceed = async () => {
  if (!proceedEnabled) return;

  if (Capacitor.isNativePlatform()) {
    await Haptics.impact({ style: ImpactStyle.Light });
  }

  dispatch?.({
    type: ACTIONS.CONTROL_FINISHED,
    payload: { transferStartTs: Date.now() },
  });
};

  // IMPORTANT: return null only AFTER hooks
  if (!a) return null;

  return (
    <div className="screen controlModeState">
      

      <div className="controlCenter" aria-hidden="true">
        <div className="controlMain">CONTROL ENGAGED</div>
        <div className="controlSub">SEPARATE MOMENT</div>
      </div>

      <div className="controlBottom">
        {proceedEnabled ? (
          <button type="button" className="proceedText" onClick={onProceed}>
            PROCEED
          </button>
        ) : null}
      </div>

      {!proceedEnabled ? <div className="controlLockLayer" aria-hidden="true" /> : null}
    </div>
  );
}