// Pre-loaded GPU architecture profiles for comparison feature.
// Provides educational, mid-range, and high-end GPU configurations.

import type { ArchitectureProfile } from "./types";

/**
 * A simplified educational GPU profile.
 * Small SM count and moderate specs, designed for easy visualization
 * and understanding of GPU architecture fundamentals.
 */
const educationalGPU: ArchitectureProfile = {
  id: "edu-gpu-1",
  name: "EduCore 101",
  smCount: 4,
  warpSize: 32,
  maxThreadsPerBlock: 512,
  registerFileSize: 32, // KB per SM
  sharedMemorySize: 16, // KB per SM
  l1CacheSize: 16, // KB per SM
  l2CacheSize: 256, // KB total
  memoryBandwidth: 64, // GB/s
  computeCapability: "5.0",
  peakFlops: 1.5, // TFLOPS
  tags: {
    warpScheduling: "universal",
    memoryCoalescing: "universal",
    sharedMemory: "universal",
    l1Cache: "universal",
    l2Cache: "universal",
    registerFile: "universal",
  },
};

/**
 * A mid-range GPU profile.
 * Specs similar to an RTX 3060-era card with moderate SM count
 * and balanced memory/compute capabilities.
 */
const midRangeGPU: ArchitectureProfile = {
  id: "mid-range-3060",
  name: "Nova 3060",
  smCount: 28,
  warpSize: 32,
  maxThreadsPerBlock: 1024,
  registerFileSize: 256, // KB per SM
  sharedMemorySize: 48, // KB per SM (configurable L1/shared split)
  l1CacheSize: 128, // KB per SM
  l2CacheSize: 3072, // KB total (3 MB)
  memoryBandwidth: 360, // GB/s
  computeCapability: "8.6",
  peakFlops: 12.7, // TFLOPS FP32
  tags: {
    warpScheduling: "universal",
    memoryCoalescing: "universal",
    sharedMemory: "universal",
    l1Cache: "universal",
    l2Cache: "universal",
    registerFile: "universal",
    asyncCopy: "vendor-specific",
    tensorCores: "vendor-specific",
  },
};

/**
 * A high-end GPU profile.
 * Specs similar to an RTX 4090-era card with high SM count,
 * large caches, and high memory bandwidth.
 */
const highEndGPU: ArchitectureProfile = {
  id: "high-end-4090",
  name: "Titan 4090",
  smCount: 128,
  warpSize: 32,
  maxThreadsPerBlock: 1024,
  registerFileSize: 256, // KB per SM
  sharedMemorySize: 100, // KB per SM (configurable)
  l1CacheSize: 128, // KB per SM
  l2CacheSize: 73728, // KB total (72 MB)
  memoryBandwidth: 1008, // GB/s
  computeCapability: "8.9",
  peakFlops: 82.6, // TFLOPS FP32
  tags: {
    warpScheduling: "universal",
    memoryCoalescing: "universal",
    sharedMemory: "universal",
    l1Cache: "universal",
    l2Cache: "universal",
    registerFile: "universal",
    asyncCopy: "vendor-specific",
    tensorCores: "vendor-specific",
    threadBlockClusters: "vendor-specific",
  },
};

/** All available architecture profiles. */
export const ARCHITECTURE_PROFILES: ArchitectureProfile[] = [
  educationalGPU,
  midRangeGPU,
  highEndGPU,
];

/** Look up an architecture profile by its unique ID. */
export function getProfileById(id: string): ArchitectureProfile | undefined {
  return ARCHITECTURE_PROFILES.find((profile) => profile.id === id);
}
