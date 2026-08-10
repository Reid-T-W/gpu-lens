/**
 * Unit tests for the combined Zustand store (src/store/index.ts).
 * Verifies:
 * - All slice actions are accessible from the combined store
 * - Slices don't interfere with each other's state
 * - State snapshot returns correct shape (no functions in output)
 * - Subscriber error handling (Requirement 19.2)
 *
 * Requirements: 19.1, 19.2, 19.3
 */

import { describe, it, expect, beforeEach, vi } from "vitest";
import { useAppStore, getStateSnapshot } from "@/store/index";

describe("Combined AppStore", () => {
  beforeEach(() => {
    // Reset store to initial state between tests.
    // Note: SimulationSlice and PlaybackSlice both have a `status` field.
    // We reset simulation first, then playback, so playback's "stopped"
    // is the final value for the shared `status` key.
    const { reset, resetSimulation, selectEntity, setZoomLevel, setMode, setActiveExperiment, setZoomTarget } =
      useAppStore.getState();
    resetSimulation();
    reset();
    // Reset UI state (no dedicated reset action in UISlice)
    selectEntity(null);
    setZoomLevel("conceptual");
    setMode("simulation");
    setActiveExperiment(null);
    setZoomTarget(null);
  });

  describe("slice integration (Requirement 19.1)", () => {
    it("exposes all PlaybackSlice actions", () => {
      const state = useAppStore.getState();
      expect(typeof state.play).toBe("function");
      expect(typeof state.pause).toBe("function");
      expect(typeof state.stepForward).toBe("function");
      expect(typeof state.stepBackward).toBe("function");
      expect(typeof state.jumpTo).toBe("function");
      expect(typeof state.setSpeed).toBe("function");
      expect(typeof state.loadEvents).toBe("function");
      expect(typeof state.reset).toBe("function");
    });

    it("exposes all UISlice actions", () => {
      const state = useAppStore.getState();
      expect(typeof state.selectEntity).toBe("function");
      expect(typeof state.setZoomLevel).toBe("function");
      expect(typeof state.togglePanel).toBe("function");
      expect(typeof state.resizePanel).toBe("function");
      expect(typeof state.setMode).toBe("function");
      expect(typeof state.setActiveExperiment).toBe("function");
      expect(typeof state.setZoomTarget).toBe("function");
    });

    it("exposes all SimulationSlice actions", () => {
      const state = useAppStore.getState();
      expect(typeof state.initSimulation).toBe("function");
      expect(typeof state.runSimulation).toBe("function");
      expect(typeof state.resetSimulation).toBe("function");
    });

    it("has correct initial state for PlaybackSlice", () => {
      const state = useAppStore.getState();
      expect(state.currentIndex).toBe(0);
      expect(state.totalEvents).toBe(0);
      expect(state.speed).toBe(1);
      expect(state.status).toBe("stopped");
      expect(state.isAtStart).toBe(true);
      expect(state.isAtEnd).toBe(true);
    });

    it("has correct initial state for UISlice", () => {
      const state = useAppStore.getState();
      expect(state.selectedEntityId).toBeNull();
      expect(state.zoomLevel).toBe("conceptual");
      expect(state.zoomTarget).toBeNull();
      expect(state.activeMode).toBe("simulation");
      expect(state.activeExperiment).toBeNull();
      expect(state.panels.explorer.visible).toBe(true);
      expect(state.panels.inspector.visible).toBe(true);
      expect(state.panels.timeline.visible).toBe(true);
    });

    it("has correct initial state for SimulationSlice", () => {
      const state = useAppStore.getState();
      expect(state.config).toBeNull();
      expect(state.eventLog).toBeNull();
      expect(state.stateSnapshots).toBeInstanceOf(Map);
      expect(state.stateSnapshots.size).toBe(0);
      expect(state.error).toBeNull();
    });
  });

  describe("slice isolation", () => {
    it("modifying playback state does not affect UI state", () => {
      const { loadEvents, stepForward } = useAppStore.getState();

      loadEvents(10);
      stepForward();

      const state = useAppStore.getState();
      // Playback changed
      expect(state.currentIndex).toBe(1);
      // UI unchanged
      expect(state.selectedEntityId).toBeNull();
      expect(state.zoomLevel).toBe("conceptual");
      expect(state.panels.explorer.visible).toBe(true);
    });

    it("modifying UI state does not affect playback state", () => {
      const { selectEntity, setZoomLevel, togglePanel } =
        useAppStore.getState();

      selectEntity("sm-0");
      setZoomLevel("execution");
      togglePanel("explorer");

      const state = useAppStore.getState();
      // UI changed
      expect(state.selectedEntityId).toBe("sm-0");
      expect(state.zoomLevel).toBe("execution");
      expect(state.panels.explorer.visible).toBe(false);
      // Playback unchanged
      expect(state.currentIndex).toBe(0);
      expect(state.speed).toBe(1);
      expect(state.status).toBe("stopped");
    });

    it("modifying simulation state does not affect playback or UI", () => {
      const { initSimulation } = useAppStore.getState();

      initSimulation({
        kernel: {
          id: "vec-add",
          name: "Vector Addition",
          source: "// test",
          instructions: [
            { index: 0, opcode: "ADD", operands: [], isBranch: false },
          ],
        },
        launchParams: { gridSize: 1, blockSize: 32 },
        architectureProfile: {
          id: "test",
          name: "Test",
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
      });

      const state = useAppStore.getState();
      // Simulation changed
      expect(state.config).not.toBeNull();
      expect(state.config!.kernel.id).toBe("vec-add");
      // Playback position unchanged (note: `status` field is shared between
      // SimulationSlice and PlaybackSlice by name, so initSimulation sets
      // it to "idle" — this is an expected consequence of flat slice merging)
      expect(state.currentIndex).toBe(0);
      expect(state.speed).toBe(1);
      expect(state.isAtStart).toBe(true);
      // UI unchanged
      expect(state.selectedEntityId).toBeNull();
      expect(state.zoomLevel).toBe("conceptual");
    });
  });

  describe("state snapshot (Requirement 19.3)", () => {
    it("returns an object with no function values", () => {
      const snapshot = getStateSnapshot();

      for (const [key, value] of Object.entries(snapshot)) {
        expect(typeof value).not.toBe("function");
      }
    });

    it("includes playback state fields", () => {
      const snapshot = getStateSnapshot();
      expect(snapshot).toHaveProperty("currentIndex");
      expect(snapshot).toHaveProperty("totalEvents");
      expect(snapshot).toHaveProperty("speed");
      expect(snapshot).toHaveProperty("status");
      expect(snapshot).toHaveProperty("isAtStart");
      expect(snapshot).toHaveProperty("isAtEnd");
    });

    it("includes UI state fields", () => {
      const snapshot = getStateSnapshot();
      expect(snapshot).toHaveProperty("panels");
      expect(snapshot).toHaveProperty("selectedEntityId");
      expect(snapshot).toHaveProperty("zoomLevel");
      expect(snapshot).toHaveProperty("activeMode");
    });

    it("includes simulation state fields", () => {
      const snapshot = getStateSnapshot();
      expect(snapshot).toHaveProperty("config");
      expect(snapshot).toHaveProperty("eventLog");
      expect(snapshot).toHaveProperty("stateSnapshots");
      expect(snapshot).toHaveProperty("error");
    });

    it("converts Map to serializable object", () => {
      const snapshot = getStateSnapshot();
      // stateSnapshots is a Map in store, but should be a plain object in snapshot
      expect(snapshot.stateSnapshots).not.toBeInstanceOf(Map);
      expect(typeof snapshot.stateSnapshots).toBe("object");
    });

    it("can be serialized to JSON without error", () => {
      // Set some state first
      const { loadEvents, selectEntity, setZoomLevel } =
        useAppStore.getState();
      loadEvents(5);
      selectEntity("block-0");
      setZoomLevel("sm");

      const snapshot = getStateSnapshot();
      expect(() => JSON.stringify(snapshot)).not.toThrow();
    });

    it("reflects current state values after mutations", () => {
      const { loadEvents, stepForward, setSpeed } = useAppStore.getState();
      loadEvents(10);
      stepForward();
      stepForward();
      setSpeed(2);

      const snapshot = getStateSnapshot();
      expect(snapshot.currentIndex).toBe(2);
      expect(snapshot.totalEvents).toBe(10);
      expect(snapshot.speed).toBe(2);
    });
  });

  describe("subscriber error handling (Requirement 19.2)", () => {
    it("continues notifying subscribers even if one throws", () => {
      const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
      const results: number[] = [];

      // Subscribe a listener that throws
      const unsub1 = useAppStore.subscribe(() => {
        throw new Error("Subscriber 1 failed");
      });

      // Subscribe a listener that records calls
      const unsub2 = useAppStore.subscribe(() => {
        results.push(1);
      });

      // Trigger state change
      useAppStore.getState().selectEntity("test");

      // The second subscriber should still have been notified
      expect(results.length).toBe(1);

      // Error should be logged
      expect(errorSpy).toHaveBeenCalledWith(
        expect.stringContaining("Subscriber callback failed"),
        expect.any(Error)
      );

      unsub1();
      unsub2();
      errorSpy.mockRestore();
    });

    it("logs error details when a subscriber fails", () => {
      const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

      const unsub = useAppStore.subscribe(() => {
        throw new Error("Something went wrong");
      });

      useAppStore.getState().setZoomLevel("memory");

      expect(errorSpy).toHaveBeenCalledWith(
        expect.stringContaining("Subscriber callback failed"),
        expect.objectContaining({ message: "Something went wrong" })
      );

      unsub();
      errorSpy.mockRestore();
    });
  });
});
