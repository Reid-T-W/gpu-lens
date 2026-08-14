/**
 * Unit tests for the Simulation Zustand Slice.
 * Validates state management, worker manager integration,
 * and error handling.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { createStore, type StoreApi } from "zustand/vanilla";
import {
  createSimulationSlice,
  type SimulationSlice,
} from "@/store/simulation-slice";
import type { SimConfig } from "@/lib/sim/types";
import type { EventLog } from "@/lib/sim/events";

// --- Test Helpers ---

function createTestConfig(): SimConfig {
  return {
    kernel: {
      id: "vec-add",
      name: "Vector Addition",
      source: "C[i] = A[i] + B[i]",
      instructions: [
        { index: 0, opcode: "LOAD", operands: [], isBranch: false },
        { index: 1, opcode: "ADD", operands: [], isBranch: false },
        { index: 2, opcode: "STORE", operands: [], isBranch: false },
      ],
    },
    launchParams: {
      gridSize: 4,
      blockSize: 128,
    },
    architectureProfile: {
      id: "test-arch",
      name: "Test GPU",
      smCount: 4,
      warpSize: 32,
      maxThreadsPerBlock: 1024,
      registerFileSize: 256,
      sharedMemorySize: 48,
      l1CacheSize: 48,
      l2CacheSize: 512,
      memoryBandwidth: 320,
      computeCapability: "7.0",
      peakFlops: 10,
      tags: {},
    },
  };
}

function createTestEventLog(config: SimConfig): EventLog {
  return {
    events: [
      {
        id: 0,
        type: "instruction_issue",
        cycle: 0,
        componentId: "sm-0",
        details: {
          warpId: 0,
          instruction: config.kernel.instructions[0],
          activeMask: 0xffffffff,
        },
      },
    ],
    totalCycles: 10,
    config,
    checksum: "abc123",
  };
}

function createMockWorkerManager(options?: {
  initResult?: { totalEvents: number };
  runResult?: EventLog;
  initError?: Error;
  runError?: Error;
}) {
  return {
    initSimulation: vi.fn().mockImplementation(() => {
      if (options?.initError) return Promise.reject(options.initError);
      return Promise.resolve(options?.initResult ?? { totalEvents: 10 });
    }),
    runSimulation: vi.fn().mockImplementation(() => {
      if (options?.runError) return Promise.reject(options.runError);
      return Promise.resolve(options?.runResult);
    }),
    destroy: vi.fn(),
    isReady: true,
    currentRestartAttempts: 0,
    stepTo: vi.fn(),
    analyzePerformance: vi.fn(),
  } as unknown as import("@/lib/sim/worker-manager").SimWorkerManager;
}

// --- Tests ---

describe("SimulationSlice", () => {
  let store: StoreApi<SimulationSlice>;
  let mockManager: ReturnType<typeof createMockWorkerManager>;

  beforeEach(() => {
    mockManager = createMockWorkerManager();
    store = createStore<SimulationSlice>(createSimulationSlice(mockManager));
  });

  describe("initial state", () => {
    it("has null config", () => {
      expect(store.getState().config).toBeNull();
    });

    it("has null eventLog", () => {
      expect(store.getState().eventLog).toBeNull();
    });

    it("has empty stateSnapshots map", () => {
      expect(store.getState().stateSnapshots.size).toBe(0);
    });

    it("has idle status", () => {
      expect(store.getState().simulationStatus).toBe("idle");
    });

    it("has null error", () => {
      expect(store.getState().error).toBeNull();
    });
  });

  describe("initSimulation", () => {
    it("sets the config", () => {
      const config = createTestConfig();
      store.getState().initSimulation(config);
      expect(store.getState().config).toEqual(config);
    });

    it("sets status to idle", () => {
      const config = createTestConfig();
      store.getState().initSimulation(config);
      expect(store.getState().simulationStatus).toBe("idle");
    });

    it("clears eventLog", () => {
      // Pre-set eventLog via a successful run
      const config = createTestConfig();
      const eventLog = createTestEventLog(config);
      mockManager = createMockWorkerManager({ runResult: eventLog });
      store = createStore<SimulationSlice>(createSimulationSlice(mockManager));

      store.getState().initSimulation(config);
      expect(store.getState().eventLog).toBeNull();
    });

    it("clears stateSnapshots", () => {
      const config = createTestConfig();
      store.getState().initSimulation(config);
      expect(store.getState().stateSnapshots.size).toBe(0);
    });

    it("clears error", () => {
      const config = createTestConfig();
      store.getState().initSimulation(config);
      expect(store.getState().error).toBeNull();
    });
  });

  describe("runSimulation", () => {
    it("sets status to running when started", async () => {
      const config = createTestConfig();
      const eventLog = createTestEventLog(config);

      // Use a deferred promise so we can check intermediate state
      let resolveRun!: (value: EventLog) => void;
      const runPromise = new Promise<EventLog>((r) => {
        resolveRun = r;
      });
      mockManager.runSimulation = vi.fn().mockReturnValue(runPromise);

      store.getState().initSimulation(config);
      const promise = store.getState().runSimulation();

      // Status should be running before resolution
      expect(store.getState().simulationStatus).toBe("running");

      resolveRun(eventLog);
      await promise;
    });

    it("sets eventLog and status to completed on success", async () => {
      const config = createTestConfig();
      const eventLog = createTestEventLog(config);
      mockManager = createMockWorkerManager({ runResult: eventLog });
      store = createStore<SimulationSlice>(createSimulationSlice(mockManager));

      store.getState().initSimulation(config);
      await store.getState().runSimulation();

      expect(store.getState().eventLog).toEqual(eventLog);
      expect(store.getState().simulationStatus).toBe("completed");
    });

    it("calls worker manager initSimulation with config", async () => {
      const config = createTestConfig();
      const eventLog = createTestEventLog(config);
      mockManager = createMockWorkerManager({ runResult: eventLog });
      store = createStore<SimulationSlice>(createSimulationSlice(mockManager));

      store.getState().initSimulation(config);
      await store.getState().runSimulation();

      expect(mockManager.initSimulation).toHaveBeenCalledWith(config);
    });

    it("calls worker manager runSimulation", async () => {
      const config = createTestConfig();
      const eventLog = createTestEventLog(config);
      mockManager = createMockWorkerManager({ runResult: eventLog });
      store = createStore<SimulationSlice>(createSimulationSlice(mockManager));

      store.getState().initSimulation(config);
      await store.getState().runSimulation();

      expect(mockManager.runSimulation).toHaveBeenCalledWith(config);
    });

    it("sets error and status to error on init failure", async () => {
      mockManager = createMockWorkerManager({
        initError: new Error("Worker init failed"),
      });
      store = createStore<SimulationSlice>(createSimulationSlice(mockManager));

      store.getState().initSimulation(createTestConfig());
      await store.getState().runSimulation();

      expect(store.getState().simulationStatus).toBe("error");
      expect(store.getState().error).toBe("Worker init failed");
    });

    it("sets error and status to error on run failure", async () => {
      mockManager = createMockWorkerManager({
        runError: new Error("Simulation crashed"),
      });
      store = createStore<SimulationSlice>(createSimulationSlice(mockManager));

      store.getState().initSimulation(createTestConfig());
      await store.getState().runSimulation();

      expect(store.getState().simulationStatus).toBe("error");
      expect(store.getState().error).toBe("Simulation crashed");
    });

    it("sets error when no config is set", async () => {
      await store.getState().runSimulation();

      expect(store.getState().simulationStatus).toBe("error");
      expect(store.getState().error).toBe("No simulation config set");
    });

    it("clears error before running", async () => {
      const config = createTestConfig();
      const eventLog = createTestEventLog(config);
      mockManager = createMockWorkerManager({ runResult: eventLog });
      store = createStore<SimulationSlice>(createSimulationSlice(mockManager));

      // Set an error state first
      store.getState().initSimulation(config);

      // Manually simulate a previous error
      store.setState({ error: "previous error", simulationStatus: "error" });
      expect(store.getState().error).toBe("previous error");

      // Run again — error should be cleared
      await store.getState().runSimulation();
      expect(store.getState().error).toBeNull();
      expect(store.getState().simulationStatus).toBe("completed");
    });
  });

  describe("resetSimulation", () => {
    it("resets all state to initial values", async () => {
      const config = createTestConfig();
      const eventLog = createTestEventLog(config);
      mockManager = createMockWorkerManager({ runResult: eventLog });
      store = createStore<SimulationSlice>(createSimulationSlice(mockManager));

      // Set up state through normal flow
      store.getState().initSimulation(config);
      await store.getState().runSimulation();
      expect(store.getState().simulationStatus).toBe("completed");

      // Reset
      store.getState().resetSimulation();

      expect(store.getState().config).toBeNull();
      expect(store.getState().eventLog).toBeNull();
      expect(store.getState().stateSnapshots.size).toBe(0);
      expect(store.getState().simulationStatus).toBe("idle");
      expect(store.getState().error).toBeNull();
    });

    it("resets from error state", () => {
      store.setState({ error: "something failed", simulationStatus: "error" });

      store.getState().resetSimulation();

      expect(store.getState().simulationStatus).toBe("idle");
      expect(store.getState().error).toBeNull();
    });
  });
});
