/**
 * Unit tests for Divergence Detector.
 * Validates Requirements 9.1, 9.4.
 */

import { describe, it, expect } from "vitest";
import {
  DivergenceDetector,
  evaluateBranchCondition,
  popcount,
  type BranchInstruction,
} from "@/lib/analyzers/divergence-detector";
import type { WarpState } from "@/lib/sim/types";

// --- Helper Factories ---

function createBranchInstruction(
  index: number,
  condition: string
): BranchInstruction {
  return {
    index,
    opcode: "BRANCH",
    operands: [],
    isBranch: true,
    branchCondition: condition,
  };
}

function createWarpState(activeMask: number): WarpState {
  return {
    id: 0,
    blockId: 0,
    threads: Array.from({ length: 32 }, (_, i) => ({
      id: i,
      globalId: i,
      registers: new Float64Array(16),
      state: (activeMask & (1 << i)) !== 0 ? "active" : "inactive",
      lastInstruction: -1,
      recentAddresses: [],
    })),
    activeMask: activeMask >>> 0,
    pc: 0,
    status: "executing",
  } as WarpState;
}

// --- popcount tests ---

describe("popcount", () => {
  it("returns 0 for 0", () => {
    expect(popcount(0)).toBe(0);
  });

  it("returns 32 for all bits set", () => {
    expect(popcount(0xffffffff)).toBe(32);
  });

  it("returns 1 for a single bit", () => {
    expect(popcount(1)).toBe(1);
    expect(popcount(0x80000000)).toBe(1);
  });

  it("returns 16 for alternating bits", () => {
    expect(popcount(0x55555555)).toBe(16);
    expect(popcount(0xaaaaaaaa)).toBe(16);
  });
});

// --- evaluateBranchCondition tests ---

describe("evaluateBranchCondition", () => {
  it("'always' returns true for any thread", () => {
    expect(evaluateBranchCondition("always", 0)).toBe(true);
    expect(evaluateBranchCondition("always", 31)).toBe(true);
  });

  it("'never' returns false for any thread", () => {
    expect(evaluateBranchCondition("never", 0)).toBe(false);
    expect(evaluateBranchCondition("never", 31)).toBe(false);
  });

  it("evaluates 'threadId % 2 == 0' correctly", () => {
    expect(evaluateBranchCondition("threadId % 2 == 0", 0)).toBe(true);
    expect(evaluateBranchCondition("threadId % 2 == 0", 1)).toBe(false);
    expect(evaluateBranchCondition("threadId % 2 == 0", 2)).toBe(true);
    expect(evaluateBranchCondition("threadId % 2 == 0", 31)).toBe(false);
  });

  it("evaluates 'threadId < 16' correctly", () => {
    expect(evaluateBranchCondition("threadId < 16", 0)).toBe(true);
    expect(evaluateBranchCondition("threadId < 16", 15)).toBe(true);
    expect(evaluateBranchCondition("threadId < 16", 16)).toBe(false);
    expect(evaluateBranchCondition("threadId < 16", 31)).toBe(false);
  });

  it("evaluates 'threadId >= 16' correctly", () => {
    expect(evaluateBranchCondition("threadId >= 16", 15)).toBe(false);
    expect(evaluateBranchCondition("threadId >= 16", 16)).toBe(true);
    expect(evaluateBranchCondition("threadId >= 16", 31)).toBe(true);
  });

  it("evaluates 'threadId == 5' correctly", () => {
    expect(evaluateBranchCondition("threadId == 5", 5)).toBe(true);
    expect(evaluateBranchCondition("threadId == 5", 4)).toBe(false);
    expect(evaluateBranchCondition("threadId == 5", 6)).toBe(false);
  });

  it("evaluates 'threadId > 10' correctly", () => {
    expect(evaluateBranchCondition("threadId > 10", 10)).toBe(false);
    expect(evaluateBranchCondition("threadId > 10", 11)).toBe(true);
  });

  it("evaluates 'threadId <= 10' correctly", () => {
    expect(evaluateBranchCondition("threadId <= 10", 10)).toBe(true);
    expect(evaluateBranchCondition("threadId <= 10", 11)).toBe(false);
  });

  it("evaluates 'threadId != 0' correctly", () => {
    expect(evaluateBranchCondition("threadId != 0", 0)).toBe(false);
    expect(evaluateBranchCondition("threadId != 0", 1)).toBe(true);
  });

  it("defaults to true for unknown condition", () => {
    expect(evaluateBranchCondition("unknown_condition", 5)).toBe(true);
  });
});

// --- DivergenceDetector.detect tests ---

describe("DivergenceDetector.detect", () => {
  describe("no divergence cases", () => {
    it("returns no divergence when all active threads take the branch ('always')", () => {
      const warp = createWarpState(0xffffffff); // all 32 threads active
      const instruction = createBranchInstruction(5, "always");

      const result = DivergenceDetector.detect(warp, instruction);

      expect(result.isDiverged).toBe(false);
      expect(result.activeMasks).toHaveLength(1);
      expect(result.activeMasks[0][0]).toBe(0xffffffff >>> 0);
      expect(result.wastedSlots).toBe(0);
      expect(result.reconvergencePoint).toBe(6); // instruction.index + 1
    });

    it("returns no divergence when no active threads take the branch ('never')", () => {
      const warp = createWarpState(0xffffffff);
      const instruction = createBranchInstruction(3, "never");

      const result = DivergenceDetector.detect(warp, instruction);

      expect(result.isDiverged).toBe(false);
      expect(result.activeMasks).toHaveLength(1);
      expect(result.activeMasks[0][0]).toBe(0xffffffff >>> 0);
      expect(result.wastedSlots).toBe(0);
      expect(result.reconvergencePoint).toBe(4);
    });

    it("returns no divergence when only one thread is active", () => {
      const warp = createWarpState(0x00000001); // only thread 0 active
      const instruction = createBranchInstruction(2, "threadId % 2 == 0");

      const result = DivergenceDetector.detect(warp, instruction);

      expect(result.isDiverged).toBe(false);
      expect(result.activeMasks).toHaveLength(1);
      expect(result.activeMasks[0][0]).toBe(1);
      expect(result.wastedSlots).toBe(0);
    });
  });

  describe("divergence cases", () => {
    it("detects even/odd divergence with all threads active", () => {
      const warp = createWarpState(0xffffffff); // all 32 active
      const instruction = createBranchInstruction(10, "threadId % 2 == 0");

      const result = DivergenceDetector.detect(warp, instruction);

      expect(result.isDiverged).toBe(true);
      expect(result.activeMasks).toHaveLength(2);

      // Taken mask: even threads (0, 2, 4, ... 30)
      const takenMask = result.activeMasks[0][0];
      // Not-taken mask: odd threads (1, 3, 5, ... 31)
      const notTakenMask = result.activeMasks[1][0];

      // Verify masks are correct: even threads = 0x55555555, odd = 0xAAAAAAAA
      expect(takenMask).toBe(0x55555555);
      expect(notTakenMask).toBe(0xaaaaaaaa >>> 0);

      // Property: OR of masks equals original
      expect((takenMask | notTakenMask) >>> 0).toBe(0xffffffff >>> 0);

      // Wasted slots: each path has 16 active threads, so 16 wasted per path = 32 total
      expect(result.wastedSlots).toBe(32);
      expect(result.reconvergencePoint).toBe(11);
    });

    it("detects divergence with 'threadId < 16'", () => {
      const warp = createWarpState(0xffffffff);
      const instruction = createBranchInstruction(7, "threadId < 16");

      const result = DivergenceDetector.detect(warp, instruction);

      expect(result.isDiverged).toBe(true);
      expect(result.activeMasks).toHaveLength(2);

      const takenMask = result.activeMasks[0][0];
      const notTakenMask = result.activeMasks[1][0];

      // Taken: threads 0-15 (lower 16 bits set)
      expect(takenMask).toBe(0x0000ffff);
      // Not-taken: threads 16-31 (upper 16 bits set)
      expect(notTakenMask).toBe(0xffff0000 >>> 0);

      // Property: OR equals original
      expect((takenMask | notTakenMask) >>> 0).toBe(0xffffffff >>> 0);

      // Wasted slots: 16 inactive in each path = 32 total
      expect(result.wastedSlots).toBe(32);
    });

    it("computes correct wasted slots for asymmetric split", () => {
      const warp = createWarpState(0xffffffff);
      // Only thread 0 takes the branch, 31 threads don't
      const instruction = createBranchInstruction(0, "threadId == 0");

      const result = DivergenceDetector.detect(warp, instruction);

      expect(result.isDiverged).toBe(true);
      expect(result.activeMasks).toHaveLength(2);

      const takenMask = result.activeMasks[0][0];
      const notTakenMask = result.activeMasks[1][0];

      expect(popcount(takenMask)).toBe(1); // thread 0 only
      expect(popcount(notTakenMask)).toBe(31); // all others

      // Wasted: (32-1) + (32-31) = 31 + 1 = 32
      expect(result.wastedSlots).toBe(32);

      // Property: OR equals original
      expect((takenMask | notTakenMask) >>> 0).toBe(0xffffffff >>> 0);
    });

    it("handles partial active mask with divergence", () => {
      // Only threads 0-7 active (lower 8 bits)
      const warp = createWarpState(0x000000ff);
      const instruction = createBranchInstruction(4, "threadId % 2 == 0");

      const result = DivergenceDetector.detect(warp, instruction);

      expect(result.isDiverged).toBe(true);
      expect(result.activeMasks).toHaveLength(2);

      const takenMask = result.activeMasks[0][0];
      const notTakenMask = result.activeMasks[1][0];

      // Even threads in 0-7: 0, 2, 4, 6 → bits 0, 2, 4, 6 = 0x55
      expect(takenMask).toBe(0x55);
      // Odd threads in 0-7: 1, 3, 5, 7 → bits 1, 3, 5, 7 = 0xAA
      expect(notTakenMask).toBe(0xaa);

      // Property: OR equals original active mask
      expect((takenMask | notTakenMask) >>> 0).toBe(0x000000ff >>> 0);

      // Wasted slots: (32 - 4) + (32 - 4) = 28 + 28 = 56
      expect(result.wastedSlots).toBe(56);
    });
  });

  describe("invariant properties", () => {
    it("OR of all active masks always equals original active mask", () => {
      const testCases: Array<{ mask: number; condition: string }> = [
        { mask: 0xffffffff, condition: "threadId % 2 == 0" },
        { mask: 0x0000ffff, condition: "threadId < 8" },
        { mask: 0xffff0000, condition: "threadId >= 24" },
        { mask: 0x000000ff, condition: "threadId % 4 == 0" },
        { mask: 0xffffffff, condition: "always" },
        { mask: 0xffffffff, condition: "never" },
      ];

      for (const { mask, condition } of testCases) {
        const warp = createWarpState(mask);
        const instruction = createBranchInstruction(0, condition);
        const result = DivergenceDetector.detect(warp, instruction);

        let combinedMask = 0;
        for (const activeMask of result.activeMasks) {
          combinedMask |= activeMask[0];
        }
        expect((combinedMask >>> 0)).toBe(mask >>> 0);
      }
    });

    it("wasted slots formula is consistent with masks when diverged", () => {
      const warp = createWarpState(0xffffffff);
      const conditions = [
        "threadId % 2 == 0",
        "threadId < 16",
        "threadId < 8",
        "threadId == 0",
        "threadId >= 30",
      ];

      for (const condition of conditions) {
        const instruction = createBranchInstruction(0, condition);
        const result = DivergenceDetector.detect(warp, instruction);

        if (result.isDiverged) {
          // wastedSlots = sum of (32 - popcount(mask)) for each mask
          let expectedWasted = 0;
          for (const mask of result.activeMasks) {
            expectedWasted += 32 - popcount(mask[0]);
          }
          expect(result.wastedSlots).toBe(expectedWasted);
        } else {
          expect(result.wastedSlots).toBe(0);
        }
      }
    });

    it("reconvergence point is always instruction.index + 1", () => {
      const warp = createWarpState(0xffffffff);
      const indices = [0, 5, 10, 99];

      for (const index of indices) {
        const instruction = createBranchInstruction(index, "threadId < 16");
        const result = DivergenceDetector.detect(warp, instruction);
        expect(result.reconvergencePoint).toBe(index + 1);
      }
    });
  });
});
