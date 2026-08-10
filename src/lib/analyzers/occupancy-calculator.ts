// Occupancy Calculator for GPU Explorer
// Computes achieved occupancy based on resource usage (registers, shared memory,
// block size) against SM hardware limits from an ArchitectureProfile.

import type { ArchitectureProfile } from "@/lib/sim/types";

// --- Interfaces ---

export interface OccupancyParams {
  registersPerThread: number; // 1-255
  sharedMemoryPerBlock: number; // bytes
  blockSize: number; // 32-1024, multiple of 32
}

export interface OccupancyResult {
  achievedOccupancy: number; // ratio 0-1
  activeWarps: number;
  maxWarps: number;
  limitingFactor: "registers" | "shared_memory" | "block_size";
  warpLimitByRegisters: number;
  warpLimitBySharedMemory: number;
  warpLimitByBlockSize: number;
  error?: string; // set when zero occupancy
}

// --- Occupancy Calculator ---

/**
 * Computes GPU occupancy given resource usage parameters and an architecture profile.
 *
 * Occupancy is the ratio of active warps to maximum supported warps per SM.
 * The limiting factor is the resource that produces the smallest warp count.
 *
 * Formulas:
 * - maxWarps = maxThreadsPerBlock / warpSize
 * - warpsPerBlock = blockSize / warpSize
 * - warpLimitByBlockSize = floor(maxThreadsPerBlock / blockSize) * warpsPerBlock
 * - warpLimitByRegisters = floor(totalRegisters / (registersPerThread * warpSize))
 * - warpLimitBySharedMemory = floor(totalSharedMemory / sharedMemoryPerBlock) * warpsPerBlock
 *   (if sharedMemoryPerBlock === 0, no shared memory constraint applies)
 * - activeWarps = min(warpLimitByRegisters, warpLimitBySharedMemory, warpLimitByBlockSize, maxWarps)
 * - achievedOccupancy = activeWarps / maxWarps
 */
export function computeOccupancy(
  params: OccupancyParams,
  profile: ArchitectureProfile
): OccupancyResult {
  const { registersPerThread, sharedMemoryPerBlock, blockSize } = params;
  const { warpSize, maxThreadsPerBlock, registerFileSize, sharedMemorySize } =
    profile;

  // Maximum warps that can be resident on one SM
  const maxWarps = Math.floor(maxThreadsPerBlock / warpSize);

  // Warps per block
  const warpsPerBlock = Math.floor(blockSize / warpSize);

  // --- Warp limit by block size ---
  // How many blocks fit on an SM based on thread count alone
  const maxBlocksByThreads = Math.floor(maxThreadsPerBlock / blockSize);
  const warpLimitByBlockSize = maxBlocksByThreads * warpsPerBlock;

  // --- Warp limit by registers ---
  // Convert register file size from KB to number of 32-bit registers
  const totalRegisters = (registerFileSize * 1024) / 4;
  const registersPerWarp = registersPerThread * warpSize;
  const warpLimitByRegisters = Math.floor(totalRegisters / registersPerWarp);

  // --- Warp limit by shared memory ---
  // Convert shared memory size from KB to bytes
  const totalSharedMemoryBytes = sharedMemorySize * 1024;
  let warpLimitBySharedMemory: number;

  if (sharedMemoryPerBlock === 0) {
    // No shared memory constraint — set to maxWarps (not a limiting factor)
    warpLimitBySharedMemory = maxWarps;
  } else {
    const maxBlocksBySharedMem = Math.floor(
      totalSharedMemoryBytes / sharedMemoryPerBlock
    );
    warpLimitBySharedMemory = maxBlocksBySharedMem * warpsPerBlock;
  }

  // --- Active warps: minimum across all resource limits and hardware max ---
  const activeWarps = Math.min(
    warpLimitByRegisters,
    warpLimitBySharedMemory,
    warpLimitByBlockSize,
    maxWarps
  );

  // --- Determine limiting factor ---
  // The limiting factor is the resource that gives the smallest warp limit
  // (excluding maxWarps hardware cap from this comparison, since that's a property
  // of block_size as well)
  let limitingFactor: "registers" | "shared_memory" | "block_size" =
    "block_size";
  let minLimit = warpLimitByBlockSize;

  if (warpLimitByRegisters < minLimit) {
    minLimit = warpLimitByRegisters;
    limitingFactor = "registers";
  }
  if (warpLimitBySharedMemory < minLimit) {
    minLimit = warpLimitBySharedMemory;
    limitingFactor = "shared_memory";
  }

  // --- Compute occupancy ratio ---
  const achievedOccupancy = maxWarps > 0 ? activeWarps / maxWarps : 0;

  // --- Handle zero occupancy error ---
  const result: OccupancyResult = {
    achievedOccupancy,
    activeWarps,
    maxWarps,
    limitingFactor,
    warpLimitByRegisters,
    warpLimitBySharedMemory,
    warpLimitByBlockSize,
  };

  if (activeWarps === 0) {
    result.error = `Zero occupancy: ${limitingFactor} constraint allows 0 warps. ${getZeroOccupancyDetail(limitingFactor, params, profile)}`;
  }

  return result;
}

/**
 * Generate a human-readable explanation for why zero occupancy occurred.
 */
function getZeroOccupancyDetail(
  limitingFactor: "registers" | "shared_memory" | "block_size",
  params: OccupancyParams,
  profile: ArchitectureProfile
): string {
  switch (limitingFactor) {
    case "registers": {
      const totalRegisters = (profile.registerFileSize * 1024) / 4;
      const registersPerWarp = params.registersPerThread * profile.warpSize;
      return `Each warp requires ${registersPerWarp} registers but only ${totalRegisters} are available per SM.`;
    }
    case "shared_memory": {
      const totalSharedMemoryBytes = profile.sharedMemorySize * 1024;
      return `Each block requires ${params.sharedMemoryPerBlock} bytes of shared memory but only ${totalSharedMemoryBytes} bytes are available per SM.`;
    }
    case "block_size": {
      return `Block size ${params.blockSize} exceeds maxThreadsPerBlock (${profile.maxThreadsPerBlock}).`;
    }
  }
}
