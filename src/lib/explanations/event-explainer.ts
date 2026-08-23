/**
 * Event Explainer for GPU Explorer.
 * Converts SimEvent objects into plain-language explanations
 * using only Glossary-defined terms.
 *
 * Requirements: 15.1, 15.3
 */

import type {
  SimEvent,
  SimEventType,
  InstructionIssueDetails,
  MemoryRequestDetails,
  CacheAccessDetails,
  WarpStateChangeDetails,
  BankConflictDetails,
  DataMovementDetails,
} from "@/lib/sim/events";

/**
 * Converts a SimEvent into a single plain-language sentence
 * using only Glossary-defined terms. Avoids undefined abbreviations.
 */
export function explainEvent(event: SimEvent): string {
  switch (event.type) {
    case "instruction_issue":
      return explainInstructionIssue(event);
    case "memory_request":
      return explainMemoryRequest(event);
    case "cache_hit":
      return explainCacheHit(event);
    case "cache_miss":
      return explainCacheMiss(event);
    case "cache_eviction":
      return explainCacheEviction(event);
    case "warp_stall":
      return explainWarpStall(event);
    case "warp_resume":
      return explainWarpResume(event);
    case "warp_diverge":
      return explainWarpDiverge(event);
    case "warp_converge":
      return explainWarpConverge(event);
    case "sync_barrier":
      return explainSyncBarrier(event);
    case "bank_conflict":
      return explainBankConflict(event);
    case "data_movement":
      return explainDataMovement(event);
    default: {
      const _exhaustive: never = event.type;
      return `Unknown event at cycle ${event.cycle}.`;
    }
  }
}

function explainInstructionIssue(event: SimEvent): string {
  const details = event.details as InstructionIssueDetails;
  const opcode = details.instruction.opcode;
  const activeThreads = popcount(details.activeMask);
  const lineRef = event.sourceLine !== undefined ? ` [line ${event.sourceLine + 1}]` : "";
  return `Warp ${details.warpId} issued a ${opcode} instruction with ${activeThreads} active threads at cycle ${event.cycle}.${lineRef}`;
}

function explainMemoryRequest(event: SimEvent): string {
  const details = event.details as MemoryRequestDetails;
  const coalescedText = details.isCoalesced ? "coalesced" : "non-coalesced";
  const levelName = formatMemoryLevel(details.level);
  const activeLanes = popcount(details.activeMask);
  return `Warp ${details.warpId} made a ${coalescedText} memory request to ${levelName} (${activeLanes} active lanes, ${details.transactionCount} transaction${details.transactionCount !== 1 ? "s" : ""}) at cycle ${event.cycle}.`;
}

function explainCacheHit(event: SimEvent): string {
  const details = event.details as CacheAccessDetails;
  const cacheName = details.level === "l1" ? "L1 Cache" : "L2 Cache";
  return `${cacheName} hit on line ${details.lineIndex} at cycle ${event.cycle}.`;
}

function explainCacheMiss(event: SimEvent): string {
  const details = event.details as CacheAccessDetails;
  const cacheName = details.level === "l1" ? "L1 Cache" : "L2 Cache";
  return `${cacheName} miss on line ${details.lineIndex}, fetching data from the next Memory Hierarchy level at cycle ${event.cycle}.`;
}

function explainCacheEviction(event: SimEvent): string {
  const details = event.details as CacheAccessDetails;
  const cacheName = details.level === "l1" ? "L1 Cache" : "L2 Cache";
  return `${cacheName} evicted line ${details.evictedLine ?? details.lineIndex} using ${details.evictionPolicy} policy at cycle ${event.cycle}.`;
}

function explainWarpStall(event: SimEvent): string {
  const details = event.details as WarpStateChangeDetails;
  return `Warp ${details.warpId} stalled, transitioning from ${details.previousState} to ${details.newState} at cycle ${event.cycle}.`;
}

function explainWarpResume(event: SimEvent): string {
  const details = event.details as WarpStateChangeDetails;
  return `Warp ${details.warpId} resumed execution, transitioning from ${details.previousState} to ${details.newState} at cycle ${event.cycle}.`;
}

function explainWarpDiverge(event: SimEvent): string {
  const details = event.details as WarpStateChangeDetails;
  const activeThreads = popcount(details.activeMask);
  const truePath = activeThreads - (details.wastedSlots ?? 0);
  const falsePath = details.wastedSlots ?? 0;
  return `Warp ${details.warpId} diverged: ${truePath} threads take TRUE path, ${falsePath} take FALSE path → 50% SIMD efficiency (cycle ${event.cycle}).`;
}

function explainWarpConverge(event: SimEvent): string {
  const details = event.details as WarpStateChangeDetails;
  const activeThreads = popcount(details.activeMask);
  return `Warp ${details.warpId} converged with ${activeThreads} threads rejoining execution at cycle ${event.cycle}.`;
}

function explainSyncBarrier(event: SimEvent): string {
  return `Synchronization barrier reached at ${event.componentId} at cycle ${event.cycle}.`;
}

function explainBankConflict(event: SimEvent): string {
  const details = event.details as BankConflictDetails;
  if (details.isBroadcast) {
    return `Shared Memory bank ${details.bankId} broadcast to ${details.accessingThreads.length} threads at cycle ${event.cycle}.`;
  }
  return `Shared Memory bank ${details.bankId} experienced a ${details.conflictDegree}-way conflict with ${details.accessingThreads.length} threads at cycle ${event.cycle}.`;
}

function explainDataMovement(event: SimEvent): string {
  const details = event.details as DataMovementDetails;
  const sourceName = formatMemoryLevel(details.source);
  const destName = formatMemoryLevel(details.destination);
  const directionText = details.direction === "read" ? "read" : "write";
  return `Data ${directionText} of ${details.bytes} bytes moved from ${sourceName} to ${destName} at cycle ${event.cycle}.`;
}

// --- Helpers ---

function formatMemoryLevel(level: string): string {
  switch (level) {
    case "register":
      return "Register File";
    case "l1":
      return "L1 Cache";
    case "l2":
      return "L2 Cache";
    case "memory_controller":
      return "Memory Controller";
    case "vram":
      return "VRAM";
    default:
      return level;
  }
}

function popcount(n: number): number {
  let count = 0;
  let value = n >>> 0; // treat as unsigned 32-bit
  while (value) {
    count += value & 1;
    value >>>= 1;
  }
  return count;
}

/**
 * Returns a short label for the event type suitable for display in the list.
 */
export function getEventTypeLabel(type: SimEventType): string {
  switch (type) {
    case "instruction_issue":
      return "Instruction";
    case "memory_request":
      return "Memory";
    case "cache_hit":
      return "Cache Hit";
    case "cache_miss":
      return "Cache Miss";
    case "cache_eviction":
      return "Eviction";
    case "warp_stall":
      return "Stall";
    case "warp_resume":
      return "Resume";
    case "warp_diverge":
      return "Diverge";
    case "warp_converge":
      return "Converge";
    case "sync_barrier":
      return "Sync";
    case "bank_conflict":
      return "Conflict";
    case "data_movement":
      return "Data Move";
    default:
      return "Event";
  }
}

/**
 * Returns a Tailwind color class for an event type badge.
 */
export function getEventTypeColor(type: SimEventType): string {
  switch (type) {
    case "instruction_issue":
      return "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300";
    case "memory_request":
      return "bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-300";
    case "cache_hit":
      return "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300";
    case "cache_miss":
      return "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300";
    case "cache_eviction":
      return "bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-300";
    case "warp_stall":
      return "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-300";
    case "warp_resume":
      return "bg-teal-100 text-teal-800 dark:bg-teal-900/30 dark:text-teal-300";
    case "warp_diverge":
      return "bg-rose-100 text-rose-800 dark:bg-rose-900/30 dark:text-rose-300";
    case "warp_converge":
      return "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300";
    case "sync_barrier":
      return "bg-indigo-100 text-indigo-800 dark:bg-indigo-900/30 dark:text-indigo-300";
    case "bank_conflict":
      return "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300";
    case "data_movement":
      return "bg-cyan-100 text-cyan-800 dark:bg-cyan-900/30 dark:text-cyan-300";
    default:
      return "bg-gray-100 text-gray-800 dark:bg-gray-900/30 dark:text-gray-300";
  }
}
