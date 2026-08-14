import type { StateCreator } from "zustand";

// --- Types ---

export type ZoomLevel = "conceptual" | "execution" | "sm" | "memory";

export type AppMode =
  | "simulation"
  | "event-explanation"
  | "performance-investigation";

export type PanelName = "explorer" | "inspector" | "timeline";

export interface PanelState {
  visible: boolean;
  size: number; // percentage for side panels, percentage of viewport height for timeline
}

export interface UISlice {
  // State
  panels: {
    explorer: PanelState;
    inspector: PanelState;
    timeline: PanelState;
  };
  selectedEntityId: string | null;
  zoomLevel: ZoomLevel;
  zoomTarget: string | null;
  activeMode: AppMode;
  activeExperiment: string | null;
  highlightedEventIds: number[];

  // Actions
  selectEntity: (entityId: string | null) => void;
  setZoomLevel: (level: ZoomLevel) => void;
  togglePanel: (panel: PanelName) => void;
  resizePanel: (panel: PanelName, size: number) => void;
  setMode: (mode: AppMode) => void;
  setActiveExperiment: (experimentId: string | null) => void;
  setZoomTarget: (targetId: string | null) => void;
  setHighlightedEventIds: (ids: number[]) => void;
}

// --- Panel constraints ---

const PANEL_MIN_SIZES: Record<PanelName, number> = {
  explorer: 200,
  inspector: 200,
  timeline: 150,
};

// --- Default state ---

const DEFAULT_PANELS: UISlice["panels"] = {
  explorer: { visible: true, size: 20 },
  inspector: { visible: true, size: 20 },
  timeline: { visible: true, size: 25 },
};

// --- Slice creator ---

export const createUISlice: StateCreator<UISlice, [], [], UISlice> = (set) => ({
  // Initial state
  panels: DEFAULT_PANELS,
  selectedEntityId: null,
  zoomLevel: "conceptual",
  zoomTarget: null,
  activeMode: "simulation",
  activeExperiment: null,
  highlightedEventIds: [],

  // Actions
  selectEntity: (entityId) =>
    set({ selectedEntityId: entityId }),

  setZoomLevel: (level) =>
    set({ zoomLevel: level }),

  togglePanel: (panel) =>
    set((state) => ({
      panels: {
        ...state.panels,
        [panel]: {
          ...state.panels[panel],
          visible: !state.panels[panel].visible,
        },
      },
    })),

  resizePanel: (panel, size) =>
    set((state) => {
      const minSize = PANEL_MIN_SIZES[panel];
      const clampedSize = Math.max(size, minSize);
      return {
        panels: {
          ...state.panels,
          [panel]: {
            ...state.panels[panel],
            size: clampedSize,
          },
        },
      };
    }),

  setMode: (mode) =>
    set({ activeMode: mode }),

  setActiveExperiment: (experimentId) =>
    set({ activeExperiment: experimentId }),

  setZoomTarget: (targetId) =>
    set({ zoomTarget: targetId }),

  setHighlightedEventIds: (ids) =>
    set({ highlightedEventIds: ids }),
});
