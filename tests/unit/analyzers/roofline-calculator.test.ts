import { describe, it, expect } from "vitest";
import {
  computeRooflinePoint,
  computeRidgePoint,
} from "@/lib/analyzers/roofline-calculator";
import type { ArchitectureProfile } from "@/lib/sim/types";

// --- Test Fixtures ---

const educationalProfile: ArchitectureProfile = {
  id: "edu-gpu-1",
  name: "EduCore 101",
  smCount: 4,
  warpSize: 32,
  maxThreadsPerBlock: 512,
  registerFileSize: 32,
  sharedMemorySize: 16,
  l1CacheSize: 16,
  l2CacheSize: 256,
  memoryBandwidth: 64, // GB/s
  computeCapability: "5.0",
  peakFlops: 1.5, // TFLOPS
  tags: { warpScheduling: "universal" },
};

const highEndProfile: ArchitectureProfile = {
  id: "high-end-4090",
  name: "Titan 4090",
  smCount: 128,
  warpSize: 32,
  maxThreadsPerBlock: 1024,
  registerFileSize: 256,
  sharedMemorySize: 100,
  l1CacheSize: 128,
  l2CacheSize: 73728,
  memoryBandwidth: 1008, // GB/s
  computeCapability: "8.9",
  peakFlops: 82.6, // TFLOPS
  tags: { warpScheduling: "universal" },
};

const midRangeProfile: ArchitectureProfile = {
  id: "mid-range-3060",
  name: "Nova 3060",
  smCount: 28,
  warpSize: 32,
  maxThreadsPerBlock: 1024,
  registerFileSize: 256,
  sharedMemorySize: 48,
  l1CacheSize: 128,
  l2CacheSize: 3072,
  memoryBandwidth: 360, // GB/s
  computeCapability: "8.6",
  peakFlops: 12.7, // TFLOPS
  tags: { warpScheduling: "universal" },
};

describe("Roofline Calculator", () => {
  describe("computeRidgePoint", () => {
    it("computes ridge point as peakCompute / peakBandwidth", () => {
      // educationalProfile: 1.5 TFLOPS = 1500 GFLOPS, 64 GB/s
      // ridgePoint = 1500 / 64 = 23.4375 FLOPS/byte
      const ridge = computeRidgePoint(educationalProfile);
      expect(ridge).toBeCloseTo(23.4375, 4);
    });

    it("computes ridge point for high-end profile", () => {
      // highEndProfile: 82.6 TFLOPS = 82600 GFLOPS, 1008 GB/s
      // ridgePoint = 82600 / 1008 ≈ 81.944
      const ridge = computeRidgePoint(highEndProfile);
      expect(ridge).toBeCloseTo(82600 / 1008, 4);
    });

    it("computes ridge point for mid-range profile", () => {
      // midRangeProfile: 12.7 TFLOPS = 12700 GFLOPS, 360 GB/s
      // ridgePoint = 12700 / 360 ≈ 35.278
      const ridge = computeRidgePoint(midRangeProfile);
      expect(ridge).toBeCloseTo(12700 / 360, 4);
    });
  });

  describe("computeRooflinePoint - classification", () => {
    it("classifies as memory-bound when intensity < ridge point", () => {
      // Ridge = 1500 / 64 = 23.4375
      // Use intensity = 5 (well below ridge)
      const result = computeRooflinePoint(educationalProfile, 5);
      expect(result.classification).toBe("memory-bound");
    });

    it("classifies as compute-bound when intensity > ridge point", () => {
      // Ridge = 1500 / 64 = 23.4375
      // Use intensity = 50 (above ridge)
      const result = computeRooflinePoint(educationalProfile, 50);
      expect(result.classification).toBe("compute-bound");
    });

    it("classifies as compute-bound at exactly the ridge point", () => {
      // At exactly the ridge point, intensity >= ridgePoint, so compute-bound
      const ridge = computeRidgePoint(educationalProfile);
      const result = computeRooflinePoint(educationalProfile, ridge);
      expect(result.classification).toBe("compute-bound");
    });

    it("classifies very low intensity as memory-bound", () => {
      const result = computeRooflinePoint(highEndProfile, 0.1);
      expect(result.classification).toBe("memory-bound");
    });

    it("classifies very high intensity as compute-bound", () => {
      const result = computeRooflinePoint(highEndProfile, 1000);
      expect(result.classification).toBe("compute-bound");
    });
  });

  describe("computeRooflinePoint - achievedPerformance", () => {
    it("achieved performance equals intensity * bandwidth in memory-bound region", () => {
      // In memory-bound region: achievedPerformance = intensity * bandwidth
      const intensity = 5;
      const result = computeRooflinePoint(educationalProfile, intensity);
      expect(result.achievedPerformance).toBeCloseTo(
        intensity * educationalProfile.memoryBandwidth,
        10
      );
    });

    it("achieved performance equals peak compute in compute-bound region", () => {
      // In compute-bound region: achievedPerformance = peakCompute
      const intensity = 100;
      const result = computeRooflinePoint(educationalProfile, intensity);
      expect(result.achievedPerformance).toBeCloseTo(
        educationalProfile.peakFlops * 1000,
        10
      );
    });

    it("achieved performance equals peak compute at ridge point", () => {
      const ridge = computeRidgePoint(educationalProfile);
      const result = computeRooflinePoint(educationalProfile, ridge);
      // At ridge: intensity * bandwidth = peakCompute, so min = peakCompute
      expect(result.achievedPerformance).toBeCloseTo(
        educationalProfile.peakFlops * 1000,
        6
      );
    });

    it("achieved performance is always <= peak compute", () => {
      const intensities = [0.1, 1, 5, 10, 50, 100, 500, 1000];
      for (const intensity of intensities) {
        const result = computeRooflinePoint(midRangeProfile, intensity);
        expect(result.achievedPerformance).toBeLessThanOrEqual(
          result.peakCompute
        );
      }
    });
  });

  describe("computeRooflinePoint - output fields", () => {
    it("returns correct peakCompute in GFLOPS", () => {
      const result = computeRooflinePoint(educationalProfile, 10);
      expect(result.peakCompute).toBe(1500); // 1.5 TFLOPS = 1500 GFLOPS
    });

    it("returns correct peakBandwidth in GB/s", () => {
      const result = computeRooflinePoint(educationalProfile, 10);
      expect(result.peakBandwidth).toBe(64);
    });

    it("returns correct ridgePoint", () => {
      const result = computeRooflinePoint(educationalProfile, 10);
      expect(result.ridgePoint).toBeCloseTo(23.4375, 4);
    });

    it("returns the input arithmetic intensity unchanged", () => {
      const result = computeRooflinePoint(educationalProfile, 42.5);
      expect(result.arithmeticIntensity).toBe(42.5);
    });
  });

  describe("computeRooflinePoint - various profiles", () => {
    it("works with high-end profile in memory-bound region", () => {
      const result = computeRooflinePoint(highEndProfile, 10);
      expect(result.classification).toBe("memory-bound");
      expect(result.achievedPerformance).toBeCloseTo(10 * 1008, 10);
      expect(result.peakCompute).toBe(82600);
      expect(result.peakBandwidth).toBe(1008);
    });

    it("works with high-end profile in compute-bound region", () => {
      const result = computeRooflinePoint(highEndProfile, 200);
      expect(result.classification).toBe("compute-bound");
      expect(result.achievedPerformance).toBeCloseTo(82600, 10);
    });
  });

  describe("error handling", () => {
    it("throws when peakFlops is zero", () => {
      const badProfile = { ...educationalProfile, peakFlops: 0 };
      expect(() => computeRooflinePoint(badProfile, 10)).toThrow(
        "Architecture profile missing valid peakFlops"
      );
    });

    it("throws when peakFlops is negative", () => {
      const badProfile = { ...educationalProfile, peakFlops: -5 };
      expect(() => computeRooflinePoint(badProfile, 10)).toThrow(
        "Architecture profile missing valid peakFlops"
      );
    });

    it("throws when memoryBandwidth is zero", () => {
      const badProfile = { ...educationalProfile, memoryBandwidth: 0 };
      expect(() => computeRooflinePoint(badProfile, 10)).toThrow(
        "Architecture profile missing valid memoryBandwidth"
      );
    });

    it("throws when memoryBandwidth is negative", () => {
      const badProfile = { ...educationalProfile, memoryBandwidth: -100 };
      expect(() => computeRooflinePoint(badProfile, 10)).toThrow(
        "Architecture profile missing valid memoryBandwidth"
      );
    });

    it("throws when peakFlops is NaN", () => {
      const badProfile = { ...educationalProfile, peakFlops: NaN };
      expect(() => computeRooflinePoint(badProfile, 10)).toThrow(
        "Architecture profile missing valid peakFlops"
      );
    });

    it("throws when memoryBandwidth is Infinity", () => {
      const badProfile = { ...educationalProfile, memoryBandwidth: Infinity };
      expect(() => computeRooflinePoint(badProfile, 10)).toThrow(
        "Architecture profile missing valid memoryBandwidth"
      );
    });

    it("computeRidgePoint throws for invalid profile", () => {
      const badProfile = { ...educationalProfile, peakFlops: 0 };
      expect(() => computeRidgePoint(badProfile)).toThrow(
        "Architecture profile missing valid peakFlops"
      );
    });
  });
});
