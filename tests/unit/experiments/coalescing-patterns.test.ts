import { describe, it, expect } from "vitest";
import {
  generateSequentialAddresses,
  generateStridedAddresses,
  generateRandomAddresses,
  generateAddresses,
} from "@/lib/experiments/coalescing-patterns";

describe("coalescing-patterns", () => {
  const BASE_ADDR = 0x1000; // 4096, 128-byte aligned

  describe("generateSequentialAddresses", () => {
    it("generates exactly 32 addresses", () => {
      const addresses = generateSequentialAddresses(BASE_ADDR);
      expect(addresses).toBeInstanceOf(Uint32Array);
      expect(addresses.length).toBe(32);
    });

    it("generates addresses in range [base, base+128)", () => {
      const addresses = generateSequentialAddresses(BASE_ADDR);
      // Thread i accesses base + i*4, last thread: base + 31*4 = base + 124
      expect(addresses[0]).toBe(BASE_ADDR);
      expect(addresses[31]).toBe(BASE_ADDR + 31 * 4);
      // All within 128 bytes from base
      for (let i = 0; i < 32; i++) {
        expect(addresses[i]).toBeGreaterThanOrEqual(BASE_ADDR);
        expect(addresses[i]).toBeLessThan(BASE_ADDR + 128);
      }
    });

    it("all addresses fall within a single 128-byte segment", () => {
      const addresses = generateSequentialAddresses(BASE_ADDR);
      // Calculate the segment for the first and last addresses
      const segmentSize = 128;
      const firstSegment = Math.floor(addresses[0] / segmentSize);
      const lastSegment = Math.floor(addresses[31] / segmentSize);
      expect(firstSegment).toBe(lastSegment);
    });

    it("each address is 4 bytes apart (consecutive elements)", () => {
      const addresses = generateSequentialAddresses(BASE_ADDR);
      for (let i = 1; i < 32; i++) {
        expect(addresses[i] - addresses[i - 1]).toBe(4);
      }
    });
  });

  describe("generateStridedAddresses", () => {
    it("generates exactly 32 addresses", () => {
      const addresses = generateStridedAddresses(BASE_ADDR, 4);
      expect(addresses).toBeInstanceOf(Uint32Array);
      expect(addresses.length).toBe(32);
    });

    it("stride=1 produces the same result as sequential", () => {
      const sequential = generateSequentialAddresses(BASE_ADDR);
      const strided = generateStridedAddresses(BASE_ADDR, 1);
      expect(strided).toEqual(sequential);
    });

    it("stride=2 produces addresses 8 bytes apart", () => {
      const addresses = generateStridedAddresses(BASE_ADDR, 2);
      for (let i = 1; i < 32; i++) {
        expect(addresses[i] - addresses[i - 1]).toBe(8); // 2 * 4 bytes
      }
    });

    it("stride=32 produces addresses in 32 different 128-byte segments (worst case)", () => {
      const addresses = generateStridedAddresses(BASE_ADDR, 32);
      const segmentSize = 128;
      const uniqueSegments = new Set<number>();
      for (let i = 0; i < 32; i++) {
        uniqueSegments.add(Math.floor(addresses[i] / segmentSize));
      }
      // With stride=32, each thread accesses base + i*32*4 = base + i*128
      // Each address is exactly 128 bytes apart → each in a different segment
      expect(uniqueSegments.size).toBe(32);
    });

    it("address formula is base + i * stride * 4", () => {
      const stride = 5;
      const addresses = generateStridedAddresses(BASE_ADDR, stride);
      for (let i = 0; i < 32; i++) {
        expect(addresses[i]).toBe(BASE_ADDR + i * stride * 4);
      }
    });
  });

  describe("generateRandomAddresses", () => {
    it("generates exactly 32 addresses", () => {
      const addresses = generateRandomAddresses(BASE_ADDR, 42);
      expect(addresses).toBeInstanceOf(Uint32Array);
      expect(addresses.length).toBe(32);
    });

    it("is deterministic (same seed gives same output)", () => {
      const a = generateRandomAddresses(BASE_ADDR, 123);
      const b = generateRandomAddresses(BASE_ADDR, 123);
      expect(a).toEqual(b);
    });

    it("different seeds produce different addresses", () => {
      const a = generateRandomAddresses(BASE_ADDR, 1);
      const b = generateRandomAddresses(BASE_ADDR, 2);
      // Not all addresses will be the same
      let allSame = true;
      for (let i = 0; i < 32; i++) {
        if (a[i] !== b[i]) {
          allSame = false;
          break;
        }
      }
      expect(allSame).toBe(false);
    });

    it("all addresses are 4-byte aligned", () => {
      const addresses = generateRandomAddresses(BASE_ADDR, 42);
      for (let i = 0; i < 32; i++) {
        expect(addresses[i] % 4).toBe(0);
      }
    });

    it("all addresses are >= baseAddr", () => {
      const addresses = generateRandomAddresses(BASE_ADDR, 42);
      for (let i = 0; i < 32; i++) {
        expect(addresses[i]).toBeGreaterThanOrEqual(BASE_ADDR);
      }
    });
  });

  describe("generateAddresses (dispatcher)", () => {
    it("dispatches to sequential generator", () => {
      const result = generateAddresses("sequential", BASE_ADDR);
      const expected = generateSequentialAddresses(BASE_ADDR);
      expect(result).toEqual(expected);
    });

    it("dispatches to strided generator with stride", () => {
      const result = generateAddresses("strided", BASE_ADDR, 4);
      const expected = generateStridedAddresses(BASE_ADDR, 4);
      expect(result).toEqual(expected);
    });

    it("dispatches to random generator with seed", () => {
      const result = generateAddresses("random", BASE_ADDR, 1, 99);
      const expected = generateRandomAddresses(BASE_ADDR, 99);
      expect(result).toEqual(expected);
    });
  });
});
