import { describe, it, expect, beforeEach } from "vitest";
import { createStore, type StoreApi } from "zustand/vanilla";
import { createUISlice, type UISlice } from "@/store/ui-slice";

describe("UI Slice", () => {
  let store: StoreApi<UISlice>;

  beforeEach(() => {
    store = createStore<UISlice>(createUISlice);
  });

  describe("initial state", () => {
    it("should have correct default panel states", () => {
      const state = store.getState();
      expect(state.panels.explorer).toEqual({ visible: true, size: 20 });
      expect(state.panels.inspector).toEqual({ visible: true, size: 20 });
      expect(state.panels.timeline).toEqual({ visible: true, size: 25 });
    });

    it("should have null selectedEntityId", () => {
      expect(store.getState().selectedEntityId).toBeNull();
    });

    it("should default to conceptual zoom level", () => {
      expect(store.getState().zoomLevel).toBe("conceptual");
    });

    it("should have null zoomTarget", () => {
      expect(store.getState().zoomTarget).toBeNull();
    });

    it("should default to simulation mode", () => {
      expect(store.getState().activeMode).toBe("simulation");
    });

    it("should have null activeExperiment", () => {
      expect(store.getState().activeExperiment).toBeNull();
    });
  });

  describe("selectEntity", () => {
    it("should set selectedEntityId to given value", () => {
      store.getState().selectEntity("warp-0-block-1");
      expect(store.getState().selectedEntityId).toBe("warp-0-block-1");
    });

    it("should clear selectedEntityId when passed null", () => {
      store.getState().selectEntity("some-entity");
      store.getState().selectEntity(null);
      expect(store.getState().selectedEntityId).toBeNull();
    });
  });

  describe("setZoomLevel", () => {
    it("should update zoom level to execution", () => {
      store.getState().setZoomLevel("execution");
      expect(store.getState().zoomLevel).toBe("execution");
    });

    it("should update zoom level to sm", () => {
      store.getState().setZoomLevel("sm");
      expect(store.getState().zoomLevel).toBe("sm");
    });

    it("should update zoom level to memory", () => {
      store.getState().setZoomLevel("memory");
      expect(store.getState().zoomLevel).toBe("memory");
    });

    it("should update zoom level back to conceptual", () => {
      store.getState().setZoomLevel("memory");
      store.getState().setZoomLevel("conceptual");
      expect(store.getState().zoomLevel).toBe("conceptual");
    });
  });

  describe("togglePanel", () => {
    it("should hide explorer panel when toggled", () => {
      store.getState().togglePanel("explorer");
      expect(store.getState().panels.explorer.visible).toBe(false);
    });

    it("should show explorer panel when toggled again", () => {
      store.getState().togglePanel("explorer");
      store.getState().togglePanel("explorer");
      expect(store.getState().panels.explorer.visible).toBe(true);
    });

    it("should toggle inspector panel independently", () => {
      store.getState().togglePanel("inspector");
      expect(store.getState().panels.inspector.visible).toBe(false);
      expect(store.getState().panels.explorer.visible).toBe(true);
    });

    it("should toggle timeline panel independently", () => {
      store.getState().togglePanel("timeline");
      expect(store.getState().panels.timeline.visible).toBe(false);
      expect(store.getState().panels.explorer.visible).toBe(true);
      expect(store.getState().panels.inspector.visible).toBe(true);
    });

    it("should preserve panel size when toggling visibility", () => {
      store.getState().resizePanel("explorer", 300);
      store.getState().togglePanel("explorer");
      store.getState().togglePanel("explorer");
      expect(store.getState().panels.explorer.size).toBe(300);
    });
  });

  describe("resizePanel", () => {
    it("should set explorer panel size", () => {
      store.getState().resizePanel("explorer", 350);
      expect(store.getState().panels.explorer.size).toBe(350);
    });

    it("should enforce minimum size of 200px for explorer panel", () => {
      store.getState().resizePanel("explorer", 100);
      expect(store.getState().panels.explorer.size).toBe(200);
    });

    it("should enforce minimum size of 200px for inspector panel", () => {
      store.getState().resizePanel("inspector", 50);
      expect(store.getState().panels.inspector.size).toBe(200);
    });

    it("should enforce minimum size of 150px for timeline panel", () => {
      store.getState().resizePanel("timeline", 80);
      expect(store.getState().panels.timeline.size).toBe(150);
    });

    it("should allow sizes at the minimum boundary", () => {
      store.getState().resizePanel("explorer", 200);
      expect(store.getState().panels.explorer.size).toBe(200);

      store.getState().resizePanel("timeline", 150);
      expect(store.getState().panels.timeline.size).toBe(150);
    });

    it("should allow sizes larger than the minimum", () => {
      store.getState().resizePanel("inspector", 500);
      expect(store.getState().panels.inspector.size).toBe(500);
    });

    it("should not affect other panels when resizing one", () => {
      store.getState().resizePanel("explorer", 400);
      expect(store.getState().panels.inspector.size).toBe(20);
      expect(store.getState().panels.timeline.size).toBe(25);
    });
  });

  describe("setMode", () => {
    it("should switch to event-explanation mode", () => {
      store.getState().setMode("event-explanation");
      expect(store.getState().activeMode).toBe("event-explanation");
    });

    it("should switch to performance-investigation mode", () => {
      store.getState().setMode("performance-investigation");
      expect(store.getState().activeMode).toBe("performance-investigation");
    });

    it("should switch back to simulation mode", () => {
      store.getState().setMode("performance-investigation");
      store.getState().setMode("simulation");
      expect(store.getState().activeMode).toBe("simulation");
    });
  });

  describe("setActiveExperiment", () => {
    it("should set activeExperiment to given id", () => {
      store.getState().setActiveExperiment("memory-coalescing");
      expect(store.getState().activeExperiment).toBe("memory-coalescing");
    });

    it("should clear activeExperiment when passed null", () => {
      store.getState().setActiveExperiment("warp-divergence");
      store.getState().setActiveExperiment(null);
      expect(store.getState().activeExperiment).toBeNull();
    });
  });

  describe("setZoomTarget", () => {
    it("should set zoomTarget to given component id", () => {
      store.getState().setZoomTarget("sm-0");
      expect(store.getState().zoomTarget).toBe("sm-0");
    });

    it("should clear zoomTarget when passed null", () => {
      store.getState().setZoomTarget("block-2");
      store.getState().setZoomTarget(null);
      expect(store.getState().zoomTarget).toBeNull();
    });
  });
});
