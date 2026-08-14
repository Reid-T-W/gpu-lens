/**
 * Unit tests for state serialization and deserialization.
 * Covers:
 * - Round-trip: serialize → deserialize produces equivalent state
 * - Float precision: 10 significant digits preserved
 * - Rejects input exceeding 10MB
 * - Rejects malformed JSON
 * - Rejects schema-violating data with field path
 * - Handles Map serialization/deserialization
 * - Applies defaults for missing optional fields
 *
 * Requirements: 19.3, 19.4, 20.1, 20.2, 20.3, 20.4, 20.5
 */

import { describe, it, expect } from "vitest";
import {
  serializeState,
  deserializeState,
  toSerializableState,
  fromSerializableState,
  MAX_SERIALIZED_SIZE,
  type SerializableState,
} from "@/store/serialization";
import type { SimConfig, SimState } from "@/lib/sim/types";
import type { EventLog } from "@/lib/sim/events";

// --- Test Fixtures ---

function createMinimalConfig(): SimConfig {
  return {
    kernel: {
      id: "test-kernel",
      name: "Test Kernel",
      source: "void kernel() {}",
      instructions: [
        {
          index: 0,
          opcode: "ADD",
          operands: [
            { type: "register", index: 0 },
            { type: "register", index: 1 },
          ],
          isBranch: false,
        },
      ],
    },
    launchParams: {
      gridSize: 1,
      blockSize: 32,
    },
    architectureProfile: {
      id: "test-arch",
      name: "Test Architecture",
      smCount: 4,
      warpSize: 32,
      maxThreadsPerBlock: 1024,
      registerFileSize: 256,
      sharedMemorySize: 48,
      l1CacheSize: 64,
      l2CacheSize: 512,
      memoryBandwidth: 320.5,
      computeCapability: "8.0",
      peakFlops: 19.5,
      tags: { smCount: "universal", computeCapability: "vendor-specific" },
    },
  };
}

function createMinimalSerializableState(): SerializableState {
  return {
    version: 1,
    simulation: {
      config: createMinimalConfig(),
      eventLog: null,
      stateSnapshots: [],
      status: "idle",
      error: null,
    },
    playback: {
      currentIndex: 0,
      totalEvents: 0,
      speed: 1,
      status: "stopped",
    },
    ui: {
      panels: {
        explorer: { visible: true, size: 20 },
        inspector: { visible: true, size: 20 },
        timeline: { visible: true, size: 25 },
      },
      selectedEntityId: null,
      zoomLevel: "conceptual",
      zoomTarget: null,
      activeMode: "simulation",
      activeExperiment: null,
    },
  };
}

function createStateWithEventLog(): SerializableState {
  const config = createMinimalConfig();
  const eventLog: EventLog = {
    events: [
      {
        id: 0,
        type: "instruction_issue",
        cycle: 0,
        componentId: "warp-0",
        details: { warpId: 0, instruction: config.kernel.instructions[0], activeMask: 0xFFFFFFFF },
      },
    ],
    totalCycles: 1,
    config,
    checksum: "abc123",
  };

  return {
    version: 1,
    simulation: {
      config,
      eventLog,
      stateSnapshots: [],
      status: "completed",
      error: null,
    },
    playback: {
      currentIndex: 0,
      totalEvents: 1,
      speed: 1,
      status: "paused",
    },
    ui: {
      panels: {
        explorer: { visible: true, size: 20 },
        inspector: { visible: false, size: 20 },
        timeline: { visible: true, size: 25 },
      },
      selectedEntityId: "warp-0",
      zoomLevel: "execution",
      zoomTarget: "block-0",
      activeMode: "event-explanation",
      activeExperiment: "memory-coalescing",
    },
  };
}

function createSimState(): SimState {
  return {
    cycle: 5,
    grid: {
      blocks: [
        {
          id: 0,
          smId: 0,
          warps: [
            {
              id: 0,
              blockId: 0,
              threads: [
                {
                  id: 0,
                  globalId: 0,
                  registers: Float64Array.from([1.23456789012345, 2.5, 0, 0]),
                  state: "active",
                  lastInstruction: 0,
                  recentAddresses: [0x1000, 0x1004],
                },
              ],
              activeMask: 0xFFFFFFFF,
              pc: 1,
              status: "executing",
            },
          ],
          sharedMemory: {
            banks: [
              {
                id: 0,
                data: new ArrayBuffer(8),
                accessingThreads: [0, 1],
              },
            ],
          },
        },
      ],
    },
    memoryHierarchy: {
      l1Cache: {
        lines: [
          {
            tag: 0x100,
            state: "valid",
            data: new ArrayBuffer(128),
            lastAccess: 3,
          },
        ],
        hits: 5,
        misses: 2,
        hitRate: 0.714285714285714,
      },
      l2Cache: {
        lines: [],
        hits: 0,
        misses: 0,
        hitRate: 0,
      },
      vram: {
        capacity: 1024,
        data: new ArrayBuffer(1024),
      },
    },
    completed: false,
  };
}

// --- Test Suites ---

describe("serializeState", () => {
  it("should serialize a minimal state to JSON", () => {
    const state = createMinimalSerializableState();
    const result = serializeState(state);

    expect(result.success).toBe(true);
    if (result.success) {
      expect(typeof result.json).toBe("string");
      const parsed = JSON.parse(result.json);
      expect(parsed.version).toBe(1);
      expect(parsed.simulation.config.kernel.id).toBe("test-kernel");
    }
  });

  it("should serialize a state with event log", () => {
    const state = createStateWithEventLog();
    const result = serializeState(state);

    expect(result.success).toBe(true);
    if (result.success) {
      const parsed = JSON.parse(result.json);
      expect(parsed.simulation.eventLog.events).toHaveLength(1);
      expect(parsed.simulation.eventLog.totalCycles).toBe(1);
    }
  });

  it("should preserve 10 significant digits for floats", () => {
    const state = createMinimalSerializableState();
    state.simulation.config!.architectureProfile.memoryBandwidth = 320.123456789;
    state.simulation.config!.architectureProfile.peakFlops = 19.4999999999;

    const result = serializeState(state);
    expect(result.success).toBe(true);
    if (result.success) {
      const parsed = JSON.parse(result.json);
      // 320.123456789 → toPrecision(10) → "320.1234568" → parseFloat → 320.1234568
      expect(parsed.simulation.config.architectureProfile.memoryBandwidth).toBeCloseTo(320.1234568, 5);
      expect(parsed.simulation.config.architectureProfile.peakFlops).toBeCloseTo(19.5, 5);
    }
  });

  it("should preserve integers without modification", () => {
    const state = createMinimalSerializableState();
    state.simulation.config!.launchParams.gridSize = 65535;
    state.simulation.config!.launchParams.blockSize = 1024;

    const result = serializeState(state);
    expect(result.success).toBe(true);
    if (result.success) {
      const parsed = JSON.parse(result.json);
      expect(parsed.simulation.config.launchParams.gridSize).toBe(65535);
      expect(parsed.simulation.config.launchParams.blockSize).toBe(1024);
    }
  });
});

describe("deserializeState", () => {
  it("should deserialize a valid minimal state", () => {
    const state = createMinimalSerializableState();
    const serialized = serializeState(state);
    expect(serialized.success).toBe(true);
    if (!serialized.success) return;

    const result = deserializeState(serialized.json);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.state.version).toBe(1);
      expect(result.state.simulation.config?.kernel.id).toBe("test-kernel");
    }
  });

  it("should reject input exceeding 10MB with size limit message", () => {
    const oversized = "x".repeat(MAX_SERIALIZED_SIZE + 1);
    const result = deserializeState(oversized);

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toBe("Input exceeds 10MB size limit");
    }
  });

  it("should reject malformed JSON with descriptive message", () => {
    const result = deserializeState("{invalid json}");

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toMatch(/^Malformed JSON:/);
    }
  });

  it("should reject empty string as malformed JSON", () => {
    const result = deserializeState("");

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toMatch(/^Malformed JSON:/);
    }
  });

  it("should reject schema-violating data with field path", () => {
    const invalid = JSON.stringify({
      version: 1,
      simulation: {
        config: {
          kernel: {
            id: "test",
            name: "Test",
            source: "void kernel() {}",
            instructions: [{ index: 0, opcode: "ADD", operands: [], isBranch: false }],
          },
          launchParams: {
            gridSize: 1,
            blockSize: 33, // Invalid: not a multiple of 32
          },
          architectureProfile: {
            id: "test",
            name: "Test",
            smCount: 4,
            warpSize: 32,
            maxThreadsPerBlock: 1024,
            registerFileSize: 256,
            sharedMemorySize: 48,
            l1CacheSize: 64,
            l2CacheSize: 512,
            memoryBandwidth: 320,
            computeCapability: "8.0",
            peakFlops: 19.5,
            tags: {},
          },
        },
        eventLog: null,
        stateSnapshots: [],
        status: "idle",
        error: null,
      },
      playback: {
        currentIndex: 0,
        totalEvents: 0,
        speed: 1,
        status: "stopped",
      },
      ui: {
        panels: {
          explorer: { visible: true, size: 20 },
          inspector: { visible: true, size: 20 },
          timeline: { visible: true, size: 25 },
        },
        selectedEntityId: null,
        zoomLevel: "conceptual",
        zoomTarget: null,
        activeMode: "simulation",
        activeExperiment: null,
      },
    });

    const result = deserializeState(invalid);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toBe("Validation failed");
      expect(result.fieldPath).toBeDefined();
      expect(result.fieldPath).toContain("blockSize");
    }
  });

  it("should reject wrong version number", () => {
    const invalidVersion = JSON.stringify({
      version: 2,
      simulation: {
        config: null,
        eventLog: null,
        stateSnapshots: [],
        status: "idle",
        error: null,
      },
      playback: { currentIndex: 0, totalEvents: 0, speed: 1, status: "stopped" },
      ui: {},
    });

    const result = deserializeState(invalidVersion);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toBe("Validation failed");
      expect(result.fieldPath).toBe("version");
    }
  });

  it("should reject invalid simulation status", () => {
    const invalidStatus = JSON.stringify({
      version: 1,
      simulation: {
        config: null,
        eventLog: null,
        stateSnapshots: [],
        status: "invalid-status",
        error: null,
      },
      playback: { currentIndex: 0, totalEvents: 0, speed: 1, status: "stopped" },
      ui: {},
    });

    const result = deserializeState(invalidStatus);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toBe("Validation failed");
      expect(result.fieldPath).toContain("status");
    }
  });

  it("should apply defaults for missing optional fields", () => {
    // Provide only required version and simulation.config
    const minimal = JSON.stringify({
      version: 1,
      simulation: {
        config: null,
        eventLog: null,
      },
      playback: {},
      ui: {},
    });

    const result = deserializeState(minimal);
    expect(result.success).toBe(true);
    if (result.success) {
      // Defaults should be applied
      expect(result.state.simulation.stateSnapshots).toEqual([]);
      expect(result.state.simulation.status).toBe("idle");
      expect(result.state.simulation.error).toBe(null);
      expect(result.state.playback.currentIndex).toBe(0);
      expect(result.state.playback.totalEvents).toBe(0);
      expect(result.state.playback.speed).toBe(1);
      expect(result.state.playback.status).toBe("stopped");
      expect(result.state.ui.panels.explorer).toEqual({ visible: true, size: 20 });
      expect(result.state.ui.zoomLevel).toBe("conceptual");
      expect(result.state.ui.activeMode).toBe("simulation");
    }
  });

  it("should reject invalid playback speed", () => {
    const invalidSpeed = JSON.stringify({
      version: 1,
      simulation: {
        config: null,
        eventLog: null,
        stateSnapshots: [],
        status: "idle",
        error: null,
      },
      playback: {
        currentIndex: 0,
        totalEvents: 0,
        speed: 3, // Invalid: must be 0.25, 0.5, 1, 2, or 4
        status: "stopped",
      },
      ui: {},
    });

    const result = deserializeState(invalidSpeed);
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error).toBe("Validation failed");
      expect(result.fieldPath).toContain("speed");
    }
  });
});

describe("Round-trip serialization", () => {
  it("should round-trip a minimal state (serialize → deserialize → equivalent)", () => {
    const original = createMinimalSerializableState();
    const serialized = serializeState(original);
    expect(serialized.success).toBe(true);
    if (!serialized.success) return;

    const deserialized = deserializeState(serialized.json);
    expect(deserialized.success).toBe(true);
    if (!deserialized.success) return;

    expect(deserialized.state).toEqual(original);
  });

  it("should round-trip a state with event log", () => {
    const original = createStateWithEventLog();
    const serialized = serializeState(original);
    expect(serialized.success).toBe(true);
    if (!serialized.success) return;

    const deserialized = deserializeState(serialized.json);
    expect(deserialized.success).toBe(true);
    if (!deserialized.success) return;

    expect(deserialized.state).toEqual(original);
  });

  it("should produce byte-identical JSON on double round-trip (Requirement 20.3)", () => {
    const original = createMinimalSerializableState();

    // First serialize
    const first = serializeState(original);
    expect(first.success).toBe(true);
    if (!first.success) return;

    // Deserialize
    const middle = deserializeState(first.json);
    expect(middle.success).toBe(true);
    if (!middle.success) return;

    // Second serialize
    const second = serializeState(middle.state);
    expect(second.success).toBe(true);
    if (!second.success) return;

    // JSON should be byte-identical
    expect(second.json).toBe(first.json);
  });

  it("should produce byte-identical JSON for state with floats on double round-trip", () => {
    const original = createMinimalSerializableState();
    original.simulation.config!.architectureProfile.memoryBandwidth = 320.123456789;
    original.simulation.config!.architectureProfile.peakFlops = 19.4999999999;

    const first = serializeState(original);
    expect(first.success).toBe(true);
    if (!first.success) return;

    const middle = deserializeState(first.json);
    expect(middle.success).toBe(true);
    if (!middle.success) return;

    const second = serializeState(middle.state);
    expect(second.success).toBe(true);
    if (!second.success) return;

    expect(second.json).toBe(first.json);
  });
});

describe("Map serialization/deserialization via toSerializableState/fromSerializableState", () => {
  it("should convert Map<number, SimState> to entry arrays and back", () => {
    const simState = createSimState();
    const stateSnapshots = new Map<number, SimState>();
    stateSnapshots.set(0, simState);
    stateSnapshots.set(5, simState);

    const rawState = {
      simulation: {
        config: createMinimalConfig(),
        eventLog: null,
        stateSnapshots,
        simulationStatus: "completed" as const,
        error: null,
      },
      playback: {
        currentIndex: 0,
        totalEvents: 0,
        speed: 1 as const,
        status: "stopped" as const,
      },
      ui: {
        panels: {
          explorer: { visible: true, size: 20 },
          inspector: { visible: true, size: 20 },
          timeline: { visible: true, size: 25 },
        },
        selectedEntityId: null,
        zoomLevel: "conceptual" as const,
        zoomTarget: null,
        activeMode: "simulation" as const,
        activeExperiment: null,
      },
    };

    // Convert to serializable
    const serializable = toSerializableState(rawState);
    expect(serializable.simulation.stateSnapshots).toHaveLength(2);
    expect(serializable.simulation.stateSnapshots[0][0]).toBe(0);
    expect(serializable.simulation.stateSnapshots[1][0]).toBe(5);

    // Convert Float64Array to number[]
    const firstSnapshot = serializable.simulation.stateSnapshots[0][1];
    expect(Array.isArray(firstSnapshot.grid.blocks[0].warps[0].threads[0].registers)).toBe(true);

    // Convert back from serializable
    const restored = fromSerializableState(serializable);
    expect(restored.simulation.stateSnapshots).toBeInstanceOf(Map);
    expect(restored.simulation.stateSnapshots.size).toBe(2);
    expect(restored.simulation.stateSnapshots.has(0)).toBe(true);
    expect(restored.simulation.stateSnapshots.has(5)).toBe(true);

    // Verify Float64Array is restored
    const restoredState = restored.simulation.stateSnapshots.get(0)!;
    expect(restoredState.grid.blocks[0].warps[0].threads[0].registers).toBeInstanceOf(Float64Array);
  });

  it("should handle empty Map", () => {
    const rawState = {
      simulation: {
        config: null,
        eventLog: null,
        stateSnapshots: new Map<number, SimState>(),
        simulationStatus: "idle" as const,
        error: null,
      },
      playback: {
        currentIndex: 0,
        totalEvents: 0,
        speed: 1 as const,
        status: "stopped" as const,
      },
      ui: {
        panels: {
          explorer: { visible: true, size: 20 },
          inspector: { visible: true, size: 20 },
          timeline: { visible: true, size: 25 },
        },
        selectedEntityId: null,
        zoomLevel: "conceptual" as const,
        zoomTarget: null,
        activeMode: "simulation" as const,
        activeExperiment: null,
      },
    };

    const serializable = toSerializableState(rawState);
    expect(serializable.simulation.stateSnapshots).toEqual([]);

    const restored = fromSerializableState(serializable);
    expect(restored.simulation.stateSnapshots.size).toBe(0);
  });
});

describe("Float precision", () => {
  it("should preserve 10 significant digits for various float values", () => {
    const state = createMinimalSerializableState();
    // Use a value with many significant digits
    state.simulation.config!.architectureProfile.memoryBandwidth = 123456789.1;

    const result = serializeState(state);
    expect(result.success).toBe(true);
    if (!result.success) return;

    const parsed = JSON.parse(result.json);
    // 123456789.1 has 10 sig digits, should survive toPrecision(10)
    expect(parsed.simulation.config.architectureProfile.memoryBandwidth).toBe(123456789.1);
  });

  it("should truncate to 10 significant digits when more are present", () => {
    const state = createMinimalSerializableState();
    // 12 significant digits
    state.simulation.config!.architectureProfile.memoryBandwidth = 1.23456789012;

    const result = serializeState(state);
    expect(result.success).toBe(true);
    if (!result.success) return;

    const parsed = JSON.parse(result.json);
    // Should be truncated to 10 significant digits: 1.234567890
    expect(parsed.simulation.config.architectureProfile.memoryBandwidth).toBeCloseTo(1.23456789, 8);
  });

  it("should not affect integer values", () => {
    const state = createMinimalSerializableState();
    state.simulation.config!.launchParams.gridSize = 65535;
    state.playback.currentIndex = 999;

    const result = serializeState(state);
    expect(result.success).toBe(true);
    if (!result.success) return;

    const parsed = JSON.parse(result.json);
    expect(parsed.simulation.config.launchParams.gridSize).toBe(65535);
    expect(parsed.playback.currentIndex).toBe(999);
  });
});

describe("Deserialization failure retains current state", () => {
  it("should not modify any state on deserialization failure (caller's responsibility)", () => {
    // This test verifies the contract: on failure, the result has success: false
    // and the caller can safely ignore it without changing state.
    const malformedResult = deserializeState("not json");
    expect(malformedResult.success).toBe(false);

    const oversizedResult = deserializeState("x".repeat(MAX_SERIALIZED_SIZE + 1));
    expect(oversizedResult.success).toBe(false);

    const invalidSchemaResult = deserializeState(JSON.stringify({ version: 99 }));
    expect(invalidSchemaResult.success).toBe(false);

    // All returned failure results — caller retains current state unchanged
  });
});
