/**
 * Pure computation for GPU Lens derived state.
 * Takes a GPULensConfig and returns the full structural mapping
 * of how threads are organized into warps, blocks, and SMs.
 */

import type { GPULensConfig, GPULensDerivedState, SMAssignment, WarpInfo } from "./types";
import { GPU_LENS_SM_COUNT, WARP_SIZE } from "./types";

/**
 * Compute the full GPU Lens derived state from a configuration.
 *
 * Rules:
 * - Each block is assigned to one SM (round-robin: block 0 → SM0, block 1 → SM1, etc.)
 * - Each block contains blockSize / 32 warps
 * - Each warp contains exactly 32 threads
 * - SMs without a block assigned are marked as idle
 */
export function computeGPULensState(config: GPULensConfig): GPULensDerivedState {
  const { blockSize, numBlocks } = config;

  const warpsPerBlock = blockSize / WARP_SIZE;
  const totalWarps = warpsPerBlock * numBlocks;
  const totalThreads = blockSize * numBlocks;

  // Build SM assignments
  const smAssignments: SMAssignment[] = [];
  let globalWarpCounter = 0;
  let globalThreadCounter = 0;

  for (let smId = 0; smId < GPU_LENS_SM_COUNT; smId++) {
    if (smId < numBlocks) {
      // This SM has a block assigned
      const blockId = smId;
      const warps: WarpInfo[] = [];

      for (let w = 0; w < warpsPerBlock; w++) {
        const threadIds: number[] = [];
        for (let t = 0; t < WARP_SIZE; t++) {
          threadIds.push(globalThreadCounter + t);
        }

        warps.push({
          warpId: w,
          globalWarpId: globalWarpCounter,
          threadIds,
        });

        globalWarpCounter++;
        globalThreadCounter += WARP_SIZE;
      }

      smAssignments.push({ smId, blockId, warps });
    } else {
      // SM is idle — no block assigned
      smAssignments.push({ smId, blockId: null, warps: [] });
    }
  }

  return {
    warpsPerBlock,
    totalWarps,
    totalThreads,
    smAssignments,
  };
}
