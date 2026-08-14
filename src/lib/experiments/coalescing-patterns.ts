/**
 * Memory access pattern generators for the Memory Coalescing experiment.
 * Each function generates a Uint32Array of 32 addresses (one per thread lane in a warp).
 *
 * Requirements: 7.6, 14.5
 */

/** Warp size constant - 32 threads per warp */
const WARP_SIZE = 32;

/** Element size in bytes (4 bytes per 32-bit element) */
const ELEMENT_SIZE = 4;

/**
 * Access pattern types for the Memory Coalescing experiment.
 */
export type AccessPattern = "sequential" | "strided" | "random";

/**
 * Generate sequential access addresses for a full warp.
 * Each thread accesses consecutive 4-byte elements starting from baseAddr.
 * This is the ideal coalesced pattern: all 32 threads access within one 128-byte segment.
 *
 * Thread i accesses address: baseAddr + i * 4
 * Total range: [baseAddr, baseAddr + 128) — fits in one 128-byte transaction.
 *
 * @param baseAddr - Base address (must be 128-byte aligned for optimal coalescing)
 * @returns Uint32Array of 32 addresses
 */
export function generateSequentialAddresses(baseAddr: number): Uint32Array {
  const addresses = new Uint32Array(WARP_SIZE);
  for (let i = 0; i < WARP_SIZE; i++) {
    addresses[i] = baseAddr + i * ELEMENT_SIZE;
  }
  return addresses;
}

/**
 * Generate strided access addresses for a full warp.
 * Each thread accesses elements separated by `stride` elements (stride * 4 bytes apart).
 *
 * Thread i accesses address: baseAddr + i * stride * 4
 *
 * - stride=1: equivalent to sequential (fully coalesced, 1 transaction)
 * - stride=2: threads access every other element (may need 2 transactions)
 * - stride=32: worst case — each thread in a different 128-byte segment (up to 32 transactions)
 *
 * @param baseAddr - Base address
 * @param stride - Stride in number of elements (1-32)
 * @returns Uint32Array of 32 addresses
 */
export function generateStridedAddresses(baseAddr: number, stride: number): Uint32Array {
  const addresses = new Uint32Array(WARP_SIZE);
  for (let i = 0; i < WARP_SIZE; i++) {
    addresses[i] = baseAddr + i * stride * ELEMENT_SIZE;
  }
  return addresses;
}

/**
 * Generate pseudo-random access addresses for a full warp.
 * Uses a simple seeded linear congruential generator (LCG) for deterministic results.
 *
 * The addresses are scattered across a range, typically resulting in many
 * 128-byte transactions (worst-case coalescing).
 *
 * @param baseAddr - Base address (start of the addressable range)
 * @param seed - Random seed for deterministic generation
 * @returns Uint32Array of 32 addresses
 */
export function generateRandomAddresses(baseAddr: number, seed: number): Uint32Array {
  const addresses = new Uint32Array(WARP_SIZE);

  // LCG parameters (Numerical Recipes values)
  const a = 1664525;
  const c = 1013904223;
  const m = 2 ** 32;

  let state = (seed >>> 0) || 1; // ensure non-zero seed

  for (let i = 0; i < WARP_SIZE; i++) {
    state = (a * state + c) % m;
    // Map to a range that produces scattered 128-byte segments
    // Use a spread of 4096 bytes (32 segments of 128 bytes)
    const offset = (state >>> 0) % (WARP_SIZE * WARP_SIZE * ELEMENT_SIZE);
    // Align to 4-byte boundaries (element-aligned)
    addresses[i] = baseAddr + (offset & ~3);
  }

  return addresses;
}

/**
 * Generate addresses based on the specified pattern and parameters.
 * Convenience function that dispatches to the specific generator.
 *
 * @param pattern - Access pattern type
 * @param baseAddr - Base address
 * @param stride - Stride for strided pattern (ignored for sequential/random)
 * @param seed - Seed for random pattern (ignored for sequential/strided)
 * @returns Uint32Array of 32 addresses
 */
export function generateAddresses(
  pattern: AccessPattern,
  baseAddr: number,
  stride: number = 1,
  seed: number = 42
): Uint32Array {
  switch (pattern) {
    case "sequential":
      return generateSequentialAddresses(baseAddr);
    case "strided":
      return generateStridedAddresses(baseAddr, stride);
    case "random":
      return generateRandomAddresses(baseAddr, seed);
  }
}
