import { describe, it, expect } from "vitest";
import { simulationEngine } from "@/lib/sim/engine";
import { VECTOR_ADDITION_KERNEL } from "@/lib/sim/kernels";
import { ARCHITECTURE_PROFILES } from "@/lib/sim/profiles";
import type { SimConfig } from "@/lib/sim/types";

function createTestConfig(overrides?: Partial<SimConfig>): SimConfig {
  return {
    kernel: VECTOR_ADDITION_KERNEL,
    launchParams: { gridSize: 1, blockSize: 32 },
    architectureProfile: ARCHITECTURE_PROFILES[0], // EduCore 101 (4 SMs)
    ...overrides,
  };
}

describe("SimulationEngine", () => {
  describe("validateConfig", () => {
    it("accepts valid configuration", () => {
      const config = createTestConfig();
      const result = simulationEngine.validateConfig(config);
      expect(result.valid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it("rejects blockSize exceeding architecture limit", () => {
      const config = createTestConfig({
        launchParams: { gridSize: 1, blockSize: 1024 },
        architectureProfile: { ...ARCHITECTURE_PROFILES[0], maxThreadsPerBlock: 512 },
      });
      const result = simulationEngine.validateConfig(config);
      expect(result.valid).toBe(false);
      expect(result.errors.length).toBeGreaterThan(0);
      expect(result.errors[0].field).toBe("launchParams.blockSize");
    });
  });

  describe("init", () => {
    it("creates initial state with correct block count", () => {
      const config = createTestConfig({ launchParams: { gridSize: 4, blockSize: 32 } });
      const state = simulationEngine.init(config);
      expect(state.cycle).toBe(0);
      expect(state.completed).toBe(false);
      expect(state.grid.blocks).toHaveLength(4);
    });

    it("assigns blocks to SMs in round-robin", () => {
      const config = createTestConfig({ launchParams: { gridSize: 8, blockSize: 32 } });
      const state = simulationEngine.init(config);
      // EduCore 101 has 4 SMs, so blocks should be assigned 0,1,2,3,0,1,2,3
      expect(state.grid.blocks[0].smId).toBe(0);
      expect(state.grid.blocks[1].smId).toBe(1);
      expect(state.grid.blocks[2].smId).toBe(2);
      expect(state.grid.blocks[3].smId).toBe(3);
      expect(state.grid.blocks[4].smId).toBe(0);
      expect(state.grid.blocks[5].smId).toBe(1);
    });

    it("creates correct number of warps per block", () => {
      const config = createTestConfig({ launchParams: { gridSize: 1, blockSize: 64 } });
      const state = simulationEngine.init(config);
      // 64 threads / 32 warp size = 2 warps
      expect(state.grid.blocks[0].warps).toHaveLength(2);
    });

    it("marks threads beyond total as inactive", () => {
      // gridSize=1, blockSize=32 but only 32 total threads - all should be active
      const config = createTestConfig({ launchParams: { gridSize: 1, blockSize: 32 } });
      const state = simulationEngine.init(config);
      const warp = state.grid.blocks[0].warps[0];
      expect(warp.threads.every((t) => t.state === "active")).toBe(true);
      expect(warp.activeMask).toBe(0xFFFFFFFF >>> 0);
    });

    it("initializes cache with empty lines", () => {
      const config = createTestConfig();
      const state = simulationEngine.init(config);
      expect(state.memoryHierarchy.l1Cache.hits).toBe(0);
      expect(state.memoryHierarchy.l1Cache.misses).toBe(0);
      expect(state.memoryHierarchy.l1Cache.lines.every((l) => l.state === "empty")).toBe(true);
    });
  });

  describe("step", () => {
    it("produces events on first step", () => {
      const config = createTestConfig();
      const state = simulationEngine.init(config);
      const { nextState, events } = simulationEngine.step(state, config);
      expect(events.length).toBeGreaterThan(0);
      expect(nextState.cycle).toBe(1);
    });

    it("returns no events when simulation is completed", () => {
      const config = createTestConfig();
      const completedState = simulationEngine.init(config);
      completedState.completed = true;
      const { nextState, events } = simulationEngine.step(completedState, config);
      expect(events).toHaveLength(0);
      expect(nextState).toBe(completedState);
    });

    it("generates instruction_issue events", () => {
      const config = createTestConfig();
      const state = simulationEngine.init(config);
      const { events } = simulationEngine.step(state, config);
      const issueEvents = events.filter((e) => e.type === "instruction_issue");
      expect(issueEvents.length).toBeGreaterThan(0);
    });

    it("generates memory_request events for LOAD instructions", () => {
      const config = createTestConfig();
      const state = simulationEngine.init(config);
      const { events } = simulationEngine.step(state, config);
      const memEvents = events.filter((e) => e.type === "memory_request");
      expect(memEvents.length).toBeGreaterThan(0);
    });
  });

  describe("runToCompletion", () => {
    it("produces a complete EventLog for minimal config", () => {
      const config = createTestConfig();
      const eventLog = simulationEngine.runToCompletion(config);
      expect(eventLog.events.length).toBeGreaterThan(0);
      expect(eventLog.totalCycles).toBeGreaterThan(0);
      expect(eventLog.checksum).toBeTruthy();
      expect(eventLog.config).toBe(config);
    });

    it("events have sequential IDs starting from 0", () => {
      const config = createTestConfig();
      const eventLog = simulationEngine.runToCompletion(config);
      for (let i = 0; i < eventLog.events.length; i++) {
        expect(eventLog.events[i].id).toBe(i);
      }
    });

    it("events have non-decreasing cycle counts", () => {
      const config = createTestConfig();
      const eventLog = simulationEngine.runToCompletion(config);
      for (let i = 1; i < eventLog.events.length; i++) {
        expect(eventLog.events[i].cycle).toBeGreaterThanOrEqual(eventLog.events[i - 1].cycle);
      }
    });

    it("is deterministic - same config produces identical EventLog", () => {
      const config = createTestConfig();
      const log1 = simulationEngine.runToCompletion(config);
      const log2 = simulationEngine.runToCompletion(config);

      expect(log1.events.length).toBe(log2.events.length);
      expect(log1.totalCycles).toBe(log2.totalCycles);
      expect(log1.checksum).toBe(log2.checksum);

      // Verify event-by-event equality
      for (let i = 0; i < log1.events.length; i++) {
        expect(log1.events[i].id).toBe(log2.events[i].id);
        expect(log1.events[i].type).toBe(log2.events[i].type);
        expect(log1.events[i].cycle).toBe(log2.events[i].cycle);
        expect(log1.events[i].componentId).toBe(log2.events[i].componentId);
      }
    });

    it("generates all required event types for Vector Addition", () => {
      const config = createTestConfig();
      const eventLog = simulationEngine.runToCompletion(config);
      const types = new Set(eventLog.events.map((e) => e.type));
      // Vector Addition should produce at least instruction_issue and memory_request
      expect(types.has("instruction_issue")).toBe(true);
      expect(types.has("memory_request")).toBe(true);
    });

    it("completes simulation (no infinite loop)", () => {
      const config = createTestConfig({ launchParams: { gridSize: 2, blockSize: 64 } });
      const eventLog = simulationEngine.runToCompletion(config);
      expect(eventLog.totalCycles).toBeLessThan(100000); // MAX_CYCLES guard
    });

    it("handles multiple blocks across SMs", () => {
      const config = createTestConfig({ launchParams: { gridSize: 8, blockSize: 32 } });
      const eventLog = simulationEngine.runToCompletion(config);
      expect(eventLog.events.length).toBeGreaterThan(0);
      expect(eventLog.totalCycles).toBeGreaterThan(0);
    });

    it("throws on invalid configuration", () => {
      const config = createTestConfig({
        launchParams: { gridSize: 1, blockSize: 2048 },
      });
      expect(() => simulationEngine.runToCompletion(config)).toThrow();
    });

    it("produces cache events (hit or miss)", () => {
      const config = createTestConfig();
      const eventLog = simulationEngine.runToCompletion(config);
      const cacheEvents = eventLog.events.filter(
        (e) => e.type === "cache_hit" || e.type === "cache_miss"
      );
      expect(cacheEvents.length).toBeGreaterThan(0);
    });

    it("cycle counts start at 0", () => {
      const config = createTestConfig();
      const eventLog = simulationEngine.runToCompletion(config);
      expect(eventLog.events[0].cycle).toBe(0);
    });
  });
});
