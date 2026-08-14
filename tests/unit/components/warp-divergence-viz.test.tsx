import { render, screen } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import { WarpDivergenceViz } from "@/components/visualization/WarpDivergenceViz";
import type { DivergenceResult } from "@/lib/analyzers/divergence-detector";

/**
 * Unit tests for WarpDivergenceViz component.
 * Requirements: 9.2, 9.3, 9.6
 *
 * Validates:
 * - Shows no-divergence message when isDiverged is false
 * - Shows 32 thread cells when diverged
 * - Threads have correct data-path attributes based on masks
 * - Shows wasted slots count
 * - Shows reconvergence point
 * - Shows path masks as hex values
 * - Uses correct colors for taken vs not-taken paths
 */

// --- Helpers ---

function makeNoDivergenceResult(): DivergenceResult {
  return {
    isDiverged: false,
    activeMasks: [new Uint32Array([0xffffffff])],
    wastedSlots: 0,
    reconvergencePoint: 5,
  };
}

function makeDivergedResult(
  takenMask: number,
  notTakenMask: number,
  wastedSlots: number,
  reconvergencePoint: number
): DivergenceResult {
  return {
    isDiverged: true,
    activeMasks: [
      new Uint32Array([takenMask >>> 0]),
      new Uint32Array([notTakenMask >>> 0]),
    ],
    wastedSlots,
    reconvergencePoint,
  };
}

describe("WarpDivergenceViz", () => {
  describe("No divergence case", () => {
    it("shows no-divergence message when isDiverged is false", () => {
      const result = makeNoDivergenceResult();
      render(<WarpDivergenceViz result={result} activeMask={0xffffffff} />);

      const message = screen.getByTestId("no-divergence-message");
      expect(message).toBeInTheDocument();
      expect(message.textContent).toBe(
        "No divergence detected — all threads followed the same path"
      );
    });

    it("does not show thread cells when not diverged", () => {
      const result = makeNoDivergenceResult();
      render(<WarpDivergenceViz result={result} activeMask={0xffffffff} />);

      expect(screen.queryByTestId("diverge-thread-0")).not.toBeInTheDocument();
      expect(screen.queryByTestId("warp-divergence-viz")).not.toBeInTheDocument();
    });
  });

  describe("Diverged case — 32 thread cells", () => {
    it("shows 32 thread cells when diverged", () => {
      // Lower 16 threads taken, upper 16 not-taken
      const result = makeDivergedResult(0x0000ffff, 0xffff0000, 32, 10);
      render(<WarpDivergenceViz result={result} activeMask={0xffffffff} />);

      for (let i = 0; i < 32; i++) {
        expect(screen.getByTestId(`diverge-thread-${i}`)).toBeInTheDocument();
      }
    });

    it("does not render thread cells beyond 31", () => {
      const result = makeDivergedResult(0x0000ffff, 0xffff0000, 32, 10);
      render(<WarpDivergenceViz result={result} activeMask={0xffffffff} />);

      expect(screen.queryByTestId("diverge-thread-32")).not.toBeInTheDocument();
    });
  });

  describe("Thread data-path attributes based on masks", () => {
    it("threads in taken mask have data-path='taken'", () => {
      // Threads 0-15 taken, 16-31 not-taken
      const result = makeDivergedResult(0x0000ffff, 0xffff0000, 32, 10);
      render(<WarpDivergenceViz result={result} activeMask={0xffffffff} />);

      for (let i = 0; i < 16; i++) {
        expect(screen.getByTestId(`diverge-thread-${i}`)).toHaveAttribute(
          "data-path",
          "taken"
        );
      }
    });

    it("threads in not-taken mask have data-path='not-taken'", () => {
      const result = makeDivergedResult(0x0000ffff, 0xffff0000, 32, 10);
      render(<WarpDivergenceViz result={result} activeMask={0xffffffff} />);

      for (let i = 16; i < 32; i++) {
        expect(screen.getByTestId(`diverge-thread-${i}`)).toHaveAttribute(
          "data-path",
          "not-taken"
        );
      }
    });

    it("threads not in original activeMask have data-path='inactive'", () => {
      // Only lower 16 threads are active in the warp
      const activeMask = 0x0000ffff;
      // All active threads take the branch
      const result = makeDivergedResult(0x000000ff, 0x0000ff00, 16, 8);
      render(<WarpDivergenceViz result={result} activeMask={activeMask} />);

      // Threads 16-31 should be inactive (not in activeMask)
      for (let i = 16; i < 32; i++) {
        expect(screen.getByTestId(`diverge-thread-${i}`)).toHaveAttribute(
          "data-path",
          "inactive"
        );
      }
    });

    it("alternating pattern assigns correct paths", () => {
      // Even threads taken, odd threads not-taken
      const takenMask = 0x55555555; // bits 0,2,4,...
      const notTakenMask = 0xaaaaaaaa; // bits 1,3,5,...
      const result = makeDivergedResult(takenMask, notTakenMask, 32, 3);
      render(<WarpDivergenceViz result={result} activeMask={0xffffffff} />);

      for (let i = 0; i < 32; i++) {
        const expectedPath = i % 2 === 0 ? "taken" : "not-taken";
        expect(screen.getByTestId(`diverge-thread-${i}`)).toHaveAttribute(
          "data-path",
          expectedPath
        );
      }
    });
  });

  describe("Wasted slots display", () => {
    it("shows wasted slots count", () => {
      const result = makeDivergedResult(0x0000ffff, 0xffff0000, 32, 10);
      render(<WarpDivergenceViz result={result} activeMask={0xffffffff} />);

      const wastedSlots = screen.getByTestId("wasted-slots");
      expect(wastedSlots).toBeInTheDocument();
      expect(wastedSlots.textContent).toBe("Wasted Slots: 32");
    });

    it("shows correct wasted slots for asymmetric divergence", () => {
      // Only 1 thread takes branch, 31 don't
      const result = makeDivergedResult(0x00000001, 0xfffffffe, 33, 5);
      render(<WarpDivergenceViz result={result} activeMask={0xffffffff} />);

      const wastedSlots = screen.getByTestId("wasted-slots");
      expect(wastedSlots.textContent).toBe("Wasted Slots: 33");
    });
  });

  describe("Reconvergence point display", () => {
    it("shows reconvergence point instruction index", () => {
      const result = makeDivergedResult(0x0000ffff, 0xffff0000, 32, 10);
      render(<WarpDivergenceViz result={result} activeMask={0xffffffff} />);

      const reconvergence = screen.getByTestId("reconvergence-point");
      expect(reconvergence).toBeInTheDocument();
      expect(reconvergence.textContent).toBe(
        "Reconvergence at instruction #10"
      );
    });

    it("shows reconvergence at instruction #0 when appropriate", () => {
      const result = makeDivergedResult(0x0000ffff, 0xffff0000, 32, 0);
      render(<WarpDivergenceViz result={result} activeMask={0xffffffff} />);

      const reconvergence = screen.getByTestId("reconvergence-point");
      expect(reconvergence.textContent).toBe(
        "Reconvergence at instruction #0"
      );
    });
  });

  describe("Path masks as hex values", () => {
    it("shows taken mask as hex value", () => {
      const result = makeDivergedResult(0x0000ffff, 0xffff0000, 32, 10);
      render(<WarpDivergenceViz result={result} activeMask={0xffffffff} />);

      const takenMask = screen.getByTestId("taken-mask");
      expect(takenMask).toBeInTheDocument();
      expect(takenMask.textContent).toBe("Taken: 0x0000FFFF");
    });

    it("shows not-taken mask as hex value", () => {
      const result = makeDivergedResult(0x0000ffff, 0xffff0000, 32, 10);
      render(<WarpDivergenceViz result={result} activeMask={0xffffffff} />);

      const notTakenMask = screen.getByTestId("not-taken-mask");
      expect(notTakenMask).toBeInTheDocument();
      expect(notTakenMask.textContent).toBe("Not-taken: 0xFFFF0000");
    });

    it("formats masks with leading zeros", () => {
      const result = makeDivergedResult(0x00000001, 0xfffffffe, 33, 5);
      render(<WarpDivergenceViz result={result} activeMask={0xffffffff} />);

      const takenMask = screen.getByTestId("taken-mask");
      expect(takenMask.textContent).toBe("Taken: 0x00000001");
    });
  });

  describe("Correct colors for taken vs not-taken paths", () => {
    it("taken threads have blue fill (#3b82f6)", () => {
      const result = makeDivergedResult(0x0000ffff, 0xffff0000, 32, 10);
      render(<WarpDivergenceViz result={result} activeMask={0xffffffff} />);

      const thread0 = screen.getByTestId("diverge-thread-0");
      expect(thread0).toHaveAttribute("fill", "#3b82f6");
    });

    it("not-taken threads have amber fill (#f59e0b)", () => {
      const result = makeDivergedResult(0x0000ffff, 0xffff0000, 32, 10);
      render(<WarpDivergenceViz result={result} activeMask={0xffffffff} />);

      const thread16 = screen.getByTestId("diverge-thread-16");
      expect(thread16).toHaveAttribute("fill", "#f59e0b");
    });

    it("inactive threads have gray fill (#d4d4d8)", () => {
      // Only lower 16 active
      const activeMask = 0x0000ffff;
      const result = makeDivergedResult(0x000000ff, 0x0000ff00, 16, 8);
      render(<WarpDivergenceViz result={result} activeMask={activeMask} />);

      const thread16 = screen.getByTestId("diverge-thread-16");
      expect(thread16).toHaveAttribute("fill", "#d4d4d8");
    });
  });
});
