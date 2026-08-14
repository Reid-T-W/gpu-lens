/**
 * Bank Conflict Pattern Generators
 *
 * Utility functions for generating shared memory access patterns
 * used in the Bank Conflicts guided experiment.
 *
 * Each function returns a Uint32Array(32) representing the addresses
 * accessed by 32 threads in a warp.
 *
 * Requirements: 11.6, 14.5
 */

const WARP_SIZE = 32;

/**
 * Generate addresses with a given stride.
 * Thread i accesses address = i * stride.
 *
 * - stride=1: conflict-free (each thread hits a unique bank)
 * - stride=2: 2-way conflicts (16 unique banks, 2 threads each)
 * - stride=32: 32-way conflict (all threads hit bank 0)
 *
 * @param stride - Access stride in elements (1-32)
 * @returns Uint32Array of 32 addresses
 */
export function generateBankConflictAddresses(stride: number): Uint32Array {
  const addresses = new Uint32Array(WARP_SIZE);
  for (let i = 0; i < WARP_SIZE; i++) {
    addresses[i] = i * stride;
  }
  return addresses;
}

/**
 * Generate broadcast addresses where all 32 threads access the same address.
 * This triggers the hardware broadcast mechanism with zero conflict cost.
 *
 * @param address - The shared address all threads access
 * @returns Uint32Array of 32 identical addresses
 */
export function generateBroadcastAddresses(address: number): Uint32Array {
  const addresses = new Uint32Array(WARP_SIZE);
  addresses.fill(address);
  return addresses;
}

/**
 * Generate conflict-free addresses where thread i accesses address i.
 * Each thread maps to a distinct bank (bank = i % 32), which is optimal.
 *
 * @returns Uint32Array of 32 addresses (0, 1, 2, ..., 31)
 */
export function generateConflictFreeAddresses(): Uint32Array {
  const addresses = new Uint32Array(WARP_SIZE);
  for (let i = 0; i < WARP_SIZE; i++) {
    addresses[i] = i;
  }
  return addresses;
}
