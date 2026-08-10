// Roofline Calculator
// Computes roofline model points and classifies workloads as
// compute-bound or memory-bound based on arithmetic intensity.

import type { ArchitectureProfile } from "@/lib/sim/types";

// --- Result Types ---

export interface RooflinePoint {
  arithmeticIntensity: number; // FLOPS/byte
  achievedPerformance: number; // GFLOPS
  classification: "compute-bound" | "memory-bound";
  peakCompute: number; // GFLOPS
  peakBandwidth: number; // GB/s
  ridgePoint: number; // FLOPS/byte where roof meets bandwidth slope
}

// --- Validation ---

function validateProfile(profile: ArchitectureProfile): void {
  if (
    profile.peakFlops == null ||
    typeof profile.peakFlops !== "number" ||
    profile.peakFlops <= 0 ||
    !isFinite(profile.peakFlops)
  ) {
    throw new Error("Architecture profile missing valid peakFlops");
  }

  if (
    profile.memoryBandwidth == null ||
    typeof profile.memoryBandwidth !== "number" ||
    profile.memoryBandwidth <= 0 ||
    !isFinite(profile.memoryBandwidth)
  ) {
    throw new Error("Architecture profile missing valid memoryBandwidth");
  }
}

// --- Public API ---

/**
 * Compute the ridge point for a given architecture profile.
 * Ridge point is where compute roof meets memory bandwidth slope.
 * Units: FLOPS/byte = GFLOPS / (GB/s)
 */
export function computeRidgePoint(profile: ArchitectureProfile): number {
  validateProfile(profile);

  const peakComputeGflops = profile.peakFlops * 1000; // TFLOPS -> GFLOPS
  const peakBandwidthGBs = profile.memoryBandwidth; // already GB/s

  return peakComputeGflops / peakBandwidthGBs;
}

/**
 * Compute a roofline point for a given arithmetic intensity and architecture.
 *
 * - peakCompute (GFLOPS) = peakFlops * 1000 (TFLOPS to GFLOPS)
 * - peakBandwidth (GB/s) = memoryBandwidth
 * - ridgePoint = peakCompute / peakBandwidth (FLOPS/byte)
 * - achievedPerformance = min(peakCompute, intensity * peakBandwidth)
 * - classification: "compute-bound" if intensity >= ridgePoint, else "memory-bound"
 */
export function computeRooflinePoint(
  profile: ArchitectureProfile,
  arithmeticIntensity: number
): RooflinePoint {
  validateProfile(profile);

  const peakCompute = profile.peakFlops * 1000; // TFLOPS -> GFLOPS
  const peakBandwidth = profile.memoryBandwidth; // GB/s
  const ridgePoint = peakCompute / peakBandwidth;

  const achievedPerformance = Math.min(
    peakCompute,
    arithmeticIntensity * peakBandwidth
  );

  const classification: "compute-bound" | "memory-bound" =
    arithmeticIntensity >= ridgePoint ? "compute-bound" : "memory-bound";

  return {
    arithmeticIntensity,
    achievedPerformance,
    classification,
    peakCompute,
    peakBandwidth,
    ridgePoint,
  };
}
