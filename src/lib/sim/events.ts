/**
 * Simulation event types for GPU Explorer.
 * Defines the complete event system used by the simulation engine
 * to produce deterministic event logs.
 */

import type { Instruction, SimConfig } from "./types";

// --- Event Type Discriminator ---

export type SimEventType =
  | "instruction_issue"
  | "memory_request"
  | "cache_hit"
  | "cache_miss"
  | "cache_eviction"
  | "warp_stall"
  | "warp_resume"
  | "warp_diverge"
  | "warp_converge"
  | "sync_barrier"
  | "bank_conflict"
  | "data_movement";

// --- Memory Level ---

export type MemoryLevel =
  | "register"
  | "l1"
  | "l2"
  | "memory_controller"
  | "vram";

// --- Event Detail Interfaces ---

export interface InstructionIssueDetails {
  warpId: number;
  instruction: Instruction;
  activeMask: number;
}

export interface MemoryRequestDetails {
  warpId: number;
  addresses: number[];
  transactionCount: number;
  isCoalesced: boolean;
  level: "l1" | "l2" | "vram";
}

export interface CacheAccessDetails {
  level: "l1" | "l2";
  lineIndex: number;
  isHit: boolean;
  evictedLine?: number;
  evictionPolicy: "LRU";
}

export interface WarpStateChangeDetails {
  warpId: number;
  previousState: "executing" | "stalled" | "completed" | "diverged";
  newState: "executing" | "stalled" | "completed" | "diverged";
  activeMask: number;
  wastedSlots?: number;
}

export interface BankConflictDetails {
  bankId: number;
  conflictDegree: number;
  accessingThreads: number[];
  isBroadcast: boolean;
}

export interface DataMovementDetails {
  source: MemoryLevel;
  destination: MemoryLevel;
  bytes: number;
  direction: "read" | "write";
}

// --- Discriminated Union of All Event Details ---

export type EventDetails =
  | InstructionIssueDetails
  | MemoryRequestDetails
  | CacheAccessDetails
  | WarpStateChangeDetails
  | BankConflictDetails
  | DataMovementDetails;

// --- Core Event Interface ---

export interface SimEvent {
  id: number;
  type: SimEventType;
  cycle: number;
  componentId: string;
  details: EventDetails;
}

// --- Complete Event Log ---

export interface EventLog {
  events: SimEvent[];
  totalCycles: number;
  config: SimConfig;
  checksum: string;
}
