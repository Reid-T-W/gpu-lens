/**
 * Simulation Zustand Slice for GPU Explorer.
 * Manages simulation config, event log, state snapshots, and status.
 * Dispatches simulation execution to the Web Worker via SimWorkerManager.
 *
 * Requirements: 19.1 (state management through Zustand stores with separated slices)
 */

import type { StateCreator } from "zustand";
import type { SimConfig, SimState } from "@/lib/sim/types";
import type { EventLog } from "@/lib/sim/events";
import {
  SimWorkerManager,
  getSimWorkerManager,
} from "@/lib/sim/worker-manager";

// --- Slice State & Actions Interface ---

export interface SimulationSlice {
  // State
  config: SimConfig | null;
  eventLog: EventLog | null;
  stateSnapshots: Map<number, SimState>;
  simulationStatus: "idle" | "initializing" | "running" | "completed" | "error";
  error: string | null;

  // Actions
  initSimulation: (config: SimConfig) => void;
  runSimulation: () => Promise<void>;
  resetSimulation: () => void;
}

// --- Initial State ---

const initialState = {
  config: null,
  eventLog: null,
  stateSnapshots: new Map<number, SimState>(),
  simulationStatus: "idle" as const,
  error: null,
};

// --- Slice Creator ---

/**
 * Creates the simulation slice for Zustand.
 * Accepts an optional workerManager for dependency injection (testing).
 */
export const createSimulationSlice =
  (workerManager?: SimWorkerManager): StateCreator<SimulationSlice> =>
  (set, get) => ({
    ...initialState,

    initSimulation: (config: SimConfig) => {
      set({
        config,
        eventLog: null,
        stateSnapshots: new Map<number, SimState>(),
        simulationStatus: "idle",
        error: null,
      });
    },

    runSimulation: async () => {
      const { config } = get();
      if (!config) {
        set({ error: "No simulation config set", simulationStatus: "error" });
        return;
      }

      set({ simulationStatus: "running", error: null });

      const manager = workerManager ?? getSimWorkerManager();

      try {
        await manager.initSimulation(config);
        const eventLog = await manager.runSimulation(config);
        set({ eventLog, simulationStatus: "completed" });

        // Notify playback slice about new events
        const store = get() as unknown as { loadEvents?: (n: number) => void };
        if (store.loadEvents) {
          store.loadEvents(eventLog.events.length);
        }
      } catch (err: unknown) {
        const message =
          err instanceof Error ? err.message : "Unknown simulation error";
        set({ error: message, simulationStatus: "error" });
      }
    },

    resetSimulation: () => {
      set({
        ...initialState,
        stateSnapshots: new Map<number, SimState>(),
      });

      // Reset playback slice too
      const store = get() as unknown as { reset?: () => void };
      if (store.reset) {
        store.reset();
      }
    },
  });
