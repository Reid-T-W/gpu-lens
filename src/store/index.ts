/**
 * Combined Zustand Store for GPU Explorer.
 * Merges SimulationSlice, UISlice, and PlaybackSlice into a single store.
 *
 * Requirements: 19.1, 19.2, 19.3
 * - 19.1: State management through Zustand stores with separated slices
 * - 19.2: Subscriber notification within one animation frame (16ms);
 *          subscriber callback failures are caught and logged without blocking others
 * - 19.3: State serialization for snapshots
 */

import { create, type StateCreator } from "zustand";
import {
  createSimulationSlice,
  type SimulationSlice,
} from "./simulation-slice";
import { createUISlice, type UISlice } from "./ui-slice";
import { createPlaybackSlice, type PlaybackSlice } from "./playback-slice";

// --- Combined Store Type ---

export type AppStore = SimulationSlice & UISlice & PlaybackSlice;

// --- Error-safe subscriber middleware (Requirement 19.2) ---
// Zustand notifies subscribers synchronously and efficiently (within 16ms frame).
// This middleware wraps the subscribe method to catch errors from individual
// subscriber callbacks, log them, and continue notifying remaining subscribers.

type ErrorSafeSubscriberMiddleware = <T>(
  creator: StateCreator<T, [], []>
) => StateCreator<T, [], []>;

const errorSafeSubscriber: ErrorSafeSubscriberMiddleware =
  (creator) => (set, get, api) => {
    const originalSubscribe = api.subscribe;

    api.subscribe = ((listener: (state: unknown, prevState: unknown) => void) => {
      const safeListener = (state: unknown, prevState: unknown) => {
        try {
          listener(state, prevState);
        } catch (error) {
          console.error(
            "[AppStore] Subscriber callback failed; continuing notification to remaining subscribers:",
            error
          );
        }
      };
      return originalSubscribe(safeListener as Parameters<typeof originalSubscribe>[0]);
    }) as typeof originalSubscribe;

    return creator(set, get, api);
  };

// --- Store Creation ---

export const useAppStore = create<AppStore>()(
  errorSafeSubscriber((...args) => ({
    ...createSimulationSlice()(...args),
    ...createUISlice(...args),
    ...createPlaybackSlice(...args),
  }))
);

// --- State Snapshot Helper (Requirement 19.3) ---

/**
 * Returns a serializable snapshot of the current store state.
 * Excludes functions (actions) and non-serializable values (Maps, etc.)
 * so the result can be JSON.stringify'd for debugging/sharing.
 */
export function getStateSnapshot(): Record<string, unknown> {
  const state = useAppStore.getState();
  const snapshot: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(state)) {
    if (typeof value === "function") {
      continue;
    }
    // Convert Map to a serializable object
    if (value instanceof Map) {
      snapshot[key] = Object.fromEntries(value);
    } else {
      snapshot[key] = value;
    }
  }

  return snapshot;
}
