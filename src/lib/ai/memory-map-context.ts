/**
 * Formats the Compute vs Memory Bound panel state into a context string
 * for the AI assistant so it can give context-aware answers about
 * memory-bound vs compute-bound analysis.
 */

export interface MemoryMapMetrics {
  totalBytes: number;
  totalFlops: number;
  arithmeticIntensity: number;
  memoryTimeMs: number;
  computeTimeMs: number;
  executionTimeMs: number;
  bottleneck: "memory" | "compute" | "balanced";
  effectiveBandwidthGBs: number;
  pipelineFillFactor: number;
  memoryUtilization: number;
}

export interface MemoryMapKernel {
  name: string;
  code: string;
  bytesPerElement: number;
  flopsPerElement: number;
  description: string;
}

export interface MemoryMapAIContext {
  panelDescription: string;
  currentState: Record<string, unknown>;
}

function formatBytes(bytes: number): string {
  if (bytes >= 1e9) return `${(bytes / 1e9).toFixed(2)} GB`;
  if (bytes >= 1e6) return `${(bytes / 1e6).toFixed(2)} MB`;
  if (bytes >= 1e3) return `${(bytes / 1e3).toFixed(1)} KB`;
  return `${bytes} B`;
}

function formatTime(ms: number): string {
  if (ms >= 1000) return `${(ms / 1000).toFixed(3)} s`;
  if (ms >= 0.001) return `${ms.toFixed(4)} ms`;
  return `${(ms * 1000).toFixed(3)} us`;
}

/**
 * Build the AI context from the Compute vs Memory Bound panel state.
 */
export function buildMemoryMapContext(
  kernel: MemoryMapKernel,
  n: number,
  metrics: MemoryMapMetrics,
  assumptions: { theoreticalBandwidthGBs: number; computeThroughputTFLOPs: number; memoryEfficiency: number }
): MemoryMapAIContext {
  const panelDescription = [
    `The user is viewing the "Compute vs Memory Bound" analysis panel.`,
    ``,
    `Selected kernel: ${kernel.name}`,
    `Kernel code: ${kernel.code}`,
    `Kernel description: ${kernel.description}`,
    ``,
    `Per-element characteristics:`,
    `- Bytes per element: ${kernel.bytesPerElement} B (${kernel.bytesPerElement === 12 ? "2 loads + 1 store of FP32" : `${kernel.bytesPerElement / 4} FP32 accesses`})`,
    `- FLOPs per element: ${kernel.flopsPerElement}`,
    `- Arithmetic Intensity: ${metrics.arithmeticIntensity.toFixed(4)} FLOP/byte`,
    ``,
    `Problem size: N = ${n.toLocaleString()}`,
    `- Total memory traffic: ${formatBytes(metrics.totalBytes)}`,
    `- Total FLOPs: ${metrics.totalFlops.toLocaleString()}`,
    ``,
    `Model assumptions:`,
    `- Theoretical peak bandwidth: ${assumptions.theoreticalBandwidthGBs} GB/s`,
    `- Peak compute throughput: ${assumptions.computeThroughputTFLOPs} TFLOP/s`,
    `- Memory efficiency factor: ${(assumptions.memoryEfficiency * 100).toFixed(0)}%`,
    `- Pipeline fill factor at this N: ${(metrics.pipelineFillFactor * 100).toFixed(1)}%`,
    `- Effective achievable bandwidth: ${metrics.effectiveBandwidthGBs.toFixed(1)} GB/s`,
    ``,
    `Modeled performance:`,
    `- Memory time: ${formatTime(metrics.memoryTimeMs)}`,
    `- Compute time: ${formatTime(metrics.computeTimeMs)}`,
    `- Execution time (max of both): ${formatTime(metrics.executionTimeMs)}`,
    `- Bottleneck classification: ${metrics.bottleneck.toUpperCase()}-BOUND`,
    ``,
    `The user is learning about the Roofline model and whether their kernel is limited by memory bandwidth or compute throughput. Answer questions about arithmetic intensity, memory-bound vs compute-bound classification, what the numbers mean, and how to optimize. Use the actual values shown above in your explanations.`,
  ].join("\n");

  const currentState: Record<string, unknown> = {
    kernelName: kernel.name,
    kernelCode: kernel.code,
    bytesPerElement: kernel.bytesPerElement,
    flopsPerElement: kernel.flopsPerElement,
    arithmeticIntensity: metrics.arithmeticIntensity,
    problemSize: n,
    totalBytes: metrics.totalBytes,
    totalFlops: metrics.totalFlops,
    memoryTimeMs: metrics.memoryTimeMs,
    computeTimeMs: metrics.computeTimeMs,
    executionTimeMs: metrics.executionTimeMs,
    bottleneck: metrics.bottleneck,
    theoreticalBandwidthGBs: assumptions.theoreticalBandwidthGBs,
    computeThroughputTFLOPs: assumptions.computeThroughputTFLOPs,
    memoryEfficiency: assumptions.memoryEfficiency,
    pipelineFillFactor: metrics.pipelineFillFactor,
    effectiveBandwidthGBs: metrics.effectiveBandwidthGBs,
  };

  return { panelDescription, currentState };
}
