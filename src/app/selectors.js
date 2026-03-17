export function openEvents(events) {
  return (events || []).filter((e) => e && e.status === "unresolved");
}

export function closedEvents(events) {
  return (events || []).filter((e) => e && e.status === "closed");
}

export function todayCounts(events) {
  const start = startOfToday();
  const today = closedEvents(events).filter((e) => (e.startTs ?? 0) >= start);
  const held = today.filter((e) => e.outcome === "held").length;
  const lost = today.filter((e) => e.outcome === "lost").length;
  return { held, lost, total: today.length };
}

export function lastImpulseMinutes(events) {
  const closed = closedEvents(events);
  if (!closed.length) return null;
  const lastTs = Math.max(...closed.map((e) => e.startTs || 0));
  const diffMs = Date.now() - lastTs;
  if (diffMs < 0) return 0;
  return Math.floor(diffMs / 60000);
}

export function weeklyTrend(events) {
  const now = Date.now();
  const dayMs = 86400000;

  const curStart = now - 7 * dayMs;
  const prevStart = now - 14 * dayMs;

  const list = closedEvents(events);
  const cur = list.filter((e) => e.startTs >= curStart);
  const prev = list.filter((e) => e.startTs >= prevStart && e.startTs < curStart);

  const curRate = rate(cur);
  const prevRate = rate(prev);

  const delta = Math.round(curRate - prevRate);
  return { current: Math.round(curRate), delta };
}

export function weakestArea(events) {
  const now = Date.now();
  const start = now - 7 * 86400000;

  const slice = closedEvents(events).filter((e) => e.startTs >= start && e.type);
  const losses = slice.filter((e) => e.outcome === "lost");
  if (!losses.length) return null;

  const counts = new Map();
  for (const e of losses) counts.set(e.type, (counts.get(e.type) || 0) + 1);

  let topKey = null;
  let topVal = -1;
  for (const [k, v] of counts.entries()) {
    if (v > topVal) {
      topVal = v;
      topKey = k;
    }
  }

  return { key: topKey, label: labelForTypeKey(topKey) };
}

export function worstHourForLoss(events) {
  const now = Date.now();
  const start = now - 7 * 86400000;

  const slice = closedEvents(events).filter((e) => e.startTs >= start && e.outcome === "lost");
  if (!slice.length) return null;

  const byHour = Array.from({ length: 24 }, () => 0);
  for (const e of slice) {
    const h = new Date(e.startTs).getHours();
    byHour[h]++;
  }

  let worst = 0;
  for (let i = 1; i < 24; i++) if (byHour[i] > byHour[worst]) worst = i;

  const next = (worst + 1) % 24;
  return `${pad2(worst)}:00–${pad2(next)}:00`;
}

export function streakLast(events, count = 10) {
  return [...closedEvents(events)]
    .sort((a, b) => b.startTs - a.startTs)
    .slice(0, count)
    .reverse();
}

export function labelForTypeKey(key) {
  const hit = IMPULSE_TYPES.find((t) => t.key === key);
  if (hit) return hit.label;
  return key ? String(key).toUpperCase() : "—";
}

export function formatCompactTime(ts) {
  if (!ts) return "—";
  const d = new Date(ts);
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

export function formatCompactDate(ts) {
  if (!ts) return "—";
  const d = new Date(ts);
  return `${pad2(d.getDate())}.${pad2(d.getMonth() + 1)}.${String(d.getFullYear()).slice(2)}`;
}

export function formatDurationSec(startTs, endTs) {
  if (!startTs || !endTs) return "—";
  const s = Math.max(0, Math.round((endTs - startTs) / 1000));
  return `${s}s`;
}

/* helpers */
function rate(list) {
  if (!list.length) return 0;
  const held = list.filter((e) => e.outcome === "held").length;
  return (held / list.length) * 100;
}

function startOfToday() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function pad2(n) {
  return String(n).padStart(2, "0");
}
