/**
 * Divergence Detector for GPU Explorer.
 *
 * Identifies branch divergence within warps and computes active masks
 * for each execution path. Calculates wasted instruction slots resulting
 * from divergent control flow.
 *
 * Validates: Requirements 9.1, 9.4
 */

import type { Instruction, WarpState } from "../sim/types";

// --- BranchInstruction Type ---

/**
 * A BranchInstruction is an Instruction where isBranch is true.
 * The branchCondition string encodes a per-thread predicate that
 * determines which threads take the branch.
 *
 * Supported condition formats (evaluated per thread using threadId):
 * - "threadId % N == M" — thread ID modulo N equals M
 * - "threadId < N"      — thread ID less than N
 * - "threadId >= N"     — thread ID greater than or equal to N
 * - "threadId == N"     — thread ID equals N
 * - "always"            — all threads take the branch (no divergence)
 * - "never"             — no threads take the branch (no divergence)
 */
export interface BranchInstruction extends Instruction {
  isBranch: true;
  branchCondition: string;
}

// --- DivergenceResult ---

export interface DivergenceResult {
  isDiverged: boolean;
  activeMasks: Uint32Array[]; // one per execution path
  wastedSlots: number;
  reconvergencePoint: number; // instruction index
}

// --- Branch Condition Evaluation ---

/**
 * Evaluates a branch condition for a specific thread.
 * Returns true if the thread takes the branch (taken path).
 */
export function evaluateBranchCondition(
  condition: string,
  threadId: number
): boolean {
  const trimmed = condition.trim();

  if (trimmed === "always") return true;
  if (trimmed === "never") return false;

  // Pattern: "threadId % N == M"
  const modMatch = trimmed.match(
    /^threadId\s*%\s*(\d+)\s*==\s*(\d+)$/
  );
  if (modMatch) {
    const divisor = parseInt(modMatch[1], 10);
    const remainder = parseInt(modMatch[2], 10);
    return threadId % divisor === remainder;
  }

  // Pattern: "threadId < N"
  const ltMatch = trimmed.match(/^threadId\s*<\s*(\d+)$/);
  if (ltMatch) {
    const threshold = parseInt(ltMatch[1], 10);
    return threadId < threshold;
  }

  // Pattern: "threadId >= N"
  const geMatch = trimmed.match(/^threadId\s*>=\s*(\d+)$/);
  if (geMatch) {
    const threshold = parseInt(geMatch[1], 10);
    return threadId >= threshold;
  }

  // Pattern: "threadId > N"
  const gtMatch = trimmed.match(/^threadId\s*>\s*(\d+)$/);
  if (gtMatch) {
    const threshold = parseInt(gtMatch[1], 10);
    return threadId > threshold;
  }

  // Pattern: "threadId <= N"
  const leMatch = trimmed.match(/^threadId\s*<=\s*(\d+)$/);
  if (leMatch) {
    const threshold = parseInt(leMatch[1], 10);
    return threadId <= threshold;
  }

  // Pattern: "threadId == N"
  const eqMatch = trimmed.match(/^threadId\s*==\s*(\d+)$/);
  if (eqMatch) {
    const value = parseInt(eqMatch[1], 10);
    return threadId === value;
  }

  // Pattern: "threadId != N"
  const neqMatch = trimmed.match(/^threadId\s*!=\s*(\d+)$/);
  if (neqMatch) {
    const value = parseInt(neqMatch[1], 10);
    return threadId !== value;
  }

  // Unknown condition — default to no divergence (all take branch)
  return true;
}

// --- Popcount Utility ---

/**
 * Counts the number of set bits in a 32-bit integer.
 */
export function popcount(n: number): number {
  let count = 0;
  let value = n >>> 0; // treat as unsigned 32-bit
  while (value !== 0) {
    value &= value - 1;
    count++;
  }
  return count;
}

// --- Divergence Detector ---

export const DivergenceDetector = {
  /**
   * Detect warp divergence for a branch instruction.
   *
   * Given the warp's active mask and a branch condition, splits active
   * threads into taken/not-taken paths. Returns divergence result with
   * active masks per path and wasted slot count.
   *
   * Invariants:
   * - Bitwise OR of all activeMasks equals the original warpState.activeMask
   * - wastedSlots = sum of (32 - popcount(mask)) for each diverged path mask
   * - When no divergence: single mask = activeMask, wastedSlots = 0
   */
  detect(warpState: WarpState, instruction: BranchInstruction): DivergenceResult {
    const originalMask = warpState.activeMask >>> 0; // ensure unsigned 32-bit
    const condition = instruction.branchCondition;

    // Compute taken and not-taken masks
    let takenMask = 0;
    let notTakenMask = 0;

    for (let threadId = 0; threadId < 32; threadId++) {
      // Only consider active threads
      if ((originalMask & (1 << threadId)) !== 0) {
        if (evaluateBranchCondition(condition, threadId)) {
          takenMask |= 1 << threadId;
        } else {
          notTakenMask |= 1 << threadId;
        }
      }
    }

    // Ensure unsigned 32-bit
    takenMask = takenMask >>> 0;
    notTakenMask = notTakenMask >>> 0;

    // Determine if divergence occurs
    const isDiverged = takenMask !== 0 && notTakenMask !== 0;

    if (!isDiverged) {
      // No divergence: all active threads take the same path
      // Return the single active mask (whichever is non-zero, or original if both zero)
      const singleMask = takenMask !== 0 ? takenMask : notTakenMask !== 0 ? notTakenMask : originalMask;
      return {
        isDiverged: false,
        activeMasks: [new Uint32Array([singleMask])],
        wastedSlots: 0,
        reconvergencePoint: instruction.index + 1,
      };
    }

    // Divergence: split into two execution paths
    // Wasted slots = inactive lanes in each path execution
    const wastedSlots =
      (32 - popcount(takenMask)) + (32 - popcount(notTakenMask));

    return {
      isDiverged: true,
      activeMasks: [
        new Uint32Array([takenMask]),
        new Uint32Array([notTakenMask]),
      ],
      wastedSlots,
      reconvergencePoint: instruction.index + 1,
    };
  },
};
