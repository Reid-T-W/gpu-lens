import { describe, it, expect } from "vitest";
import {
  CoalescingAnalyzer,
  type CoalescingResult,
} from "@/lib/analyzers/coalescing-analyzer";

describe("CoalescingAnalyzer", () => {
  describe("analyze", () => {
    it("returns 1 transaction for fully coalesced sequential access (stride 4 bytes)", () => {
      // 32 threads each accessing 4-byte elements sequentially: addresses 0, 4, 8, ..., 124
      // All within a single 128-byte segment [0, 128)
      const addresses = new Uint32Array(32);
      for (let i = 0; i < 32; i++) {
        addresses[i] = i * 4;
      }

      const result = CoalescingAnalyzer.analyze(addresses);

      expect(result.transactionCount).toBe(1);
      expect(result.minTransactions).toBe(1);
      expect(result.efficiency).toBe(100);
      expect(result.transactions).toHaveLength(1);
      expect(result.transactions[0].segmentStart).toBe(0);
      expect(result.transactions[0].threadIndices).toHaveLength(32);
    });

    it("returns 2 transactions for stride-2 access spanning two segments", () => {
      // 32 threads accessing with stride of 8 bytes: 0, 8, 16, ..., 248
      // Addresses 0–120 → segment [0, 128), addresses 128–248 → segment [128, 256)
      const addresses = new Uint32Array(32);
      for (let i = 0; i < 32; i++) {
        addresses[i] = i * 8;
      }

      const result = CoalescingAnalyzer.analyze(addresses);

      expect(result.transactionCount).toBe(2);
      expect(result.minTransactions).toBe(1);
      expect(result.efficiency).toBe(50);
      expect(result.transactions).toHaveLength(2);
    });

    it("returns 32 transactions for maximally scattered access", () => {
      // Each thread accesses a different 128-byte segment
      const addresses = new Uint32Array(32);
      for (let i = 0; i < 32; i++) {
        addresses[i] = i * 128; // each in its own segment
      }

      const result = CoalescingAnalyzer.analyze(addresses);

      expect(result.transactionCount).toBe(32);
      expect(result.minTransactions).toBe(1);
      expect(result.efficiency).toBeCloseTo(100 / 32, 10);
      expect(result.transactions).toHaveLength(32);
    });

    it("handles all threads accessing the same address (broadcast)", () => {
      // All 32 threads read the same address
      const addresses = new Uint32Array(32).fill(512);

      const result = CoalescingAnalyzer.analyze(addresses);

      expect(result.transactionCount).toBe(1);
      expect(result.efficiency).toBe(100);
      expect(result.transactions[0].threadIndices).toHaveLength(32);
    });

    it("correctly maps thread indices to transactions", () => {
      // First 16 threads in segment 0, last 16 in segment 128
      const addresses = new Uint32Array(32);
      for (let i = 0; i < 16; i++) {
        addresses[i] = i * 4; // segment [0, 128)
      }
      for (let i = 16; i < 32; i++) {
        addresses[i] = 128 + (i - 16) * 4; // segment [128, 256)
      }

      const result = CoalescingAnalyzer.analyze(addresses);

      expect(result.transactionCount).toBe(2);
      expect(result.transactions[0].segmentStart).toBe(0);
      expect(result.transactions[0].threadIndices).toEqual(
        Array.from({ length: 16 }, (_, i) => i)
      );
      expect(result.transactions[1].segmentStart).toBe(128);
      expect(result.transactions[1].threadIndices).toEqual(
        Array.from({ length: 16 }, (_, i) => i + 16)
      );
    });

    it("handles large addresses correctly", () => {
      // Addresses near the upper end of Uint32 range but in same segment
      const baseSegment = Math.floor(4294967040 / 128) * 128; // Align to 128-byte boundary
      const addresses = new Uint32Array(32);
      for (let i = 0; i < 32; i++) {
        addresses[i] = baseSegment + (i % (128 / 4)) * 4;
      }

      const result = CoalescingAnalyzer.analyze(addresses);

      // All addresses fit in one 128-byte segment
      expect(result.transactionCount).toBe(1);
      expect(result.efficiency).toBe(100);
    });

    it("efficiency formula is consistent: (minTransactions / transactionCount) * 100", () => {
      // 4 transactions
      const addresses = new Uint32Array(32);
      for (let i = 0; i < 32; i++) {
        addresses[i] = (i % 4) * 128 + (Math.floor(i / 4)) * 4;
      }

      const result = CoalescingAnalyzer.analyze(addresses);

      const expectedEfficiency =
        (result.minTransactions / result.transactionCount) * 100;
      expect(result.efficiency).toBeCloseTo(expectedEfficiency, 10);
    });

    it("minTransactions is always <= transactionCount", () => {
      // Random-ish access pattern
      const addresses = new Uint32Array(32);
      for (let i = 0; i < 32; i++) {
        addresses[i] = i * 256; // each in its own segment
      }

      const result = CoalescingAnalyzer.analyze(addresses);

      expect(result.minTransactions).toBeLessThanOrEqual(result.transactionCount);
    });

    it("transactions array covers all 32 thread indices exactly once", () => {
      // Some arbitrary pattern
      const addresses = new Uint32Array(32);
      for (let i = 0; i < 32; i++) {
        addresses[i] = (i * 7) % 5 * 128 + i * 4;
      }

      const result = CoalescingAnalyzer.analyze(addresses);

      // Collect all thread indices from all transactions
      const allThreadIndices = result.transactions.flatMap((t) => t.threadIndices);
      const sortedIndices = [...allThreadIndices].sort((a, b) => a - b);

      expect(sortedIndices).toEqual(Array.from({ length: 32 }, (_, i) => i));
    });

    it("throws an error for input with length != 32", () => {
      const tooFew = new Uint32Array(16);
      expect(() => CoalescingAnalyzer.analyze(tooFew)).toThrow(
        "Expected exactly 32 thread addresses, got 16"
      );

      const tooMany = new Uint32Array(64);
      expect(() => CoalescingAnalyzer.analyze(tooMany)).toThrow(
        "Expected exactly 32 thread addresses, got 64"
      );
    });

    it("transactions are sorted by segmentStart address", () => {
      // Reverse order: thread 0 accesses highest segment
      const addresses = new Uint32Array(32);
      for (let i = 0; i < 32; i++) {
        addresses[i] = (31 - i) * 128;
      }

      const result = CoalescingAnalyzer.analyze(addresses);

      for (let i = 1; i < result.transactions.length; i++) {
        expect(result.transactions[i].segmentStart).toBeGreaterThan(
          result.transactions[i - 1].segmentStart
        );
      }
    });
  });
});
