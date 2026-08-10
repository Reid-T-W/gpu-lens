/**
 * Unit tests for SimWorkerManager.
 * Tests lifecycle management, crash detection, restart behavior,
 * timeout handling, and promise-based API.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { SimWorkerManager, type WorkerFactory } from "@/lib/sim/worker-manager";
import type { SimConfig } from "@/lib/sim/types";
import type { SimWorkerResponse } from "@/lib/sim/worker-types";

// --- Test Helpers ---

/** A minimal valid SimConfig for testing. */
function createTestConfig(): SimConfig {
  return {
    kernel: {
      id: "test-kernel",
      name: "Test Kernel",
      source: "// test",
      instructions: [
        { index: 0, opcode: "ADD", operands: [], isBranch: false },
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
      l1CacheSize: 48,
      l2CacheSize: 512,
      memoryBandwidth: 320,
      computeCapability: "7.0",
      peakFlops: 10,
      tags: {},
    },
  };
}

/**
 * Creates a mock worker with helper methods for simulating responses.
 * Returns both the worker instance and a factory function.
 */
function createMockWorkerSetup() {
  let currentWorker: MockWorkerInstance | null = null;

  interface MockWorkerInstance {
    postMessage: ReturnType<typeof vi.fn>;
    terminate: ReturnType<typeof vi.fn>;
    onmessage: ((ev: MessageEvent) => void) | null;
    onerror: ((ev: ErrorEvent) => void) | null;
    simulateMessage: (data: SimWorkerResponse) => void;
    simulateError: (message: string) => void;
  }

  function createMockWorker(): MockWorkerInstance {
    const worker: MockWorkerInstance = {
      postMessage: vi.fn(),
      terminate: vi.fn(),
      onmessage: null,
      onerror: null,
      simulateMessage(data: SimWorkerResponse) {
        if (this.onmessage) {
          this.onmessage(new MessageEvent("message", { data }));
        }
      },
      simulateError(message: string) {
        if (this.onerror) {
          this.onerror(new ErrorEvent("error", { message }));
        }
      },
    };
    currentWorker = worker;
    return worker;
  }

  const factory: WorkerFactory = () => createMockWorker() as unknown as Worker;

  return {
    get worker() {
      return currentWorker;
    },
    factory,
  };
}

// --- Tests ---

describe("SimWorkerManager", () => {
  let manager: SimWorkerManager;
  let mockSetup: ReturnType<typeof createMockWorkerSetup>;

  beforeEach(() => {
    vi.useFakeTimers();
    mockSetup = createMockWorkerSetup();
    manager = new SimWorkerManager({ workerFactory: mockSetup.factory });
  });

  afterEach(() => {
    // Only destroy if not already destroyed
    if (manager.isReady) {
      manager.destroy();
    }
    vi.useRealTimers();
  });

  describe("initialization", () => {
    it("creates a worker on construction", () => {
      expect(mockSetup.worker).not.toBeNull();
      expect(manager.isReady).toBe(true);
    });

    it("starts with zero restart attempts", () => {
      expect(manager.currentRestartAttempts).toBe(0);
    });

    it("uses default maxRestarts of 3", () => {
      // Will be tested through crash behavior
      expect(manager.isReady).toBe(true);
    });
  });

  describe("initSimulation", () => {
    it("sends INIT_SIMULATION message to worker", () => {
      const config = createTestConfig();
      const promise = manager.initSimulation(config);
      promise.catch(() => {}); // prevent unhandled rejection on cleanup

      expect(mockSetup.worker!.postMessage).toHaveBeenCalledWith({
        type: "INIT_SIMULATION",
        payload: config,
      });
    });

    it("resolves with SimReadyPayload on success", async () => {
      const config = createTestConfig();
      const promise = manager.initSimulation(config);

      mockSetup.worker!.simulateMessage({
        type: "SIMULATION_READY",
        payload: { totalEvents: 100 },
      });

      const result = await promise;
      expect(result).toEqual({ totalEvents: 100 });
    });

    it("rejects on ERROR response from worker", async () => {
      const config = createTestConfig();
      const promise = manager.initSimulation(config);

      mockSetup.worker!.simulateMessage({
        type: "ERROR",
        payload: { message: "Invalid config", code: "VALIDATION_ERROR" },
      });

      await expect(promise).rejects.toThrow("Invalid config");
    });

    it("resets restart attempts after successful response", async () => {
      const config = createTestConfig();

      // First, cause a crash to increment restart counter
      const promise1 = manager.initSimulation(config);
      mockSetup.worker!.simulateError("crash");
      await expect(promise1).rejects.toThrow();
      expect(manager.currentRestartAttempts).toBe(1);

      // Now succeed
      const promise2 = manager.initSimulation(config);
      mockSetup.worker!.simulateMessage({
        type: "SIMULATION_READY",
        payload: { totalEvents: 50 },
      });
      await promise2;

      expect(manager.currentRestartAttempts).toBe(0);
    });
  });

  describe("runSimulation", () => {
    it("sends RUN_SIMULATION message to worker", () => {
      const promise = manager.runSimulation();
      promise.catch(() => {}); // prevent unhandled rejection on cleanup

      expect(mockSetup.worker!.postMessage).toHaveBeenCalledWith({
        type: "RUN_SIMULATION",
      });
    });

    it("resolves with EventLog on SIMULATION_COMPLETE", async () => {
      const config = createTestConfig();
      const expectedLog = {
        events: [],
        totalCycles: 10,
        config,
        checksum: "abc123",
      };

      const promise = manager.runSimulation(config);
      mockSetup.worker!.simulateMessage({
        type: "SIMULATION_COMPLETE",
        payload: expectedLog,
      });

      const result = await promise;
      expect(result).toEqual(expectedLog);
    });
  });

  describe("stepTo", () => {
    it("sends STEP_TO message with cycle number", () => {
      const promise = manager.stepTo(42);
      promise.catch(() => {}); // prevent unhandled rejection on cleanup

      expect(mockSetup.worker!.postMessage).toHaveBeenCalledWith({
        type: "STEP_TO",
        payload: 42,
      });
    });

    it("resolves with event batch on EVENT_BATCH response", async () => {
      const events = [
        { id: 0, type: "instruction_issue" as const, cycle: 0, componentId: "sm-0", details: { warpId: 0, instruction: { index: 0, opcode: "ADD" as const, operands: [], isBranch: false }, activeMask: 0xFFFFFFFF } },
      ];
      const promise = manager.stepTo(5);
      mockSetup.worker!.simulateMessage({
        type: "EVENT_BATCH",
        payload: events,
      });

      const result = await promise;
      expect(result).toEqual(events);
    });
  });

  describe("analyzePerformance", () => {
    it("sends ANALYZE_PERFORMANCE message with event log", () => {
      const config = createTestConfig();
      const eventLog = {
        events: [],
        totalCycles: 5,
        config,
        checksum: "test",
      };
      const promise = manager.analyzePerformance(eventLog);
      promise.catch(() => {}); // prevent unhandled rejection on cleanup

      expect(mockSetup.worker!.postMessage).toHaveBeenCalledWith({
        type: "ANALYZE_PERFORMANCE",
        payload: eventLog,
      });
    });

    it("resolves with Bottleneck array on ANALYSIS_RESULT", async () => {
      const config = createTestConfig();
      const eventLog = {
        events: [],
        totalCycles: 5,
        config,
        checksum: "test",
      };
      const bottlenecks = [
        {
          id: "b1",
          severity: 0.8,
          issueDescription: "Memory bound",
          affectedComponents: ["l1"],
          quantifiedImpact: "50%",
          suggestedOptimization: "Coalesce accesses",
          relatedEvents: [1, 2, 3],
        },
      ];

      const promise = manager.analyzePerformance(eventLog);
      mockSetup.worker!.simulateMessage({
        type: "ANALYSIS_RESULT",
        payload: bottlenecks,
      });

      const result = await promise;
      expect(result).toEqual(bottlenecks);
    });
  });

  describe("crash detection and restart", () => {
    it("restarts worker on crash and rejects pending promise", async () => {
      const config = createTestConfig();
      const promise = manager.initSimulation(config);

      mockSetup.worker!.simulateError("Unexpected crash");

      await expect(promise).rejects.toThrow("Worker crashed");
      expect(manager.currentRestartAttempts).toBe(1);
      // Worker should be recreated
      expect(manager.isReady).toBe(true);
    });

    it("restarts up to maxRestarts times", async () => {
      for (let i = 0; i < 3; i++) {
        const promise = manager.initSimulation(createTestConfig());
        mockSetup.worker!.simulateError(`crash ${i}`);
        await expect(promise).rejects.toThrow();
      }

      expect(manager.currentRestartAttempts).toBe(3);
      // One more crash should NOT restart
      const promise = manager.initSimulation(createTestConfig());
      mockSetup.worker!.simulateError("final crash");
      await expect(promise).rejects.toThrow("failed to recover");
      expect(manager.isReady).toBe(false);
    });

    it("includes restart attempt in error message", async () => {
      const promise = manager.initSimulation(createTestConfig());
      mockSetup.worker!.simulateError("segfault");

      await expect(promise).rejects.toThrow("attempt 1/3");
    });
  });

  describe("timeout handling", () => {
    it("rejects with timeout error when worker is too slow", async () => {
      const config = createTestConfig();
      const promise = manager.initSimulation(config);

      // Fast-forward past the timeout (minimum 5000ms)
      vi.advanceTimersByTime(60001);

      await expect(promise).rejects.toThrow("exceeded maximum execution time");
    });

    it("terminates and restarts worker on timeout", async () => {
      const config = createTestConfig();
      const workerBeforeTimeout = mockSetup.worker;
      const promise = manager.initSimulation(config);
      promise.catch(() => {}); // prevent unhandled rejection

      vi.advanceTimersByTime(60001);

      // Worker should have been terminated
      expect(workerBeforeTimeout!.terminate).toHaveBeenCalled();
      // A new worker should be created
      expect(manager.isReady).toBe(true);
      expect(manager.currentRestartAttempts).toBe(1);
    });

    it("clears timeout on successful response", async () => {
      const config = createTestConfig();
      const promise = manager.initSimulation(config);

      // Respond before timeout
      mockSetup.worker!.simulateMessage({
        type: "SIMULATION_READY",
        payload: { totalEvents: 10 },
      });

      await promise;

      // Advancing time should NOT cause any issues
      vi.advanceTimersByTime(60001);
      expect(manager.isReady).toBe(true);
    });
  });

  describe("destroy", () => {
    it("terminates the worker", () => {
      const worker = mockSetup.worker;
      manager.destroy();

      expect(worker!.terminate).toHaveBeenCalled();
      expect(manager.isReady).toBe(false);
    });

    it("rejects pending operations", async () => {
      const promise = manager.initSimulation(createTestConfig());
      manager.destroy();

      await expect(promise).rejects.toThrow("destroyed");
    });

    it("rejects new operations after destroy", async () => {
      manager.destroy();

      await expect(manager.initSimulation(createTestConfig())).rejects.toThrow(
        "has been destroyed"
      );
    });
  });

  describe("timeout computation", () => {
    it("uses larger timeout for bigger simulations", async () => {
      // We test this indirectly: a large config should not timeout as quickly
      const largeConfig: SimConfig = {
        ...createTestConfig(),
        launchParams: { gridSize: 1000, blockSize: 1024 },
        kernel: {
          ...createTestConfig().kernel,
          instructions: Array.from({ length: 10 }, (_, i) => ({
            index: i,
            opcode: "ADD" as const,
            operands: [],
            isBranch: false,
          })),
        },
      };

      const promise = manager.initSimulation(largeConfig);
      // Attach catch handler to prevent unhandled rejection
      promise.catch(() => {});

      // 5 seconds should NOT timeout a large simulation
      vi.advanceTimersByTime(5001);

      // For a very large simulation (1000 * 1024 * 10 * 0.01 = 102400 + 5000 = capped at 60000)
      // It should timeout at 60s not at 5s, so respond now before that happens
      mockSetup.worker!.simulateMessage({
        type: "SIMULATION_READY",
        payload: { totalEvents: 500 },
      });

      const result = await promise;
      expect(result).toEqual({ totalEvents: 500 });
    });
  });
});
