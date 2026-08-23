/**
 * GPU Lens data model types.
 * Defines the configuration and derived state for the
 * structural GPU visualization (SM → warps → threads).
 */

/** Valid block sizes (threads per block) — multiples of 32 up to 128 */
export type BlockSize = 32 | 64 | 96 | 128;

/** Valid number of blocks (1 block per SM, max 4 SMs) */
export type NumBlocks = 1 | 2 | 3 | 4;

/** User-configurable parameters for the GPU Lens panel */
export interface GPULensConfig {
  blockSize: BlockSize;
  numBlocks: NumBlocks;
}

/** Assignment of a block to a specific SM */
export interface SMAssignment {
  smId: number; // 0-3
  blockId: number | null; // null if SM is idle
  warps: WarpInfo[];
}

/** Info about a single warp within a block */
export interface WarpInfo {
  warpId: number; // local warp ID within the block (0-based)
  globalWarpId: number; // global warp ID across all blocks
  threadIds: number[]; // global thread IDs (array of 32)
}

/** Derived state computed from GPULensConfig */
export interface GPULensDerivedState {
  warpsPerBlock: number;
  totalWarps: number;
  totalThreads: number;
  smAssignments: SMAssignment[];
}

/** Number of SMs in the GPU Lens model (fixed) */
export const GPU_LENS_SM_COUNT = 4;

/** Warp size (threads per warp, fixed) */
export const WARP_SIZE = 32;

/** Valid block size options */
export const BLOCK_SIZE_OPTIONS: BlockSize[] = [32, 64, 96, 128];

/** Valid number of blocks options */
export const NUM_BLOCKS_OPTIONS: NumBlocks[] = [1, 2, 3, 4];
