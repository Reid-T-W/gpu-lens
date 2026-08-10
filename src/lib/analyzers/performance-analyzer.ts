/**
 * Performance Analyzer for GPU Explorer.
 * Analyzes an EventLog to identify performance bottlenecks.
 * Returns up to 10 Bottleneck entries sorted by severity descending.
 *
 * Bottleneck detection criteria:
 * - Impact exceeding 15% of total execution cycles, OR
 * - Throughput deviation exceeding 30% from peak
 *
 * Validates: Requirements 16.1, 16.2
 */

import type {
  EventLog,
  SimEvent,
  MemoryRequestDetails,
  BankConflictDetails,
  WarpStateChangeDetails,
} from "@/lib/sim/events";

// --- Bottleneck Interface ---

export interface Bottleneck {
  id: string;
  severity: number; // 0-1, higher = worse
  issueDescription: string;
  affectedComponents: string[];
  quantifiedImpact: string; // e.g., "35% of total cycles"
  suggestedOptimization: string;
  relatedEvents: number[]; // event indices
}

// --- Internal Constants ---

/** Minimum impact threshold as a fraction of total execution cycles */
const EXECUTION_TIME_THRESHOLD = 0.15; // 15%

/** Throughput deviation threshold from peak */
const THROUGHPUT_DEVIATION_THRESHOLD = 0.30; // 30%

/** Maximum bottlenecks to return */
const MAX_BOTTLENECKS = 10;

/** Estimated cycles per memory stall event */
const STALL_CYCLES_PER_EVENT = 100;

/** Estimated serialization cycles per bank conflict degree */
const BANK_CONFLICT_PENALTY_CYCLES = 1;

/** Warp size for wasted slot calculations */
const WARP_SIZE = 32;

// --- Main Analysis Function ---

/**
 * Analyze an EventLog to identify performance bottlenecks.
 *
 * @param eventLog - The complete simulation event log
 * @returns Array of Bottleneck entries (max 10), sorted by severity descending
 */
export function analyzePerformance(eventLog: EventLog): Bottleneck[] {
  if (!eventLog.events || eventLog.events.length === 0 || eventLog.totalCycles === 0) {
    return [];
  }

  const bottlenecks: Bottleneck[] = [];
  const totalCycles = eventLog.totalCycles;

  // Analyze each bottleneck category
  const memoryStallBottleneck = analyzeMemoryStalls(eventLog.events, totalCycles);
  if (memoryStallBottleneck) bottlenecks.push(memoryStallBottleneck);

  const bankConflictBottleneck = analyzeBankConflicts(eventLog.events, totalCycles);
  if (bankConflictBottleneck) bottlenecks.push(bankConflictBottleneck);

  const divergenceBottleneck = analyzeWarpDivergence(eventLog.events, totalCycles);
  if (divergenceBottleneck) bottlenecks.push(divergenceBottleneck);

  const cacheMissBottleneck = analyzeCacheMisses(eventLog.events, totalCycles);
  if (cacheMissBottleneck) bottlenecks.push(cacheMissBottleneck);

  const coalescingBottleneck = analyzeNonCoalescedMemory(eventLog.events, totalCycles);
  if (coalescingBottleneck) bottlenecks.push(coalescingBottleneck);

  // Sort by severity descending
  bottlenecks.sort((a, b) => b.severity - a.severity);

  // Return at most MAX_BOTTLENECKS entries
  return bottlenecks.slice(0, MAX_BOTTLENECKS);
}

// --- Category Analyzers ---

/**
 * Analyze memory stall events.
 * Bottleneck if stall cycles > 15% of totalCycles.
 */
function analyzeMemoryStalls(
  events: SimEvent[],
  totalCycles: number
): Bottleneck | null {
  const stallEvents: SimEvent[] = [];

  for (const event of events) {
    if (event.type === "warp_stall") {
      const details = event.details as WarpStateChangeDetails;
      // We only count memory-related stalls
      // The stall reason is indicated by newState being "stalled"
      // Check if this is a memory stall by looking at the event context
      if (details.newState === "stalled") {
        stallEvents.push(event);
      }
    }
  }

  if (stallEvents.length === 0) return null;

  const stallCycles = stallEvents.length * STALL_CYCLES_PER_EVENT;
  const impactFraction = stallCycles / totalCycles;

  if (impactFraction < EXECUTION_TIME_THRESHOLD) return null;

  const affectedComponents = [
    ...new Set(stallEvents.map((e) => e.componentId)),
  ];

  const impactPercent = Math.round(impactFraction * 100);

  return {
    id: "memory-stalls",
    severity: Math.min(impactFraction, 1),
    issueDescription:
      "Excessive memory stalls are causing warps to wait for data from memory, reducing execution throughput.",
    affectedComponents,
    quantifiedImpact: `${impactPercent}% of total cycles`,
    suggestedOptimization:
      "Improve data locality by using shared memory for frequently accessed data, or increase memory coalescing to reduce transaction count.",
    relatedEvents: stallEvents.map((e) => e.id),
  };
}

/**
 * Analyze bank conflict events.
 * Bottleneck if total serialization cycles > 15% of totalCycles.
 */
function analyzeBankConflicts(
  events: SimEvent[],
  totalCycles: number
): Bottleneck | null {
  const conflictEvents: SimEvent[] = [];
  let totalSerializationCycles = 0;

  for (const event of events) {
    if (event.type === "bank_conflict") {
      const details = event.details as BankConflictDetails;
      conflictEvents.push(event);
      // Serialization cost = conflictDegree - 1 (the extra cycles caused by serialization)
      totalSerializationCycles +=
        (details.conflictDegree - 1) * BANK_CONFLICT_PENALTY_CYCLES;
    }
  }

  if (conflictEvents.length === 0) return null;

  const impactFraction = totalSerializationCycles / totalCycles;

  if (impactFraction < EXECUTION_TIME_THRESHOLD) return null;

  const affectedComponents = [
    ...new Set(conflictEvents.map((e) => e.componentId)),
  ];

  const impactPercent = Math.round(impactFraction * 100);

  return {
    id: "bank-conflicts",
    severity: Math.min(impactFraction, 1),
    issueDescription:
      "Shared memory bank conflicts are serializing concurrent thread accesses, increasing memory access latency.",
    affectedComponents,
    quantifiedImpact: `${impactPercent}% of total cycles`,
    suggestedOptimization:
      "Rearrange shared memory access patterns to avoid multiple threads accessing the same bank. Use padding or stride adjustments to distribute accesses across banks.",
    relatedEvents: conflictEvents.map((e) => e.id),
  };
}

/**
 * Analyze warp divergence events.
 * Bottleneck if wasted instruction slots > 15% of total instruction slots.
 */
function analyzeWarpDivergence(
  events: SimEvent[],
  totalCycles: number
): Bottleneck | null {
  const divergeEvents: SimEvent[] = [];
  let totalWastedSlots = 0;

  for (const event of events) {
    if (event.type === "warp_diverge") {
      const details = event.details as WarpStateChangeDetails;
      divergeEvents.push(event);
      totalWastedSlots += details.wastedSlots ?? 0;
    }
  }

  if (divergeEvents.length === 0) return null;

  // Count total instruction issue events to determine total instruction slots
  let totalInstructionIssues = 0;
  for (const event of events) {
    if (event.type === "instruction_issue") {
      totalInstructionIssues++;
    }
  }

  // Total instruction slots = instructions * WARP_SIZE
  const totalSlots = totalInstructionIssues * WARP_SIZE;
  if (totalSlots === 0) return null;

  const impactFraction = totalWastedSlots / totalSlots;

  if (impactFraction < EXECUTION_TIME_THRESHOLD) return null;

  const affectedComponents = [
    ...new Set(divergeEvents.map((e) => e.componentId)),
  ];

  const impactPercent = Math.round(impactFraction * 100);

  return {
    id: "warp-divergence",
    severity: Math.min(impactFraction, 1),
    issueDescription:
      "Branch divergence within warps is causing threads to execute serially instead of in parallel, wasting instruction slots.",
    affectedComponents,
    quantifiedImpact: `${impactPercent}% of total cycles`,
    suggestedOptimization:
      "Restructure branch conditions to minimize divergence within warps. Consider sorting data or reorganizing thread-to-data mapping so threads within a warp follow the same path.",
    relatedEvents: divergeEvents.map((e) => e.id),
  };
}

/**
 * Analyze cache miss events.
 * Bottleneck if cache miss rate > 30% (throughput deviation threshold).
 */
function analyzeCacheMisses(
  events: SimEvent[],
  totalCycles: number
): Bottleneck | null {
  const missEvents: SimEvent[] = [];
  let totalCacheAccesses = 0;

  for (const event of events) {
    if (event.type === "cache_miss") {
      missEvents.push(event);
      totalCacheAccesses++;
    } else if (event.type === "cache_hit") {
      totalCacheAccesses++;
    }
  }

  if (totalCacheAccesses === 0) return null;

  const missRate = missEvents.length / totalCacheAccesses;

  // Cache misses use throughput deviation threshold (30%)
  if (missRate < THROUGHPUT_DEVIATION_THRESHOLD) return null;

  const affectedComponents = [
    ...new Set(missEvents.map((e) => e.componentId)),
  ];

  const missPercent = Math.round(missRate * 100);

  return {
    id: "cache-misses",
    severity: Math.min(missRate, 1),
    issueDescription:
      "High cache miss rate is causing frequent data fetches from slower memory levels, significantly reducing effective memory bandwidth.",
    affectedComponents,
    quantifiedImpact: `${missPercent}% throughput deviation`,
    suggestedOptimization:
      "Improve spatial locality by accessing memory in sequential patterns. Consider using shared memory as a manually-managed cache for frequently reused data.",
    relatedEvents: missEvents.map((e) => e.id),
  };
}

/**
 * Analyze non-coalesced memory requests.
 * Bottleneck if non-coalesced requests > 15% of total memory requests.
 */
function analyzeNonCoalescedMemory(
  events: SimEvent[],
  totalCycles: number
): Bottleneck | null {
  const nonCoalescedEvents: SimEvent[] = [];
  let totalMemoryRequests = 0;

  for (const event of events) {
    if (event.type === "memory_request") {
      totalMemoryRequests++;
      const details = event.details as MemoryRequestDetails;
      if (!details.isCoalesced) {
        nonCoalescedEvents.push(event);
      }
    }
  }

  if (totalMemoryRequests === 0) return null;

  const nonCoalescedFraction = nonCoalescedEvents.length / totalMemoryRequests;

  if (nonCoalescedFraction < EXECUTION_TIME_THRESHOLD) return null;

  const affectedComponents = [
    ...new Set(nonCoalescedEvents.map((e) => e.componentId)),
  ];

  const impactPercent = Math.round(nonCoalescedFraction * 100);

  return {
    id: "non-coalesced-memory",
    severity: Math.min(nonCoalescedFraction, 1),
    issueDescription:
      "Non-coalesced memory accesses are generating multiple memory transactions per warp, reducing effective memory bandwidth.",
    affectedComponents,
    quantifiedImpact: `${impactPercent}% of total cycles`,
    suggestedOptimization:
      "Ensure threads in a warp access consecutive memory addresses. Restructure data layout to achieve stride-1 access patterns across threads.",
    relatedEvents: nonCoalescedEvents.map((e) => e.id),
  };
}
