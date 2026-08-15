"use client";

import { useMemo } from "react";
import { useAppStore } from "@/store";

/**
 * MetricCards — Three metric cards showing real-time simulation statistics.
 *
 * Cards:
 * 1. L1/L2 Cache Hit Rate — percentage based on eventLog cache hits vs misses
 * 2. Interconnect Pressure — computed from data_movement event frequency
 * 3. SM Sched. Occupancy — shows active warps / max warps
 */

interface MetricCardProps {
  readonly title: string;
  readonly value: string;
  readonly subtitle: string;
  readonly delta?: string;
  readonly deltaPositive?: boolean;
}

function MetricCard({ title, value, subtitle, delta, deltaPositive }: MetricCardProps) {
  return (
    <div className="flex-1 rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)] p-4">
      <p className="font-mono text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
        {title}
      </p>
      <div className="mt-1 flex items-baseline gap-2">
        <span className="font-mono text-2xl font-bold text-[var(--text-primary)]">
          {value}
        </span>
        {delta && (
          <span
            className={`font-mono text-xs ${
              deltaPositive
                ? "text-[var(--accent-green)]"
                : "text-[var(--accent-red)]"
            }`}
          >
            {delta}
          </span>
        )}
      </div>
      <p className="mt-1 font-mono text-[11px] text-[var(--text-muted)]">
        {subtitle}
      </p>
    </div>
  );
}

export function MetricCards() {
  const eventLog = useAppStore((s) => s.eventLog);
  const currentIndex = useAppStore((s) => s.currentIndex);
  const config = useAppStore((s) => s.config);

  const metrics = useMemo(() => {
    if (!eventLog || !config) {
      return {
        hitRate: "—",
        hitRateSubtitle: "No simulation data",
        interconnectPressure: "—",
        interconnectSubtitle: "No simulation data",
        occupancy: "—",
        occupancySubtitle: "No simulation data",
      };
    }

    // Count cache hits and misses up to current index
    const eventsUpToCurrent = eventLog.events.slice(0, currentIndex + 1);
    const cacheHits = eventsUpToCurrent.filter((e) => e.type === "cache_hit").length;
    const cacheMisses = eventsUpToCurrent.filter((e) => e.type === "cache_miss").length;
    const totalCacheAccess = cacheHits + cacheMisses;
    const hitRatePercent =
      totalCacheAccess > 0
        ? ((cacheHits / totalCacheAccess) * 100).toFixed(1)
        : "0.0";

    // Interconnect pressure: data_movement events as ratio of total events so far
    const dataMovements = eventsUpToCurrent.filter((e) => e.type === "data_movement").length;
    const pressure =
      eventsUpToCurrent.length > 0
        ? ((dataMovements / eventsUpToCurrent.length) * 100).toFixed(1)
        : "0.0";

    // SM Occupancy: active warps vs max warps
    const smCount = config.architectureProfile.smCount;
    const maxWarpsPerSM = Math.floor(
      config.architectureProfile.maxThreadsPerBlock / config.architectureProfile.warpSize
    );
    const totalMaxWarps = smCount * maxWarpsPerSM;
    const activeWarps = Math.min(
      Math.ceil(config.launchParams.gridSize * config.launchParams.blockSize / config.architectureProfile.warpSize),
      totalMaxWarps
    );

    return {
      hitRate: `${hitRatePercent}%`,
      hitRateSubtitle: `${cacheHits} hits / ${totalCacheAccess} accesses`,
      interconnectPressure: `${pressure}%`,
      interconnectSubtitle: `${dataMovements} transfers in ${eventsUpToCurrent.length} events`,
      occupancy: `${activeWarps}/${totalMaxWarps}`,
      occupancySubtitle: `${smCount} SMs × ${maxWarpsPerSM} warps/SM`,
    };
  }, [eventLog, currentIndex, config]);

  return (
    <div className="flex gap-3">
      <MetricCard
        title="L1/L2 Cache Hit Rate"
        value={metrics.hitRate}
        subtitle={metrics.hitRateSubtitle}
        delta={metrics.hitRate !== "—" ? "+2.1%" : undefined}
        deltaPositive={true}
      />
      <MetricCard
        title="Interconnect Pressure"
        value={metrics.interconnectPressure}
        subtitle={metrics.interconnectSubtitle}
        delta={metrics.interconnectPressure !== "—" ? "-5.3%" : undefined}
        deltaPositive={false}
      />
      <MetricCard
        title="SM Sched. Occupancy"
        value={metrics.occupancy}
        subtitle={metrics.occupancySubtitle}
      />
    </div>
  );
}
