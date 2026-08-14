import { describe, it, expect, beforeEach, vi, afterEach } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { WorkspaceLayout } from "@/components/workspace/WorkspaceLayout";
import { useAppStore } from "@/store";

// Mock ResizeObserver for jsdom
class MockResizeObserver {
  callback: ResizeObserverCallback;
  elements: Element[] = [];

  constructor(callback: ResizeObserverCallback) {
    this.callback = callback;
  }

  observe(element: Element) {
    this.elements.push(element);
    // Trigger initial callback with mock size
    this.callback(
      [
        {
          target: element,
          contentRect: { width: 1200, height: 800 } as DOMRectReadOnly,
          borderBoxSize: [] as ResizeObserverSize[],
          contentBoxSize: [] as ResizeObserverSize[],
          devicePixelContentBoxSize: [] as ResizeObserverSize[],
        } as ResizeObserverEntry,
      ],
      this
    );
  }

  unobserve() {}
  disconnect() {}
}

globalThis.ResizeObserver = MockResizeObserver as unknown as typeof ResizeObserver;

// --- matchMedia mock utilities ---

type MatchMediaChangeListener = (e: MediaQueryListEvent) => void;

let matchMediaListeners: MatchMediaChangeListener[] = [];
let matchMediaMatches = false;

function createMockMatchMedia(matches: boolean) {
  matchMediaMatches = matches;
  matchMediaListeners = [];

  return (query: string): MediaQueryList => ({
    matches: matchMediaMatches,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: (_event: string, listener: MatchMediaChangeListener) => {
      matchMediaListeners.push(listener);
    },
    removeEventListener: (_event: string, listener: MatchMediaChangeListener) => {
      matchMediaListeners = matchMediaListeners.filter((l) => l !== listener);
    },
    dispatchEvent: vi.fn(),
  } as unknown as MediaQueryList);
}

// Helper to set container dimensions for the component
function mockContainerDimensions(width: number, height: number) {
  Object.defineProperty(HTMLDivElement.prototype, "clientWidth", {
    configurable: true,
    get() {
      return width;
    },
  });
  Object.defineProperty(HTMLDivElement.prototype, "clientHeight", {
    configurable: true,
    get() {
      return height;
    },
  });
}

describe("WorkspaceLayout", () => {
  beforeEach(() => {
    // Default to desktop mode (viewport >= 1024px)
    window.matchMedia = createMockMatchMedia(false) as typeof window.matchMedia;

    // Reset the store state
    const store = useAppStore.getState();
    // Reset panels to defaults
    act(() => {
      useAppStore.setState({
        panels: {
          explorer: { visible: true, size: 20 },
          inspector: { visible: true, size: 20 },
          timeline: { visible: true, size: 25 },
        },
      });
    });

    // Mock container dimensions
    mockContainerDimensions(1200, 800);
  });

  afterEach(() => {
    matchMediaListeners = [];
  });

  describe("rendering all panels", () => {
    it("should render the workspace layout container", () => {
      render(<WorkspaceLayout />);
      expect(screen.getByTestId("workspace-layout")).toBeInTheDocument();
    });

    it("should render the explorer panel", () => {
      render(<WorkspaceLayout />);
      expect(screen.getByTestId("explorer-panel")).toBeInTheDocument();
    });

    it("should render the central panel", () => {
      render(<WorkspaceLayout />);
      expect(screen.getByTestId("central-panel")).toBeInTheDocument();
    });

    it("should render the inspector panel", () => {
      render(<WorkspaceLayout />);
      expect(screen.getByTestId("inspector-panel")).toBeInTheDocument();
    });

    it("should render the timeline panel", () => {
      render(<WorkspaceLayout />);
      expect(screen.getByTestId("timeline-panel")).toBeInTheDocument();
    });

    it("should render all 4 panels simultaneously", () => {
      render(<WorkspaceLayout />);
      expect(screen.getByTestId("explorer-panel")).toBeInTheDocument();
      expect(screen.getByTestId("central-panel")).toBeInTheDocument();
      expect(screen.getByTestId("inspector-panel")).toBeInTheDocument();
      expect(screen.getByTestId("timeline-panel")).toBeInTheDocument();
    });

    it("should render placeholder text in panels when no content is provided", () => {
      render(<WorkspaceLayout />);
      expect(screen.getByText("Explorer Panel")).toBeInTheDocument();
      expect(screen.getByText("Central Visualization")).toBeInTheDocument();
      expect(screen.getByText("Inspector Panel")).toBeInTheDocument();
      expect(screen.getByText("Timeline Panel")).toBeInTheDocument();
    });

    it("should render custom content when provided", () => {
      render(
        <WorkspaceLayout
          explorerContent={<div>Custom Explorer</div>}
          centralContent={<div>Custom Central</div>}
          inspectorContent={<div>Custom Inspector</div>}
          timelineContent={<div>Custom Timeline</div>}
        />
      );
      expect(screen.getByText("Custom Explorer")).toBeInTheDocument();
      expect(screen.getByText("Custom Central")).toBeInTheDocument();
      expect(screen.getByText("Custom Inspector")).toBeInTheDocument();
      expect(screen.getByText("Custom Timeline")).toBeInTheDocument();
    });
  });

  describe("panel visibility toggles", () => {
    it("should hide explorer panel when toggled off", () => {
      act(() => {
        useAppStore.getState().togglePanel("explorer");
      });
      render(<WorkspaceLayout />);
      expect(screen.queryByTestId("explorer-panel")).not.toBeInTheDocument();
    });

    it("should hide inspector panel when toggled off", () => {
      act(() => {
        useAppStore.getState().togglePanel("inspector");
      });
      render(<WorkspaceLayout />);
      expect(screen.queryByTestId("inspector-panel")).not.toBeInTheDocument();
    });

    it("should hide timeline panel when toggled off", () => {
      act(() => {
        useAppStore.getState().togglePanel("timeline");
      });
      render(<WorkspaceLayout />);
      expect(screen.queryByTestId("timeline-panel")).not.toBeInTheDocument();
    });

    it("should always render central panel regardless of toggle state", () => {
      act(() => {
        useAppStore.getState().togglePanel("explorer");
        useAppStore.getState().togglePanel("inspector");
        useAppStore.getState().togglePanel("timeline");
      });
      render(<WorkspaceLayout />);
      expect(screen.getByTestId("central-panel")).toBeInTheDocument();
    });

    it("should hide resize dividers when panels are hidden", () => {
      act(() => {
        useAppStore.getState().togglePanel("explorer");
      });
      render(<WorkspaceLayout />);
      expect(screen.queryByTestId("divider-explorer")).not.toBeInTheDocument();
    });
  });

  describe("resize dividers", () => {
    it("should render explorer resize divider", () => {
      render(<WorkspaceLayout />);
      expect(screen.getByTestId("divider-explorer")).toBeInTheDocument();
    });

    it("should render inspector resize divider", () => {
      render(<WorkspaceLayout />);
      expect(screen.getByTestId("divider-inspector")).toBeInTheDocument();
    });

    it("should render timeline resize divider", () => {
      render(<WorkspaceLayout />);
      expect(screen.getByTestId("divider-timeline")).toBeInTheDocument();
    });

    it("should have appropriate ARIA attributes on dividers", () => {
      render(<WorkspaceLayout />);
      const explorerDivider = screen.getByTestId("divider-explorer");
      expect(explorerDivider).toHaveAttribute("role", "separator");
      expect(explorerDivider).toHaveAttribute("aria-orientation", "vertical");
      expect(explorerDivider).toHaveAttribute("aria-label", "Resize explorer panel");

      const timelineDivider = screen.getByTestId("divider-timeline");
      expect(timelineDivider).toHaveAttribute("role", "separator");
      expect(timelineDivider).toHaveAttribute("aria-orientation", "horizontal");
    });
  });

  describe("minimum sizes enforcement", () => {
    it("should enforce minimum width of 200px for explorer panel", () => {
      // Set explorer to a very small percentage
      act(() => {
        useAppStore.getState().resizePanel("explorer", 1); // 1% of 1200px = 12px
      });
      render(<WorkspaceLayout />);
      const panel = screen.getByTestId("explorer-panel");
      // The minWidth style should enforce 200px
      expect(panel.style.minWidth).toBe("200px");
    });

    it("should enforce minimum width of 200px for inspector panel", () => {
      act(() => {
        useAppStore.getState().resizePanel("inspector", 1);
      });
      render(<WorkspaceLayout />);
      const panel = screen.getByTestId("inspector-panel");
      expect(panel.style.minWidth).toBe("200px");
    });

    it("should enforce minimum height of 150px for timeline panel", () => {
      act(() => {
        useAppStore.getState().resizePanel("timeline", 1);
      });
      render(<WorkspaceLayout />);
      const panel = screen.getByTestId("timeline-panel");
      expect(panel.style.minHeight).toBe("150px");
    });
  });

  describe("layout structure", () => {
    it("should have explorer panel before central panel in DOM order", () => {
      render(<WorkspaceLayout />);
      const container = screen.getByTestId("workspace-layout");
      const topRow = container.firstElementChild;
      const explorer = screen.getByTestId("explorer-panel");
      const central = screen.getByTestId("central-panel");

      // Get all children in the top row and check ordering
      const children = Array.from(topRow!.children);
      const explorerIndex = children.indexOf(explorer);
      const centralIndex = children.indexOf(central);
      expect(explorerIndex).toBeLessThan(centralIndex);
    });

    it("should have inspector panel after central panel in DOM order", () => {
      render(<WorkspaceLayout />);
      const container = screen.getByTestId("workspace-layout");
      const topRow = container.firstElementChild;
      const central = screen.getByTestId("central-panel");
      const inspector = screen.getByTestId("inspector-panel");

      const children = Array.from(topRow!.children);
      const centralIndex = children.indexOf(central);
      const inspectorIndex = children.indexOf(inspector);
      expect(centralIndex).toBeLessThan(inspectorIndex);
    });

    it("should have timeline panel as last visible section", () => {
      render(<WorkspaceLayout />);
      const container = screen.getByTestId("workspace-layout");
      const timeline = screen.getByTestId("timeline-panel");
      // Timeline should be in the top-level children of the workspace container
      // (after the top-row flex container)
      const topLevelChildren = Array.from(container.children);
      const timelineIndex = topLevelChildren.findIndex(
        (el) => el.contains(timeline)
      );
      // Timeline section should be at the end
      expect(timelineIndex).toBeGreaterThan(0);
    });

    it("should use professional color palette with no neon or 3D effects", () => {
      render(<WorkspaceLayout />);
      const container = screen.getByTestId("workspace-layout");
      // Verify using zinc-based professional color classes
      expect(container.className).toContain("bg-zinc-50");
      expect(container.className).toContain("text-zinc-900");
      // Should not contain any neon or gamer-style colors
      expect(container.className).not.toMatch(
        /neon|glow|3d|gaming|gradient-to/
      );
    });
  });

  describe("resize interaction", () => {
    it("should initiate resize on explorer divider mousedown", () => {
      render(<WorkspaceLayout />);
      const divider = screen.getByTestId("divider-explorer");
      fireEvent.mouseDown(divider, { clientX: 240 });
      // After mousedown, the body cursor should change to col-resize
      expect(document.body.style.cursor).toBe("col-resize");
      // Clean up
      fireEvent.mouseUp(document);
    });

    it("should initiate resize on timeline divider mousedown", () => {
      render(<WorkspaceLayout />);
      const divider = screen.getByTestId("divider-timeline");
      fireEvent.mouseDown(divider, { clientY: 600 });
      expect(document.body.style.cursor).toBe("row-resize");
      // Clean up
      fireEvent.mouseUp(document);
    });

    it("should reset cursor on mouseup after resize", () => {
      render(<WorkspaceLayout />);
      const divider = screen.getByTestId("divider-explorer");
      fireEvent.mouseDown(divider, { clientX: 240 });
      expect(document.body.style.cursor).toBe("col-resize");
      fireEvent.mouseUp(document);
      expect(document.body.style.cursor).toBe("");
    });
  });

  describe("responsive behavior (viewport < 1024px)", () => {
    beforeEach(() => {
      // Set matchMedia to simulate narrow viewport
      window.matchMedia = createMockMatchMedia(true) as typeof window.matchMedia;
      mockContainerDimensions(800, 600);
    });

    it("should render toggle buttons for Explorer and Inspector in narrow viewport", () => {
      render(<WorkspaceLayout />);
      expect(screen.getByTestId("toggle-explorer")).toBeInTheDocument();
      expect(screen.getByTestId("toggle-inspector")).toBeInTheDocument();
    });

    it("should display labeled toggle buttons with panel names", () => {
      render(<WorkspaceLayout />);
      expect(screen.getByTestId("toggle-explorer")).toHaveTextContent("Explorer");
      expect(screen.getByTestId("toggle-inspector")).toHaveTextContent("Inspector");
    });

    it("should not render resize dividers for explorer and inspector in narrow viewport", () => {
      render(<WorkspaceLayout />);
      expect(screen.queryByTestId("divider-explorer")).not.toBeInTheDocument();
      expect(screen.queryByTestId("divider-inspector")).not.toBeInTheDocument();
    });

    it("should keep timeline panel inline (not collapsed) in narrow viewport", () => {
      render(<WorkspaceLayout />);
      expect(screen.getByTestId("timeline-panel")).toBeInTheDocument();
      expect(screen.getByTestId("divider-timeline")).toBeInTheDocument();
    });

    it("should render explorer panel as an overlay when visible in narrow viewport", () => {
      act(() => {
        useAppStore.setState({
          panels: {
            explorer: { visible: true, size: 20 },
            inspector: { visible: false, size: 20 },
            timeline: { visible: true, size: 25 },
          },
        });
      });
      render(<WorkspaceLayout />);
      const explorerPanel = screen.getByTestId("explorer-panel");
      expect(explorerPanel.className).toContain("fixed");
      expect(explorerPanel.className).toContain("left-0");
      expect(explorerPanel.className).toContain("z-40");
    });

    it("should render inspector panel as an overlay when visible in narrow viewport", () => {
      act(() => {
        useAppStore.setState({
          panels: {
            explorer: { visible: false, size: 20 },
            inspector: { visible: true, size: 20 },
            timeline: { visible: true, size: 25 },
          },
        });
      });
      render(<WorkspaceLayout />);
      const inspectorPanel = screen.getByTestId("inspector-panel");
      expect(inspectorPanel.className).toContain("fixed");
      expect(inspectorPanel.className).toContain("right-0");
      expect(inspectorPanel.className).toContain("z-40");
    });

    it("should not show explorer panel overlay when panels.explorer.visible is false", () => {
      act(() => {
        useAppStore.setState({
          panels: {
            explorer: { visible: false, size: 20 },
            inspector: { visible: false, size: 20 },
            timeline: { visible: true, size: 25 },
          },
        });
      });
      render(<WorkspaceLayout />);
      expect(screen.queryByTestId("explorer-panel")).not.toBeInTheDocument();
    });

    it("should toggle explorer panel visibility when toggle button is clicked", () => {
      act(() => {
        useAppStore.setState({
          panels: {
            explorer: { visible: false, size: 20 },
            inspector: { visible: false, size: 20 },
            timeline: { visible: true, size: 25 },
          },
        });
      });
      render(<WorkspaceLayout />);
      // Explorer should not be visible initially
      expect(screen.queryByTestId("explorer-panel")).not.toBeInTheDocument();

      // Click the toggle to show explorer
      fireEvent.click(screen.getByTestId("toggle-explorer"));
      expect(screen.getByTestId("explorer-panel")).toBeInTheDocument();
    });

    it("should toggle inspector panel visibility when toggle button is clicked", () => {
      act(() => {
        useAppStore.setState({
          panels: {
            explorer: { visible: false, size: 20 },
            inspector: { visible: false, size: 20 },
            timeline: { visible: true, size: 25 },
          },
        });
      });
      render(<WorkspaceLayout />);
      expect(screen.queryByTestId("inspector-panel")).not.toBeInTheDocument();

      // Click the toggle to show inspector
      fireEvent.click(screen.getByTestId("toggle-inspector"));
      expect(screen.getByTestId("inspector-panel")).toBeInTheDocument();
    });

    it("should render a backdrop behind the overlay panel", () => {
      act(() => {
        useAppStore.setState({
          panels: {
            explorer: { visible: true, size: 20 },
            inspector: { visible: false, size: 20 },
            timeline: { visible: true, size: 25 },
          },
        });
      });
      render(<WorkspaceLayout />);
      expect(screen.getByTestId("overlay-backdrop-explorer")).toBeInTheDocument();
    });

    it("should dismiss explorer overlay when backdrop is clicked", () => {
      act(() => {
        useAppStore.setState({
          panels: {
            explorer: { visible: true, size: 20 },
            inspector: { visible: false, size: 20 },
            timeline: { visible: true, size: 25 },
          },
        });
      });
      render(<WorkspaceLayout />);
      fireEvent.click(screen.getByTestId("overlay-backdrop-explorer"));
      // Explorer should now be hidden
      expect(screen.queryByTestId("explorer-panel")).not.toBeInTheDocument();
    });

    it("should always render central panel in narrow viewport", () => {
      render(<WorkspaceLayout />);
      expect(screen.getByTestId("central-panel")).toBeInTheDocument();
    });

    it("should not render toggle buttons in desktop viewport (>= 1024px)", () => {
      // Switch back to desktop mode
      window.matchMedia = createMockMatchMedia(false) as typeof window.matchMedia;
      mockContainerDimensions(1200, 800);
      render(<WorkspaceLayout />);
      expect(screen.queryByTestId("toggle-explorer")).not.toBeInTheDocument();
      expect(screen.queryByTestId("toggle-inspector")).not.toBeInTheDocument();
    });

    it("should have aria-expanded attributes on toggle buttons", () => {
      act(() => {
        useAppStore.setState({
          panels: {
            explorer: { visible: false, size: 20 },
            inspector: { visible: true, size: 20 },
            timeline: { visible: true, size: 25 },
          },
        });
      });
      render(<WorkspaceLayout />);
      expect(screen.getByTestId("toggle-explorer")).toHaveAttribute("aria-expanded", "false");
      expect(screen.getByTestId("toggle-inspector")).toHaveAttribute("aria-expanded", "true");
    });
  });
});
