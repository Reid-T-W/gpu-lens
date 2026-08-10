/**
 * Coalescing Analyzer for GPU Explorer.
 * Computes memory transaction efficiency for 32 thread addresses within a warp.
 *
 * A memory transaction covers a 128-byte aligned segment.
 * Threads whose addresses fall within the same segment share a single transaction.
 * Fully coalesced access (all 32 threads in one segment) = 1 transaction.
 */

// --- Result Interfaces ---

export interface MemoryTransaction {
  /** 128-byte aligned start address of this transaction's segment */
  segmentStart: number;
  /** Thread indices (0-31) that access addresses within this segment */
  threadIndices: number[];
}

export interface CoalescingResult {
  /** Number of distinct 128-byte transactions required */
  transactionCount: number;
  /** Minimum possible transactions (always 1 for 32 × 4-byte elements fitting in 128 bytes) */
  minTransactions: number;
  /** Efficiency percentage: (minTransactions / transactionCount) * 100 */
  efficiency: number;
  /** Details of each memory transaction */
  transactions: MemoryTransaction[];
}

// --- Constants ---

/** Size of a memory transaction segment in bytes */
const SEGMENT_SIZE = 128;

// --- Analyzer ---

export const CoalescingAnalyzer = {
  /**
   * Compute memory transactions for 32 thread addresses within a warp.
   *
   * @param threadAddresses - Uint32Array of exactly 32 addresses, one per thread lane
   * @returns CoalescingResult with transaction count, efficiency, and per-transaction details
   * @throws Error if input is not exactly 32 addresses
   */
  analyze(threadAddresses: Uint32Array): CoalescingResult {
    if (threadAddresses.length !== 32) {
      throw new Error(
        `Expected exactly 32 thread addresses, got ${threadAddresses.length}`
      );
    }

    // Group thread indices by their 128-byte aligned segment
    const segmentMap = new Map<number, number[]>();

    for (let threadIdx = 0; threadIdx < 32; threadIdx++) {
      const address = threadAddresses[threadIdx];
      const segmentStart = Math.floor(address / SEGMENT_SIZE) * SEGMENT_SIZE;

      if (!segmentMap.has(segmentStart)) {
        segmentMap.set(segmentStart, []);
      }
      segmentMap.get(segmentStart)!.push(threadIdx);
    }

    // Build transactions array sorted by segment start address
    const transactions: MemoryTransaction[] = [];
    const sortedSegments = [...segmentMap.keys()].sort((a, b) => a - b);

    for (const segmentStart of sortedSegments) {
      transactions.push({
        segmentStart,
        threadIndices: segmentMap.get(segmentStart)!,
      });
    }

    const transactionCount = transactions.length;

    // minTransactions = 1 because 32 × 4-byte elements = 128 bytes fits in one segment
    const minTransactions = 1;

    // Efficiency: ratio of minimum to actual transactions
    const efficiency = (minTransactions / transactionCount) * 100;

    return {
      transactionCount,
      minTransactions,
      efficiency,
      transactions,
    };
  },
};
