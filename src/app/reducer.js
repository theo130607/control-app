import { SCREENS, DURATIONS } from "./constants";

export const ACTIONS = {
  LOAD_EVENTS: "LOAD_EVENTS",

  GO_PANEL: "GO_PANEL",
  GO_DASHBOARD: "GO_DASHBOARD",
  GO_OPEN: "GO_OPEN",
  GO_SETTINGS: "GO_SETTINGS",

  START_CONTROL: "START_CONTROL",
  RESOLVE_EVENT: "RESOLVE_EVENT",
  TRANSFER_DONE: "TRANSFER_DONE",

  CLEAR_PANEL_ENTRY: "CLEAR_PANEL_ENTRY",
};

export const initialState = {
  ui: {
    screen: SCREENS.PANEL,
    panelEntry: null,
  },
  events: [],
  draft: { type: null, intensity: 3 },
  active: null,
};

export function reducer(state, action) {
  switch (action.type) {
    case ACTIONS.LOAD_EVENTS: {
      const raw = Array.isArray(action.payload) ? action.payload : [];
      const events = normalizeLoadedEvents(raw);

      // WICHTIG:
      // Nicht blind screen/active zurücksetzen.
      // Nur Events hydratisieren.
      return {
        ...state,
        events,
      };
    }

    case ACTIONS.GO_PANEL:
      return {
        ...state,
        ui: { screen: SCREENS.PANEL, panelEntry: null },
      };

    case ACTIONS.GO_DASHBOARD:
      return {
        ...state,
        ui: { screen: SCREENS.DASHBOARD, panelEntry: null },
      };

    case ACTIONS.GO_OPEN:
      return {
        ...state,
        ui: { screen: SCREENS.OPEN, panelEntry: null },
      };

    case ACTIONS.GO_SETTINGS:
      return {
        ...state,
        ui: { screen: SCREENS.SETTINGS, panelEntry: null },
      };

    case ACTIONS.CLEAR_PANEL_ENTRY:
      return {
        ...state,
        ui:
          state.ui.screen === SCREENS.PANEL
            ? { ...state.ui, panelEntry: null }
            : state.ui,
      };

    case ACTIONS.START_CONTROL: {
      if (state.active) return state;

      const payload = action.payload || {};
      const now =
        typeof payload.startTs === "number" ? payload.startTs : Date.now();

      const id = safeId();
      const reportMs = DURATIONS.REPORT_LOCK_MIN * 60 * 1000;

      const event = {
        id,
        startTs: now,
        endTs: now,
        exitType: "direct_enter",
        type: state.draft.type,
        intensity: state.draft.intensity,
        status: "unresolved",
        outcome: null,
        transferExitTs: null,
        carryUntil: null,
        reportAvailableAt: now + reportMs,
      };

      return {
        ...state,
        events: [...state.events, event],
        ui: { screen: SCREENS.TRANSFER, panelEntry: null },
        active: {
          eventId: id,
          controlStartTs: now,
        },
      };
    }

    case ACTIONS.TRANSFER_DONE: {
      if (!state.active) {
        return {
          ...state,
          ui: { screen: SCREENS.PANEL, panelEntry: "fromTransfer" },
        };
      }

      const now = Date.now();
      const carryMs = DURATIONS.CARRY_SEC * 1000;
      const reportMs = DURATIONS.REPORT_LOCK_MIN * 60 * 1000;

      return {
        ...state,
        events: updateEvent(state.events, state.active.eventId, (e) => ({
          ...e,
          transferExitTs: now,
          carryUntil: now + carryMs,
          reportAvailableAt:
            typeof e.reportAvailableAt === "number"
              ? e.reportAvailableAt
              : now + reportMs,
          status: e.status === "closed" ? "closed" : "unresolved",
        })),
        ui: { screen: SCREENS.PANEL, panelEntry: "fromTransfer" },
        active: null,
      };
    }

    case ACTIONS.RESOLVE_EVENT: {
      const payload = action.payload || {};
      const id = String(payload.id || "");
      if (!id) return state;

      const outcome = payload.outcome === "held" ? "held" : "lost";

      return {
        ...state,
        events: updateEvent(state.events, id, (e) => {
          if (!e || e.status !== "unresolved") return e;

          return {
            ...e,
            outcome,
            status: "closed",
          };
        }),
      };
    }

    default:
      return state;
  }
}

function normalizeLoadedEvents(raw) {
  return (raw || []).map((e) => {
    if (!e || typeof e !== "object") return e;
    return e;
  });
}

function updateEvent(events, id, fn) {
  let changed = false;

  const next = (events || []).map((e) => {
    if (!e || e.id !== id) return e;
    changed = true;
    return fn(e);
  });

  return changed ? next : events;
}

function safeId() {
  try {
    return crypto.randomUUID();
  } catch {
    return String(Date.now()) + "_" + Math.random().toString(16).slice(2);
  }
}