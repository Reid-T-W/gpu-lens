"use client";

import { useState, useMemo, useEffect, useCallback } from "react";

// ============================================================
// KERNEL DEFINITIONS
// ============================================================

interface KernelDef {
  id: string;
  name: string;
  code: string;
  bytesPerElement: number;
  flopsPerElement: number;
  description: string;
  trafficExplanation: string;
}

const KERNELS: KernelDef[] = [
  {
    id: "vector-add",
    name: "Vector Addition (Memory Bound)",
    code: "C[i] = A[i] + B[i];",
    bytesPerElement: 12, // 2 loads (4B each) + 1 store (4B)
    flopsPerElement: 1,
    description:
      "Reads A[i] and B[i], adds them, stores to C[i]. Minimal computation per byte moved.",
    trafficExplanation:
      "2 FP32 loads (8 bytes) + 1 FP32 store (4 bytes) = 12 bytes per element under this model. Real hardware may differ due to caching, write policies, transaction granularity, and coalescing.",
  },
  {
    id: "compute-heavy",
    name: "Iterative Computation (Compute Bound)",
    code: "float x = A[i];\nfor (int k = 0; k < 256; ++k)\n    x = x * 1.000001f + 0.999999f;\nC[i] = x;",
    bytesPerElement: 8, // 1 load (4B) + 1 store (4B)
    flopsPerElement: 512, // 256 iterations × 2 ops (multiply + add)
    description:
      "Reads A[i], performs 256 iterations of multiply-add, stores result. High computation per byte.",
    trafficExplanation:
      "1 FP32 load (4 bytes) + 1 FP32 store (4 bytes) = 8 bytes per element. 256 iterations × 2 FLOPs = 512 FLOPs per element.",
  },
];

// ============================================================
// MODEL ASSUMPTIONS (configurable)
// ============================================================

interface ModelAssumptions {
  theoreticalBandwidthGBs: number; // GB/s
  computeThroughputTFLOPs: number; // TFLOP/s
  memoryEfficiency: number; // 0-1, fraction of peak achievable
}

const DEFAULT_ASSUMPTIONS: ModelAssumptions = {
  theoreticalBandwidthGBs: 640,
  computeThroughputTFLOPs: 1.5,
  memoryEfficiency: 0.85,
};

// ============================================================
// DERIVED METRICS COMPUTATION
// ============================================================

interface DerivedMetrics {
  // From kernel + N (facts)
  totalBytes: number;
  totalFlops: number;
  arithmeticIntensity: number; // FLOPs/byte

  // Model outputs
  pipelineFillFactor: number; // 0-1, models memory-level parallelism at given N
  effectiveBandwidthGBs: number; // actual BW achievable given efficiency
  memoryTimeMs: number;
  computeTimeMs: number;
  executionTimeMs: number;
  effectiveMeasuredBandwidthGBs: number; // traffic / execution_time
  memoryUtilization: number; // 0-1
  bottleneck: "memory" | "compute" | "balanced";
}

function computeMetrics(
  kernel: KernelDef,
  n: number,
  assumptions: ModelAssumptions
): DerivedMetrics {
  const totalBytes = n * kernel.bytesPerElement;
  const totalFlops = n * kernel.flopsPerElement;
  const arithmeticIntensity = kernel.flopsPerElement / kernel.bytesPerElement;

  // Pipeline fill factor: models the effect that small N doesn't generate
  // enough concurrent requests to fully utilize memory bandwidth.
  // This is physically motivated: GPUs need many in-flight requests to
  // saturate the memory pipeline (memory-level parallelism).
  // At N=1K, ~2% of bandwidth is achievable.
  // At N=100K, ~86% is achievable.
  // At N=1M+, effectively 100%.
  const pipelineFillFactor = Math.min(1, 1 - Math.exp(-n / 50_000));

  const effectiveBandwidthGBs =
    assumptions.theoreticalBandwidthGBs * assumptions.memoryEfficiency * pipelineFillFactor;
  const computeThroughputFLOPs = assumptions.computeThroughputTFLOPs * 1e12;

  const memoryTimeMs = effectiveBandwidthGBs > 0
    ? (totalBytes / (effectiveBandwidthGBs * 1e9)) * 1000
    : 0;
  const computeTimeMs = (totalFlops / computeThroughputFLOPs) * 1000;
  const executionTimeMs = Math.max(memoryTimeMs, computeTimeMs);

  // Effective measured bandwidth = traffic / actual execution time
  const effectiveMeasuredBandwidthGBs =
    executionTimeMs > 0
      ? totalBytes / (executionTimeMs / 1000) / 1e9
      : 0;

  // Memory utilization = how much of the memory system is being used
  // This is memory_time / execution_time (1.0 means memory is the bottleneck)
  const memoryUtilization =
    executionTimeMs > 0 ? Math.min(1, memoryTimeMs / executionTimeMs) : 0;

  let bottleneck: "memory" | "compute" | "balanced";
  const ratio = computeTimeMs > 0 ? memoryTimeMs / computeTimeMs : 1;
  if (ratio > 1.1) bottleneck = "memory";
  else if (ratio < 0.9) bottleneck = "compute";
  else bottleneck = "balanced";

  return {
    totalBytes,
    totalFlops,
    arithmeticIntensity,
    pipelineFillFactor,
    effectiveBandwidthGBs,
    memoryTimeMs,
    computeTimeMs,
    executionTimeMs,
    effectiveMeasuredBandwidthGBs,
    memoryUtilization,
    bottleneck,
  };
}

// ============================================================
// FORMATTING HELPERS
// ============================================================

function formatBytes(bytes: number): string {
  if (bytes >= 1e9) return `${(bytes / 1e9).toFixed(2)} GB`;
  if (bytes >= 1e6) return `${(bytes / 1e6).toFixed(2)} MB`;
  if (bytes >= 1e3) return `${(bytes / 1e3).toFixed(1)} KB`;
  return `${bytes} B`;
}

function formatFlops(flops: number): string {
  if (flops >= 1e12) return `${(flops / 1e12).toFixed(2)} TFLOP`;
  if (flops >= 1e9) return `${(flops / 1e9).toFixed(2)} GFLOP`;
  if (flops >= 1e6) return `${(flops / 1e6).toFixed(2)} MFLOP`;
  if (flops >= 1e3) return `${(flops / 1e3).toFixed(1)} KFLOP`;
  return `${flops} FLOP`;
}

function formatTime(ms: number): string {
  if (ms >= 1000) return `${(ms / 1000).toFixed(3)} s`;
  if (ms >= 0.001) return `${ms.toFixed(4)} ms`;
  return `${(ms * 1000).toFixed(3)} μs`;
}

// ============================================================
// BADGE COMPONENT
// ============================================================

function Badge({
  type,
}: {
  type: "derived" | "assumption" | "output";
}) {
  const styles = {
    derived: "bg-[#164e63] text-[#22d3ee] border-[#155e75]",
    assumption: "bg-[#422006] text-[#fbbf24] border-[#78350f]",
    output: "bg-[#14532d] text-[#4ade80] border-[#166534]",
  };
  const labels = {
    derived: "Derived",
    assumption: "Model assumption",
    output: "Model output",
  };

  return (
    <span
      className={`inline-block px-1.5 py-0.5 rounded text-[8px] font-mono uppercase tracking-wider border ${styles[type]}`}
    >
      {labels[type]}
    </span>
  );
}

// ============================================================
// INFO TOOLTIP
// ============================================================

function InfoTip({ text }: { text: string }) {
  const [show, setShow] = useState(false);

  return (
    <span className="relative inline-block ml-1">
      <button
        type="button"
        className="text-[var(--text-muted)] hover:text-[var(--accent-cyan)] text-[10px] cursor-help"
        onMouseEnter={() => setShow(true)}
        onMouseLeave={() => setShow(false)}
        onFocus={() => setShow(true)}
        onBlur={() => setShow(false)}
        aria-label="More information"
      >
        ⓘ
      </button>
      {show && (
        <span className="absolute z-50 bottom-full left-1/2 -translate-x-1/2 mb-1 w-64 p-2 rounded bg-[#1e293b] border border-[#475569] text-[9px] font-mono text-[var(--text-secondary)] shadow-lg leading-relaxed">
          {text}
        </span>
      )}
    </span>
  );
}

// ============================================================
// MAIN COMPONENT
// ============================================================

export function MemoryMapView() {
  const [selectedKernel, setSelectedKernel] = useState<string>("vector-add");
  const [n, setN] = useState(10_000_000);
  const [assumptions, setAssumptions] = useState(DEFAULT_ASSUMPTIONS);
  const [cycle, setCycle] = useState(0);
  const [assumptionsExpanded, setAssumptionsExpanded] = useState(false);

  // Animation timer
  useEffect(() => {
    const timer = setInterval(() => setCycle((prev) => prev + 1), 50);
    return () => clearInterval(timer);
  }, []);

  const kernel = KERNELS.find((k) => k.id === selectedKernel) ?? KERNELS[0];
  const metrics = useMemo(
    () => computeMetrics(kernel, n, assumptions),
    [kernel, n, assumptions]
  );

  // Also compute metrics for the OTHER kernel (for comparison graphs)
  const otherKernel =
    KERNELS.find((k) => k.id !== selectedKernel) ?? KERNELS[1];

  return (
    <div className="flex flex-col gap-4 overflow-y-auto h-full p-4">
      {/* 1. Kernel Selector */}
      <KernelSelector
        selectedKernel={selectedKernel}
        setSelectedKernel={setSelectedKernel}
      />

      {/* 2. N Slider */}
      <NSlider n={n} setN={setN} />

      {/* 3. Derived Facts (from kernel + N) */}
      <DerivedFacts kernel={kernel} n={n} metrics={metrics} />

      {/* 4. Bottleneck Indicator */}
      <BottleneckIndicator metrics={metrics} />

      {/* 5. Resource Demand Bars */}
      <ResourceDemandBars metrics={metrics} />

      {/* 6. Conceptual Memory System Activity (the animated bus) */}
      <MemorySystemActivity
        cycle={cycle}
        utilization={metrics.memoryUtilization}
        kernel={kernel}
        assumptions={assumptions}
        metrics={metrics}
        n={n}
      />

      {/* 7. Performance Graphs (both kernels) */}
      <PerformanceGraphs
        kernel={kernel}
        otherKernel={otherKernel}
        n={n}
        assumptions={assumptions}
      />

      {/* 8. Dynamic Educational Explanation */}
      <DynamicExplanation kernel={kernel} metrics={metrics} n={n} />

      {/* 9. Model Assumptions (collapsible) */}
      <AssumptionsPanel
        expanded={assumptionsExpanded}
        toggle={() => setAssumptionsExpanded((p) => !p)}
        assumptions={assumptions}
        setAssumptions={setAssumptions}
      />

      {/* 10. Learning Sequence */}
      <LearningSequence />
    </div>
  );
}

// ============================================================
// 1. KERNEL SELECTOR
// ============================================================

function KernelSelector({
  selectedKernel,
  setSelectedKernel,
}: {
  selectedKernel: string;
  setSelectedKernel: (id: string) => void;
}) {
  return (
    <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)] p-4">
      <h2 className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-3">
        Select Kernel
      </h2>
      <div className="grid grid-cols-2 gap-3">
        {KERNELS.map((k) => {
          const isActive = k.id === selectedKernel;
          return (
            <button
              key={k.id}
              type="button"
              onClick={() => setSelectedKernel(k.id)}
              className={`rounded-lg border p-3 text-left transition-colors ${
                isActive
                  ? "border-[var(--accent-blue)] bg-[#1e293b]"
                  : "border-[var(--border-color)] bg-[var(--bg-primary)] hover:border-[#475569]"
              }`}
            >
              <p className="font-mono text-[11px] font-bold text-[var(--text-primary)] mb-1">
                {k.name}
              </p>
              <pre className="font-mono text-[10px] text-[var(--accent-cyan)] whitespace-pre-wrap leading-relaxed">
                {k.code}
              </pre>
              <p className="font-mono text-[9px] text-[var(--text-muted)] mt-2">
                {k.description}
              </p>
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ============================================================
// 2. N SLIDER (logarithmic)
// ============================================================

function NSlider({ n, setN }: { n: number; setN: (v: number) => void }) {
  // Slider value is log10(n), range 3 to 8 (1K to 100M)
  const sliderValue = Math.log10(n);

  const handleSliderChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const logVal = Number.parseFloat(e.target.value);
      setN(Math.round(Math.pow(10, logVal)));
    },
    [setN]
  );

  return (
    <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)] p-4">
      <div className="flex items-center justify-between mb-2">
        <h2 className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
          Problem Size (N)
        </h2>
        <span className="font-mono text-sm font-bold text-[var(--text-primary)]">
          N = {n.toLocaleString()}
        </span>
      </div>
      <input
        type="range"
        min={3}
        max={8}
        step={0.01}
        value={sliderValue}
        onChange={handleSliderChange}
        className="w-full h-2 rounded-full appearance-none bg-[#1e293b] cursor-pointer
          [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-[var(--accent-blue)]
          [&::-moz-range-thumb]:w-4 [&::-moz-range-thumb]:h-4 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:bg-[var(--accent-blue)] [&::-moz-range-thumb]:border-0"
        aria-label={`Problem size N: ${n.toLocaleString()}`}
      />
      <div className="flex justify-between font-mono text-[9px] text-[var(--text-muted)] mt-1">
        <span>1,000</span>
        <span>10,000</span>
        <span>100,000</span>
        <span>1M</span>
        <span>10M</span>
        <span>100M</span>
      </div>
    </div>
  );
}

// ============================================================
// 3. DERIVED FACTS
// ============================================================

function DerivedFacts({
  kernel,
  n,
  metrics,
}: {
  kernel: KernelDef;
  n: number;
  metrics: DerivedMetrics;
}) {
  return (
    <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)] p-4">
      <div className="flex items-center gap-2 mb-3">
        <h2 className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
          Derived from Kernel + N
        </h2>
        <Badge type="derived" />
      </div>

      <div className="grid grid-cols-2 gap-x-8 gap-y-2">
        {/* Per-element facts */}
        <div className="flex justify-between font-mono text-[11px]">
          <span className="text-[var(--text-muted)]">
            Bytes / element
            <InfoTip text={kernel.trafficExplanation} />
          </span>
          <span className="text-[var(--text-primary)]">
            {kernel.bytesPerElement} B
          </span>
        </div>

        <div className="flex justify-between font-mono text-[11px]">
          <span className="text-[var(--text-muted)]">
            FLOPs / element
            <InfoTip
              text={`Each element requires ${kernel.flopsPerElement} floating-point operation(s) as defined by the kernel code.`}
            />
          </span>
          <span className="text-[var(--text-primary)]">
            {kernel.flopsPerElement}
          </span>
        </div>

        <div className="flex justify-between font-mono text-[11px]">
          <span className="text-[var(--text-muted)]">
            Arithmetic Intensity
            <InfoTip text="FLOPs per byte of memory traffic. Higher values mean more compute relative to memory access. This is the key metric in the Roofline model." />
          </span>
          <span className="text-[var(--accent-cyan)]">
            {metrics.arithmeticIntensity.toFixed(3)} FLOP/B
          </span>
        </div>

        <div className="flex justify-between font-mono text-[11px]">
          <span className="text-[var(--text-muted)]">N</span>
          <span className="text-[var(--text-primary)]">
            {n.toLocaleString()}
          </span>
        </div>

        {/* Totals */}
        <div className="flex justify-between font-mono text-[11px]">
          <span className="text-[var(--text-muted)]">
            Total Memory Traffic
            <InfoTip text={`N × bytes/element = ${n.toLocaleString()} × ${kernel.bytesPerElement} = ${formatBytes(metrics.totalBytes)}`} />
          </span>
          <span className="text-[var(--accent-green)]">
            {formatBytes(metrics.totalBytes)}
          </span>
        </div>

        <div className="flex justify-between font-mono text-[11px]">
          <span className="text-[var(--text-muted)]">
            Total FLOPs
            <InfoTip text={`N × FLOPs/element = ${n.toLocaleString()} × ${kernel.flopsPerElement} = ${formatFlops(metrics.totalFlops)}`} />
          </span>
          <span className="text-[var(--accent-green)]">
            {formatFlops(metrics.totalFlops)}
          </span>
        </div>

        <div className="flex justify-between font-mono text-[11px]">
          <span className="text-[var(--text-muted)]">
            Pipeline Fill
            <InfoTip text="At small N, fewer concurrent memory requests are in flight, reducing achievable bandwidth. This models the GPU's need for memory-level parallelism to saturate the bus." />
          </span>
          <span className="text-[var(--accent-cyan)]">
            {(metrics.pipelineFillFactor * 100).toFixed(0)}%
          </span>
          <Badge type="output" />
        </div>
      </div>
    </div>
  );
}

// ============================================================
// 4. BOTTLENECK INDICATOR
// ============================================================

function BottleneckIndicator({ metrics }: { metrics: DerivedMetrics }) {
  const colorMap = {
    memory: "var(--accent-blue)",
    compute: "var(--accent-amber)",
    balanced: "var(--accent-purple)",
  };

  const explanations = {
    memory:
      "Under the current model parameters, memory transfer takes longer than computation, so the kernel is modeled as memory-bound.",
    compute:
      "Under the current model parameters, computation takes longer than memory transfer, so the kernel is modeled as compute-bound.",
    balanced:
      "Under the current model parameters, memory transfer and computation take approximately equal time. The kernel is near the balance point.",
  };

  return (
    <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)] p-4">
      <div className="flex items-center gap-2 mb-3">
        <h2 className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
          Bottleneck Analysis
        </h2>
        <Badge type="output" />
      </div>

      <div className="flex items-center gap-4 mb-3">
        <span
          className="font-mono text-xl font-bold uppercase"
          style={{ color: colorMap[metrics.bottleneck] }}
        >
          {metrics.bottleneck}
        </span>
        <span className="font-mono text-[10px] text-[var(--text-muted)]">
          bound
        </span>
      </div>

      {/* Time breakdown */}
      <div className="grid grid-cols-3 gap-4 mb-3">
        <div className="flex flex-col">
          <span className="font-mono text-[9px] text-[var(--text-muted)]">
            Memory Time
          </span>
          <span className="font-mono text-[12px] text-[var(--accent-blue)]">
            {formatTime(metrics.memoryTimeMs)}
          </span>
        </div>
        <div className="flex flex-col">
          <span className="font-mono text-[9px] text-[var(--text-muted)]">
            Compute Time
          </span>
          <span className="font-mono text-[12px] text-[var(--accent-amber)]">
            {formatTime(metrics.computeTimeMs)}
          </span>
        </div>
        <div className="flex flex-col">
          <span className="font-mono text-[9px] text-[var(--text-muted)]">
            Execution Time = max(mem, compute)
          </span>
          <span className="font-mono text-[12px] font-bold text-[var(--text-primary)]">
            {formatTime(metrics.executionTimeMs)}
          </span>
        </div>
      </div>

      <p className="font-mono text-[10px] text-[var(--text-secondary)] leading-relaxed">
        {explanations[metrics.bottleneck]}
      </p>
    </div>
  );
}

// ============================================================
// 5. RESOURCE DEMAND BARS
// ============================================================

function ResourceDemandBars({ metrics }: { metrics: DerivedMetrics }) {
  const maxTime = Math.max(metrics.memoryTimeMs, metrics.computeTimeMs);
  const memPct = maxTime > 0 ? (metrics.memoryTimeMs / maxTime) * 100 : 0;
  const compPct = maxTime > 0 ? (metrics.computeTimeMs / maxTime) * 100 : 0;

  return (
    <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)] p-4">
      <div className="flex items-center gap-2 mb-3">
        <h2 className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
          Relative Resource Demand
        </h2>
        <Badge type="output" />
      </div>

      <p className="font-mono text-[9px] text-[var(--text-muted)] mb-3">
        Relative resource demand under current model parameters
      </p>

      {/* Memory bar */}
      <div className="flex items-center gap-3 mb-2">
        <span className="font-mono text-[10px] text-[var(--text-muted)] w-28 shrink-0">
          MEMORY DEMAND
        </span>
        <div className="flex-1 h-5 rounded bg-[#1e293b] relative overflow-hidden">
          <div
            className="h-full rounded bg-[var(--accent-blue)] transition-all duration-300"
            style={{ width: `${memPct}%` }}
          />
        </div>
        <span className="font-mono text-[10px] text-[var(--text-secondary)] w-24 text-right shrink-0">
          {formatTime(metrics.memoryTimeMs)}
        </span>
      </div>

      {/* Compute bar */}
      <div className="flex items-center gap-3">
        <span className="font-mono text-[10px] text-[var(--text-muted)] w-28 shrink-0">
          COMPUTE DEMAND
        </span>
        <div className="flex-1 h-5 rounded bg-[#1e293b] relative overflow-hidden">
          <div
            className="h-full rounded bg-[var(--accent-amber)] transition-all duration-300"
            style={{ width: `${compPct}%` }}
          />
        </div>
        <span className="font-mono text-[10px] text-[var(--text-secondary)] w-24 text-right shrink-0">
          {formatTime(metrics.computeTimeMs)}
        </span>
      </div>
    </div>
  );
}

// ============================================================
// 6. CONCEPTUAL MEMORY SYSTEM ACTIVITY
// ============================================================

const CHANNELS = 8;

function MemorySystemActivity({
  cycle,
  utilization,
  kernel,
  assumptions,
  metrics,
  n,
}: {
  cycle: number;
  utilization: number;
  kernel: KernelDef;
  assumptions: ModelAssumptions;
  metrics: DerivedMetrics;
  n: number;
}) {
  const utilizationPct = utilization * 100;

  // For each channel, determine which segments are "active" based on cycle + utilization
  const channels = Array.from({ length: CHANNELS }, (_, chIdx) => {
    const segments = Array.from({ length: 32 }, (_, segIdx) => {
      const hash = (cycle * 7 + chIdx * 31 + segIdx * 13) % 100;
      const isActive = hash < utilizationPct;
      const isCommand = !isActive && hash < utilizationPct + 3;
      return { isActive, isCommand };
    });
    return segments;
  });

  return (
    <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)] p-4">
      {/* Title with honest labeling */}
      <div className="flex items-baseline gap-3 mb-1">
        <h2 className="font-mono text-sm font-bold text-[var(--text-primary)]">
          CONCEPTUAL MEMORY-SYSTEM ACTIVITY
        </h2>
      </div>
      <p className="font-mono text-[9px] text-[var(--text-muted)] mb-4 italic">
        Visual representation of modeled memory-system demand at N = {n.toLocaleString()}.
        Activity depends on both the kernel&apos;s arithmetic intensity and the pipeline fill level.
        This is not a hardware trace.
      </p>

      <div className="flex gap-6">
        {/* Left metrics panel */}
        <div className="flex flex-col gap-3 min-w-[180px]">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                Modeled Utilization
              </p>
              <Badge type="output" />
            </div>
            <p className="font-mono text-lg font-bold text-[var(--accent-green)]">
              {utilizationPct.toFixed(1)}%
            </p>
            {/* Progress bar */}
            <div className="mt-1 h-2 w-full rounded-full bg-[#1e293b]">
              <div
                className="h-2 rounded-full bg-[var(--accent-green)] transition-all"
                style={{ width: `${utilizationPct}%` }}
              />
            </div>
          </div>
          <div className="flex flex-col gap-1 font-mono text-[11px]">
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">Effective BW</span>
              <span className="text-[var(--text-primary)]">
                {metrics.effectiveMeasuredBandwidthGBs.toFixed(1)} GB/s
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">
                Theoretical Peak
                <InfoTip text="The theoretical maximum memory bandwidth of the modeled GPU." />
              </span>
              <span className="text-[var(--text-secondary)]">
                {assumptions.theoreticalBandwidthGBs} GB/s
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--text-muted)]">
                Achievable Peak
                <InfoTip text={`Theoretical × efficiency = ${assumptions.theoreticalBandwidthGBs} × ${(assumptions.memoryEfficiency * 100).toFixed(0)}% = ${metrics.effectiveBandwidthGBs.toFixed(0)} GB/s`} />
              </span>
              <span className="text-[var(--text-secondary)]">
                {metrics.effectiveBandwidthGBs.toFixed(0)} GB/s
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
              <span>Active (modeled)</span>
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
          <p className="font-mono text-[8px] text-[var(--text-muted)] mt-1 italic">
            Segment density represents modeled memory-system activity, not real
            bus transactions.
          </p>
        </div>
      </div>
    </div>
  );
}

// ============================================================
// 7. PERFORMANCE GRAPHS (both kernels)
// ============================================================

function PerformanceGraphs({
  kernel,
  otherKernel,
  n,
  assumptions,
}: {
  kernel: KernelDef;
  otherKernel: KernelDef;
  n: number;
  assumptions: ModelAssumptions;
}) {
  // Generate data points sweeping N from 1K to 100M
  const dataPoints = useMemo(() => {
    const numPoints = 20;
    const nValues = Array.from({ length: numPoints }, (_, i) => {
      const exp = 3 + (i * 5) / (numPoints - 1);
      return Math.round(Math.pow(10, exp));
    });

    const compute = (k: KernelDef) =>
      nValues.map((nVal) => computeMetrics(k, nVal, assumptions));

    const activeMetrics = compute(kernel);
    const otherMetricsArr = compute(otherKernel);

    return { nValues, activeMetrics, otherMetricsArr };
  }, [kernel, otherKernel, assumptions]);

  return (
    <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)] p-4">
      <div className="flex items-center gap-2 mb-3">
        <h2 className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
          Performance Characteristics vs Problem Size
        </h2>
        <Badge type="output" />
      </div>

      {/* Legend */}
      <div className="flex items-center gap-4 mb-3 font-mono text-[9px]">
        <div className="flex items-center gap-1">
          <div className="w-3 h-[2px] bg-[var(--accent-green)]" />
          <span className="text-[var(--text-secondary)]">{kernel.name}</span>
        </div>
        <div className="flex items-center gap-1">
          <div className="w-3 h-[2px] bg-[#475569]" />
          <span className="text-[var(--text-muted)]">{otherKernel.name}</span>
        </div>
      </div>

      <div className="grid grid-cols-4 gap-3">
        <DualLineChart
          title="Memory Traffic vs N"
          activeData={dataPoints.activeMetrics.map((m) => m.totalBytes / 1e6)}
          otherData={dataPoints.otherMetricsArr.map((m) => m.totalBytes / 1e6)}
          nValues={dataPoints.nValues}
          currentN={n}
          unit="MB"
        />
        <DualLineChart
          title="Total FLOPs vs N"
          activeData={dataPoints.activeMetrics.map((m) => m.totalFlops / 1e6)}
          otherData={dataPoints.otherMetricsArr.map((m) => m.totalFlops / 1e6)}
          nValues={dataPoints.nValues}
          currentN={n}
          unit="MFLOP"
        />
        <DualLineChart
          title="Execution Time vs N"
          activeData={dataPoints.activeMetrics.map((m) => m.executionTimeMs)}
          otherData={dataPoints.otherMetricsArr.map((m) => m.executionTimeMs)}
          nValues={dataPoints.nValues}
          currentN={n}
          unit="ms"
        />
        <DualLineChart
          title="Effective BW vs N"
          activeData={dataPoints.activeMetrics.map(
            (m) => m.effectiveMeasuredBandwidthGBs
          )}
          otherData={dataPoints.otherMetricsArr.map(
            (m) => m.effectiveMeasuredBandwidthGBs
          )}
          nValues={dataPoints.nValues}
          currentN={n}
          unit="GB/s"
          dashedLine={assumptions.theoreticalBandwidthGBs}
        />
      </div>
    </div>
  );
}

function DualLineChart({
  title,
  activeData,
  otherData,
  nValues,
  currentN,
  unit,
  dashedLine,
}: {
  title: string;
  activeData: number[];
  otherData: number[];
  nValues: number[];
  currentN: number;
  unit: string;
  dashedLine?: number;
}) {
  const width = 200;
  const height = 110;
  const padding = { top: 10, right: 10, bottom: 20, left: 40 };
  const chartW = width - padding.left - padding.right;
  const chartH = height - padding.top - padding.bottom;

  const allValues = [...activeData, ...otherData];
  if (dashedLine !== undefined) allValues.push(dashedLine);
  const maxY = Math.max(...allValues, 1);

  const buildPolyline = (data: number[]) =>
    data
      .map((y, i) => {
        const x = padding.left + (i / (data.length - 1)) * chartW;
        const yPos = padding.top + chartH - (y / maxY) * chartH;
        return `${x},${yPos}`;
      })
      .join(" ");

  const activePoints = buildPolyline(activeData);
  const otherPoints = buildPolyline(otherData);

  // Format maxY label
  const formatLabel = (val: number): string => {
    if (val >= 1e6) return `${(val / 1e6).toFixed(0)}M`;
    if (val >= 1e3) return `${(val / 1e3).toFixed(0)}K`;
    return val.toFixed(val < 10 ? 2 : 0);
  };

  return (
    <div className="flex flex-col items-center">
      <p className="font-mono text-[8px] text-[var(--text-muted)] mb-1 text-center">
        {title}
      </p>
      <svg
        width={width}
        height={height}
        className="bg-[#0f172a] rounded"
        aria-label={title}
      >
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

        {/* Dashed reference line */}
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

        {/* Other kernel line (gray, behind) */}
        <polyline
          points={otherPoints}
          fill="none"
          stroke="#475569"
          strokeWidth={1}
          strokeDasharray="2 2"
        />

        {/* Active kernel line (green, front) */}
        <polyline
          points={activePoints}
          fill="none"
          stroke="var(--accent-green)"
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
          {formatLabel(maxY)}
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

        {/* Unit label */}
        <text
          x={padding.left + chartW}
          y={padding.top + 8}
          fill="#64748b"
          fontSize="6"
          fontFamily="monospace"
          textAnchor="end"
        >
          [{unit}]
        </text>
      </svg>
    </div>
  );
}

// ============================================================
// 8. DYNAMIC EXPLANATION
// ============================================================

function DynamicExplanation({
  kernel,
  metrics,
  n,
}: {
  kernel: KernelDef;
  metrics: DerivedMetrics;
  n: number;
}) {
  let explanation: string;

  if (metrics.bottleneck === "memory") {
    explanation = `With an arithmetic intensity of ${metrics.arithmeticIntensity.toFixed(3)} FLOP/byte, "${kernel.name}" performs very little computation relative to data movement. The memory subsystem takes ${formatTime(metrics.memoryTimeMs)} to deliver the required ${formatBytes(metrics.totalBytes)}, while the compute units would only need ${formatTime(metrics.computeTimeMs)} for the ${formatFlops(metrics.totalFlops)} of work. The GPU's compute cores sit largely idle waiting for data. To improve performance, you would need to either reduce memory traffic (e.g., caching, data reuse) or increase arithmetic intensity (more operations per element).`;
  } else if (metrics.bottleneck === "compute") {
    explanation = `With an arithmetic intensity of ${metrics.arithmeticIntensity.toFixed(1)} FLOP/byte, "${kernel.name}" performs intensive computation relative to data movement. The compute units require ${formatTime(metrics.computeTimeMs)} to process ${formatFlops(metrics.totalFlops)}, while the memory subsystem can deliver the required ${formatBytes(metrics.totalBytes)} in only ${formatTime(metrics.memoryTimeMs)}. The memory bus has spare capacity. To improve performance, you would need to reduce computational work (e.g., algorithmic optimization) or exploit instruction-level parallelism.`;
  } else {
    explanation = `With an arithmetic intensity of ${metrics.arithmeticIntensity.toFixed(3)} FLOP/byte, "${kernel.name}" is near the balance point where memory transfer time (${formatTime(metrics.memoryTimeMs)}) approximately equals compute time (${formatTime(metrics.computeTimeMs)}). This means neither resource is significantly underutilized. This is often the ideal operating point for a kernel, as both subsystems are fully engaged.`;
  }

  return (
    <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)] p-4">
      <h2 className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-2">
        What This Means
      </h2>
      <p className="font-mono text-[11px] text-[var(--text-secondary)] leading-relaxed">
        {explanation}
      </p>
    </div>
  );
}

// ============================================================
// 9. ASSUMPTIONS PANEL (collapsible)
// ============================================================

function AssumptionsPanel({
  expanded,
  toggle,
  assumptions,
  setAssumptions,
}: {
  expanded: boolean;
  toggle: () => void;
  assumptions: ModelAssumptions;
  setAssumptions: (a: ModelAssumptions) => void;
}) {
  return (
    <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)] p-4">
      <button
        type="button"
        onClick={toggle}
        className="flex items-center gap-2 w-full text-left"
      >
        <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
          Model Assumptions
        </span>
        <Badge type="assumption" />
        <span className="font-mono text-[11px] text-[var(--text-muted)] ml-auto">
          {expanded ? "▼" : "▶"}
        </span>
      </button>

      {expanded && (
        <div className="mt-4 flex flex-col gap-4">
          {/* Bandwidth */}
          <div className="flex flex-col gap-1">
            <label
              htmlFor="assumption-bandwidth"
              className="font-mono text-[10px] text-[var(--text-muted)]"
            >
              Theoretical Memory Bandwidth (GB/s)
            </label>
            <input
              id="assumption-bandwidth"
              type="number"
              value={assumptions.theoreticalBandwidthGBs}
              onChange={(e) =>
                setAssumptions({
                  ...assumptions,
                  theoreticalBandwidthGBs: Number.parseFloat(e.target.value) || 0,
                })
              }
              className="w-32 rounded border border-[var(--border-color)] bg-[#1e293b] px-2 py-1 font-mono text-[11px] text-[var(--text-primary)]"
            />
          </div>

          {/* Compute throughput */}
          <div className="flex flex-col gap-1">
            <label
              htmlFor="assumption-compute"
              className="font-mono text-[10px] text-[var(--text-muted)]"
            >
              Compute Throughput (TFLOP/s)
            </label>
            <input
              id="assumption-compute"
              type="number"
              step={0.1}
              value={assumptions.computeThroughputTFLOPs}
              onChange={(e) =>
                setAssumptions({
                  ...assumptions,
                  computeThroughputTFLOPs: Number.parseFloat(e.target.value) || 0,
                })
              }
              className="w-32 rounded border border-[var(--border-color)] bg-[#1e293b] px-2 py-1 font-mono text-[11px] text-[var(--text-primary)]"
            />
          </div>

          {/* Memory efficiency */}
          <div className="flex flex-col gap-1">
            <label
              htmlFor="assumption-efficiency"
              className="font-mono text-[10px] text-[var(--text-muted)]"
            >
              Memory Efficiency ({(assumptions.memoryEfficiency * 100).toFixed(0)}%)
            </label>
            <input
              id="assumption-efficiency"
              type="range"
              min={0.1}
              max={1.0}
              step={0.01}
              value={assumptions.memoryEfficiency}
              onChange={(e) =>
                setAssumptions({
                  ...assumptions,
                  memoryEfficiency: Number.parseFloat(e.target.value),
                })
              }
              className="w-48 h-2 rounded-full appearance-none bg-[#1e293b] cursor-pointer
                [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-3 [&::-webkit-slider-thumb]:h-3 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-[var(--accent-amber)]
                [&::-moz-range-thumb]:w-3 [&::-moz-range-thumb]:h-3 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:bg-[var(--accent-amber)] [&::-moz-range-thumb]:border-0"
            />
          </div>

          {/* Reset button */}
          <button
            type="button"
            onClick={() => setAssumptions(DEFAULT_ASSUMPTIONS)}
            className="w-fit rounded border border-[var(--border-color)] bg-[var(--bg-elevated)] px-3 py-1 font-mono text-[10px] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
          >
            Reset to defaults
          </button>

          {/* Disclaimer */}
          <div className="font-mono text-[9px] text-[var(--text-muted)] leading-relaxed border-t border-[var(--border-color)] pt-3 mt-2 flex flex-col gap-2">
            <p>
              <span className="text-[var(--accent-cyan)] font-bold">Pipeline fill model:</span>{" "}
              <code className="text-[var(--accent-cyan)]">1 - exp(-N / 50,000)</code>
              <br />
              This approximates the effect of memory-level parallelism.
              The constant 50,000 is illustrative; real GPUs vary.
            </p>
            <p>
              This is an educational performance model, not a cycle-accurate GPU
              simulator. It uses a simplified roofline-style analysis:{" "}
              <code className="text-[var(--accent-cyan)]">
                execution_time = max(memory_time, compute_time)
              </code>
              . Real GPUs exhibit overlapping, latency hiding, cache effects,
              occupancy limitations, warp scheduling, and many other behaviors not
              captured here.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================
// 10. LEARNING SEQUENCE
// ============================================================

function LearningSequence() {
  const steps = [
    "Start with the Vector Addition kernel. Notice its extremely low arithmetic intensity (0.083 FLOP/byte). This is a classic memory-bound kernel.",
    "Drag the N slider and observe that execution time scales linearly with N. The bottleneck remains \"MEMORY\" regardless of N — this is intrinsic to the kernel's arithmetic intensity.",
    "Switch to the Iterative Computation kernel. Notice the arithmetic intensity jumps to 64 FLOP/byte. The bottleneck flips to \"COMPUTE\".",
    "Compare the two lines in the Effective Bandwidth graph. The memory-bound kernel achieves near-peak bandwidth; the compute-bound kernel uses only a fraction because the memory system finishes early.",
    "Open the Model Assumptions panel and reduce memory efficiency to 50%. Watch how this changes the balance point — a less efficient memory system makes even moderately compute-heavy kernels become memory-bound.",
  ];

  return (
    <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)] p-4">
      <h2 className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-3">
        What to Notice
      </h2>
      <ol className="flex flex-col gap-2">
        {steps.map((step, i) => (
          <li key={i} className="flex gap-2">
            <span className="font-mono text-[11px] font-bold text-[var(--accent-blue)] shrink-0">
              {i + 1}.
            </span>
            <span className="font-mono text-[10px] text-[var(--text-secondary)] leading-relaxed">
              {step}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
