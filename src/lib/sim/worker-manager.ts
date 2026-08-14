/**
 * Web Worker Manager for GPU Explorer Simulation Engine.
 * Provides lifecycle management, crash detection with restart,
 * timeout handling, and a promise-based API for main thread consumption.
 *
 * Requirements: 3.1 (execute in Web Worker), 3.5 (error termination within 1s)
 */

import type { SimConfig } from "./types";
import type { EventLog, SimEvent } from "./events";
import type {
  SimWorkerMessage,
  SimWorkerResponse,
  SimReadyPayload,
  Bottleneck,
} from "./worker-types";
import { simulationEngine } from "./engine";

// --- Worker Factory Type ---

/** Factory function type for creating workers. Enables test injection. */
export type WorkerFactory = () => Worker;

// --- SimWorkerManager ---

/**
 * Manages the lifecycle of the simulation Web Worker.
 * Provides crash detection with automatic restart (up to 3 attempts),
 * configurable timeouts, and a promise-based API.
 */
export class SimWorkerManager {
  private worker: Worker | null = null;
  private useFallback = false;
  private fallbackConfig: SimConfig | null = null;
  private restartAttempts = 0;
  private readonly maxRestarts: number;
  private readonly workerFactory: WorkerFactory;
  private pendingResolve: ((value: SimWorkerResponse) => void) | null = null;
  private pendingReject: ((reason: Error) => void) | null = null;
  private timeoutId: ReturnType<typeof setTimeout> | null = null;
  private destroyed = false;

  /**
   * @param options.workerFactory - Factory for creating Worker instances.
   *   Defaults to creating a worker from `./sim-worker.ts` via URL constructor.
   * @param options.maxRestarts - Maximum restart attempts on crash. Default: 3.
   */
  constructor(options?: {
    workerFactory?: WorkerFactory;
    maxRestarts?: number;
  }) {
    this.maxRestarts = options?.maxRestarts ?? 3;
    this.workerFactory =
      options?.workerFactory ??
      (() => new Worker(new URL("./sim-worker.ts", import.meta.url)));

    this.createWorker();
  }

  /**
   * Initialize a simulation with the given configuration.
   * Resolves with SimReadyPayload on success.
   */
  initSimulation(config: SimConfig): Promise<SimReadyPayload> {
    if (this.useFallback) {
      // Run directly on main thread when Worker is unavailable
      const validation = simulationEngine.validateConfig(config);
      if (!validation.valid) {
        return Promise.reject(
          new Error(`Invalid config: ${validation.errors.map((e) => e.message).join("; ")}`)
        );
      }
      simulationEngine.init(config);
      this.fallbackConfig = config;
      const totalThreads = config.launchParams.gridSize * config.launchParams.blockSize;
      const warps = Math.ceil(totalThreads / 32);
      const estimatedEvents = warps * config.kernel.instructions.length * 3;
      return Promise.resolve({ totalEvents: estimatedEvents });
    }

    return this.sendMessage(
      { type: "INIT_SIMULATION", payload: config },
      this.computeTimeout(config)
    ).then((response) => response.payload as SimReadyPayload);
  }

  /**
   * Run the currently initialized simulation to completion.
   * Resolves with the complete EventLog.
   */
  runSimulation(config?: SimConfig): Promise<EventLog> {
    if (this.useFallback) {
      const runConfig = config ?? this.fallbackConfig;
      if (!runConfig) {
        return Promise.reject(new Error("No simulation config available. Call initSimulation first."));
      }
      try {
        const eventLog = simulationEngine.runToCompletion(runConfig);
        return Promise.resolve(eventLog);
      } catch (err) {
        return Promise.reject(err instanceof Error ? err : new Error(String(err)));
      }
    }

    // Use a longer timeout for full simulation runs
    const timeout = config
      ? this.computeTimeout(config) * 2
      : 30000; // Default 30s if no config provided

    return this.sendMessage(
      { type: "RUN_SIMULATION" },
      timeout
    ).then((response) => response.payload as EventLog);
  }

  /**
   * Step the simulation to a specific cycle.
   * Resolves with a batch of events produced during stepping.
   */
  stepTo(cycle: number): Promise<SimEvent[]> {
    return this.sendMessage(
      { type: "STEP_TO", payload: cycle },
      10000 // 10s timeout for step operations
    ).then((response) => response.payload as SimEvent[]);
  }

  /**
   * Analyze performance of a completed simulation.
   * Resolves with an array of identified bottlenecks.
   */
  analyzePerformance(eventLog: EventLog): Promise<Bottleneck[]> {
    return this.sendMessage(
      { type: "ANALYZE_PERFORMANCE", payload: eventLog },
      3000 // Per requirement 16.1: analyze within 3 seconds
    ).then((response) => response.payload as Bottleneck[]);
  }

  /**
   * Clean up all resources. The manager cannot be reused after calling destroy.
   */
  destroy(): void {
    this.destroyed = true;
    this.clearTimeout();
    this.rejectPending(new Error("SimWorkerManager destroyed"));
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
  }

  /**
   * Returns whether the worker is currently alive and available.
   */
  get isReady(): boolean {
    return (this.worker !== null || this.useFallback) && !this.destroyed;
  }

  /**
   * Returns the current restart attempt count (for testing/debugging).
   */
  get currentRestartAttempts(): number {
    return this.restartAttempts;
  }

  // --- Private Methods ---

  private createWorker(): void {
    if (this.destroyed) return;

    try {
      this.worker = this.workerFactory();
      this.worker.onmessage = this.handleMessage.bind(this);
      this.worker.onerror = this.handleError.bind(this);
    } catch {
      this.worker = null;
      this.useFallback = true;
    }
  }

  private sendMessage(
    message: SimWorkerMessage,
    timeoutMs: number
  ): Promise<SimWorkerResponse> {
    return new Promise<SimWorkerResponse>((resolve, reject) => {
      if (this.destroyed) {
        reject(new Error("SimWorkerManager has been destroyed"));
        return;
      }

      if (!this.worker) {
        reject(new Error("Worker is not available"));
        return;
      }

      // Reject any previously pending operation
      this.rejectPending(new Error("Operation superseded by new request"));

      this.pendingResolve = resolve;
      this.pendingReject = reject;

      // Set timeout
      this.clearTimeout();
      this.timeoutId = setTimeout(() => {
        this.handleTimeout();
      }, timeoutMs);

      // Send the message to the worker
      this.worker.postMessage(message);
    });
  }

  private handleMessage(event: MessageEvent): void {
    const response = event.data as SimWorkerResponse;

    if (response.type === "ERROR") {
      this.clearTimeout();
      const payload = response.payload as { message?: string } | undefined;
      this.rejectPending(
        new Error(payload?.message ?? "Simulation worker error")
      );
      return;
    }

    // Successful response — reset restart counter
    this.restartAttempts = 0;
    this.clearTimeout();
    this.resolvePending(response);
  }

  private handleError(event: ErrorEvent): void {
    // Worker crashed
    this.clearTimeout();
    const errorMessage = event?.message ?? "Worker crashed unexpectedly";

    // Terminate the crashed worker
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }

    if (this.restartAttempts < this.maxRestarts) {
      this.restartAttempts++;
      this.createWorker();

      // Reject the pending operation — caller must retry
      this.rejectPending(
        new Error(
          `Worker crashed: ${errorMessage}. Restarted (attempt ${this.restartAttempts}/${this.maxRestarts}).`
        )
      );
    } else {
      // Exhausted restart attempts
      this.rejectPending(
        new Error(
          `Simulation engine failed to recover after ${this.maxRestarts} restart attempts. Please reload the page.`
        )
      );
    }
  }

  private handleTimeout(): void {
    this.timeoutId = null;

    // Terminate the worker (per requirement 3.5: terminate within 1 second)
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }

    // Attempt restart
    if (this.restartAttempts < this.maxRestarts) {
      this.restartAttempts++;
      this.createWorker();
    }

    this.rejectPending(
      new Error("Simulation exceeded maximum execution time")
    );
  }

  private clearTimeout(): void {
    if (this.timeoutId !== null) {
      clearTimeout(this.timeoutId);
      this.timeoutId = null;
    }
  }

  private resolvePending(response: SimWorkerResponse): void {
    const resolve = this.pendingResolve;
    this.pendingResolve = null;
    this.pendingReject = null;
    resolve?.(response);
  }

  private rejectPending(error: Error): void {
    const reject = this.pendingReject;
    this.pendingResolve = null;
    this.pendingReject = null;
    reject?.(error);
  }

  /**
   * Compute a timeout based on simulation complexity.
   * Formula: baseTimeout + (gridSize * blockSize * instructionCount * cycleFactor)
   * Minimum 5s, maximum 60s.
   */
  private computeTimeout(config: SimConfig): number {
    const baseTimeout = 5000;
    const gridSize = config.launchParams.gridSize;
    const blockSize = config.launchParams.blockSize;
    const instructionCount = config.kernel.instructions.length;
    const cycleFactor = 0.01;

    const estimated = baseTimeout + gridSize * blockSize * instructionCount * cycleFactor;
    return Math.max(5000, Math.min(estimated, 60000));
  }
}

// --- Singleton / Factory ---

let defaultInstance: SimWorkerManager | null = null;

/**
 * Get or create the default SimWorkerManager singleton.
 * Suitable for most application use cases.
 */
export function getSimWorkerManager(
  options?: ConstructorParameters<typeof SimWorkerManager>[0]
): SimWorkerManager {
  if (!defaultInstance || !defaultInstance.isReady) {
    defaultInstance = new SimWorkerManager(options);
  }
  return defaultInstance;
}

/**
 * Create a new independent SimWorkerManager instance.
 * Useful for testing or running multiple simulations concurrently.
 */
export function createSimWorkerManager(
  options?: ConstructorParameters<typeof SimWorkerManager>[0]
): SimWorkerManager {
  return new SimWorkerManager(options);
}
