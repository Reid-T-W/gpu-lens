/**
 * Unit tests for Playback Zustand Slice.
 * Tests all playback state management: navigation, speed, status, and edge cases.
 *
 * Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8, 19.1
 */

import { describe, it, expect, beforeEach } from "vitest";
import { createStore } from "zustand/vanilla";
import {
  createPlaybackSlice,
  type PlaybackSlice,
  type PlaybackSpeed,
} from "@/store/playback-slice";

function createTestStore() {
  return createStore<PlaybackSlice>(createPlaybackSlice);
}

describe("PlaybackSlice", () => {
  let store: ReturnType<typeof createTestStore>;

  beforeEach(() => {
    store = createTestStore();
  });

  describe("initial state", () => {
    it("should have correct default values", () => {
      const state = store.getState();
      expect(state.currentIndex).toBe(0);
      expect(state.totalEvents).toBe(0);
      expect(state.speed).toBe(1);
      expect(state.status).toBe("stopped");
      expect(state.isAtStart).toBe(true);
      expect(state.isAtEnd).toBe(true);
    });
  });

  describe("loadEvents", () => {
    it("should set totalEvents and reset currentIndex to 0", () => {
      store.getState().loadEvents(100);
      const state = store.getState();
      expect(state.totalEvents).toBe(100);
      expect(state.currentIndex).toBe(0);
      expect(state.isAtStart).toBe(true);
      expect(state.isAtEnd).toBe(false);
    });

    it("should set isAtEnd=true when loading 0 events", () => {
      store.getState().loadEvents(0);
      const state = store.getState();
      expect(state.isAtEnd).toBe(true);
      expect(state.isAtStart).toBe(true);
    });

    it("should set isAtEnd=true when loading 1 event (index 0 is the last)", () => {
      store.getState().loadEvents(1);
      const state = store.getState();
      expect(state.isAtStart).toBe(true);
      expect(state.isAtEnd).toBe(true);
    });
  });

  describe("play", () => {
    it("should set status to playing when events exist and not at end", () => {
      store.getState().loadEvents(10);
      store.getState().play();
      expect(store.getState().status).toBe("playing");
    });

    it("should not play when totalEvents is 0", () => {
      store.getState().play();
      expect(store.getState().status).toBe("stopped");
    });

    it("should not play when already at end", () => {
      store.getState().loadEvents(1); // 1 event means index 0 is at end
      store.getState().play();
      expect(store.getState().status).toBe("stopped");
    });
  });

  describe("pause", () => {
    it("should set status to paused", () => {
      store.getState().loadEvents(10);
      store.getState().play();
      store.getState().pause();
      expect(store.getState().status).toBe("paused");
    });
  });

  describe("stepForward", () => {
    it("should advance currentIndex by exactly 1 (Requirement 4.2)", () => {
      store.getState().loadEvents(10);
      store.getState().stepForward();
      expect(store.getState().currentIndex).toBe(1);
    });

    it("should update isAtStart to false after stepping from index 0", () => {
      store.getState().loadEvents(10);
      store.getState().stepForward();
      expect(store.getState().isAtStart).toBe(false);
    });

    it("should not advance when at end (Requirement 4.6)", () => {
      store.getState().loadEvents(3);
      store.getState().stepForward(); // 0 -> 1
      store.getState().stepForward(); // 1 -> 2 (last event, index = totalEvents - 1)
      expect(store.getState().currentIndex).toBe(2);
      expect(store.getState().isAtEnd).toBe(true);

      store.getState().stepForward(); // should be no-op
      expect(store.getState().currentIndex).toBe(2);
    });

    it("should auto-pause when reaching last event (Requirement 4.8)", () => {
      store.getState().loadEvents(2);
      store.getState().play();
      expect(store.getState().status).toBe("playing");

      store.getState().stepForward(); // 0 -> 1 (last event)
      expect(store.getState().currentIndex).toBe(1);
      expect(store.getState().isAtEnd).toBe(true);
      expect(store.getState().status).toBe("paused");
    });

    it("should not modify state when totalEvents is 0", () => {
      store.getState().stepForward();
      expect(store.getState().currentIndex).toBe(0);
    });
  });

  describe("stepBackward", () => {
    it("should decrement currentIndex by exactly 1 (Requirement 4.3)", () => {
      store.getState().loadEvents(10);
      store.getState().stepForward(); // 0 -> 1
      store.getState().stepBackward(); // 1 -> 0
      expect(store.getState().currentIndex).toBe(0);
    });

    it("should update isAtEnd to false when stepping back from last event", () => {
      store.getState().loadEvents(3);
      store.getState().stepForward(); // 0 -> 1
      store.getState().stepForward(); // 1 -> 2 (end)
      expect(store.getState().isAtEnd).toBe(true);

      store.getState().stepBackward(); // 2 -> 1
      expect(store.getState().isAtEnd).toBe(false);
    });

    it("should not decrement when at start (Requirement 4.7)", () => {
      store.getState().loadEvents(10);
      store.getState().stepBackward(); // already at 0, no-op
      expect(store.getState().currentIndex).toBe(0);
      expect(store.getState().isAtStart).toBe(true);
    });

    it("should set isAtStart=true when reaching index 0", () => {
      store.getState().loadEvents(10);
      store.getState().stepForward(); // 0 -> 1
      store.getState().stepBackward(); // 1 -> 0
      expect(store.getState().isAtStart).toBe(true);
    });
  });

  describe("jumpTo", () => {
    it("should set currentIndex to the specified value", () => {
      store.getState().loadEvents(100);
      store.getState().jumpTo(50);
      expect(store.getState().currentIndex).toBe(50);
    });

    it("should clamp index to [0, totalEvents - 1]", () => {
      store.getState().loadEvents(10);

      store.getState().jumpTo(-5);
      expect(store.getState().currentIndex).toBe(0);

      store.getState().jumpTo(100);
      expect(store.getState().currentIndex).toBe(9);
    });

    it("should update isAtStart and isAtEnd correctly", () => {
      store.getState().loadEvents(10);

      store.getState().jumpTo(0);
      expect(store.getState().isAtStart).toBe(true);
      expect(store.getState().isAtEnd).toBe(false);

      store.getState().jumpTo(9);
      expect(store.getState().isAtStart).toBe(false);
      expect(store.getState().isAtEnd).toBe(true);

      store.getState().jumpTo(5);
      expect(store.getState().isAtStart).toBe(false);
      expect(store.getState().isAtEnd).toBe(false);
    });

    it("should pause if currently playing", () => {
      store.getState().loadEvents(10);
      store.getState().play();
      expect(store.getState().status).toBe("playing");

      store.getState().jumpTo(5);
      expect(store.getState().status).toBe("paused");
    });

    it("should not change status if already paused or stopped", () => {
      store.getState().loadEvents(10);
      store.getState().jumpTo(5);
      expect(store.getState().status).toBe("stopped");
    });

    it("should be a no-op when totalEvents is 0", () => {
      store.getState().jumpTo(5);
      expect(store.getState().currentIndex).toBe(0);
    });
  });

  describe("setSpeed", () => {
    it("should update speed to a valid value (Requirement 4.4)", () => {
      const validSpeeds: PlaybackSpeed[] = [0.25, 0.5, 1, 2, 4];
      for (const speed of validSpeeds) {
        store.getState().setSpeed(speed);
        expect(store.getState().speed).toBe(speed);
      }
    });

    it("should ignore invalid speed values", () => {
      store.getState().setSpeed(1);
      store.getState().setSpeed(3 as PlaybackSpeed);
      expect(store.getState().speed).toBe(1);

      store.getState().setSpeed(0 as PlaybackSpeed);
      expect(store.getState().speed).toBe(1);
    });
  });

  describe("reset", () => {
    it("should reset all state to initial values", () => {
      // Modify state
      store.getState().loadEvents(100);
      store.getState().stepForward();
      store.getState().stepForward();
      store.getState().play();
      store.getState().setSpeed(4);

      // Reset
      store.getState().reset();

      const state = store.getState();
      expect(state.currentIndex).toBe(0);
      expect(state.totalEvents).toBe(0);
      expect(state.speed).toBe(1);
      expect(state.status).toBe("stopped");
      expect(state.isAtStart).toBe(true);
      expect(state.isAtEnd).toBe(true);
    });
  });

  describe("round-trip navigation", () => {
    it("stepForward then stepBackward returns to original position", () => {
      store.getState().loadEvents(10);
      store.getState().stepForward(); // 0 -> 1
      store.getState().stepForward(); // 1 -> 2
      store.getState().stepForward(); // 2 -> 3

      const indexBefore = store.getState().currentIndex; // 3
      store.getState().stepForward(); // 3 -> 4
      store.getState().stepBackward(); // 4 -> 3
      expect(store.getState().currentIndex).toBe(indexBefore);
    });

    it("stepBackward then stepForward returns to original position", () => {
      store.getState().loadEvents(10);
      store.getState().jumpTo(5);

      const indexBefore = store.getState().currentIndex; // 5
      store.getState().stepBackward(); // 5 -> 4
      store.getState().stepForward(); // 4 -> 5
      expect(store.getState().currentIndex).toBe(indexBefore);
    });
  });
});
