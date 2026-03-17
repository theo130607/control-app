import React, { useMemo, useState } from "react";
import { openEvents, closedEvents } from "../app/selectors";

export default function DashboardScreen({ state }) {
  const [periodDays, setPeriodDays] = useState(7);

  const stats = useMemo(() => {
    const now = Date.now();
    const dayMs = 86400000;

    const closed = closedEvents(state.events);

    const curStart = now - periodDays * dayMs;
    const prevStart = now - periodDays * 2 * dayMs;

    const cur = closed.filter((e) => (e.startTs || 0) >= curStart);
    const prev = closed.filter(
      (e) => (e.startTs || 0) >= prevStart && (e.startTs || 0) < curStart
    );

    const held = cur.filter((e) => e.outcome === "held").length;
    const total = cur.length;
    const successRate = total ? Math.round((held / total) * 100) : 0;

    const daysSet = new Set();
    for (const e of cur) {
      const d = new Date(e.startTs || 0);
      d.setHours(0, 0, 0, 0);
      daysSet.add(d.getTime());
    }
    const daysActive = daysSet.size;

    const rate = (list) => {
      if (!list.length) return 0;
      const h = list.filter((x) => x.outcome === "held").length;
      return (h / list.length) * 100;
    };

    const curRate = rate(cur);
    const prevRate = rate(prev);
    const delta = prev.length ? Math.round(curRate - prevRate) : null;

    return {
      held,
      total,
      successRate,
      interventions: total,
      delta,
      daysActive,
    };
  }, [state.events, periodDays]);

  const trendValue =
    stats.delta === null
      ? "-"
      : `${stats.delta > 0 ? "↑" : stats.delta < 0 ? "↓" : "→"} ${
          stats.delta >= 0 ? "+" : ""
        }${stats.delta}%`;

  const unresolvedCount = useMemo(
    () => openEvents(state.events).length,
    [state.events]
  );

  return (
    <div className="screen dashboardScreen analysisScreen">
      <div className="analysisHeader">
        <div className="analysisTitle">ANALYSIS</div>

        <div className="analysisPeriodRow">
          <div className="analysisPeriod">
            PERIOD: {periodDays} DAYS
            {unresolvedCount > 0 ? ` · OPEN ${unresolvedCount}` : ""}
          </div>

          <div className="periodToggle" aria-label="Select period" data-no-swipe>
            <button
              type="button"
              className={`periodBtn ${periodDays === 7 ? "isActive" : ""}`}
              onClick={() => setPeriodDays(7)}
            >
              7D
            </button>
            <button
              type="button"
              className={`periodBtn ${periodDays === 30 ? "isActive" : ""}`}
              onClick={() => setPeriodDays(30)}
            >
              30D
            </button>
          </div>
        </div>
      </div>

      <section className="analysisBlock analysisBlockMain">
        <div className="analysisLabel">SUCCESS RATE</div>
        <div className="analysisValue">{stats.successRate}%</div>
        <div className="analysisSub">
          {stats.held} / {stats.total} HELD
        </div>
      </section>

      <section className="analysisBlock">
        <div className="analysisLabel">INTERVENTIONS</div>
        <div className="analysisValueSmall">{stats.interventions}</div>
      </section>

      <section className="analysisBlock">
        <div className="analysisLabel">TREND</div>
        <div className="analysisValueSmall">{trendValue}</div>
      </section>

      <section className="analysisBlock">
        <div className="analysisLabel">DAYS ACTIVE</div>
        <div className="analysisValueSmall">
          {stats.daysActive} / {periodDays}
        </div>
      </section>
    </div>
  );
}