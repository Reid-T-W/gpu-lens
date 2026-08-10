/**
 * Simulation Web Worker entry point for GPU Explorer.
 * Handles messages from the main thread, delegates to the simulation engine,
 * and returns results via postMessage. All errors are caught and forwarded
 * as ERROR responses.
 *
 * Requirements: 3.1 (execute in Web Worker), 3.5 (terminate within 1s on error)
 */

import type { SimConfig, SimState } from "./types";
import type { SimEvent, EventLog } from "./events";
import type {
  SimWorkerMessage,
  SimWorkerResponse,
  SimError,
} from "./worker-types";
import { simulationEngine } from "./engine";

// --- Worker State ---

let currentConfig: SimConfig | null = null;
let currentState: SimState | null = null;
let accumulatedEvents: SimEvent[] = [];

// --- Timeout Guard ---

/**
 * Estimate a reasonable timeout based on simulation complexity.
 * Larger grids need more time. Base: 5 seconds, scaled by total thread count.
 */
function computeTimeout(config: SimConfig): number {
  const totalThreads = config.launchParams.gridSize * config.launchParams.blockSize;
  const instructionCount = config.kernel.instructions.length;
  // Base 5s + 1ms per thread-instruction pair, capped at 30s
  const estimated = 5000 + totalThreads * instructionCount * 0.001;
  return Math.min(estimated, 30000);
}

// --- Response Helper ---

function respond(response: SimWorkerResponse): void {
  (self as unknown as { postMessage: (msg: SimWorkerResponse) => void }).postMessage(response);
}

function respondError(message: string, code: SimError["code"], details?: string): void {
  respond({
    type: "ERROR",
    payload: { message, code, details },
  });
}

// --- Message Handlers ---

function handleInitSimulation(config: SimConfig): void {
  // Validate config
  const validation = simulationEngine.validateConfig(config);
  if (!validation.valid) {
    const errorMessages = validation.errors
      .map((e) => `${e.field}: ${e.message}`)
      .join("; ");
    respondError(
      `Invalid configuration: ${errorMessages}`,
      "VALIDATION_ERROR",
      JSON.stringify(validation.errors)
    );
    return;
  }

  // Initialize simulation state
  currentConfig = config;
  currentState = simulationEngine.init(config);
  accumulatedEvents = [];

  // Estimate total events based on grid/block/instruction count
  const totalThreads = config.launchParams.gridSize * config.launchParams.blockSize;
  const warps = Math.ceil(totalThreads / 32);
  const instructionCount = config.kernel.instructions.length;
  // Rough estimate: each warp instruction produces ~2-5 events on average
  const estimatedEvents = warps * instructionCount * 3;

  respond({
    type: "SIMULATION_READY",
    payload: { totalEvents: estimatedEvents },
  });
}

function handleRunSimulation(): void {
  if (!currentConfig) {
    respondError(
      "No simulation initialized. Send INIT_SIMULATION first.",
      "SIMULATION_ERROR"
    );
    return;
  }

  const config = currentConfig;
  const timeoutMs = computeTimeout(config);

  const start = Date.now();

  try {
    const eventLog = simulationEngine.runToCompletion(config);

    const elapsed = Date.now() - start;
    if (elapsed > timeoutMs) {
      // Discard partial result on timeout (Requirement 3.5)
      currentState = null;
      accumulatedEvents = [];
      respondError(
        "Simulation exceeded maximum execution time",
        "TIMEOUT",
        `Elapsed: ${elapsed}ms, Limit: ${timeoutMs}ms`
      );
      return;
    }

    // Store final state
    accumulatedEvents = eventLog.events;

    respond({
      type: "SIMULATION_COMPLETE",
      payload: eventLog,
    });
  } catch (err: unknown) {
    // Discard partial log on error (Requirement 3.5)
    currentState = null;
    accumulatedEvents = [];
    const message = err instanceof Error ? err.message : "Unknown simulation error";
    respondError(message, "SIMULATION_ERROR");
  }
}

function handleStepTo(targetCycle: number): void {
  if (!currentConfig || !currentState) {
    respondError(
      "No simulation initialized. Send INIT_SIMULATION first.",
      "SIMULATION_ERROR"
    );
    return;
  }

  if (typeof targetCycle !== "number" || targetCycle < 0) {
    respondError(
      "Invalid target cycle. Must be a non-negative number.",
      "VALIDATION_ERROR"
    );
    return;
  }

  const config = currentConfig;
  const events: SimEvent[] = [];

  try {
    // Step until we reach or exceed the target cycle
    while (!currentState.completed && currentState.cycle < targetCycle) {
      const { nextState, events: stepEvents } = simulationEngine.step(
        currentState,
        config
      );
      events.push(...stepEvents);
      currentState = nextState;
    }

    // Re-number events with globally unique sequential IDs
    const baseId = accumulatedEvents.length;
    for (let i = 0; i < events.length; i++) {
      events[i].id = baseId + i;
    }
    accumulatedEvents.push(...events);

    respond({
      type: "EVENT_BATCH",
      payload: events,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Unknown error during step";
    respondError(message, "SIMULATION_ERROR");
  }
}

function handleAnalyzePerformance(_eventLog: EventLog): void {
  // Placeholder implementation for MVP.
  // Full performance analysis will be implemented in task 5.5.
  respond({
    type: "ANALYSIS_RESULT",
    payload: [],
  });
}

// --- Main Message Listener ---

self.onmessage = (event: MessageEvent<SimWorkerMessage>): void => {
  const message = event.data;

  if (!message || typeof message.type !== "string") {
    respondError("Invalid message: missing type field", "UNKNOWN");
    return;
  }

  try {
    switch (message.type) {
      case "INIT_SIMULATION":
        handleInitSimulation(message.payload);
        break;

      case "RUN_SIMULATION":
        handleRunSimulation();
        break;

      case "STEP_TO":
        handleStepTo(message.payload);
        break;

      case "ANALYZE_PERFORMANCE":
        handleAnalyzePerformance(message.payload);
        break;

      default:
        respondError(
          `Unknown message type: ${(message as { type: string }).type}`,
          "UNKNOWN"
        );
    }
  } catch (err: unknown) {
    // Top-level catch ensures we always respond with ERROR rather than crashing
    const errorMessage = err instanceof Error ? err.message : "Unexpected worker error";
    respondError(errorMessage, "UNKNOWN");
  }
};
