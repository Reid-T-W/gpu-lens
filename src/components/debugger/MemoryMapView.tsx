"use client";

import { useState, useMemo, useEffect } from "react";

// Simulation parameters
const DEFAULT_N = 10_000_000;
const BUS_WIDTH_BITS = 256;
const CHANNELS = 8;
const BITS_PER_CHANNEL = 32;
const DATA_RATE_GTS = 20.0;
const PEAK_BANDWIDTH_GBS = 640;
const BYTES_PER_ELEMENT = 4; // FP32
const ARRAYS = 3; // A, B, C

interface Metrics {
  totalMemoryMB: number;
  utilization: number;
  achievableBandwidth: number;
  executionTimeMs: number;
  activeRequests: number;
  bytesPerCycle: number;
  avgLatencyNs: number;
}

export function MemoryMapView() {
  const [n] = useState(DEFAULT_N);
  const [cycle, setCycle] = useState(0);

  // Animate cycle counter
  useEffect(() => {
    const timer = setInterval(() => {
      setCycle((prev) => prev + 1);
    }, 50);
    return () => clearInterval(timer);
  }, []);

  // Computed metrics based on N
  const metrics: Metrics = useMemo(() => {
    const totalMemoryBytes = n * BYTES_PER_ELEMENT * ARRAYS;
    const totalMemoryMB = totalMemoryBytes / (1024 * 1024);

    // Bus utilization model: rises with N, saturates around 85%
    const utilizationRaw = Math.min(0.95, 1 - Math.exp(-n / 2_000_000));
    const utilization = utilizationRaw * 100;

    const achievableBandwidth = (utilization / 100) * PEAK_BANDWIDTH_GBS;

    // Execution time model
    const executionTimeMs =
      (totalMemoryBytes / (achievableBandwidth * 1e9)) * 1000;

    // Active requests model
    const activeRequests = Math.min(2048, Math.floor(n / 8000));

    // Bytes per cycle
    const bytesPerCycle = Math.floor(
      ((achievableBandwidth * 1e9) / (DATA_RATE_GTS * 1e9)) * 64
    );

    // Average latency
    const avgLatencyNs = 120 + (utilization / 100) * 80;

    return {
      totalMemoryMB,
      utilization,
      achievableBandwidth,
      executionTimeMs,
      activeRequests,
      bytesPerCycle,
      avgLatencyNs,
    };
  }, [n]);

  return (
    <div className="flex flex-col gap-4 overflow-y-auto h-full p-4">
      {/* 1. WORKLOAD OVERVIEW */}
      <WorkloadOverview n={n} metrics={metrics} />

      {/* 2. GPU ARCHITECTURE OVERVIEW (compact) */}
      <ArchitectureOverview />

      {/* 3. PHYSICAL MEMORY BUS (hero) */}
      <MemoryBusVisualization cycle={cycle} utilization={metrics.utilization} />

      {/* 4. VRAM Section */}
      <VRAMSection />

      {/* 5. Performance Graphs */}
      <PerformanceGraphs n={n} />

      {/* 6. Educational Explanation */}
      <EducationalStrip n={n} metrics={metrics} />

      {/* 7. Core Inspector Button */}
      <CoreInspectorButton />
    </div>
  );
}

// --- Section 1: Workload Overview ---

function WorkloadOverview({ n, metrics }: { n: number; metrics: Metrics }) {
  return (
    <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)] p-4">
      <h2 className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-3">
        Workload Overview
      </h2>
      <div className="grid grid-cols-3 gap-6">
        {/* Column 1: Workload Config */}
        <div className="flex flex-col gap-1.5">
          <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1">
            Configuration
          </p>
          <div className="flex justify-between font-mono text-[11px]">
            <span className="text-[var(--text-muted)]">Operation</span>
            <span className="text-[var(--accent-cyan)]">C[i] = A[i] + B[i]</span>
          </div>
          <div className="flex justify-between font-mono text-[11px]">
            <span className="text-[var(--text-muted)]">Data Type</span>
            <span className="text-[var(--text-primary)]">FP32 (4 bytes)</span>
          </div>
          <div className="flex justify-between font-mono text-[11px]">
            <span className="text-[var(--text-muted)]">N</span>
            <span className="text-[var(--text-primary)]">
              {n.toLocaleString()}
            </span>
          </div>
          <div className="flex justify-between font-mono text-[11px]">
            <span className="text-[var(--text-muted)]">Ops/element</span>
            <span className="text-[var(--text-primary)]">1</span>
          </div>
          <div className="flex justify-between font-mono text-[11px]">
            <span className="text-[var(--text-muted)]">Access Pattern</span>
            <span className="text-[var(--text-primary)]">Sequential</span>
          </div>
        </div>

        {/* Column 2: Traffic Stats */}
        <div className="flex flex-col gap-1.5">
          <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1">
            Traffic Stats
          </p>
          <div className="flex justify-between font-mono text-[11px]">
            <span className="text-[var(--text-muted)]">Total Memory Traffic</span>
            <span className="text-[var(--accent-green)]">
              {metrics.totalMemoryMB.toFixed(2)} MB
            </span>
          </div>
          <div className="flex justify-between font-mono text-[11px]">
            <span className="text-[var(--text-muted)]">Active Requests</span>
            <span className="text-[var(--text-primary)]">
              {metrics.activeRequests.toLocaleString()} in flight
            </span>
          </div>
          <div className="flex justify-between font-mono text-[11px]">
            <span className="text-[var(--text-muted)]">Bytes / Cycle</span>
            <span className="text-[var(--text-primary)]">
              {metrics.bytesPerCycle} B
            </span>
          </div>
        </div>

        {/* Column 3: Theoretical Bandwidth */}
        <div className="flex flex-col gap-1.5">
          <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1">
            Theoretical Bandwidth
          </p>
          <div className="flex flex-col gap-1 font-mono text-[11px]">
            <span className="text-[var(--text-secondary)]">
              Bus Width × Data Rate
            </span>
            <span className="text-[var(--text-primary)]">
              {BUS_WIDTH_BITS}-bit × {DATA_RATE_GTS} GT/s
            </span>
            <span className="text-[var(--accent-blue)] text-sm font-bold mt-1">
              = {PEAK_BANDWIDTH_GBS} GB/s peak
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

// --- Section 2: Architecture Overview ---

function ArchitectureOverview() {
  return (
    <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)] p-4">
      <h2 className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-2">
        GPU Architecture Overview
      </h2>
      <svg viewBox="0 0 800 200" className="w-full h-auto" aria-label="GPU architecture block diagram">
        {/* GPU Label */}
        <text x="10" y="20" fill="#94a3b8" fontSize="11" fontFamily="monospace">
          GPU
        </text>

        {/* SM Row */}
        {[0, 1, 2, 3].map((i) => (
          <g key={`sm-${i}`}>
            <rect
              x={100 + i * 170}
              y={10}
              width={140}
              height={40}
              rx={4}
              fill="#334155"
              stroke="#475569"
              strokeWidth={1}
            />
            <text
              x={170 + i * 170}
              y={25}
              fill="#94a3b8"
              fontSize="9"
              fontFamily="monospace"
              textAnchor="middle"
            >
              SM {i}
            </text>
            {/* Thread dots */}
            {Array.from({ length: 8 }, (_, j) => (
              <circle
                key={j}
                cx={120 + i * 170 + j * 15}
                cy={40}
                r={3}
                fill="#4ade80"
                opacity={0.7}
              />
            ))}
          </g>
        ))}

        {/* Arrow down to L1 */}
        <line x1="400" y1="55" x2="400" y2="65" stroke="#475569" strokeWidth={1} markerEnd="url(#arrowhead)" />

        {/* L1 Cache Row */}
        {[0, 1, 2, 3].map((i) => (
          <rect
            key={`l1-${i}`}
            x={130 + i * 170}
            y={70}
            width={80}
            height={25}
            rx={3}
            fill="#334155"
            stroke="#475569"
            strokeWidth={1}
          />
        ))}
        {[0, 1, 2, 3].map((i) => (
          <text
            key={`l1-text-${i}`}
            x={170 + i * 170}
            y={87}
            fill="#94a3b8"
            fontSize="8"
            fontFamily="monospace"
            textAnchor="middle"
          >
            L1 Cache
          </text>
        ))}

        {/* Arrow down to L2 */}
        <line x1="400" y1="100" x2="400" y2="110" stroke="#475569" strokeWidth={1} />

        {/* L2 Cache (wide) */}
        <rect x={100} y={115} width={600} height={25} rx={3} fill="#334155" stroke="#475569" strokeWidth={1} />
        <text x={400} y={132} fill="#94a3b8" fontSize="9" fontFamily="monospace" textAnchor="middle">
          L2 Cache (Shared)
        </text>

        {/* Arrow down to Memory Controllers */}
        <line x1="400" y1="145" x2="400" y2="155" stroke="#475569" strokeWidth={1} />

        {/* Memory Controllers */}
        {Array.from({ length: 8 }, (_, i) => (
          <g key={`mc-${i}`}>
            <rect
              x={80 + i * 82}
              y={160}
              width={70}
              height={25}
              rx={3}
              fill="#334155"
              stroke="#475569"
              strokeWidth={1}
            />
            <text
              x={115 + i * 82}
              y={177}
              fill="#94a3b8"
              fontSize="7"
              fontFamily="monospace"
              textAnchor="middle"
            >
              MC {i}
            </text>
          </g>
        ))}

        {/* Arrows from MCs */}
        {Array.from({ length: 8 }, (_, i) => (
          <line
            key={`mc-arrow-${i}`}
            x1={115 + i * 82}
            y1={185}
            x2={115 + i * 82}
            y2={195}
            stroke="#475569"
            strokeWidth={1}
          />
        ))}

        {/* Arrow marker definition */}
        <defs>
          <marker id="arrowhead" markerWidth="6" markerHeight="6" refX="3" refY="3" orient="auto">
            <polygon points="0 0, 6 3, 0 6" fill="#475569" />
          </marker>
        </defs>
      </svg>
    </div>
  );
}

// --- Section 3: Memory Bus Visualization (Hero) ---

function MemoryBusVisualization({
  cycle,
  utilization,
}: {
  cycle: number;
  utilization: number;
}) {
  // For each channel, determine which segments are "active" based on cycle + utilization
  const channels = Array.from({ length: CHANNELS }, (_, chIdx) => {
    const segments = Array.from({ length: 32 }, (_, segIdx) => {
      // Pseudo-random but deterministic pattern
      const hash = (cycle * 7 + chIdx * 31 + segIdx * 13) % 100;
      const isActive = hash < utilization;
      const isCommand = !isActive && hash < utilization + 3;
      return { isActive, isCommand };
    });
    return segments;
  });

  const achievableBandwidth = (utilization / 100) * PEAK_BANDWIDTH_GBS;
  const avgLatencyNs = 120 + (utilization / 100) * 80;

  return (
    <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)] p-4">
      {/* Title */}
      <div className="flex items-baseline gap-3 mb-4">
        <h2 className="font-mono text-sm font-bold text-[var(--text-primary)]">
          MEMORY BUS
        </h2>
        <span className="font-mono text-[10px] text-[var(--text-muted)]">
          {BUS_WIDTH_BITS}-bit Bus = {CHANNELS} Channels × {BITS_PER_CHANNEL}-bit
        </span>
      </div>

      <div className="flex gap-6">
        {/* Left metrics panel */}
        <div className="flex flex-col gap-3 min-w-[180px]">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1">
              Bus Utilization
            </p>
            <p className="font-mono text-lg font-bold text-[var(--accent-green)]">
              {utilization.toFixed(1)}%
            </p>
            {/* Progress bar */}
            <div className="mt-1 h-2 w-full rounded-full bg-[#1e293b]">
              <div
                className="h-2 rounded-full bg-[var(--accent-green)] transition-all"
                style={{ width: `${utilization}%` }}
              />
            </div>
          </div>
          <div className="flex flex-col gap-1 font-mono text-[11px]">
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">Achievable BW</span>
              <span className="text-[var(--text-primary)]">
                {achievableBandwidth.toFixed(0)} GB/s
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">Peak BW</span>
              <span className="text-[var(--text-secondary)]">
                {PEAK_BANDWIDTH_GBS} GB/s
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">Avg. Latency</span>
              <span className="text-[var(--text-primary)]">
                {avgLatencyNs.toFixed(0)} ns
              </span>
            </div>
          </div>
        </div>

        {/* Channel lanes */}
        <div className="flex-1 flex flex-col gap-1">
          {channels.map((segments, chIdx) => (
            <div key={chIdx} className="flex items-center gap-1">
              <span className="font-mono text-[9px] text-[var(--text-muted)] w-8 shrink-0">
                Ch {chIdx}
              </span>
              <div className="flex gap-[2px]">
                {segments.map((seg, segIdx) => (
                  <div
                    key={segIdx}
                    className={`w-3 h-4 rounded-[2px] ${
                      seg.isActive
                        ? "bg-[var(--accent-green)] shadow-[0_0_4px_var(--accent-green)]"
                        : seg.isCommand
                        ? "bg-[var(--accent-purple)]"
                        : "bg-[#1e293b] border border-[#334155]"
                    }`}
                  />
                ))}
              </div>
            </div>
          ))}

          {/* Legend */}
          <div className="flex items-center gap-4 mt-2 font-mono text-[9px] text-[var(--text-muted)]">
            <div className="flex items-center gap-1">
              <div className="w-2.5 h-2.5 rounded-[2px] bg-[var(--accent-green)]" />
              <span>Data Transfer</span>
            </div>
            <div className="flex items-center gap-1">
              <div className="w-2.5 h-2.5 rounded-[2px] bg-[#1e293b] border border-[#334155]" />
              <span>Idle</span>
            </div>
            <div className="flex items-center gap-1">
              <div className="w-2.5 h-2.5 rounded-[2px] bg-[var(--accent-purple)]" />
              <span>Command/Address</span>
            </div>
          </div>
        </div>

        {/* Right side: Transfer Timing */}
        <div className="flex flex-col gap-2 min-w-[160px]">
          <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1">
            Transfer Timing
          </p>
          <div className="flex flex-col gap-1 font-mono text-[11px]">
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">Memory Clock</span>
              <span className="text-[var(--text-primary)]">
                {DATA_RATE_GTS} GT/s
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">Cycle</span>
              <span className="text-[var(--accent-cyan)]">
                {cycle.toLocaleString()}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">Data Burst</span>
              <span className="text-[var(--text-primary)]">32 B/burst/ch</span>
            </div>
          </div>
          {/* Bracket annotation */}
          <div className="mt-2 border-l-2 border-[var(--accent-blue)] pl-2">
            <p className="font-mono text-[9px] text-[var(--text-muted)]">
              {BITS_PER_CHANNEL}-bit / channel
            </p>
            <p className="font-mono text-[9px] text-[var(--accent-blue)]">
              {BUS_WIDTH_BITS}-bit total
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

// --- Section 4: VRAM Section ---

function VRAMSection() {
  return (
    <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)] p-4">
      <h2 className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-3">
        VRAM (Global Memory)
      </h2>
      <div className="flex gap-3 justify-center">
        {Array.from({ length: CHANNELS }, (_, i) => (
          <div
            key={i}
            className="flex flex-col items-center gap-1"
          >
            {/* Arrow from bus */}
            <div className="w-[1px] h-3 bg-[#475569]" />
            {/* Channel module */}
            <div className="w-16 h-10 rounded border border-[#475569] bg-[#334155] flex items-center justify-center">
              <span className="font-mono text-[9px] text-[var(--text-secondary)]">
                Ch {i}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// --- Section 5: Performance Graphs ---

function PerformanceGraphs({ n }: { n: number }) {
  // Generate data points for each chart (sweep N from 1K to 100M)
  const dataPoints = useMemo(() => {
    const points = 10;
    const nValues = Array.from({ length: points }, (_, i) => {
      const exp = 3 + (i * 5) / (points - 1); // 1e3 to 1e8
      return Math.pow(10, exp);
    });

    const bandwidth = nValues.map((nVal) => {
      const util = Math.min(0.95, 1 - Math.exp(-nVal / 2_000_000));
      return util * PEAK_BANDWIDTH_GBS;
    });

    const utilization = nValues.map((nVal) => {
      return Math.min(0.95, 1 - Math.exp(-nVal / 2_000_000)) * 100;
    });

    const executionTime = nValues.map((nVal) => {
      const totalBytes = nVal * BYTES_PER_ELEMENT * ARRAYS;
      const util = Math.min(0.95, 1 - Math.exp(-nVal / 2_000_000));
      const bw = util * PEAK_BANDWIDTH_GBS * 1e9;
      return (totalBytes / bw) * 1000;
    });

    const requests = nValues.map((nVal) => {
      return Math.min(2048, Math.floor(nVal / 8000));
    });

    return { nValues, bandwidth, utilization, executionTime, requests };
  }, []);

  return (
    <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)] p-4">
      <h2 className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-3">
        Performance Characteristics
      </h2>
      <div className="grid grid-cols-4 gap-3">
        <MiniChart
          title="Bandwidth vs N"
          data={dataPoints.bandwidth}
          maxY={PEAK_BANDWIDTH_GBS}
          unit="GB/s"
          color="var(--accent-green)"
          currentN={n}
          nValues={dataPoints.nValues}
        />
        <MiniChart
          title="Bus Utilization vs N"
          data={dataPoints.utilization}
          maxY={100}
          unit="%"
          color="var(--accent-blue)"
          currentN={n}
          nValues={dataPoints.nValues}
          dashedLine={95}
        />
        <MiniChart
          title="Execution Time vs N"
          data={dataPoints.executionTime}
          maxY={Math.max(...dataPoints.executionTime)}
          unit="ms"
          color="var(--accent-amber)"
          currentN={n}
          nValues={dataPoints.nValues}
        />
        <MiniChart
          title="Requests in Flight vs N"
          data={dataPoints.requests}
          maxY={2048}
          unit=""
          color="var(--accent-purple)"
          currentN={n}
          nValues={dataPoints.nValues}
        />
      </div>
    </div>
  );
}

function MiniChart({
  title,
  data,
  maxY,
  unit,
  color,
  currentN,
  nValues,
  dashedLine,
}: {
  title: string;
  data: number[];
  maxY: number;
  unit: string;
  color: string;
  currentN: number;
  nValues: number[];
  dashedLine?: number;
}) {
  const width = 200;
  const height = 100;
  const padding = { top: 10, right: 10, bottom: 20, left: 35 };
  const chartW = width - padding.left - padding.right;
  const chartH = height - padding.top - padding.bottom;

  // Build polyline points
  const points = data
    .map((y, i) => {
      const x = padding.left + (i / (data.length - 1)) * chartW;
      const yPos = padding.top + chartH - (y / maxY) * chartH;
      return `${x},${yPos}`;
    })
    .join(" ");

  return (
    <div className="flex flex-col items-center">
      <p className="font-mono text-[8px] text-[var(--text-muted)] mb-1">
        {title}
      </p>
      <svg width={width} height={height} className="bg-[#0f172a] rounded">
        {/* Axes */}
        <line
          x1={padding.left}
          y1={padding.top}
          x2={padding.left}
          y2={padding.top + chartH}
          stroke="#334155"
          strokeWidth={1}
        />
        <line
          x1={padding.left}
          y1={padding.top + chartH}
          x2={padding.left + chartW}
          y2={padding.top + chartH}
          stroke="#334155"
          strokeWidth={1}
        />

        {/* Dashed line (e.g., 95% cap) */}
        {dashedLine !== undefined && (
          <line
            x1={padding.left}
            y1={padding.top + chartH - (dashedLine / maxY) * chartH}
            x2={padding.left + chartW}
            y2={padding.top + chartH - (dashedLine / maxY) * chartH}
            stroke="#64748b"
            strokeWidth={0.5}
            strokeDasharray="3 2"
          />
        )}

        {/* Data line */}
        <polyline
          points={points}
          fill="none"
          stroke={color}
          strokeWidth={1.5}
        />

        {/* Y-axis labels */}
        <text
          x={padding.left - 3}
          y={padding.top + 4}
          fill="#64748b"
          fontSize="7"
          fontFamily="monospace"
          textAnchor="end"
        >
          {maxY >= 1000 ? `${(maxY / 1000).toFixed(0)}k` : maxY.toFixed(0)}
          {unit && ` ${unit}`}
        </text>
        <text
          x={padding.left - 3}
          y={padding.top + chartH + 3}
          fill="#64748b"
          fontSize="7"
          fontFamily="monospace"
          textAnchor="end"
        >
          0
        </text>

        {/* X-axis labels */}
        <text
          x={padding.left}
          y={height - 3}
          fill="#64748b"
          fontSize="7"
          fontFamily="monospace"
        >
          1K
        </text>
        <text
          x={padding.left + chartW}
          y={height - 3}
          fill="#64748b"
          fontSize="7"
          fontFamily="monospace"
          textAnchor="end"
        >
          100M
        </text>
      </svg>
    </div>
  );
}

// --- Section 6: Educational Strip ---

function EducationalStrip({ n, metrics }: { n: number; metrics: Metrics }) {
  return (
    <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)] p-4">
      <h2 className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-2">
        Understanding Memory Bandwidth Saturation
      </h2>
      <p className="font-mono text-[11px] text-[var(--text-secondary)] mb-4 leading-relaxed">
        As the number of elements (N) increases, more memory transactions are generated.
        The memory bus approaches saturation as utilization rises, delivering bandwidth closer
        to the theoretical peak. Beyond a certain N, adding more work yields diminishing returns
        in bandwidth efficiency.
      </p>

      {/* Causal chain */}
      <div className="flex items-center justify-center gap-2 flex-wrap">
        <CausalNode label="N" value={n.toLocaleString()} color="var(--text-primary)" />
        <Arrow />
        <CausalNode
          label="Traffic"
          value={`${metrics.totalMemoryMB.toFixed(1)} MB`}
          color="var(--accent-cyan)"
        />
        <Arrow />
        <CausalNode
          label="Utilization"
          value={`${metrics.utilization.toFixed(1)}%`}
          color="var(--accent-green)"
        />
        <Arrow />
        <CausalNode
          label="Bandwidth"
          value={`${metrics.achievableBandwidth.toFixed(0)} GB/s`}
          color="var(--accent-blue)"
        />
        <Arrow />
        <CausalNode
          label="Time"
          value={`${metrics.executionTimeMs.toFixed(3)} ms`}
          color="var(--accent-amber)"
        />
      </div>
    </div>
  );
}

function CausalNode({
  label,
  value,
  color,
}: {
  label: string;
  value: string;
  color: string;
}) {
  return (
    <div className="flex flex-col items-center gap-0.5">
      <span className="font-mono text-[9px] text-[var(--text-muted)]">{label}</span>
      <span className="font-mono text-[11px] font-bold" style={{ color }}>
        {value}
      </span>
    </div>
  );
}

function Arrow() {
  return (
    <span className="font-mono text-[11px] text-[var(--text-muted)]">→</span>
  );
}

// --- Section 7: Core Inspector Button ---

function CoreInspectorButton() {
  return (
    <div className="flex justify-center py-2">
      <button
        type="button"
        className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-elevated)] px-6 py-3 font-mono text-[12px] text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-elevated)]/80 hover:border-[var(--accent-blue)]"
      >
        <span>Open Core Inspector →</span>
        <span className="block mt-0.5 text-[9px] text-[var(--text-muted)]">
          View SM-level memory hierarchy detail
        </span>
      </button>
    </div>
  );
}
