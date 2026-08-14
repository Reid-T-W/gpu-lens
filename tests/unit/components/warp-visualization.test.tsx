import { render, screen } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import {
  WarpVisualization,
  type ThreadVisualState,
} from "@/components/visualization/WarpVisualization";

/**
 * Unit tests for WarpVisualization component.
 * Requirements: 8.1, 8.3, 8.4
 *
 * Validates:
 * - Renders 32 thread indicators in a 4×8 grid
 * - Correct state indicators for given activeMask
 * - Accessibility: shape/pattern in addition to color for each state
 * - Different visual for each state (active, inactive, masked, diverged, completed)
 */

describe("WarpVisualization", () => {
  describe("Renders 32 thread indicators", () => {
    it("renders exactly 32 thread indicator elements", () => {
      render(<WarpVisualization warpId={0} activeMask={0xffffffff} />);

      for (let i = 0; i < 32; i++) {
        expect(screen.getByTestId(`thread-${i}`)).toBeInTheDocument();
      }
    });

    it("does not render thread indicators beyond 31", () => {
      render(<WarpVisualization warpId={0} activeMask={0xffffffff} />);

      expect(screen.queryByTestId("thread-32")).not.toBeInTheDocument();
      expect(screen.queryByTestId("thread-33")).not.toBeInTheDocument();
    });

    it("renders an SVG container with correct warp testid", () => {
      render(<WarpVisualization warpId={5} activeMask={0xffffffff} />);

      expect(screen.getByTestId("warp-visualization-5")).toBeInTheDocument();
    });
  });

  describe("Correct state indicators for given activeMask", () => {
    it("marks all threads as active when activeMask is 0xFFFFFFFF", () => {
      render(<WarpVisualization warpId={0} activeMask={0xffffffff} />);

      for (let i = 0; i < 32; i++) {
        const thread = screen.getByTestId(`thread-${i}`);
        expect(thread).toHaveAttribute("data-state", "active");
      }
    });

    it("marks all threads as inactive when activeMask is 0x00000000", () => {
      render(<WarpVisualization warpId={0} activeMask={0x00000000} />);

      for (let i = 0; i < 32; i++) {
        const thread = screen.getByTestId(`thread-${i}`);
        expect(thread).toHaveAttribute("data-state", "inactive");
      }
    });

    it("marks specific threads according to activeMask bit pattern", () => {
      // activeMask = 0b...0101 means thread 0 is active, thread 1 inactive, thread 2 active, etc.
      const mask = 0x55555555; // alternating bits: 0,2,4,...active; 1,3,5,...inactive
      render(<WarpVisualization warpId={0} activeMask={mask} />);

      for (let i = 0; i < 32; i++) {
        const thread = screen.getByTestId(`thread-${i}`);
        const expectedState = i % 2 === 0 ? "active" : "inactive";
        expect(thread).toHaveAttribute("data-state", expectedState);
      }
    });

    it("uses explicit threadStates over activeMask when provided", () => {
      const threadStates: ThreadVisualState[] = Array(32).fill("masked");
      threadStates[0] = "active";
      threadStates[31] = "diverged";

      render(
        <WarpVisualization
          warpId={0}
          activeMask={0xffffffff}
          threadStates={threadStates}
        />
      );

      expect(screen.getByTestId("thread-0")).toHaveAttribute("data-state", "active");
      expect(screen.getByTestId("thread-1")).toHaveAttribute("data-state", "masked");
      expect(screen.getByTestId("thread-31")).toHaveAttribute("data-state", "diverged");
    });

    it("handles partial activeMask correctly (first 16 active, rest inactive)", () => {
      const mask = 0x0000ffff; // lower 16 bits set
      render(<WarpVisualization warpId={0} activeMask={mask} />);

      for (let i = 0; i < 16; i++) {
        expect(screen.getByTestId(`thread-${i}`)).toHaveAttribute("data-state", "active");
      }
      for (let i = 16; i < 32; i++) {
        expect(screen.getByTestId(`thread-${i}`)).toHaveAttribute("data-state", "inactive");
      }
    });
  });

  describe("Layout is 4 rows × 8 columns", () => {
    it("SVG has correct aria-label describing 4×8 grid", () => {
      render(<WarpVisualization warpId={3} activeMask={0xffffffff} />);

      const svg = screen.getByTestId("warp-visualization-3");
      expect(svg).toHaveAttribute(
        "aria-label",
        "Warp 3: 4 rows by 8 columns grid of 32 threads"
      );
    });

    it("renders SVG element with proper role", () => {
      render(<WarpVisualization warpId={0} activeMask={0xffffffff} />);

      const svg = screen.getByTestId("warp-visualization-0");
      expect(svg).toHaveAttribute("role", "img");
    });

    it("produces viewBox dimensions consistent with 4×8 grid layout", () => {
      render(<WarpVisualization warpId={0} activeMask={0xffffffff} />);

      const svg = screen.getByTestId("warp-visualization-0");
      const viewBox = svg.getAttribute("viewBox");
      expect(viewBox).toBeDefined();

      // viewBox should be "0 0 <width> <height>" with positive dimensions
      const parts = viewBox!.split(" ").map(Number);
      expect(parts).toHaveLength(4);
      expect(parts[0]).toBe(0);
      expect(parts[1]).toBe(0);
      expect(parts[2]).toBeGreaterThan(0); // width
      expect(parts[3]).toBeGreaterThan(0); // height
      // Width should be greater than height for 8 cols × 4 rows
      expect(parts[2]).toBeGreaterThan(parts[3]);
    });
  });

  describe("Accessibility: shape in addition to color", () => {
    it("each thread has role=img and aria-label with state description", () => {
      const threadStates: ThreadVisualState[] = [
        "active", "inactive", "masked", "diverged", "completed",
        ...Array(27).fill("active"),
      ];

      render(
        <WarpVisualization warpId={0} activeMask={0xffffffff} threadStates={threadStates} />
      );

      expect(screen.getByTestId("thread-0")).toHaveAttribute("role", "img");
      expect(screen.getByTestId("thread-0")).toHaveAttribute("aria-label", "Thread 0: active");
      expect(screen.getByTestId("thread-1")).toHaveAttribute("aria-label", "Thread 1: inactive");
      expect(screen.getByTestId("thread-2")).toHaveAttribute("aria-label", "Thread 2: masked (diagonal stripes)");
      expect(screen.getByTestId("thread-3")).toHaveAttribute("aria-label", "Thread 3: diverged (diamond with cross)");
      expect(screen.getByTestId("thread-4")).toHaveAttribute("aria-label", "Thread 4: completed");
    });

    it("active state uses a filled circle (circle element with fill)", () => {
      render(<WarpVisualization warpId={0} activeMask={0x00000001} />);

      const thread = screen.getByTestId("thread-0");
      const circle = thread.querySelector("circle");
      expect(circle).not.toBeNull();
      expect(circle!.getAttribute("fill")).not.toBe("none");
    });

    it("inactive state uses a dashed circle outline (distinct shape indicator)", () => {
      render(<WarpVisualization warpId={0} activeMask={0x00000000} />);

      const thread = screen.getByTestId("thread-0");
      const circle = thread.querySelector("circle");
      expect(circle).not.toBeNull();
      // Inactive has stroke-dasharray for dotted outline
      expect(circle!.getAttribute("stroke-dasharray")).toBeTruthy();
      expect(circle!.getAttribute("fill")).toBe("none");
    });

    it("diverged state uses a diamond shape (polygon element)", () => {
      const threadStates: ThreadVisualState[] = Array(32).fill("diverged");

      render(
        <WarpVisualization warpId={0} activeMask={0xffffffff} threadStates={threadStates} />
      );

      const thread = screen.getByTestId("thread-0");
      const polygon = thread.querySelector("polygon");
      expect(polygon).not.toBeNull();
    });

    it("completed state uses a circle with checkmark path", () => {
      const threadStates: ThreadVisualState[] = Array(32).fill("completed");

      render(
        <WarpVisualization warpId={0} activeMask={0xffffffff} threadStates={threadStates} />
      );

      const thread = screen.getByTestId("thread-0");
      const circle = thread.querySelector("circle");
      const path = thread.querySelector("path");
      expect(circle).not.toBeNull();
      expect(path).not.toBeNull();
    });

    it("masked state uses a diagonal stripe pattern", () => {
      const threadStates: ThreadVisualState[] = Array(32).fill("masked");

      render(
        <WarpVisualization warpId={0} activeMask={0xffffffff} threadStates={threadStates} />
      );

      const thread = screen.getByTestId("thread-0");
      // Masked uses a circle with a stripe pattern fill and a stroke outline
      const circle = thread.querySelector("circle");
      expect(circle).not.toBeNull();
      // The data-pattern attribute confirms the pattern encoding
      expect(thread.getAttribute("data-pattern")).toBe("diagonal-stripes");
    });
  });

  describe("Different visual for each state", () => {
    it("all five states render with distinct visual elements", () => {
      const threadStates: ThreadVisualState[] = [
        "active", "inactive", "masked", "diverged", "completed",
        ...Array(27).fill("active"),
      ];

      render(
        <WarpVisualization warpId={0} activeMask={0xffffffff} threadStates={threadStates} />
      );

      // Active: filled circle, no dasharray, no polygon, no path
      const activeThread = screen.getByTestId("thread-0");
      expect(activeThread.querySelector("circle")).not.toBeNull();
      expect(activeThread.querySelector("polygon")).toBeNull();
      expect(activeThread.querySelector("path")).toBeNull();
      expect(activeThread.querySelector("circle")!.getAttribute("stroke-dasharray")).toBeNull();

      // Inactive: dashed circle outline
      const inactiveThread = screen.getByTestId("thread-1");
      expect(inactiveThread.querySelector("circle")!.getAttribute("stroke-dasharray")).toBeTruthy();

      // Masked: circle with diagonal stripe pattern
      const maskedThread = screen.getByTestId("thread-2");
      expect(maskedThread.querySelector("circle")).not.toBeNull();
      expect(maskedThread.getAttribute("data-pattern")).toBe("diagonal-stripes");

      // Diverged: polygon (diamond shape), no circle
      const divergedThread = screen.getByTestId("thread-3");
      expect(divergedThread.querySelector("polygon")).not.toBeNull();

      // Completed: circle + path (checkmark)
      const completedThread = screen.getByTestId("thread-4");
      expect(completedThread.querySelector("circle")).not.toBeNull();
      expect(completedThread.querySelector("path")).not.toBeNull();
    });

    it("highlighted threads show additional ring element", () => {
      render(
        <WarpVisualization
          warpId={0}
          activeMask={0xffffffff}
          highlightedThreads={[0, 5, 31]}
        />
      );

      expect(screen.getByTestId("thread-highlight-0")).toBeInTheDocument();
      expect(screen.getByTestId("thread-highlight-5")).toBeInTheDocument();
      expect(screen.getByTestId("thread-highlight-31")).toBeInTheDocument();
      // Non-highlighted thread should not have the highlight ring
      expect(screen.queryByTestId("thread-highlight-1")).not.toBeInTheDocument();
    });
  });
});
