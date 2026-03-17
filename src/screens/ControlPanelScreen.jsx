import React, { useRef, useState } from "react";
import { ACTIONS } from "../app/reducer";
import { Haptics, ImpactStyle } from "@capacitor/haptics";
import { Capacitor } from "@capacitor/core";

export default function ControlPanelScreen({ dispatch }) {
  const [isPressing, setIsPressing] = useState(false);
  const hasTriggeredRef = useRef(false);
  const transitionTimeoutRef = useRef(null);

  const handlePointerDown = async () => {
    if (hasTriggeredRef.current) return;
    hasTriggeredRef.current = true;

    setIsPressing(true);

    if (Capacitor.isNativePlatform()) {
      try {
        await Haptics.impact({ style: ImpactStyle.Medium });
      } catch {}
    }

    transitionTimeoutRef.current = window.setTimeout(() => {
      dispatch({ type: ACTIONS.START_CONTROL });
    }, 120);
  };

  return (
    <div className="screen startScreen">
      <div className="startCenter">
        <div className={`startEnterBlock ${isPressing ? "isPressing" : ""}`}>
          <div className="startEnterLabel" aria-hidden="true">
            STOP
          </div>

          <button
            type="button"
            className="startEnter"
            aria-label="Enter control mode"
            onPointerDown={handlePointerDown}
          />
        </div>
      </div>
    </div>
  );
}