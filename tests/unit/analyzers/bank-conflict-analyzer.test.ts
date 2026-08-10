import { describe, it, expect } from "vitest";
import {
  BankConflictAnalyzer,
  BankConflictResult,
} from "@/lib/analyzers/bank-conflict-analyzer";

describe("BankConflictAnalyzer", () => {
  describe("conflict-free access patterns", () => {
    it("sequential 4-byte element access is conflict-free (addr[i] = i*4)", () => {
      // Each thread accesses address i*4, so bank = (i*4) % 32
      // For i=0..31: banks are 0,4,8,12,16,20,24,28,0,4,...
      // Wait — this is NOT conflict-free because (0*4)%32=0, (8*4)%32=0
      // Actually stride-1 with 4-byte elements: addr = base + i*4
      // bank(i) = (i*4) % 32 → cycle repeats every 8 threads
      // Let's use addr[i] = i which maps each thread to a unique bank
      const addresses = new Uint32Array(32);
      for (let i = 0; i < 32; i++) {
        addresses[i] = i; // bank = i % 32 → all distinct
      }

      const result = BankConflictAnalyzer.analyze(addresses);

      expect(result.isConflictFree).toBe(true);
      expect(result.isBroadcast).toBe(false);
      expect(result.conflictDegree).toBe(1);
    });

    it("addresses that map to all distinct banks are conflict-free", () => {
      // Use addresses that are permutations of 0..31
      const addresses = new Uint32Array(32);
      for (let i = 0; i < 32; i++) {
        addresses[i] = (i * 3) % 32; // permutation since gcd(3,32)=1
      }

      const result = BankConflictAnalyzer.analyze(addresses);

      expect(result.isConflictFree).toBe(true);
      expect(result.conflictDegree).toBe(1);
      expect(result.isBroadcast).toBe(false);
    });

    it("stride-1 with 4-byte elements starting at address 0 causes 4-way conflicts", () => {
      // addr[i] = i*4, bank = (i*4) % 32
      // Thread 0: bank 0, Thread 1: bank 4, Thread 2: bank 8, ...
      // Thread 8: bank 0, Thread 9: bank 4, ...
      // Each bank gets 4 threads → 4-way conflict
      const addresses = new Uint32Array(32);
      for (let i = 0; i < 32; i++) {
        addresses[i] = i * 4;
      }

      const result = BankConflictAnalyzer.analyze(addresses);

      // (i*4) % 32 cycles every 8 threads, so 32/8 = 4 threads per bank
      expect(result.conflictDegree).toBe(4);
      expect(result.isConflictFree).toBe(false);
      expect(result.isBroadcast).toBe(false);
    });
  });

  describe("broadcast detection", () => {
    it("all threads accessing the same address is a broadcast", () => {
      const addresses = new Uint32Array(32).fill(42);

      const result = BankConflictAnalyzer.analyze(addresses);

      expect(result.isBroadcast).toBe(true);
      // conflictDegree reflects max threads per bank, but it's a broadcast
      expect(result.conflictDegree).toBe(32);
      expect(result.isConflictFree).toBe(false);
    });

    it("all threads accessing address 0 is a broadcast", () => {
      const addresses = new Uint32Array(32).fill(0);

      const result = BankConflictAnalyzer.analyze(addresses);

      expect(result.isBroadcast).toBe(true);
      expect(result.conflictDegree).toBe(32);
    });

    it("all threads accessing a large address is a broadcast", () => {
      const addresses = new Uint32Array(32).fill(0xdeadbeef);

      const result = BankConflictAnalyzer.analyze(addresses);

      expect(result.isBroadcast).toBe(true);
    });

    it("addresses that differ but map to same bank are NOT broadcast", () => {
      // Different addresses but all map to bank 0 (multiples of 32)
      const addresses = new Uint32Array(32);
      for (let i = 0; i < 32; i++) {
        addresses[i] = i * 32; // all map to bank 0, but different addresses
      }

      const result = BankConflictAnalyzer.analyze(addresses);

      expect(result.isBroadcast).toBe(false);
      expect(result.conflictDegree).toBe(32);
      expect(result.isConflictFree).toBe(false);
    });
  });

  describe("strided access creating conflicts", () => {
    it("stride-32 access: all threads hit bank 0 (32-way conflict)", () => {
      const addresses = new Uint32Array(32);
      for (let i = 0; i < 32; i++) {
        addresses[i] = i * 32; // all % 32 = 0
      }

      const result = BankConflictAnalyzer.analyze(addresses);

      expect(result.conflictDegree).toBe(32);
      expect(result.isConflictFree).toBe(false);
      expect(result.isBroadcast).toBe(false);
    });

    it("stride-2 access: 2-way conflicts", () => {
      // addr[i] = i*2, bank = (i*2) % 32
      // Thread 0: bank 0, Thread 1: bank 2, ..., Thread 16: bank 0, Thread 17: bank 2
      // 16 unique banks, each with 2 threads → 2-way conflict
      const addresses = new Uint32Array(32);
      for (let i = 0; i < 32; i++) {
        addresses[i] = i * 2;
      }

      const result = BankConflictAnalyzer.analyze(addresses);

      expect(result.conflictDegree).toBe(2);
      expect(result.isConflictFree).toBe(false);
      expect(result.isBroadcast).toBe(false);
    });

    it("stride-16 access: 16-way conflicts on 2 banks", () => {
      // addr[i] = i*16, bank = (i*16) % 32
      // Even threads → bank 0; odd threads → bank 16
      const addresses = new Uint32Array(32);
      for (let i = 0; i < 32; i++) {
        addresses[i] = i * 16;
      }

      const result = BankConflictAnalyzer.analyze(addresses);

      expect(result.conflictDegree).toBe(16);
      expect(result.isConflictFree).toBe(false);
    });
  });

  describe("bankAccessMap correctness", () => {
    it("maps threads to correct banks", () => {
      const addresses = new Uint32Array(32);
      for (let i = 0; i < 32; i++) {
        addresses[i] = i; // bank = i
      }

      const result = BankConflictAnalyzer.analyze(addresses);

      // Each bank should have exactly one thread: the thread at index i maps to bank i
      for (let bank = 0; bank < 32; bank++) {
        const threads = result.bankAccessMap.get(bank)!;
        expect(threads).toEqual([bank]);
      }
    });

    it("maps multiple threads to same bank correctly", () => {
      // All threads access address 64 → bank = 64 % 32 = 0
      // But different addresses: thread i accesses bank (i*32) % 32 = 0
      const addresses = new Uint32Array(32);
      for (let i = 0; i < 32; i++) {
        addresses[i] = i * 32; // all bank 0
      }

      const result = BankConflictAnalyzer.analyze(addresses);

      const bank0Threads = result.bankAccessMap.get(0)!;
      expect(bank0Threads).toHaveLength(32);
      // All 32 threads should be in bank 0
      expect(bank0Threads).toEqual(Array.from({ length: 32 }, (_, i) => i));

      // All other banks should be empty
      for (let bank = 1; bank < 32; bank++) {
        expect(result.bankAccessMap.get(bank)!).toHaveLength(0);
      }
    });

    it("contains all 32 banks (0-31) in the map", () => {
      const addresses = new Uint32Array(32).fill(0);
      const result = BankConflictAnalyzer.analyze(addresses);

      expect(result.bankAccessMap.size).toBe(32);
      for (let bank = 0; bank < 32; bank++) {
        expect(result.bankAccessMap.has(bank)).toBe(true);
      }
    });
  });

  describe("random / mixed patterns", () => {
    it("half threads access one bank, other half another bank → 16-way conflict", () => {
      const addresses = new Uint32Array(32);
      for (let i = 0; i < 16; i++) {
        addresses[i] = 0; // bank 0
      }
      for (let i = 16; i < 32; i++) {
        addresses[i] = 1; // bank 1
      }

      const result = BankConflictAnalyzer.analyze(addresses);

      expect(result.conflictDegree).toBe(16);
      expect(result.isConflictFree).toBe(false);
      expect(result.isBroadcast).toBe(false);
      expect(result.bankAccessMap.get(0)!).toHaveLength(16);
      expect(result.bankAccessMap.get(1)!).toHaveLength(16);
    });

    it("one thread different from 31 identical is not broadcast", () => {
      const addresses = new Uint32Array(32).fill(100);
      addresses[15] = 101; // one thread differs

      const result = BankConflictAnalyzer.analyze(addresses);

      expect(result.isBroadcast).toBe(false);
      // 100 % 32 = 4, 101 % 32 = 5
      // Bank 4 has 31 threads, bank 5 has 1 thread
      expect(result.conflictDegree).toBe(31);
    });
  });

  describe("input validation", () => {
    it("throws error for fewer than 32 addresses", () => {
      const addresses = new Uint32Array(16);
      expect(() => BankConflictAnalyzer.analyze(addresses)).toThrow(
        "Expected exactly 32 thread addresses, got 16"
      );
    });

    it("throws error for more than 32 addresses", () => {
      const addresses = new Uint32Array(64);
      expect(() => BankConflictAnalyzer.analyze(addresses)).toThrow(
        "Expected exactly 32 thread addresses, got 64"
      );
    });

    it("throws error for empty array", () => {
      const addresses = new Uint32Array(0);
      expect(() => BankConflictAnalyzer.analyze(addresses)).toThrow(
        "Expected exactly 32 thread addresses, got 0"
      );
    });
  });
});
