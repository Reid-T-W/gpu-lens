import { describe, it, expect, beforeEach, vi, afterEach } from "vitest";
import { render, screen, fireEvent, act } from "@testing-library/react";
import React from "react";
import { useAppStore } from "@/store";
import {
  SemanticZoomController,
  useZoomTransition,
  ZOOM_TRANSITION_CLASSES,
  ZOOM_LEVELS,
  ZOOM_LEVEL_LABELS,
} from "@/components/visualization/SemanticZoomController";

// Helper to reset store state between tests
function resetStore() {
  const { setState } = useAppStore;
  setState({
    zoomLevel: "conceptual",
    zoomTarget: null,
    selectedEntityId: null,
  });
}

describe("SemanticZoomController", () => {
  beforeEach(() => {
    resetStore();
  });

  describe("Breadcrumb rendering", () => {
    it("renders breadcrumb with current level at conceptual (default)", () => {
      render(<SemanticZoomController />);

      const gridBreadcrumb = screen.getByTestId("breadcrumb-conceptual");
      expect(gridBreadcrumb).toBeInTheDocument();
      expect(gridBreadcrumb).toHaveTextContent("Grid");
      expect(gridBreadcrumb).toHaveAttribute("aria-current", "page");
    });

    it("renders breadcrumb trail when at execution level", () => {
      useAppStore.setState({ zoomLevel: "execution" });
      render(<SemanticZoomController />);

      expect(screen.getByTestId("breadcrumb-conceptual")).toBeInTheDocument();
      expect(screen.getByTestId("breadcrumb-execution")).toBeInTheDocument();
      expect(screen.getByTestId("breadcrumb-execution")).toHaveAttribute(
        "aria-current",
        "page"
      );
      // Shouldn't show levels beyond current
      expect(screen.queryByTestId("breadcrumb-sm")).not.toBeInTheDocument();
    });

    it("renders full breadcrumb trail when at memory level", () => {
      useAppStore.setState({ zoomLevel: "memory" });
      render(<SemanticZoomController />);

      expect(screen.getByTestId("breadcrumb-conceptual")).toBeInTheDocument();
      expect(screen.getByTestId("breadcrumb-execution")).toBeInTheDocument();
      expect(screen.getByTestId("breadcrumb-sm")).toBeInTheDocument();
      expect(screen.getByTestId("breadcrumb-memory")).toBeInTheDocument();
      expect(screen.getByTestId("breadcrumb-memory")).toHaveAttribute(
        "aria-current",
        "page"
      );
    });

    it("displays zoom target in breadcrumb when set", () => {
      useAppStore.setState({ zoomLevel: "execution", zoomTarget: "block-0" });
      render(<SemanticZoomController />);

      const executionBreadcrumb = screen.getByTestId("breadcrumb-execution");
      expect(executionBreadcrumb).toHaveTextContent("block-0");
    });
  });

  describe("Zoom in button", () => {
    it("navigates to the next level when clicked", () => {
      render(<SemanticZoomController />);

      const zoomInBtn = screen.getByTestId("zoom-in-button");
      fireEvent.click(zoomInBtn);

      expect(useAppStore.getState().zoomLevel).toBe("execution");
    });

    it("progresses through all levels sequentially", () => {
      const { rerender } = render(<SemanticZoomController />);

      const zoomInBtn = screen.getByTestId("zoom-in-button");
      fireEvent.click(zoomInBtn);
      expect(useAppStore.getState().zoomLevel).toBe("execution");

      // Re-render to pick up new store state
      rerender(<SemanticZoomController />);
      fireEvent.click(screen.getByTestId("zoom-in-button"));
      expect(useAppStore.getState().zoomLevel).toBe("sm");
    });

    it("is disabled at the deepest zoom level (memory)", () => {
      useAppStore.setState({ zoomLevel: "memory" });
      render(<SemanticZoomController />);

      const zoomInBtn = screen.getByTestId("zoom-in-button");
      expect(zoomInBtn).toBeDisabled();
    });

    it("sets zoom target to selected entity when zooming in", () => {
      useAppStore.setState({ selectedEntityId: "block-3" });
      render(<SemanticZoomController />);

      const zoomInBtn = screen.getByTestId("zoom-in-button");
      fireEvent.click(zoomInBtn);

      expect(useAppStore.getState().zoomTarget).toBe("block-3");
    });
  });

  describe("Zoom out button", () => {
    it("navigates to the previous level when clicked", () => {
      useAppStore.setState({ zoomLevel: "execution" });
      render(<SemanticZoomController />);

      const zoomOutBtn = screen.getByTestId("zoom-out-button");
      fireEvent.click(zoomOutBtn);

      expect(useAppStore.getState().zoomLevel).toBe("conceptual");
    });

    it("is disabled at conceptual level", () => {
      render(<SemanticZoomController />);

      const zoomOutBtn = screen.getByTestId("zoom-out-button");
      expect(zoomOutBtn).toBeDisabled();
    });

    it("clears zoom target when zooming out to conceptual", () => {
      useAppStore.setState({
        zoomLevel: "execution",
        zoomTarget: "block-0",
      });
      render(<SemanticZoomController />);

      const zoomOutBtn = screen.getByTestId("zoom-out-button");
      fireEvent.click(zoomOutBtn);

      expect(useAppStore.getState().zoomTarget).toBeNull();
    });
  });

  describe("Breadcrumb clicking", () => {
    it("jumps to a specific level when breadcrumb item is clicked", () => {
      useAppStore.setState({ zoomLevel: "memory" });
      render(<SemanticZoomController />);

      const executionBreadcrumb = screen.getByTestId("breadcrumb-execution");
      fireEvent.click(executionBreadcrumb);

      expect(useAppStore.getState().zoomLevel).toBe("execution");
    });

    it("jumps to conceptual and clears zoom target", () => {
      useAppStore.setState({ zoomLevel: "sm", zoomTarget: "sm-2" });
      render(<SemanticZoomController />);

      const conceptualBreadcrumb = screen.getByTestId("breadcrumb-conceptual");
      fireEvent.click(conceptualBreadcrumb);

      expect(useAppStore.getState().zoomLevel).toBe("conceptual");
      expect(useAppStore.getState().zoomTarget).toBeNull();
    });
  });

  describe("Accessibility", () => {
    it("has navigation landmark with proper label", () => {
      render(<SemanticZoomController />);

      const nav = screen.getByRole("navigation", {
        name: "Semantic zoom navigation",
      });
      expect(nav).toBeInTheDocument();
    });

    it("zoom buttons have aria-labels", () => {
      render(<SemanticZoomController />);

      expect(screen.getByLabelText("Zoom out")).toBeInTheDocument();
      expect(screen.getByLabelText("Zoom in")).toBeInTheDocument();
    });

    it("breadcrumb items have descriptive aria-labels", () => {
      useAppStore.setState({ zoomLevel: "sm" });
      render(<SemanticZoomController />);

      const smBreadcrumb = screen.getByTestId("breadcrumb-sm");
      expect(smBreadcrumb).toHaveAttribute("aria-label");
      expect(smBreadcrumb.getAttribute("aria-label")).toContain("SM");
    });
  });

  describe("Zoom levels", () => {
    it("has at least 3 discrete semantic zoom levels", () => {
      expect(ZOOM_LEVELS.length).toBeGreaterThanOrEqual(3);
    });

    it("includes conceptual, execution, sm, and memory levels", () => {
      expect(ZOOM_LEVELS).toContain("conceptual");
      expect(ZOOM_LEVELS).toContain("execution");
      expect(ZOOM_LEVELS).toContain("sm");
      expect(ZOOM_LEVELS).toContain("memory");
    });

    it("defaults to conceptual level", () => {
      expect(useAppStore.getState().zoomLevel).toBe("conceptual");
    });
  });
});

describe("useZoomTransition", () => {
  beforeEach(() => {
    resetStore();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  // Test component that exposes the hook state
  function TransitionTestComponent() {
    const { isTransitioning, direction, transitionClasses } =
      useZoomTransition();
    return (
      <div>
        <span data-testid="is-transitioning">
          {isTransitioning.toString()}
        </span>
        <span data-testid="direction">{direction ?? "none"}</span>
        <span data-testid="classes">{transitionClasses}</span>
      </div>
    );
  }

  it("applies transition classes when zoom level changes", () => {
    render(<TransitionTestComponent />);

    expect(screen.getByTestId("is-transitioning")).toHaveTextContent("false");

    // Trigger zoom change
    act(() => {
      useAppStore.setState({ zoomLevel: "execution" });
    });

    expect(screen.getByTestId("is-transitioning")).toHaveTextContent("true");
    expect(screen.getByTestId("direction")).toHaveTextContent("in");
    expect(screen.getByTestId("classes")).toHaveTextContent(
      ZOOM_TRANSITION_CLASSES.transitioning
    );
    expect(screen.getByTestId("classes")).toHaveTextContent(
      ZOOM_TRANSITION_CLASSES.zoomIn
    );
  });

  it("applies zoom-out classes when zooming to a higher level", () => {
    useAppStore.setState({ zoomLevel: "sm" });
    render(<TransitionTestComponent />);

    act(() => {
      useAppStore.setState({ zoomLevel: "conceptual" });
    });

    expect(screen.getByTestId("direction")).toHaveTextContent("out");
    expect(screen.getByTestId("classes")).toHaveTextContent(
      ZOOM_TRANSITION_CLASSES.zoomOut
    );
  });

  it("clears transition classes after 500ms", () => {
    render(<TransitionTestComponent />);

    act(() => {
      useAppStore.setState({ zoomLevel: "execution" });
    });

    expect(screen.getByTestId("is-transitioning")).toHaveTextContent("true");

    act(() => {
      vi.advanceTimersByTime(500);
    });

    expect(screen.getByTestId("is-transitioning")).toHaveTextContent("false");
    expect(screen.getByTestId("classes")).toHaveTextContent("");
  });
});
