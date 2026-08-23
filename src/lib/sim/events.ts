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
  | "data_movement"
  | "register_write"
  | "register_read"
  | "alu_execute";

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
  /** 32-bit lane mask of the lanes that actually participate in this access (lane 0 = LSB). */
  activeMask: number;
  /** Whether this is a STORE (true) or LOAD (false/undefined). */
  isStore?: boolean;
}

export interface CacheAccessDetails {
  level: "l1" | "l2";
  lineIndex: number;
  isHit: boolean;
  evictedLine?: number;
  evictionPolicy: "LRU";
  /** 32-bit lane mask of the lanes that actually participate in this access (lane 0 = LSB). */
  activeMask: number;
  /** True when this cache access is triggered by a write-allocate policy during a STORE (not a LOAD). */
  isWriteAllocate?: boolean;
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
  /** 32-bit lane mask of the lanes that actually participate in this access (lane 0 = LSB). */
  activeMask: number;
}

export interface DataMovementDetails {
  source: MemoryLevel;
  destination: MemoryLevel;
  bytes: number;
  direction: "read" | "write";
  /** 32-bit lane mask of the lanes that actually participate in this access (lane 0 = LSB). */
  activeMask: number;
  /** True when this data movement is a cache-line fill for write-allocate during a STORE. */
  isWriteAllocate?: boolean;
}

export interface RegisterWriteDetails {
  warpId: number;
  register: number; // register index (0-15)
  registerName: string; // "R0", "R1", etc.
  activeMask: number;
  source: "l1" | "alu" | "immediate"; // where the value came from
}

export interface RegisterReadDetails {
  warpId: number;
  registers: number[]; // register indices being read
  registerNames: string[]; // "R0", "R1", etc.
  activeMask: number;
  destination: "alu" | "l1"; // where the value is going
}

export interface ALUExecuteDetails {
  warpId: number;
  operation: string; // "ADD", "MUL", etc.
  sourceRegisters: string[]; // ["R0", "R1"]
  destinationRegister: string; // "R2"
  activeMask: number;
}

// --- Discriminated Union of All Event Details ---

export type EventDetails =
  | InstructionIssueDetails
  | MemoryRequestDetails
  | CacheAccessDetails
  | WarpStateChangeDetails
  | BankConflictDetails
  | DataMovementDetails
  | RegisterWriteDetails
  | RegisterReadDetails
  | ALUExecuteDetails;

// --- Core Event Interface ---

export interface SimEvent {
  id: number;
  type: SimEventType;
  cycle: number;
  componentId: string;
  details: EventDetails;
  /**
   * 0-indexed line within the kernel's displayed source listing
   * (`KernelDefinition.source` split on newlines) that produced this event.
   */
  sourceLine?: number;
}

// --- Complete Event Log ---

export interface EventLog {
  events: SimEvent[];
  totalCycles: number;
  config: SimConfig;
  checksum: string;
}
