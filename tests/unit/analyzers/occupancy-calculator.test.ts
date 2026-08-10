import { describe, it, expect } from "vitest";
import {
  computeOccupancy,
  type OccupancyParams,
  type OccupancyResult,
} from "@/lib/analyzers/occupancy-calculator";
import type { ArchitectureProfile } from "@/lib/sim/types";

// --- Test Architecture Profiles ---

const educationalGPU: ArchitectureProfile = {
  id: "edu-gpu-1",
  name: "EduCore 101",
  smCount: 4,
  warpSize: 32,
  maxThreadsPerBlock: 512,
  registerFileSize: 32, // KB → 32*1024/4 = 8192 registers
  sharedMemorySize: 16, // KB → 16384 bytes
  l1CacheSize: 16,
  l2CacheSize: 256,
  memoryBandwidth: 64,
  computeCapability: "5.0",
  peakFlops: 1.5,
  tags: { warpScheduling: "universal" },
};

const midRangeGPU: ArchitectureProfile = {
  id: "mid-range-3060",
  name: "Nova 3060",
  smCount: 28,
  warpSize: 32,
  maxThreadsPerBlock: 1024,
  registerFileSize: 256, // KB → 256*1024/4 = 65536 registers
  sharedMemorySize: 48, // KB → 49152 bytes
  l1CacheSize: 128,
  l2CacheSize: 3072,
  memoryBandwidth: 360,
  computeCapability: "8.6",
  peakFlops: 12.7,
  tags: { warpScheduling: "universal" },
};

describe("OccupancyCalculator", () => {
  describe("basic occupancy computation", () => {
    it("computes full occupancy with minimal resource usage", () => {
      // Educational GPU: maxWarps = 512/32 = 16
      // 1 register per thread → registersPerWarp = 32
      // totalRegisters = 8192 → warpLimitByRegisters = 8192/32 = 256
      // sharedMemory = 0 → no limit (set to maxWarps = 16)
      // blockSize = 32 → warpsPerBlock = 1, maxBlocks = 512/32 = 16
      //   warpLimitByBlockSize = 16 * 1 = 16
      // activeWarps = min(256, 16, 16, 16) = 16
      // occupancy = 16/16 = 1.0
      const params: OccupancyParams = {
        registersPerThread: 1,
        sharedMemoryPerBlock: 0,
        blockSize: 32,
      };

      const result = computeOccupancy(params, educationalGPU);

      expect(result.achievedOccupancy).toBe(1.0);
      expect(result.activeWarps).toBe(16);
      expect(result.maxWarps).toBe(16);
      expect(result.limitingFactor).toBe("block_size");
      expect(result.error).toBeUndefined();
    });

    it("computes occupancy limited by registers", () => {
      // Educational GPU: maxWarps = 16
      // 128 registers per thread → registersPerWarp = 128*32 = 4096
      // totalRegisters = 8192 → warpLimitByRegisters = 8192/4096 = 2
      // sharedMemory = 0 → warpLimitBySharedMemory = 16
      // blockSize = 256 → warpsPerBlock = 8, maxBlocks = 512/256 = 2
      //   warpLimitByBlockSize = 2 * 8 = 16
      // activeWarps = min(2, 16, 16, 16) = 2
      // limitingFactor = registers
      const params: OccupancyParams = {
        registersPerThread: 128,
        sharedMemoryPerBlock: 0,
        blockSize: 256,
      };

      const result = computeOccupancy(params, educationalGPU);

      expect(result.achievedOccupancy).toBeCloseTo(2 / 16);
      expect(result.activeWarps).toBe(2);
      expect(result.maxWarps).toBe(16);
      expect(result.limitingFactor).toBe("registers");
      expect(result.warpLimitByRegisters).toBe(2);
      expect(result.error).toBeUndefined();
    });

    it("computes occupancy limited by shared memory", () => {
      // Educational GPU: maxWarps = 16, totalSharedMemory = 16384 bytes
      // sharedMemoryPerBlock = 8192 → maxBlocksBySharedMem = floor(16384/8192) = 2
      // blockSize = 64 → warpsPerBlock = 2
      // warpLimitBySharedMemory = 2 * 2 = 4
      // registersPerThread = 1 → warpLimitByRegisters = 8192/32 = 256
      // warpLimitByBlockSize = floor(512/64) * 2 = 8 * 2 = 16
      // activeWarps = min(256, 4, 16, 16) = 4
      const params: OccupancyParams = {
        registersPerThread: 1,
        sharedMemoryPerBlock: 8192,
        blockSize: 64,
      };

      const result = computeOccupancy(params, educationalGPU);

      expect(result.achievedOccupancy).toBeCloseTo(4 / 16);
      expect(result.activeWarps).toBe(4);
      expect(result.limitingFactor).toBe("shared_memory");
      expect(result.warpLimitBySharedMemory).toBe(4);
      expect(result.error).toBeUndefined();
    });

    it("computes occupancy limited by block size", () => {
      // Educational GPU: maxWarps = 16
      // blockSize = 512 → warpsPerBlock = 16, maxBlocks = 512/512 = 1
      //   warpLimitByBlockSize = 1 * 16 = 16
      // Actually this gives full occupancy.
      // Let's use a larger block size scenario on mid-range:
      // midRangeGPU: maxWarps = 1024/32 = 32
      // blockSize = 1024 → warpsPerBlock = 32, maxBlocks = 1024/1024 = 1
      //   warpLimitByBlockSize = 1 * 32 = 32
      // That's also full. Let's try:
      // blockSize = 512 → warpsPerBlock = 16, maxBlocks = 1024/512 = 2
      //   warpLimitByBlockSize = 2 * 16 = 32 (still full)
      // For block_size to be limiting, we need it to produce fewer warps than registers.
      // With midRangeGPU: totalRegisters = 65536, registersPerThread=1 → limit=65536/32=2048
      // blockSize = 1024 → limit = 32. maxWarps = 32. So all are 32 → block_size is limiting factor (tie).
      const params: OccupancyParams = {
        registersPerThread: 1,
        sharedMemoryPerBlock: 0,
        blockSize: 1024,
      };

      const result = computeOccupancy(params, midRangeGPU);

      // warpLimitByBlockSize = floor(1024/1024)*32 = 32
      // warpLimitByRegisters = 65536/32 = 2048
      // warpLimitBySharedMemory = 32 (maxWarps, since sharedMem=0)
      // activeWarps = min(2048, 32, 32, 32) = 32
      // The first resource to hit is block_size (or shared_memory both at 32)
      // Since block_size is checked first in our code, it is block_size
      expect(result.achievedOccupancy).toBe(1.0);
      expect(result.activeWarps).toBe(32);
      expect(result.maxWarps).toBe(32);
      expect(result.limitingFactor).toBe("block_size");
    });
  });

  describe("achievedOccupancy formula", () => {
    it("equals activeWarps / maxWarps", () => {
      const params: OccupancyParams = {
        registersPerThread: 64,
        sharedMemoryPerBlock: 4096,
        blockSize: 128,
      };

      const result = computeOccupancy(params, midRangeGPU);

      // maxWarps = 1024/32 = 32
      // warpsPerBlock = 128/32 = 4
      // warpLimitByBlockSize = floor(1024/128)*4 = 8*4 = 32
      // totalRegisters = 65536; registersPerWarp = 64*32 = 2048
      // warpLimitByRegisters = floor(65536/2048) = 32
      // totalSharedMem = 49152; maxBlocksBySharedMem = floor(49152/4096) = 12
      // warpLimitBySharedMemory = 12*4 = 48
      // activeWarps = min(32, 48, 32, 32) = 32
      expect(result.achievedOccupancy).toBe(result.activeWarps / result.maxWarps);
    });
  });

  describe("activeWarps calculation", () => {
    it("equals min of all warp limits capped by maxWarps", () => {
      const params: OccupancyParams = {
        registersPerThread: 200,
        sharedMemoryPerBlock: 16000,
        blockSize: 256,
      };

      const result = computeOccupancy(params, educationalGPU);

      // maxWarps = 16
      // warpsPerBlock = 8
      // warpLimitByBlockSize = floor(512/256)*8 = 2*8 = 16
      // totalRegisters = 8192; registersPerWarp = 200*32 = 6400
      // warpLimitByRegisters = floor(8192/6400) = 1
      // totalSharedMem = 16384; maxBlocksBySharedMem = floor(16384/16000) = 1
      // warpLimitBySharedMemory = 1*8 = 8
      // activeWarps = min(1, 8, 16, 16) = 1
      const expected = Math.min(
        result.warpLimitByRegisters,
        result.warpLimitBySharedMemory,
        result.warpLimitByBlockSize,
        result.maxWarps
      );
      expect(result.activeWarps).toBe(expected);
      expect(result.activeWarps).toBe(1);
      expect(result.limitingFactor).toBe("registers");
    });
  });

  describe("limitingFactor identification", () => {
    it("identifies registers as limiting factor", () => {
      const params: OccupancyParams = {
        registersPerThread: 255,
        sharedMemoryPerBlock: 0,
        blockSize: 32,
      };

      const result = computeOccupancy(params, educationalGPU);

      // registersPerWarp = 255*32 = 8160
      // totalRegisters = 8192
      // warpLimitByRegisters = floor(8192/8160) = 1
      // warpLimitByBlockSize = floor(512/32)*1 = 16
      // warpLimitBySharedMemory = 16 (maxWarps)
      // limitingFactor = registers
      expect(result.limitingFactor).toBe("registers");
      expect(result.warpLimitByRegisters).toBe(1);
    });

    it("identifies shared_memory as limiting factor", () => {
      const params: OccupancyParams = {
        registersPerThread: 1,
        sharedMemoryPerBlock: 16384, // 16KB - uses all shared memory for 1 block
        blockSize: 32,
      };

      const result = computeOccupancy(params, educationalGPU);

      // totalSharedMem = 16384, maxBlocksBySharedMem = floor(16384/16384) = 1
      // warpsPerBlock = 1, warpLimitBySharedMemory = 1*1 = 1
      // warpLimitByBlockSize = floor(512/32)*1 = 16
      // warpLimitByRegisters = 8192/32 = 256
      // limitingFactor = shared_memory
      expect(result.limitingFactor).toBe("shared_memory");
      expect(result.warpLimitBySharedMemory).toBe(1);
    });

    it("identifies block_size as limiting factor when block is large", () => {
      // midRangeGPU: maxWarps = 32
      // blockSize = 1024 → warpsPerBlock = 32, maxBlocks = 1
      //   warpLimitByBlockSize = 1 * 32 = 32
      // With low registers (1) → warpLimitByRegisters = 65536/32 = 2048
      // With some shared memory → warpLimitBySharedMemory might be higher
      // Actually at full block size with no shared mem, all limits are >= 32
      // For block_size to be the sole limiting factor, we need it < registers and < shared_memory
      // Use educationalGPU with blockSize=512:
      //   warpsPerBlock = 16, maxBlocks = 512/512 = 1
      //   warpLimitByBlockSize = 1 * 16 = 16
      //   totalRegisters = 8192, registersPerThread=2, registersPerWarp = 64
      //   warpLimitByRegisters = 8192/64 = 128
      //   sharedMemoryPerBlock = 1024, totalSharedMem = 16384
      //   maxBlocksBySharedMem = floor(16384/1024) = 16
      //   warpLimitBySharedMemory = 16*16 = 256
      //   activeWarps = min(128, 256, 16, 16) = 16
      //   limitingFactor = block_size
      const params: OccupancyParams = {
        registersPerThread: 2,
        sharedMemoryPerBlock: 1024,
        blockSize: 512,
      };

      const result = computeOccupancy(params, educationalGPU);

      expect(result.limitingFactor).toBe("block_size");
      expect(result.warpLimitByBlockSize).toBe(16);
    });
  });

  describe("warp limit computations", () => {
    it("computes warpLimitByRegisters correctly", () => {
      // midRangeGPU: registerFileSize = 256KB
      // totalRegisters = 256*1024/4 = 65536
      // registersPerThread = 32 → registersPerWarp = 32*32 = 1024
      // warpLimitByRegisters = floor(65536/1024) = 64
      const params: OccupancyParams = {
        registersPerThread: 32,
        sharedMemoryPerBlock: 0,
        blockSize: 32,
      };

      const result = computeOccupancy(params, midRangeGPU);

      expect(result.warpLimitByRegisters).toBe(64);
    });

    it("computes warpLimitBySharedMemory correctly", () => {
      // midRangeGPU: sharedMemorySize = 48KB = 49152 bytes
      // sharedMemoryPerBlock = 12288 → maxBlocksBySharedMem = floor(49152/12288) = 4
      // blockSize = 128 → warpsPerBlock = 4
      // warpLimitBySharedMemory = 4 * 4 = 16
      const params: OccupancyParams = {
        registersPerThread: 1,
        sharedMemoryPerBlock: 12288,
        blockSize: 128,
      };

      const result = computeOccupancy(params, midRangeGPU);

      expect(result.warpLimitBySharedMemory).toBe(16);
    });

    it("sets warpLimitBySharedMemory to maxWarps when sharedMemoryPerBlock is 0", () => {
      const params: OccupancyParams = {
        registersPerThread: 1,
        sharedMemoryPerBlock: 0,
        blockSize: 64,
      };

      const result = computeOccupancy(params, midRangeGPU);

      // maxWarps = 1024/32 = 32
      expect(result.warpLimitBySharedMemory).toBe(32);
    });

    it("computes warpLimitByBlockSize correctly", () => {
      // midRangeGPU: maxThreadsPerBlock = 1024
      // blockSize = 256 → warpsPerBlock = 8
      // maxBlocks = floor(1024/256) = 4
      // warpLimitByBlockSize = 4 * 8 = 32
      const params: OccupancyParams = {
        registersPerThread: 1,
        sharedMemoryPerBlock: 0,
        blockSize: 256,
      };

      const result = computeOccupancy(params, midRangeGPU);

      expect(result.warpLimitByBlockSize).toBe(32);
    });
  });

  describe("zero occupancy error handling", () => {
    it("returns error when registers cause zero occupancy", () => {
      // Educational GPU: totalRegisters = 8192
      // registersPerThread = 255 → registersPerWarp = 255*32 = 8160
      // warpLimitByRegisters = floor(8192/8160) = 1 (not zero)
      // We need a case where it IS zero. That requires registersPerWarp > totalRegisters
      // registersPerThread = 255, warpSize = 32 → 8160. totalRegisters = 8192. Not zero.
      // We need a custom profile with fewer registers.
      const tinyProfile: ArchitectureProfile = {
        id: "tiny-gpu",
        name: "Tiny GPU",
        smCount: 1,
        warpSize: 32,
        maxThreadsPerBlock: 256,
        registerFileSize: 1, // KB → 1024/4 = 256 registers
        sharedMemorySize: 4,
        l1CacheSize: 4,
        l2CacheSize: 32,
        memoryBandwidth: 10,
        computeCapability: "3.0",
        peakFlops: 0.5,
        tags: {},
      };

      // registersPerThread = 10 → registersPerWarp = 320 > 256 available
      // warpLimitByRegisters = floor(256/320) = 0
      const params: OccupancyParams = {
        registersPerThread: 10,
        sharedMemoryPerBlock: 0,
        blockSize: 32,
      };

      const result = computeOccupancy(params, tinyProfile);

      expect(result.activeWarps).toBe(0);
      expect(result.achievedOccupancy).toBe(0);
      expect(result.limitingFactor).toBe("registers");
      expect(result.error).toBeDefined();
      expect(result.error).toContain("registers");
      expect(result.error).toContain("Zero occupancy");
    });

    it("returns error when shared memory causes zero occupancy", () => {
      // Educational GPU: totalSharedMem = 16384 bytes
      // sharedMemoryPerBlock = 20000 > 16384
      // maxBlocksBySharedMem = floor(16384/20000) = 0
      // warpLimitBySharedMemory = 0 * warpsPerBlock = 0
      const params: OccupancyParams = {
        registersPerThread: 1,
        sharedMemoryPerBlock: 20000,
        blockSize: 32,
      };

      const result = computeOccupancy(params, educationalGPU);

      expect(result.activeWarps).toBe(0);
      expect(result.achievedOccupancy).toBe(0);
      expect(result.limitingFactor).toBe("shared_memory");
      expect(result.error).toBeDefined();
      expect(result.error).toContain("shared_memory");
      expect(result.error).toContain("Zero occupancy");
    });

    it("returns error when block size causes zero occupancy (block > maxThreadsPerBlock)", () => {
      // Custom profile where maxThreadsPerBlock < blockSize is not normally possible
      // since blockSize range is 32-1024 and typical maxThreadsPerBlock >= 256.
      // But if maxThreadsPerBlock < blockSize, floor(maxThreadsPerBlock/blockSize) = 0.
      const tinyProfile: ArchitectureProfile = {
        id: "tiny-gpu-2",
        name: "Tiny GPU 2",
        smCount: 1,
        warpSize: 32,
        maxThreadsPerBlock: 64, // Very small
        registerFileSize: 32,
        sharedMemorySize: 16,
        l1CacheSize: 4,
        l2CacheSize: 32,
        memoryBandwidth: 10,
        computeCapability: "3.0",
        peakFlops: 0.5,
        tags: {},
      };

      const params: OccupancyParams = {
        registersPerThread: 1,
        sharedMemoryPerBlock: 0,
        blockSize: 128, // > maxThreadsPerBlock of 64
      };

      const result = computeOccupancy(params, tinyProfile);

      expect(result.activeWarps).toBe(0);
      expect(result.achievedOccupancy).toBe(0);
      expect(result.limitingFactor).toBe("block_size");
      expect(result.error).toBeDefined();
      expect(result.error).toContain("block_size");
    });

    it("does not set error when occupancy is positive", () => {
      const params: OccupancyParams = {
        registersPerThread: 16,
        sharedMemoryPerBlock: 2048,
        blockSize: 128,
      };

      const result = computeOccupancy(params, midRangeGPU);

      expect(result.activeWarps).toBeGreaterThan(0);
      expect(result.error).toBeUndefined();
    });
  });

  describe("edge cases", () => {
    it("handles minimum registersPerThread (1)", () => {
      const params: OccupancyParams = {
        registersPerThread: 1,
        sharedMemoryPerBlock: 0,
        blockSize: 32,
      };

      const result = computeOccupancy(params, midRangeGPU);

      // totalRegisters = 65536, registersPerWarp = 32
      // warpLimitByRegisters = 65536/32 = 2048
      expect(result.warpLimitByRegisters).toBe(2048);
      expect(result.achievedOccupancy).toBe(1.0);
    });

    it("handles maximum registersPerThread (255)", () => {
      const params: OccupancyParams = {
        registersPerThread: 255,
        sharedMemoryPerBlock: 0,
        blockSize: 32,
      };

      const result = computeOccupancy(params, midRangeGPU);

      // totalRegisters = 65536, registersPerWarp = 255*32 = 8160
      // warpLimitByRegisters = floor(65536/8160) = 8
      expect(result.warpLimitByRegisters).toBe(8);
    });

    it("handles maximum block size (1024) on mid-range GPU", () => {
      const params: OccupancyParams = {
        registersPerThread: 1,
        sharedMemoryPerBlock: 0,
        blockSize: 1024,
      };

      const result = computeOccupancy(params, midRangeGPU);

      // warpsPerBlock = 32, maxBlocks = floor(1024/1024) = 1
      // warpLimitByBlockSize = 1 * 32 = 32 = maxWarps
      expect(result.warpLimitByBlockSize).toBe(32);
      expect(result.achievedOccupancy).toBe(1.0);
    });

    it("handles shared memory exactly matching available (no waste)", () => {
      // midRangeGPU: totalSharedMem = 49152 bytes
      // sharedMemoryPerBlock = 49152 → maxBlocks = 1
      const params: OccupancyParams = {
        registersPerThread: 1,
        sharedMemoryPerBlock: 49152,
        blockSize: 32,
      };

      const result = computeOccupancy(params, midRangeGPU);

      // warpsPerBlock = 1, maxBlocksBySharedMem = 1
      // warpLimitBySharedMemory = 1*1 = 1
      expect(result.warpLimitBySharedMemory).toBe(1);
      expect(result.activeWarps).toBe(1);
      expect(result.limitingFactor).toBe("shared_memory");
    });
  });
});
