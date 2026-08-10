/**
 * Unit tests for Performance Analyzer.
 * Tests bottleneck identification from EventLogs with various patterns.
 */

import { describe, it, expect } from "vitest";
import { analyzePerformance } from "@/lib/analyzers/performance-analyzer";
import type {
  EventLog,
  SimEvent,
  SimEventType,
  MemoryRequestDetails,
  BankConflictDetails,
  WarpStateChangeDetails,
  CacheAccessDetails,
} from "@/lib/sim/events";
import type { SimConfig } from "@/lib/sim/types";

// --- Test Helpers ---

/** Create a minimal valid SimConfig for testing */
function createTestConfig(): SimConfig {
  return {
    kernel: {
      id: "test-kernel",
      name: "Test Kernel",
      source: "// test",
      instructions: [],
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
      l1CacheSize: 32,
      l2CacheSize: 256,
      memoryBandwidth: 320,
      computeCapability: "8.0",
      peakFlops: 10,
      tags: {},
    },
  };
}

/** Create a minimal EventLog with given events and totalCycles */
function createEventLog(events: SimEvent[], totalCycles: number): EventLog {
  return {
    events,
    totalCycles,
    config: createTestConfig(),
    checksum: "test-checksum",
  };
}

/** Create a SimEvent with given properties */
function createEvent(
  id: number,
  type: SimEventType,
  cycle: number,
  componentId: string,
  details: SimEvent["details"]
): SimEvent {
  return { id, type, cycle, componentId, details };
}

// --- Tests ---

describe("analyzePerformance", () => {
  describe("empty and trivial inputs", () => {
    it("returns empty array for event log with no events", () => {
      const eventLog = createEventLog([], 0);
      const result = analyzePerformance(eventLog);
      expect(result).toEqual([]);
    });

    it("returns empty array for event log with empty events array and non-zero cycles", () => {
      const eventLog = createEventLog([], 100);
      const result = analyzePerformance(eventLog);
      expect(result).toEqual([]);
    });

    it("returns empty array for event log with zero totalCycles", () => {
      const events: SimEvent[] = [
        createEvent(0, "instruction_issue", 0, "warp-0", {
          warpId: 0,
          instruction: { index: 0, opcode: "ADD", operands: [], isBranch: false },
          activeMask: 0xFFFFFFFF,
        }),
      ];
      const eventLog = createEventLog(events, 0);
      const result = analyzePerformance(eventLog);
      expect(result).toEqual([]);
    });
  });

  describe("no bottlenecks detected", () => {
    it("returns empty array when stalls are below threshold", () => {
      // 1 stall event * 100 cycles = 100 stall cycles out of 10000 total = 1%
      const events: SimEvent[] = [
        createEvent(0, "warp_stall", 5, "sm-block0-warp0", {
          warpId: 0,
          previousState: "executing",
          newState: "stalled",
          activeMask: 0xFFFFFFFF,
        } as WarpStateChangeDetails),
      ];
      const eventLog = createEventLog(events, 10000);
      const result = analyzePerformance(eventLog);
      expect(result).toEqual([]);
    });

    it("returns empty array when cache miss rate is below 30%", () => {
      // 2 misses out of 10 total accesses = 20% miss rate (below 30%)
      const events: SimEvent[] = [];
      for (let i = 0; i < 8; i++) {
        events.push(
          createEvent(i, "cache_hit", i, `l1-line${i}`, {
            level: "l1",
            lineIndex: i,
            isHit: true,
            evictionPolicy: "LRU",
          } as CacheAccessDetails)
        );
      }
      for (let i = 8; i < 10; i++) {
        events.push(
          createEvent(i, "cache_miss", i, `l1-line${i}`, {
            level: "l1",
            lineIndex: i,
            isHit: false,
            evictionPolicy: "LRU",
          } as CacheAccessDetails)
        );
      }
      const eventLog = createEventLog(events, 1000);
      const result = analyzePerformance(eventLog);
      expect(result).toEqual([]);
    });
  });

  describe("memory stall bottleneck detection", () => {
    it("detects memory stall bottleneck when exceeding 15% threshold", () => {
      // 2 stall events * 100 cycles each = 200 stall cycles out of 1000 total = 20%
      const events: SimEvent[] = [
        createEvent(0, "warp_stall", 10, "sm-block0-warp0", {
          warpId: 0,
          previousState: "executing",
          newState: "stalled",
          activeMask: 0xFFFFFFFF,
        } as WarpStateChangeDetails),
        createEvent(1, "warp_stall", 50, "sm-block0-warp1", {
          warpId: 1,
          previousState: "executing",
          newState: "stalled",
          activeMask: 0xFFFFFFFF,
        } as WarpStateChangeDetails),
      ];
      const eventLog = createEventLog(events, 1000);
      const result = analyzePerformance(eventLog);

      expect(result).toHaveLength(1);
      expect(result[0].id).toBe("memory-stalls");
      expect(result[0].severity).toBeCloseTo(0.2, 2);
      expect(result[0].quantifiedImpact).toBe("20% of total cycles");
      expect(result[0].affectedComponents).toContain("sm-block0-warp0");
      expect(result[0].affectedComponents).toContain("sm-block0-warp1");
      expect(result[0].relatedEvents).toEqual([0, 1]);
      expect(result[0].issueDescription.length).toBeGreaterThan(0);
      expect(result[0].suggestedOptimization.length).toBeGreaterThan(0);
    });
  });

  describe("bank conflict bottleneck detection", () => {
    it("detects bank conflict bottleneck when exceeding threshold", () => {
      // 20 bank conflicts with conflictDegree = 16 each
      // Serialization cost = (16-1) * 1 * 20 = 300 cycles out of 1000 = 30%
      const events: SimEvent[] = [];
      for (let i = 0; i < 20; i++) {
        events.push(
          createEvent(i, "bank_conflict", i * 5, `shared-mem-bank${i % 32}`, {
            bankId: i % 32,
            conflictDegree: 16,
            accessingThreads: Array.from({ length: 16 }, (_, j) => j),
            isBroadcast: false,
          } as BankConflictDetails)
        );
      }
      const eventLog = createEventLog(events, 1000);
      const result = analyzePerformance(eventLog);

      expect(result).toHaveLength(1);
      expect(result[0].id).toBe("bank-conflicts");
      expect(result[0].severity).toBeCloseTo(0.3, 2);
      expect(result[0].quantifiedImpact).toBe("30% of total cycles");
    });
  });

  describe("warp divergence bottleneck detection", () => {
    it("detects warp divergence bottleneck when wasted slots exceed threshold", () => {
      // 10 diverge events, each wasting 16 slots = 160 wasted slots
      // 20 instruction issues, each with 32 threads = 640 total slots
      // 160 / 640 = 25% > 15%
      const events: SimEvent[] = [];
      for (let i = 0; i < 10; i++) {
        events.push(
          createEvent(i, "warp_diverge", i * 2, `sm-block0-warp${i}`, {
            warpId: i,
            previousState: "executing",
            newState: "diverged",
            activeMask: 0x0000FFFF, // 16 threads active
            wastedSlots: 16,
          } as WarpStateChangeDetails)
        );
      }
      // Add instruction issue events (needed for total slot calculation)
      for (let i = 10; i < 30; i++) {
        events.push(
          createEvent(i, "instruction_issue", i, `sm-block0-warp0`, {
            warpId: 0,
            instruction: { index: i - 10, opcode: "ADD", operands: [], isBranch: false },
            activeMask: 0xFFFFFFFF,
          })
        );
      }
      const eventLog = createEventLog(events, 1000);
      const result = analyzePerformance(eventLog);

      expect(result).toHaveLength(1);
      expect(result[0].id).toBe("warp-divergence");
      expect(result[0].severity).toBeCloseTo(0.25, 2);
      expect(result[0].quantifiedImpact).toBe("25% of total cycles");
    });
  });

  describe("cache miss bottleneck detection", () => {
    it("detects cache miss bottleneck when miss rate exceeds 30%", () => {
      // 4 misses out of 10 total cache accesses = 40% miss rate
      const events: SimEvent[] = [];
      for (let i = 0; i < 6; i++) {
        events.push(
          createEvent(i, "cache_hit", i, `l1-line${i}`, {
            level: "l1",
            lineIndex: i,
            isHit: true,
            evictionPolicy: "LRU",
          } as CacheAccessDetails)
        );
      }
      for (let i = 6; i < 10; i++) {
        events.push(
          createEvent(i, "cache_miss", i, `l1-line${i}`, {
            level: "l1",
            lineIndex: i,
            isHit: false,
            evictionPolicy: "LRU",
          } as CacheAccessDetails)
        );
      }
      const eventLog = createEventLog(events, 1000);
      const result = analyzePerformance(eventLog);

      expect(result).toHaveLength(1);
      expect(result[0].id).toBe("cache-misses");
      expect(result[0].severity).toBeCloseTo(0.4, 2);
      expect(result[0].quantifiedImpact).toBe("40% throughput deviation");
    });
  });

  describe("non-coalesced memory bottleneck detection", () => {
    it("detects non-coalesced memory bottleneck when exceeding threshold", () => {
      // 4 non-coalesced out of 10 total memory requests = 40% > 15%
      const events: SimEvent[] = [];
      for (let i = 0; i < 6; i++) {
        events.push(
          createEvent(i, "memory_request", i, `sm-block0-warp0`, {
            warpId: 0,
            addresses: [i * 4],
            transactionCount: 1,
            isCoalesced: true,
            level: "l1",
          } as MemoryRequestDetails)
        );
      }
      for (let i = 6; i < 10; i++) {
        events.push(
          createEvent(i, "memory_request", i, `sm-block0-warp1`, {
            warpId: 1,
            addresses: [i * 1024],
            transactionCount: 8,
            isCoalesced: false,
            level: "l1",
          } as MemoryRequestDetails)
        );
      }
      const eventLog = createEventLog(events, 1000);
      const result = analyzePerformance(eventLog);

      expect(result).toHaveLength(1);
      expect(result[0].id).toBe("non-coalesced-memory");
      expect(result[0].severity).toBeCloseTo(0.4, 2);
      expect(result[0].quantifiedImpact).toBe("40% of total cycles");
    });
  });

  describe("sorting and result limits", () => {
    it("returns bottlenecks sorted by severity descending", () => {
      // Create scenario with multiple bottlenecks of different severities
      const events: SimEvent[] = [];

      // Memory stalls: 3 events * 100 = 300 cycles / 1000 = 30% severity
      for (let i = 0; i < 3; i++) {
        events.push(
          createEvent(i, "warp_stall", i * 10, `sm-block0-warp${i}`, {
            warpId: i,
            previousState: "executing",
            newState: "stalled",
            activeMask: 0xFFFFFFFF,
          } as WarpStateChangeDetails)
        );
      }

      // Cache misses: 7 misses out of 10 = 70% miss rate (higher severity)
      for (let i = 3; i < 6; i++) {
        events.push(
          createEvent(i, "cache_hit", i, `l1-line${i}`, {
            level: "l1",
            lineIndex: i,
            isHit: true,
            evictionPolicy: "LRU",
          } as CacheAccessDetails)
        );
      }
      for (let i = 6; i < 13; i++) {
        events.push(
          createEvent(i, "cache_miss", i, `l1-line${i}`, {
            level: "l1",
            lineIndex: i,
            isHit: false,
            evictionPolicy: "LRU",
          } as CacheAccessDetails)
        );
      }

      const eventLog = createEventLog(events, 1000);
      const result = analyzePerformance(eventLog);

      expect(result).toHaveLength(2);
      // Cache misses should be first (70% > 30%)
      expect(result[0].id).toBe("cache-misses");
      expect(result[1].id).toBe("memory-stalls");
      expect(result[0].severity).toBeGreaterThan(result[1].severity);
    });

    it("returns at most 10 bottleneck entries", () => {
      // This test is a bit artificial but validates the cap.
      // In practice we only have 5 categories, but the logic caps at 10.
      // We verify the slice logic works with 5 bottlenecks (all we can produce)
      const events: SimEvent[] = [];
      let id = 0;

      // Memory stalls: enough to exceed 15%
      for (let i = 0; i < 2; i++) {
        events.push(
          createEvent(id++, "warp_stall", i * 10, `sm-block0-warp${i}`, {
            warpId: i,
            previousState: "executing",
            newState: "stalled",
            activeMask: 0xFFFFFFFF,
          } as WarpStateChangeDetails)
        );
      }

      // Bank conflicts: enough to exceed 15%
      for (let i = 0; i < 20; i++) {
        events.push(
          createEvent(id++, "bank_conflict", i * 5, `shared-mem-bank${i % 32}`, {
            bankId: i % 32,
            conflictDegree: 16,
            accessingThreads: Array.from({ length: 16 }, (_, j) => j),
            isBroadcast: false,
          } as BankConflictDetails)
        );
      }

      // Cache misses: 8 misses / 10 total = 80%
      for (let i = 0; i < 2; i++) {
        events.push(
          createEvent(id++, "cache_hit", i, `l1-line${i}`, {
            level: "l1",
            lineIndex: i,
            isHit: true,
            evictionPolicy: "LRU",
          } as CacheAccessDetails)
        );
      }
      for (let i = 0; i < 8; i++) {
        events.push(
          createEvent(id++, "cache_miss", i + 2, `l1-line${i + 2}`, {
            level: "l1",
            lineIndex: i + 2,
            isHit: false,
            evictionPolicy: "LRU",
          } as CacheAccessDetails)
        );
      }

      // Non-coalesced: 4 out of 5 = 80%
      events.push(
        createEvent(id++, "memory_request", 50, "sm-block0-warp0", {
          warpId: 0,
          addresses: [0],
          transactionCount: 1,
          isCoalesced: true,
          level: "l1",
        } as MemoryRequestDetails)
      );
      for (let i = 0; i < 4; i++) {
        events.push(
          createEvent(id++, "memory_request", 51 + i, "sm-block0-warp1", {
            warpId: 1,
            addresses: [i * 1024],
            transactionCount: 8,
            isCoalesced: false,
            level: "l1",
          } as MemoryRequestDetails)
        );
      }

      // Warp divergence: 10 diverge events with wasted slots
      for (let i = 0; i < 10; i++) {
        events.push(
          createEvent(id++, "warp_diverge", i * 3, `sm-block0-warp${i}`, {
            warpId: i,
            previousState: "executing",
            newState: "diverged",
            activeMask: 0x0000FFFF,
            wastedSlots: 16,
          } as WarpStateChangeDetails)
        );
      }
      // Instruction issues for divergence calc
      for (let i = 0; i < 20; i++) {
        events.push(
          createEvent(id++, "instruction_issue", i, `sm-block0-warp0`, {
            warpId: 0,
            instruction: { index: i, opcode: "ADD", operands: [], isBranch: false },
            activeMask: 0xFFFFFFFF,
          })
        );
      }

      const eventLog = createEventLog(events, 1000);
      const result = analyzePerformance(eventLog);

      // Should have multiple bottlenecks but at most 10
      expect(result.length).toBeLessThanOrEqual(10);
      expect(result.length).toBeGreaterThan(0);

      // Verify sorted descending
      for (let i = 1; i < result.length; i++) {
        expect(result[i - 1].severity).toBeGreaterThanOrEqual(result[i].severity);
      }
    });
  });

  describe("bottleneck structure validation", () => {
    it("returns bottlenecks with all required fields populated", () => {
      const events: SimEvent[] = [
        createEvent(0, "warp_stall", 5, "sm-block0-warp0", {
          warpId: 0,
          previousState: "executing",
          newState: "stalled",
          activeMask: 0xFFFFFFFF,
        } as WarpStateChangeDetails),
        createEvent(1, "warp_stall", 50, "sm-block0-warp1", {
          warpId: 1,
          previousState: "executing",
          newState: "stalled",
          activeMask: 0xFFFFFFFF,
        } as WarpStateChangeDetails),
      ];
      const eventLog = createEventLog(events, 1000);
      const result = analyzePerformance(eventLog);

      expect(result).toHaveLength(1);
      const bottleneck = result[0];

      // Verify all fields
      expect(typeof bottleneck.id).toBe("string");
      expect(bottleneck.id.length).toBeGreaterThan(0);
      expect(typeof bottleneck.severity).toBe("number");
      expect(bottleneck.severity).toBeGreaterThan(0);
      expect(bottleneck.severity).toBeLessThanOrEqual(1);
      expect(typeof bottleneck.issueDescription).toBe("string");
      expect(bottleneck.issueDescription.length).toBeGreaterThan(0);
      expect(Array.isArray(bottleneck.affectedComponents)).toBe(true);
      expect(bottleneck.affectedComponents.length).toBeGreaterThan(0);
      expect(typeof bottleneck.quantifiedImpact).toBe("string");
      expect(bottleneck.quantifiedImpact.length).toBeGreaterThan(0);
      expect(typeof bottleneck.suggestedOptimization).toBe("string");
      expect(bottleneck.suggestedOptimization.length).toBeGreaterThan(0);
      expect(Array.isArray(bottleneck.relatedEvents)).toBe(true);
      expect(bottleneck.relatedEvents.length).toBeGreaterThan(0);
    });
  });
});
