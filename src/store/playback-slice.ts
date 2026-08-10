/**
 * Playback Zustand Slice for GPU Explorer.
 * Manages playback state: position, speed, status, and navigation actions.
 *
 * Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8, 19.1
 */

import type { StateCreator } from "zustand";

// --- Types ---

export type PlaybackStatus = "stopped" | "playing" | "paused";
export type PlaybackSpeed = 0.25 | 0.5 | 1 | 2 | 4;

export const VALID_SPEEDS: PlaybackSpeed[] = [0.25, 0.5, 1, 2, 4];

// --- Slice State & Actions Interface ---

export interface PlaybackSlice {
  // State
  currentIndex: number;
  totalEvents: number;
  speed: PlaybackSpeed;
  status: PlaybackStatus;
  isAtStart: boolean;
  isAtEnd: boolean;

  // Actions
  play: () => void;
  pause: () => void;
  stepForward: () => void;
  stepBackward: () => void;
  jumpTo: (index: number) => void;
  setSpeed: (speed: PlaybackSpeed) => void;
  loadEvents: (totalEvents: number) => void;
  reset: () => void;
}

// --- Initial State ---

const initialState = {
  currentIndex: 0,
  totalEvents: 0,
  speed: 1 as PlaybackSpeed,
  status: "stopped" as PlaybackStatus,
  isAtStart: true,
  isAtEnd: true,
};

// --- Helper: Compute derived flags ---

function computeFlags(currentIndex: number, totalEvents: number) {
  return {
    isAtStart: currentIndex === 0,
    isAtEnd: totalEvents === 0 || currentIndex >= totalEvents - 1,
  };
}

// --- Slice Creator ---

export const createPlaybackSlice: StateCreator<PlaybackSlice> = (set, get) => ({
  ...initialState,

  play: () => {
    const { totalEvents, isAtEnd } = get();
    if (totalEvents === 0 || isAtEnd) return;
    set({ status: "playing" });
  },

  pause: () => {
    set({ status: "paused" });
  },

  stepForward: () => {
    const { currentIndex, totalEvents, isAtEnd } = get();
    if (isAtEnd) return;

    const newIndex = currentIndex + 1;
    const flags = computeFlags(newIndex, totalEvents);

    set({
      currentIndex: newIndex,
      ...flags,
      // Auto-pause when reaching the last event (Requirement 4.8)
      ...(flags.isAtEnd ? { status: "paused" } : {}),
    });
  },

  stepBackward: () => {
    const { currentIndex, totalEvents, isAtStart } = get();
    if (isAtStart) return;

    const newIndex = currentIndex - 1;
    const flags = computeFlags(newIndex, totalEvents);

    set({
      currentIndex: newIndex,
      ...flags,
    });
  },

  jumpTo: (index: number) => {
    const { totalEvents, status } = get();
    if (totalEvents === 0) return;

    // Clamp index to valid range [0, totalEvents - 1]
    const clampedIndex = Math.max(0, Math.min(index, totalEvents - 1));
    const flags = computeFlags(clampedIndex, totalEvents);

    set({
      currentIndex: clampedIndex,
      ...flags,
      // Pause if currently playing (Requirement: pause if playing)
      ...(status === "playing" ? { status: "paused" } : {}),
    });
  },

  setSpeed: (speed: PlaybackSpeed) => {
    // Only accept valid speed values (Requirement 4.4)
    if (!VALID_SPEEDS.includes(speed)) return;
    set({ speed });
  },

  loadEvents: (totalEvents: number) => {
    const flags = computeFlags(0, totalEvents);
    set({
      currentIndex: 0,
      totalEvents,
      ...flags,
    });
  },

  reset: () => {
    set({ ...initialState });
  },
});
