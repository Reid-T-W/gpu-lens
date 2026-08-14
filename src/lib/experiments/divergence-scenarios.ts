/**
 * Divergence Scenario Helpers for the Warp Divergence Guided Experiment.
 *
 * Provides utilities to create warp states and branch instructions
 * for specific divergence scenarios, enabling the experiment UI to
 * compute and display divergence metrics.
 *
 * Requirements: 9.5, 14.5
 */

import type { WarpState, ThreadState } from "@/lib/sim/types";
import {
  DivergenceDetector,
  type BranchInstruction,
  type DivergenceResult,
} from "@/lib/analyzers/divergence-detector";

// --- Scenario Creation ---

/**
 * Creates a divergence scenario for a given branch threshold.
 *
 * The scenario consists of:
 * - A fully-active warp (activeMask = 0xFFFFFFFF, all 32 threads active)
 * - A branch instruction with condition "threadId < threshold"
 *
 * Special cases:
 * - threshold = 0: condition is "never" (no threads take the branch, no divergence)
 * - threshold = 32: condition is "always" (all threads take the branch, no divergence)
 * - threshold 1-31: creates actual divergence
 *
 * @param threshold - Number of threads that take the branch (0-32)
 * @returns Object with warpState and branchInstruction suitable for DivergenceDetector
 */
export function createDivergenceScenario(threshold: number): {
  warpState: WarpState;
  branchInstruction: BranchInstruction;
} {
  // Build fully-active warp with 32 threads
  const threads: ThreadState[] = Array.from({ length: 32 }, (_, i) => ({
    id: i,
    globalId: i,
    registers: new Float64Array(16),
    state: "active" as const,
    lastInstruction: 0,
    recentAddresses: [],
  }));

  const warpState: WarpState = {
    id: 0,
    blockId: 0,
    threads,
    activeMask: 0xffffffff, // all 32 threads active
    pc: 0,
    status: "executing",
  };

  // Build branch condition based on threshold
  let branchCondition: string;
  if (threshold <= 0) {
    branchCondition = "never";
  } else if (threshold >= 32) {
    branchCondition = "always";
  } else {
    branchCondition = `threadId < ${threshold}`;
  }

  const branchInstruction: BranchInstruction = {
    index: 0,
    opcode: "BRANCH",
    operands: [],
    isBranch: true,
    branchCondition,
  };

  return { warpState, branchInstruction };
}

// --- Divergence Analysis ---

/**
 * Analyzes divergence for a given threshold using the DivergenceDetector.
 *
 * @param threshold - Number of threads that take the branch (0-32)
 * @returns DivergenceResult from the DivergenceDetector
 */
export function analyzeDivergence(threshold: number): DivergenceResult {
  const { warpState, branchInstruction } = createDivergenceScenario(threshold);
  return DivergenceDetector.detect(warpState, branchInstruction);
}

// --- Grid Divergence Split Count ---

/**
 * Computes the total divergence split count for a grid of warps.
 *
 * Given a grid with multiple blocks and warps, applies the same branch
 * threshold to each warp and counts how many warps experience divergence.
 *
 * @param gridSize - Number of blocks in the grid
 * @param blockSize - Number of threads per block (must be multiple of 32)
 * @param threshold - Branch threshold for the divergence condition
 * @returns Object with total split count and per-warp results
 */
export function computeGridDivergenceSplitCount(
  gridSize: number,
  blockSize: number,
  threshold: number
): {
  splitCount: number;
  totalWarps: number;
  results: DivergenceResult[];
} {
  const warpsPerBlock = Math.floor(blockSize / 32);
  const totalWarps = gridSize * warpsPerBlock;

  const results: DivergenceResult[] = [];
  let splitCount = 0;

  for (let i = 0; i < totalWarps; i++) {
    const result = analyzeDivergence(threshold);
    results.push(result);
    if (result.isDiverged) {
      splitCount++;
    }
  }

  return { splitCount, totalWarps, results };
}
