const KEY = "control_app_events_v4";
const LEGACY_KEY = "control_app_events_v3";

export function loadEvents() {
  try {
    const raw = localStorage.getItem(KEY);

    if (!raw) {
      return migrateFromV3();
    }

    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    return sanitize(parsed).sort((a, b) => a.startTs - b.startTs);
  } catch (err) {
    console.error("loadEvents failed, trying v3 migration", err);
    return migrateFromV3();
  }
}

export function saveEvents(events) {
  try {
    localStorage.setItem(KEY, JSON.stringify(events || []));
    return true;
  } catch (err) {
    console.error("saveEvents failed", err);
    return false;
  }
}

/* --- helpers --- */

function migrateFromV3() {
  try {
    const rawV3 = localStorage.getItem(LEGACY_KEY);
    if (!rawV3) return [];

    const parsed = JSON.parse(rawV3);
    if (!Array.isArray(parsed)) return [];

    // v3: { id, ts, type, intensity, outcome }
    const migrated = parsed
      .filter((e) => e && typeof e === "object")
      .map((e) => {
        const now = Date.now();
        const ts = clampNumber(e.ts || now, now);
        const outcome = e.outcome === "held" ? "held" : "lost";

        return {
          id: String(e.id || cryptoId()),
          startTs: ts,
          endTs: ts,
          exitType: "timeout",
          type: e.type ? String(e.type) : null,
          intensity: clampInt(e.intensity ?? 3, 1, 5),
          status: "closed",
          outcome,
          transferExitTs: null,
          carryUntil: null,
          reportAvailableAt: null,
        };
      })
      .sort((a, b) => a.startTs - b.startTs);

    // Migration direkt abschließen: sofort in v4 zurückschreiben
    saveEvents(migrated);

    return migrated;
  } catch (err) {
    console.error("migrateFromV3 failed", err);
    return [];
  }
}

function sanitize(list) {
  const now = Date.now();

  return list
    .filter((e) => e && typeof e === "object")
    .map((e) => {
      const id = String(e.id || cryptoId());
      const startTs = clampNumber(e.startTs ?? e.ts ?? now, now);
      const endTs =
        e.endTs === null || e.endTs === undefined
          ? null
          : clampNumber(e.endTs, startTs);

      const status = normalizeStatus(e.status);
      const exitType = normalizeExitType(e.exitType);
      const type = e.type ? String(e.type) : null;
      const intensity = clampInt(e.intensity ?? 3, 1, 5);
      const outcome = normalizeOutcome(e.outcome);

      const reportAvailableAt =
        typeof e.reportAvailableAt === "number"
          ? clampNumber(e.reportAvailableAt, startTs)
          : null;

      const transferExitTs =
        typeof e.transferExitTs === "number"
          ? clampNumber(e.transferExitTs, startTs)
          : null;

      const carryUntil =
        typeof e.carryUntil === "number"
          ? clampNumber(e.carryUntil, startTs)
          : null;

      if (status === "active") {
        return {
          id,
          startTs,
          endTs: null,
          exitType: null,
          type,
          intensity,
          status: "active",
          outcome: null,
          transferExitTs: null,
          carryUntil: null,
          reportAvailableAt: null,
        };
      }

      if (status === "unresolved") {
        return {
          id,
          startTs,
          endTs: endTs ?? startTs,
          exitType: exitType ?? "timeout",
          type,
          intensity,
          status: "unresolved",
          outcome: null,
          transferExitTs,
          carryUntil,
          reportAvailableAt,
        };
      }

      return {
        id,
        startTs,
        endTs: endTs ?? startTs,
        exitType: exitType ?? "timeout",
        type,
        intensity,
        status: "closed",
        outcome: outcome ?? "lost",
        transferExitTs,
        carryUntil,
        reportAvailableAt,
      };
    });
}

function normalizeStatus(v) {
  if (v === "active" || v === "unresolved" || v === "closed") return v;
  if (v === "CLOSED") return "closed";
  if (v === "UNRESOLVED") return "unresolved";
  if (v === "ACTIVE") return "active";

  // vorsichtiger Fallback:
  // lieber unresolved statt closed, damit nichts zu schnell "fertig" ist
  return "unresolved";
}

function normalizeExitType(v) {
  if (v === "timeout" || v === "early_exit") return v;
  if (v === "TIMEOUT") return "timeout";
  if (v === "EARLY_EXIT") return "early_exit";
  return null;
}

function normalizeOutcome(v) {
  if (v === "held" || v === "lost") return v;
  if (v === "HELD") return "held";
  if (v === "ACTED") return "lost";
  return null;
}

function clampInt(v, min, max) {
  const n = Number(v);
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function clampNumber(v, fallback) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return n;
}

function cryptoId() {
  try {
    return crypto.randomUUID();
  } catch {
    return String(Date.now()) + "_" + Math.random().toString(16).slice(2);
  }
}