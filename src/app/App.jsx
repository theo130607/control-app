import React, { useEffect, useMemo, useReducer, useRef, useState } from "react";
import { reducer, initialState, ACTIONS } from "./reducer";
import { SCREENS } from "./constants";
import { loadEvents, saveEvents } from "./storage";
import { App as CapacitorApp } from "@capacitor/app";

import ControlPanelScreen from "../screens/ControlPanelScreen.jsx";
import DashboardScreen from "../screens/DashboardScreen.jsx";
import TransferScreen from "../screens/TransferScreen.jsx";
import OpenSessionsScreen from "../screens/OpenSessionsScreen.jsx";
import SettingsScreen from "../screens/SettingsScreen.jsx";

/*
  Reihenfolge:
  OPEN | PANEL | DASHBOARD | SETTINGS
*/
const SWIPE_SCREENS = [
  SCREENS.OPEN,
  SCREENS.PANEL,
  SCREENS.DASHBOARD,
  SCREENS.SETTINGS,
];

/* =========================
   Swipe tuning
   ========================= */

const EDGE_RESISTANCE = 0.34;

const AXIS_LOCK_PX = 10;
const TAP_SLOP_PX = 10;
const AXIS_DOMINANCE_RATIO = 1.12;

const SNAP_DISTANCE_RATIO = 0.20;
const MIN_FLING_VELOCITY = 0.22;

/*
  EIN zentraler Regler:
  konstante Geschwindigkeit nach pointerup
  kleiner = langsamer
  größer = schneller
*/
const RELEASE_SPEED_PX_PER_MS = 1.9;

/*
  Nur Sicherheitsgrenzen, damit es nie absurd kurz/lang wird
*/
const MIN_RELEASE_MS = 180;
const MAX_RELEASE_MS = 420;

const RELEASE_EASING = "linear";

function shouldIgnoreSwipeStart(target) {
  if (!(target instanceof Element)) return false;
  return !!target.closest("[data-no-swipe]");
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function applyEdgeResistance(dx, width) {
  const direction = Math.sign(dx);
  const distance = Math.abs(dx);
  const normalized = distance / Math.max(width, 1);
  const resisted = distance / (1 + normalized * (1 / EDGE_RESISTANCE));
  return resisted * direction;
}

export default function App() {
  const [state, dispatch] = useReducer(reducer, initialState);
  const [hydrated, setHydrated] = useState(false);
  const [snapIndex, setSnapIndex] = useState(null);

  const trackRef = useRef(null);
  const viewportRef = useRef(null);
  const snapTimeoutRef = useRef(null);
  const rafRef = useRef(null);

  const hasSeenFirstAppStateEventRef = useRef(false);
  const wasInBackgroundRef = useRef(false);
  const currentScreenRef = useRef(initialState.ui.screen);
  const currentOffsetRef = useRef(0);

  const pointerStateRef = useRef({
    active: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    startTime: 0,
    lastTime: 0,
    axis: null,
    dx: 0,
    dy: 0,
    isSwipe: false,
    suppressClick: false,
    startScreen: null,
  });

  const renderOffsetRef = useRef(0);
  const currentIndexRef = useRef(0);

  useEffect(() => {
    const events = loadEvents();
    dispatch({ type: ACTIONS.LOAD_EVENTS, payload: events });

    const transferStart = localStorage.getItem("transfer_black_start");
    if (transferStart) {
      dispatch({ type: ACTIONS.TRANSFER_DONE });
      localStorage.removeItem("transfer_black_start");
    } else {
      // wichtig: beim normalen Start immer auf PANEL
      dispatch({ type: ACTIONS.GO_PANEL });
    }

    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    saveEvents(state.events);
  }, [hydrated, state.events]);

  useEffect(() => {
    currentScreenRef.current = state.ui.screen;
  }, [state.ui.screen]);

  useEffect(() => {
    const isSwipeScreen = SWIPE_SCREENS.includes(state.ui.screen);

    if (isSwipeScreen) return;

    if (snapTimeoutRef.current) {
      window.clearTimeout(snapTimeoutRef.current);
      snapTimeoutRef.current = null;
    }

    if (rafRef.current) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    setSnapIndex(null);

    const suppressClick = pointerStateRef.current.suppressClick;
    pointerStateRef.current = {
      active: false,
      pointerId: null,
      startX: 0,
      startY: 0,
      lastX: 0,
      lastY: 0,
      startTime: 0,
      lastTime: 0,
      axis: null,
      dx: 0,
      dy: 0,
      isSwipe: false,
      suppressClick,
      startScreen: null,
    };
  }, [state.ui.screen]);

  useEffect(() => {
    const listenerPromise = CapacitorApp.addListener(
      "appStateChange",
      ({ isActive }) => {
        if (!hasSeenFirstAppStateEventRef.current) {
          hasSeenFirstAppStateEventRef.current = true;
          wasInBackgroundRef.current = !isActive;
          return;
        }

        if (!isActive) {
          wasInBackgroundRef.current = true;
          return;
        }

        if (isActive && wasInBackgroundRef.current) {
          wasInBackgroundRef.current = false;

          const transferStart = localStorage.getItem("transfer_black_start");
          if (transferStart) {
            dispatch({ type: ACTIONS.TRANSFER_DONE });
            localStorage.removeItem("transfer_black_start");
          }
        }
      }
    );

    return () => {
      listenerPromise.then((listener) => listener.remove());
    };
  }, []);

  useEffect(() => {
    return () => {
      if (snapTimeoutRef.current) {
        window.clearTimeout(snapTimeoutRef.current);
      }
      if (rafRef.current) {
        window.cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  const currentIndex = useMemo(() => {
    return SWIPE_SCREENS.indexOf(state.ui.screen);
  }, [state.ui.screen]);

  const canSwipe = currentIndex !== -1;

  useEffect(() => {
    currentIndexRef.current = currentIndex;
  }, [currentIndex]);

  const viewportWidth = () => {
    if (viewportRef.current) {
      return viewportRef.current.clientWidth || window.innerWidth;
    }
    return window.innerWidth;
  };

  const goToScreen = (screen) => {
    switch (screen) {
      case SCREENS.OPEN:
        dispatch({ type: ACTIONS.GO_OPEN });
        return;
      case SCREENS.PANEL:
        dispatch({ type: ACTIONS.GO_PANEL });
        return;
      case SCREENS.DASHBOARD:
        dispatch({ type: ACTIONS.GO_DASHBOARD });
        return;
      case SCREENS.SETTINGS:
        dispatch({ type: ACTIONS.GO_SETTINGS });
        return;
      default:
        return;
    }
  };

  const applyTrackTransform = (offsetPx, transitionMs = 0, easing = RELEASE_EASING) => {
    const track = trackRef.current;
    if (!track) return;

    track.style.transition =
      transitionMs > 0 ? `transform ${transitionMs}ms ${easing}` : "none";

    track.style.transform = `translate3d(${offsetPx}px, 0, 0)`;
    currentOffsetRef.current = offsetPx;
  };

  const scheduleTrackRender = () => {
    if (rafRef.current) return;

    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = null;
      applyTrackTransform(renderOffsetRef.current, 0);
    });
  };

  const setTrackToIndex = (index, transitionMs = 0, easing = RELEASE_EASING) => {
    const width = viewportWidth();
    const offset = -(index * width);
    renderOffsetRef.current = offset;
    applyTrackTransform(offset, transitionMs, easing);
  };

  useEffect(() => {
    if (!canSwipe) return;
    if (snapIndex !== null) return;
    setTrackToIndex(currentIndex, 0);
  }, [currentIndex, canSwipe, snapIndex]);

  const resetPointerState = () => {
    const suppressClick = pointerStateRef.current.suppressClick;

    pointerStateRef.current = {
      active: false,
      pointerId: null,
      startX: 0,
      startY: 0,
      lastX: 0,
      lastY: 0,
      startTime: 0,
      lastTime: 0,
      axis: null,
      dx: 0,
      dy: 0,
      isSwipe: false,
      suppressClick,
      startScreen: null,
    };
  };

  const clearPendingSnap = () => {
    if (snapTimeoutRef.current) {
      window.clearTimeout(snapTimeoutRef.current);
      snapTimeoutRef.current = null;
    }
  };

  const computeReleaseDuration = (targetIndex) => {
    const width = viewportWidth();
    const targetOffset = -(targetIndex * width);
    const remainingDistancePx = Math.abs(targetOffset - currentOffsetRef.current);

    const durationMs = remainingDistancePx / RELEASE_SPEED_PX_PER_MS;

    return Math.round(clamp(durationMs, MIN_RELEASE_MS, MAX_RELEASE_MS));
  };

  const finishSnap = (targetIndex) => {
    setSnapIndex(targetIndex);
    clearPendingSnap();

    const transitionMs = computeReleaseDuration(targetIndex);
    setTrackToIndex(targetIndex, transitionMs, RELEASE_EASING);

    snapTimeoutRef.current = window.setTimeout(() => {
      snapTimeoutRef.current = null;

      if (!SWIPE_SCREENS.includes(currentScreenRef.current)) {
        setSnapIndex(null);
        return;
      }

      goToScreen(SWIPE_SCREENS[targetIndex]);
      setSnapIndex(null);
    }, transitionMs);
  };

  const handlePointerDown = (e) => {
    if (!canSwipe) return;
    if (shouldIgnoreSwipeStart(e.target)) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;

    clearPendingSnap();
    applyTrackTransform(currentOffsetRef.current, 0);

    const ps = pointerStateRef.current;
    ps.active = true;
    ps.pointerId = e.pointerId;
    ps.startX = e.clientX;
    ps.startY = e.clientY;
    ps.lastX = e.clientX;
    ps.lastY = e.clientY;
    ps.startTime = performance.now();
    ps.lastTime = ps.startTime;
    ps.axis = null;
    ps.dx = 0;
    ps.dy = 0;
    ps.isSwipe = false;
    ps.startScreen = currentScreenRef.current;

    if (viewportRef.current?.setPointerCapture) {
      try {
        viewportRef.current.setPointerCapture(e.pointerId);
      } catch {}
    }
  };

  const handlePointerMove = (e) => {
    const ps = pointerStateRef.current;
    if (!canSwipe) return;
    if (!ps.active) return;
    if (ps.pointerId !== e.pointerId) return;
    if (ps.startScreen !== currentScreenRef.current) return;

    const now = performance.now();
    const dx = e.clientX - ps.startX;
    const dy = e.clientY - ps.startY;
    const absDx = Math.abs(dx);
    const absDy = Math.abs(dy);

    ps.lastX = e.clientX;
    ps.lastY = e.clientY;
    ps.lastTime = now;
    ps.dx = dx;
    ps.dy = dy;

    if (!ps.axis) {
      if (absDx < AXIS_LOCK_PX && absDy < AXIS_LOCK_PX) {
        return;
      }

      ps.axis = absDx >= absDy * AXIS_DOMINANCE_RATIO ? "x" : "y";
    }

    if (ps.axis === "y") {
      return;
    }

    ps.isSwipe = absDx > TAP_SLOP_PX;

    if (!ps.isSwipe) {
      return;
    }

    ps.suppressClick = true;

    if (e.cancelable) {
      e.preventDefault();
    }

    const width = viewportWidth();
    const baseOffset = -(currentIndexRef.current * width);

    const atLeftEdge = currentIndexRef.current === 0 && dx > 0;
    const atRightEdge =
      currentIndexRef.current === SWIPE_SCREENS.length - 1 && dx < 0;

    let nextDx = dx;

    if (atLeftEdge || atRightEdge) {
      nextDx = applyEdgeResistance(dx, width);
    }

    renderOffsetRef.current = baseOffset + nextDx;
    scheduleTrackRender();
  };

  const handlePointerEnd = (e) => {
    const ps = pointerStateRef.current;
    if (!canSwipe) return;
    if (!ps.active) return;
    if (ps.pointerId !== e.pointerId) return;

    if (
      ps.startScreen !== currentScreenRef.current ||
      !SWIPE_SCREENS.includes(currentScreenRef.current)
    ) {
      resetPointerState();
      return;
    }

    const width = viewportWidth();
    const dx = ps.dx;
    const absDx = Math.abs(dx);
    const totalTime = Math.max(ps.lastTime - ps.startTime, 1);
    const velocity = dx / totalTime;

    let targetIndex = currentIndexRef.current;

    if (ps.axis === "x" && ps.isSwipe) {
      const passedDistance = absDx >= width * SNAP_DISTANCE_RATIO;
      const passedVelocity = Math.abs(velocity) >= MIN_FLING_VELOCITY;

      if (passedDistance || passedVelocity) {
        targetIndex =
          dx < 0 ? currentIndexRef.current + 1 : currentIndexRef.current - 1;
      }
    }

    targetIndex = clamp(targetIndex, 0, SWIPE_SCREENS.length - 1);

    const shouldSuppressClick = ps.isSwipe;
    const hadRealSwipe = ps.axis === "x" && ps.isSwipe;

    resetPointerState();

    if (shouldSuppressClick) {
      window.setTimeout(() => {
        pointerStateRef.current.suppressClick = false;
      }, 40);
    }

    if (!hadRealSwipe) {
  setTrackToIndex(currentIndexRef.current, 0);
  return;
}

/* letzte Drag-Position sofort in den DOM schreiben,
   damit der Snap nicht von einem veralteten Offset startet */
if (rafRef.current) {
  window.cancelAnimationFrame(rafRef.current);
  rafRef.current = null;
}

applyTrackTransform(renderOffsetRef.current, 0);

finishSnap(targetIndex);
  };

  const handlePointerCancel = (e) => {
    const ps = pointerStateRef.current;
    if (!ps.active) return;
    if (ps.pointerId !== e.pointerId) return;

    const shouldSuppressClick = ps.isSwipe;
    const shouldReturnToSwipeScreen =
      ps.startScreen === currentScreenRef.current &&
      SWIPE_SCREENS.includes(currentScreenRef.current);

    resetPointerState();

    if (shouldReturnToSwipeScreen) {
      finishSnap(currentIndexRef.current);
    }

    if (shouldSuppressClick) {
      window.setTimeout(() => {
        pointerStateRef.current.suppressClick = false;
      }, 40);
    }
  };

  const handleClickCapture = (e) => {
    if (!pointerStateRef.current.suppressClick) return;

    e.preventDefault();
    e.stopPropagation();
  };

  const renderMainScreen = (screen) => {
    switch (screen) {
      case SCREENS.OPEN:
        return <OpenSessionsScreen state={state} dispatch={dispatch} />;
      case SCREENS.PANEL:
        return <ControlPanelScreen state={state} dispatch={dispatch} />;
      case SCREENS.DASHBOARD:
        return <DashboardScreen state={state} dispatch={dispatch} />;
      case SCREENS.SETTINGS:
        return <SettingsScreen state={state} dispatch={dispatch} />;
      default:
        return null;
    }
  };

  const renderSingleScreen = () => {
    switch (state.ui.screen) {
      case SCREENS.TRANSFER:
        return <TransferScreen state={state} dispatch={dispatch} />;
      case SCREENS.OPEN:
        return <OpenSessionsScreen state={state} dispatch={dispatch} />;
      case SCREENS.PANEL:
        return <ControlPanelScreen state={state} dispatch={dispatch} />;
      case SCREENS.DASHBOARD:
        return <DashboardScreen state={state} dispatch={dispatch} />;
      case SCREENS.SETTINGS:
        return <SettingsScreen state={state} dispatch={dispatch} />;
      default:
        return <ControlPanelScreen state={state} dispatch={dispatch} />;
    }
  };

  if (!canSwipe) {
    return renderSingleScreen();
  }

  return (
    <div
      ref={viewportRef}
      style={{
        position: "relative",
        width: "100vw",
        height: "100svh",
        overflow: "hidden",
        touchAction: "pan-y",
        background: "var(--bg)",
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerCancel}
      onClickCapture={handleClickCapture}
    >
      <div
        ref={trackRef}
        style={{
          display: "flex",
          flexDirection: "row",
          width: `${SWIPE_SCREENS.length * 100}vw`,
          height: "100%",
          transform: "translate3d(0, 0, 0)",
          willChange: "transform",
        }}
      >
        {SWIPE_SCREENS.map((screen) => (
          <div
            key={screen}
            style={{
              width: "100vw",
              minWidth: "100vw",
              maxWidth: "100vw",
              height: "100%",
              flex: "0 0 100vw",
              overflow: "hidden",
              position: "relative",
              background: "var(--bg)",
            }}
          >
            {renderMainScreen(screen)}
          </div>
        ))}
      </div>
    </div>
  );
}