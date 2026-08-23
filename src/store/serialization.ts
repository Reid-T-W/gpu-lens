/**
 * State serialization and deserialization for GPU Explorer.
 * Handles complete application state serialization to JSON with 10 significant digits for floats,
 * deserialization with Zod schema validation, and proper error reporting.
 *
 * Requirements: 19.3, 19.4, 20.1, 20.2, 20.3, 20.4, 20.5
 */

import { z } from "zod";
import {
  SimConfigSchema,
} from "@/lib/sim/schemas";
import type { SimConfig } from "@/lib/sim/types";
import type { EventLog } from "@/lib/sim/events";
import type { PlaybackSpeed, PlaybackStatus } from "./playback-slice";
import type { ZoomLevel, AppMode, PanelState } from "./ui-slice";

// --- Constants ---

/** Maximum allowed serialized state size (10MB) */
export const MAX_SERIALIZED_SIZE = 10 * 1024 * 1024;

// --- Result Types ---

export interface SerializationSuccess {
  success: true;
  json: string;
}

export interface SerializationError {
  success: false;
  error: string;
  fieldPath?: string;
}

export interface DeserializationSuccess<T> {
  success: true;
  state: T;
}

export type SerializeResult = SerializationSuccess | SerializationError;
export type DeserializeResult<T> = DeserializationSuccess<T> | SerializationError;

// --- Serializable State Shape ---

/**
 * The serializable portion of the application state.
 * Excludes functions, worker references, and non-serializable types.
 * Maps are converted to entry arrays, Float64Array to number arrays, ArrayBuffer to base64.
 */
export interface SerializableState {
  version: 1;
  simulation: {
    config: SimConfig | null;
    eventLog: EventLog | null;
    stateSnapshots: Array<[number, SerializableSimState]>;
    status: "idle" | "initializing" | "running" | "completed" | "error";
    error: string | null;
  };
  playback: {
    currentIndex: number;
    totalEvents: number;
    speed: PlaybackSpeed;
    status: PlaybackStatus;
  };
  ui: {
    panels: {
      explorer: PanelState;
      inspector: PanelState;
      timeline: PanelState;
    };
    selectedEntityId: string | null;
    zoomLevel: ZoomLevel;
    zoomTarget: string | null;
    activeMode: AppMode;
    activeExperiment: string | null;
  };
}

/** Serializable version of SimState (Float64Array → number[], ArrayBuffer → base64 string) */
export interface SerializableSimState {
  cycle: number;
  grid: {
    blocks: SerializableBlockState[];
  };
  memoryHierarchy: SerializableMemoryHierarchyState;
  completed: boolean;
}

interface SerializableBlockState {
  id: number;
  smId: number;
  warps: SerializableWarpState[];
  sharedMemory: {
    banks: SerializableSharedMemoryBank[];
  };
}

interface SerializableWarpState {
  id: number;
  blockId: number;
  threads: SerializableThreadState[];
  activeMask: number;
  pc: number;
  status: "executing" | "stalled" | "completed" | "diverged";
  stallReason?: "memory" | "sync" | "dependency";
}

interface SerializableThreadState {
  id: number;
  globalId: number;
  registers: number[]; // Float64Array → number[]
  state: "active" | "inactive" | "masked" | "diverged" | "completed";
  lastInstruction: number;
  recentAddresses: number[];
}

interface SerializableSharedMemoryBank {
  id: number;
  data: string; // ArrayBuffer → base64
  accessingThreads: number[];
}

interface SerializableMemoryHierarchyState {
  l1Cache: SerializableCacheState;
  l2Cache: SerializableCacheState;
  vram: {
    capacity: number;
    data: string; // ArrayBuffer → base64
  };
}

interface SerializableCacheState {
  lines: SerializableCacheLine[];
  hits: number;
  misses: number;
  hitRate: number;
}

interface SerializableCacheLine {
  tag: number;
  state: "empty" | "valid" | "hit" | "miss" | "evicted";
  data: string; // ArrayBuffer → base64
  lastAccess: number;
}

// --- Zod Schema for Deserialization Validation ---

const PanelStateSchema = z.object({
  visible: z.boolean(),
  size: z.number(),
});

const PlaybackSpeedSchema = z.union([
  z.literal(0.25),
  z.literal(0.5),
  z.literal(1),
  z.literal(2),
  z.literal(4),
]);

const PlaybackStatusSchema = z.enum(["stopped", "playing", "paused"]);

const ZoomLevelSchema = z.enum(["conceptual", "execution", "sm", "memory"]);

const AppModeSchema = z.enum([
  "simulation",
  "event-explanation",
  "performance-investigation",
]);

const SimEventTypeSchema = z.enum([
  "instruction_issue",
  "memory_request",
  "cache_hit",
  "cache_miss",
  "cache_eviction",
  "warp_stall",
  "warp_resume",
  "warp_diverge",
  "warp_converge",
  "sync_barrier",
  "bank_conflict",
  "data_movement",
  "register_write",
  "register_read",
  "alu_execute",
]);

const EventDetailsSchema = z.object({}).passthrough();

const SimEventSchema = z.object({
  id: z.number().int().nonnegative(),
  type: SimEventTypeSchema,
  cycle: z.number().int().nonnegative(),
  componentId: z.string(),
  details: EventDetailsSchema,
});

const EventLogSchema = z.object({
  events: z.array(SimEventSchema),
  totalCycles: z.number().int().nonnegative(),
  config: SimConfigSchema,
  checksum: z.string(),
});

const SerializableThreadStateSchema = z.object({
  id: z.number().int().nonnegative(),
  globalId: z.number().int().nonnegative(),
  registers: z.array(z.number()),
  state: z.enum(["active", "inactive", "masked", "diverged", "completed"]),
  lastInstruction: z.number().int(),
  recentAddresses: z.array(z.number()),
});

const SerializableWarpStateSchema = z.object({
  id: z.number().int().nonnegative(),
  blockId: z.number().int().nonnegative(),
  threads: z.array(SerializableThreadStateSchema),
  activeMask: z.number().int(),
  pc: z.number().int().nonnegative(),
  status: z.enum(["executing", "stalled", "completed", "diverged"]),
  stallReason: z.enum(["memory", "sync", "dependency"]).optional(),
});

const SerializableSharedMemoryBankSchema = z.object({
  id: z.number().int().nonnegative(),
  data: z.string(),
  accessingThreads: z.array(z.number().int().nonnegative()),
});

const SerializableBlockStateSchema = z.object({
  id: z.number().int().nonnegative(),
  smId: z.number().int().nonnegative(),
  warps: z.array(SerializableWarpStateSchema),
  sharedMemory: z.object({
    banks: z.array(SerializableSharedMemoryBankSchema),
  }),
});

const SerializableCacheLineSchema = z.object({
  tag: z.number(),
  state: z.enum(["empty", "valid", "hit", "miss", "evicted"]),
  data: z.string(),
  lastAccess: z.number().int().nonnegative(),
});

const SerializableCacheStateSchema = z.object({
  lines: z.array(SerializableCacheLineSchema),
  hits: z.number().int().nonnegative(),
  misses: z.number().int().nonnegative(),
  hitRate: z.number().min(0).max(1),
});

const SerializableMemoryHierarchySchema = z.object({
  l1Cache: SerializableCacheStateSchema,
  l2Cache: SerializableCacheStateSchema,
  vram: z.object({
    capacity: z.number().int().positive(),
    data: z.string(),
  }),
});

const SerializableSimStateSchema = z.object({
  cycle: z.number().int().nonnegative(),
  grid: z.object({
    blocks: z.array(SerializableBlockStateSchema),
  }),
  memoryHierarchy: SerializableMemoryHierarchySchema,
  completed: z.boolean(),
});

const StateSnapshotEntrySchema = z.tuple([
  z.number().int().nonnegative(),
  SerializableSimStateSchema,
]);

const SimulationStatusSchema = z.enum([
  "idle",
  "initializing",
  "running",
  "completed",
  "error",
]);

export const FullSerializableStateSchema = z.object({
  version: z.literal(1),
  simulation: z.object({
    config: SimConfigSchema.nullable(),
    eventLog: EventLogSchema.nullable(),
    stateSnapshots: z.array(StateSnapshotEntrySchema).default([]),
    status: SimulationStatusSchema.default("idle"),
    error: z.string().nullable().default(null),
  }),
  playback: z.object({
    currentIndex: z.number().int().nonnegative().default(0),
    totalEvents: z.number().int().nonnegative().default(0),
    speed: PlaybackSpeedSchema.default(1),
    status: PlaybackStatusSchema.default("stopped"),
  }),
  ui: z.object({
    panels: z.object({
      explorer: PanelStateSchema.default({ visible: true, size: 20 }),
      inspector: PanelStateSchema.default({ visible: true, size: 20 }),
      timeline: PanelStateSchema.default({ visible: true, size: 25 }),
    }).default({}),
    selectedEntityId: z.string().nullable().default(null),
    zoomLevel: ZoomLevelSchema.default("conceptual"),
    zoomTarget: z.string().nullable().default(null),
    activeMode: AppModeSchema.default("simulation"),
    activeExperiment: z.string().nullable().default(null),
  }).default({}),
});

// --- Utility: ArrayBuffer to base64 / base64 to ArrayBuffer ---

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCodePoint(byte);
  }
  return btoa(binary);
}

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.codePointAt(i)!;
  }
  return bytes.buffer;
}

// --- Custom JSON Replacer for 10 Significant Digits ---

/**
 * Custom JSON replacer that formats floating-point numbers to 10 significant digits.
 * Integer values are preserved as-is.
 */
function floatReplacer(_key: string, value: unknown): unknown {
  if (typeof value === "number" && !Number.isInteger(value) && Number.isFinite(value)) {
    // Use toPrecision(10) to preserve 10 significant digits, then parse back to number
    // to avoid trailing zeros in JSON output while keeping precision
    return Number.parseFloat(value.toPrecision(10));
  }
  return value;
}

// --- Serialization ---

/**
 * Serializes the application state to a JSON string.
 * - Converts Map objects to entry arrays [[key, value], ...]
 * - Converts Float64Array to regular number arrays
 * - Converts ArrayBuffer to base64 strings
 * - Formats floats with 10 significant digits
 */
export function serializeState(state: SerializableState): SerializeResult {
  try {
    const json = JSON.stringify(state, floatReplacer);
    return { success: true, json };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Unknown serialization error";
    return { success: false, error: `Serialization failed: ${message}` };
  }
}

/**
 * Converts raw application state (with Map, Float64Array, ArrayBuffer) to a SerializableState.
 * This should be called before serializeState when working with the actual store state.
 */
export function toSerializableState(rawState: {
  simulation: {
    config: SimConfig | null;
    eventLog: EventLog | null;
    stateSnapshots: Map<number, import("@/lib/sim/types").SimState>;
    simulationStatus: "idle" | "initializing" | "running" | "completed" | "error";
    error: string | null;
  };
  playback: {
    currentIndex: number;
    totalEvents: number;
    speed: PlaybackSpeed;
    status: PlaybackStatus;
  };
  ui: {
    panels: {
      explorer: PanelState;
      inspector: PanelState;
      timeline: PanelState;
    };
    selectedEntityId: string | null;
    zoomLevel: ZoomLevel;
    zoomTarget: string | null;
    activeMode: AppMode;
    activeExperiment: string | null;
  };
}): SerializableState {
  const snapshots: Array<[number, SerializableSimState]> = [];

  for (const [cycle, simState] of rawState.simulation.stateSnapshots.entries()) {
    snapshots.push([cycle, convertSimState(simState)]);
  }

  return {
    version: 1,
    simulation: {
      config: rawState.simulation.config,
      eventLog: rawState.simulation.eventLog,
      stateSnapshots: snapshots,
      status: rawState.simulation.simulationStatus,
      error: rawState.simulation.error,
    },
    playback: {
      currentIndex: rawState.playback.currentIndex,
      totalEvents: rawState.playback.totalEvents,
      speed: rawState.playback.speed,
      status: rawState.playback.status,
    },
    ui: rawState.ui,
  };
}

function convertSimState(
  simState: import("@/lib/sim/types").SimState
): SerializableSimState {
  return {
    cycle: simState.cycle,
    grid: {
      blocks: simState.grid.blocks.map((block) => ({
        id: block.id,
        smId: block.smId,
        warps: block.warps.map((warp) => ({
          id: warp.id,
          blockId: warp.blockId,
          threads: warp.threads.map((thread) => ({
            id: thread.id,
            globalId: thread.globalId,
            registers: Array.from(thread.registers),
            state: thread.state,
            lastInstruction: thread.lastInstruction,
            recentAddresses: [...thread.recentAddresses],
          })),
          activeMask: warp.activeMask,
          pc: warp.pc,
          status: warp.status,
          ...(warp.stallReason ? { stallReason: warp.stallReason } : {}),
        })),
        sharedMemory: {
          banks: block.sharedMemory.banks.map((bank) => ({
            id: bank.id,
            data: arrayBufferToBase64(bank.data),
            accessingThreads: [...bank.accessingThreads],
          })),
        },
      })),
    },
    memoryHierarchy: {
      l1Cache: convertCacheState(simState.memoryHierarchy.l1Cache),
      l2Cache: convertCacheState(simState.memoryHierarchy.l2Cache),
      vram: {
        capacity: simState.memoryHierarchy.vram.capacity,
        data: arrayBufferToBase64(simState.memoryHierarchy.vram.data),
      },
    },
    completed: simState.completed,
  };
}

function convertCacheState(
  cache: import("@/lib/sim/types").CacheState
): SerializableCacheState {
  return {
    lines: cache.lines.map((line) => ({
      tag: line.tag,
      state: line.state,
      data: arrayBufferToBase64(line.data),
      lastAccess: line.lastAccess,
    })),
    hits: cache.hits,
    misses: cache.misses,
    hitRate: cache.hitRate,
  };
}

// --- Deserialization ---

/**
 * Deserializes a JSON string into a SerializableState.
 * - Checks size limit (10MB)
 * - Validates JSON parsing
 * - Validates against Zod schema with defaults for missing optional fields
 * - Reports field-path errors for invalid data
 */
export function deserializeState(json: string): DeserializeResult<SerializableState> {
  // Size check (Requirement 20.5)
  if (json.length > MAX_SERIALIZED_SIZE) {
    return {
      success: false,
      error: "Input exceeds 10MB size limit",
    };
  }

  // Parse JSON (Requirement 20.4)
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Unknown parse error";
    return {
      success: false,
      error: `Malformed JSON: ${message}`,
    };
  }

  // Validate against Zod schema (Requirements 20.2, 20.4)
  const result = FullSerializableStateSchema.safeParse(parsed);

  if (!result.success) {
    // Extract the first validation error with its field path
    const firstIssue = result.error.issues[0];
    const fieldPath = firstIssue.path.join(".");
    return {
      success: false,
      error: "Validation failed",
      fieldPath: fieldPath || undefined,
    };
  }

  return {
    success: true,
    state: result.data as SerializableState,
  };
}

/**
 * Converts a deserialized SerializableState back into raw state objects
 * with proper Map, Float64Array, and ArrayBuffer types.
 */
export function fromSerializableState(serializable: SerializableState): {
  simulation: {
    config: SimConfig | null;
    eventLog: EventLog | null;
    stateSnapshots: Map<number, import("@/lib/sim/types").SimState>;
    simulationStatus: "idle" | "initializing" | "running" | "completed" | "error";
    error: string | null;
  };
  playback: {
    currentIndex: number;
    totalEvents: number;
    speed: PlaybackSpeed;
    status: PlaybackStatus;
  };
  ui: {
    panels: {
      explorer: PanelState;
      inspector: PanelState;
      timeline: PanelState;
    };
    selectedEntityId: string | null;
    zoomLevel: ZoomLevel;
    zoomTarget: string | null;
    activeMode: AppMode;
    activeExperiment: string | null;
  };
} {
  const stateSnapshots = new Map<number, import("@/lib/sim/types").SimState>();

  for (const [cycle, serializedSimState] of serializable.simulation.stateSnapshots) {
    stateSnapshots.set(cycle, restoreSimState(serializedSimState));
  }

  return {
    simulation: {
      config: serializable.simulation.config,
      eventLog: serializable.simulation.eventLog,
      stateSnapshots,
      simulationStatus: serializable.simulation.status,
      error: serializable.simulation.error,
    },
    playback: serializable.playback,
    ui: serializable.ui,
  };
}

function restoreSimState(
  serialized: SerializableSimState
): import("@/lib/sim/types").SimState {
  return {
    cycle: serialized.cycle,
    grid: {
      blocks: serialized.grid.blocks.map((block) => ({
        id: block.id,
        smId: block.smId,
        warps: block.warps.map((warp) => ({
          id: warp.id,
          blockId: warp.blockId,
          threads: warp.threads.map((thread) => ({
            id: thread.id,
            globalId: thread.globalId,
            registers: Float64Array.from(thread.registers),
            state: thread.state,
            lastInstruction: thread.lastInstruction,
            recentAddresses: [...thread.recentAddresses],
          })),
          activeMask: warp.activeMask,
          pc: warp.pc,
          status: warp.status,
          ...(warp.stallReason ? { stallReason: warp.stallReason } : {}),
        })),
        sharedMemory: {
          banks: block.sharedMemory.banks.map((bank) => ({
            id: bank.id,
            data: base64ToArrayBuffer(bank.data),
            accessingThreads: [...bank.accessingThreads],
          })),
        },
      })),
    },
    memoryHierarchy: {
      l1Cache: restoreCacheState(serialized.memoryHierarchy.l1Cache),
      l2Cache: restoreCacheState(serialized.memoryHierarchy.l2Cache),
      vram: {
        capacity: serialized.memoryHierarchy.vram.capacity,
        data: base64ToArrayBuffer(serialized.memoryHierarchy.vram.data),
      },
    },
    completed: serialized.completed,
  };
}

function restoreCacheState(
  serialized: SerializableCacheState
): import("@/lib/sim/types").CacheState {
  return {
    lines: serialized.lines.map((line) => ({
      tag: line.tag,
      state: line.state,
      data: base64ToArrayBuffer(line.data),
      lastAccess: line.lastAccess,
    })),
    hits: serialized.hits,
    misses: serialized.misses,
    hitRate: serialized.hitRate,
  };
}
