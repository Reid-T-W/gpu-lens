/**
 * Occupancy experiment scenario helpers.
 * Maps experiment parameters to OccupancyParams and calls the occupancy calculator.
 *
 * Requirements: 12.5, 14.5
 */

import type { ArchitectureProfile } from "@/lib/sim/types";
import type { ExperimentParams } from "./framework";
import {
  computeOccupancy,
  type OccupancyParams,
  type OccupancyResult,
} from "@/lib/analyzers/occupancy-calculator";

/**
 * Computes occupancy from guided experiment parameters and an architecture profile.
 *
 * Maps the experiment params (registersPerThread, sharedMemoryPerBlock, blockSize)
 * to OccupancyParams and calls computeOccupancy. Validates that params are within
 * the profile's hardware limits before computing.
 *
 * @param params - Experiment parameters containing registersPerThread, sharedMemoryPerBlock, blockSize
 * @param profile - The architecture profile defining hardware limits
 * @returns OccupancyResult with achieved occupancy, warp limits, and limiting factor
 */
export function computeOccupancyFromExperimentParams(
  params: ExperimentParams,
  profile: ArchitectureProfile
): OccupancyResult {
  const registersPerThread = params.registersPerThread ?? 16;
  const sharedMemoryPerBlock = params.sharedMemoryPerBlock ?? 0;
  const blockSize = params.blockSize ?? 128;

  // Validate params within profile limits
  const maxSharedMemoryBytes = profile.sharedMemorySize * 1024;
  const clampedSharedMemory = Math.min(sharedMemoryPerBlock, maxSharedMemoryBytes);
  const clampedBlockSize = Math.min(blockSize, profile.maxThreadsPerBlock);
  const clampedRegisters = Math.min(Math.max(registersPerThread, 1), 255);

  const occupancyParams: OccupancyParams = {
    registersPerThread: clampedRegisters,
    sharedMemoryPerBlock: clampedSharedMemory,
    blockSize: clampedBlockSize,
  };

  return computeOccupancy(occupancyParams, profile);
}
