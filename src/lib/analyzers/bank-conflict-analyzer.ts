// Bank Conflict Analyzer
// Detects shared memory bank conflicts from thread access patterns.
// Shared memory is organized into 32 banks; bank = address % 32.

/**
 * Result of bank conflict analysis for a warp's shared memory access.
 */
export interface BankConflictResult {
  /** N-way conflict degree: maximum number of threads accessing the same bank. */
  conflictDegree: number;
  /** True when all 32 addresses are identical (broadcast read, zero conflict cost). */
  isBroadcast: boolean;
  /** True when all 32 threads map to distinct banks (no conflicts). */
  isConflictFree: boolean;
  /** Map from bank number (0-31) to array of thread indices accessing that bank. */
  bankAccessMap: Map<number, number[]>;
}

/**
 * Analyzes shared memory bank conflicts for a warp of 32 threads.
 *
 * GPU shared memory is divided into 32 banks. When multiple threads in a warp
 * access the same bank simultaneously, the accesses are serialized, causing
 * a bank conflict. The conflict degree indicates how many serial accesses
 * are needed (N-way conflict = N serial accesses).
 *
 * Special case: if all threads access the exact same address, hardware
 * performs a broadcast read with zero conflict cost.
 */
export class BankConflictAnalyzer {
  static readonly NUM_BANKS = 32;
  static readonly WARP_SIZE = 32;

  /**
   * Compute bank conflicts for 32 thread addresses accessing shared memory.
   *
   * @param threadAddresses - Uint32Array of exactly 32 addresses (one per thread)
   * @returns BankConflictResult with conflict analysis
   * @throws Error if input is not exactly 32 addresses
   */
  static analyze(threadAddresses: Uint32Array): BankConflictResult {
    if (threadAddresses.length !== BankConflictAnalyzer.WARP_SIZE) {
      throw new Error(
        `Expected exactly ${BankConflictAnalyzer.WARP_SIZE} thread addresses, got ${threadAddresses.length}`
      );
    }

    // Build the bank access map: bank -> thread indices
    const bankAccessMap = new Map<number, number[]>();
    for (let i = 0; i < BankConflictAnalyzer.NUM_BANKS; i++) {
      bankAccessMap.set(i, []);
    }

    for (let threadIdx = 0; threadIdx < BankConflictAnalyzer.WARP_SIZE; threadIdx++) {
      const address = threadAddresses[threadIdx];
      const bank = address % BankConflictAnalyzer.NUM_BANKS;
      bankAccessMap.get(bank)!.push(threadIdx);
    }

    // Detect broadcast: all 32 addresses are identical
    const firstAddress = threadAddresses[0];
    let isBroadcast = true;
    for (let i = 1; i < BankConflictAnalyzer.WARP_SIZE; i++) {
      if (threadAddresses[i] !== firstAddress) {
        isBroadcast = false;
        break;
      }
    }

    // Compute conflict degree: max threads accessing any single bank
    let conflictDegree = 0;
    for (const [, threads] of bankAccessMap) {
      if (threads.length > conflictDegree) {
        conflictDegree = threads.length;
      }
    }

    // Conflict-free: all 32 threads map to distinct banks (each bank has at most 1 access)
    const isConflictFree = conflictDegree <= 1;

    return {
      conflictDegree,
      isBroadcast,
      isConflictFree,
      bankAccessMap,
    };
  }
}
