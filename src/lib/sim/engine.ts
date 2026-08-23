/**
 * Simulation Engine for GPU Explorer.
 * Deterministic, pure execution of GPU kernels producing EventLogs.
 * Identical inputs ALWAYS produce identical outputs.
 */

import type {
  SimConfig,
  SimState,
  GridState,
  BlockState,
  WarpState,
  ThreadState,
  MemoryHierarchyState,
  CacheState,
  CacheLine,
  SharedMemoryState,
  SharedMemoryBank,
  VRAMState,
  Instruction,
} from "./types";

import type {
  SimEvent,
  SimEventType,
  EventLog,
  InstructionIssueDetails,
  MemoryRequestDetails,
  CacheAccessDetails,
  DataMovementDetails,
  WarpStateChangeDetails,
  RegisterWriteDetails,
  RegisterReadDetails,
  ALUExecuteDetails,
} from "./events";

import { validateSimConfig, type ValidationError } from "./schemas";

// --- Constants ---

/** L1 cache hit latency in cycles */
const L1_HIT_LATENCY = 1;
/** L1 miss / L2 hit latency in cycles */
const L2_HIT_LATENCY = 10;
/** VRAM access latency in cycles */
const VRAM_LATENCY = 100;
/** Cache line size in bytes */
const CACHE_LINE_SIZE = 128;
/** Number of L1 cache lines */
const L1_CACHE_LINES = 64;
/** Number of L2 cache lines */
const L2_CACHE_LINES = 64;
/** VRAM size in bytes */
const VRAM_SIZE = 1024 * 1024; // 1MB for simulation
/** Warp size (threads per warp) */
const WARP_SIZE = 32;
/** Max simulation cycles to prevent runaway */
const MAX_CYCLES = 100000;

// --- Validation Result ---

export interface ValidationResult {
  valid: boolean;
  errors: ValidationError[];
}

// --- Simulation Engine Interface ---

export interface SimulationEngine {
  /** Initialize simulation from validated config. Pure, deterministic. */
  init(config: SimConfig): SimState;

  /** Execute one cycle, returning new state + emitted events. Pure function. */
  step(state: SimState, config: SimConfig): { nextState: SimState; events: SimEvent[] };

  /** Run full simulation to completion, returning complete EventLog. */
  runToCompletion(config: SimConfig): EventLog;

  /** Validate launch parameters against architecture limits. */
  validateConfig(config: SimConfig): ValidationResult;
}

// --- Internal Helper: Deterministic Event ID Counter ---

interface EngineContext {
  nextEventId: number;
  cycle: number;
  config: SimConfig;
  /**
   * 0-indexed source line of the instruction currently being executed.
   * Set by processWarpCycle before any event is emitted so that every event
   * carries the line it originated from.
   */
  sourceLine?: number;
}

// --- Helper Functions ---

function createEmptyCacheLine(_index: number): CacheLine {
  return {
    tag: -1,
    state: "empty",
    data: new ArrayBuffer(CACHE_LINE_SIZE),
    lastAccess: 0,
  };
}

function createL1Cache(): CacheState {
  return {
    lines: Array.from({ length: L1_CACHE_LINES }, (_, i) => createEmptyCacheLine(i)),
    hits: 0,
    misses: 0,
    hitRate: 0,
  };
}

function createL2Cache(): CacheState {
  return {
    lines: Array.from({ length: L2_CACHE_LINES }, (_, i) => createEmptyCacheLine(i)),
    hits: 0,
    misses: 0,
    hitRate: 0,
  };
}

function createVRAM(): VRAMState {
  return {
    capacity: VRAM_SIZE,
    data: new ArrayBuffer(VRAM_SIZE),
  };
}

function createSharedMemoryState(): SharedMemoryState {
  const banks: SharedMemoryBank[] = Array.from({ length: 32 }, (_, i) => ({
    id: i,
    data: new ArrayBuffer(128),
    accessingThreads: [],
  }));
  return { banks };
}

function createThread(localId: number, globalId: number): ThreadState {
  return {
    id: localId,
    globalId,
    registers: new Float64Array(16),
    state: "active",
    lastInstruction: -1,
    recentAddresses: [],
  };
}

function createWarp(
  warpId: number,
  blockId: number,
  globalThreadOffset: number,
  totalThreads: number
): WarpState {
  const threads: ThreadState[] = [];
  for (let i = 0; i < WARP_SIZE; i++) {
    const globalId = globalThreadOffset + i;
    const thread = createThread(i, globalId);
    // Mark threads beyond total as inactive
    if (globalId >= totalThreads) {
      thread.state = "inactive";
    }
    threads.push(thread);
  }

  // Active mask: bit set for each active thread
  let activeMask = 0;
  for (let i = 0; i < WARP_SIZE; i++) {
    if (threads[i].state === "active") {
      activeMask |= (1 << i);
    }
  }

  return {
    id: warpId,
    blockId,
    threads,
    activeMask: activeMask >>> 0, // ensure unsigned
    pc: 0,
    status: "executing",
  };
}

function createBlock(
  blockId: number,
  smId: number,
  blockSize: number,
  totalThreads: number,
  globalBlockOffset: number
): BlockState {
  const warpsPerBlock = Math.ceil(blockSize / WARP_SIZE);
  const warps: WarpState[] = [];

  for (let w = 0; w < warpsPerBlock; w++) {
    const globalThreadOffset = globalBlockOffset + w * WARP_SIZE;
    warps.push(createWarp(w, blockId, globalThreadOffset, totalThreads));
  }

  return {
    id: blockId,
    smId,
    warps,
    sharedMemory: createSharedMemoryState(),
  };
}

function computeChecksum(events: SimEvent[], totalCycles: number): string {
  // Deterministic checksum: hash of event count + total cycles + event type sequence
  let hash = 0;
  hash = (hash * 31 + events.length) >>> 0;
  hash = (hash * 31 + totalCycles) >>> 0;
  for (const event of events) {
    // Simple hash of event type chars
    for (let i = 0; i < event.type.length; i++) {
      hash = (hash * 31 + event.type.charCodeAt(i)) >>> 0;
    }
    hash = (hash * 31 + event.cycle) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}

/**
 * Compute the memory address for a thread given a base register.
 * For the Vector Addition kernel, addresses are deterministic:
 * address = baseRegister * SEGMENT_SIZE + threadGlobalId * 4 (float size)
 */
function computeThreadAddress(baseRegister: number, threadGlobalId: number): number {
  const SEGMENT_SIZE = 65536; // Each vector occupies a separate memory segment
  return baseRegister * SEGMENT_SIZE + threadGlobalId * 4;
}

/**
 * Check if a memory access hits the L1 cache.
 * Uses the cache tag (address / CACHE_LINE_SIZE) for lookup.
 */
function checkL1Cache(
  cache: CacheState,
  address: number,
  cycle: number
): { hit: boolean; lineIndex: number } {
  const tag = Math.floor(address / CACHE_LINE_SIZE);
  // Check for hit
  for (let i = 0; i < cache.lines.length; i++) {
    if (cache.lines[i].state !== "empty" && cache.lines[i].tag === tag) {
      return { hit: true, lineIndex: i };
    }
  }
  // Miss: find empty line or LRU eviction
  let targetIndex = -1;
  let oldestAccess = Infinity;
  for (let i = 0; i < cache.lines.length; i++) {
    if (cache.lines[i].state === "empty") {
      targetIndex = i;
      break;
    }
    if (cache.lines[i].lastAccess < oldestAccess) {
      oldestAccess = cache.lines[i].lastAccess;
      targetIndex = i;
    }
  }
  return { hit: false, lineIndex: targetIndex };
}

/**
 * Check L2 cache for a given address.
 */
function checkL2Cache(
  cache: CacheState,
  address: number,
  cycle: number
): { hit: boolean; lineIndex: number } {
  const tag = Math.floor(address / CACHE_LINE_SIZE);
  for (let i = 0; i < cache.lines.length; i++) {
    if (cache.lines[i].state !== "empty" && cache.lines[i].tag === tag) {
      return { hit: true, lineIndex: i };
    }
  }
  let targetIndex = -1;
  let oldestAccess = Infinity;
  for (let i = 0; i < cache.lines.length; i++) {
    if (cache.lines[i].state === "empty") {
      targetIndex = i;
      break;
    }
    if (cache.lines[i].lastAccess < oldestAccess) {
      oldestAccess = cache.lines[i].lastAccess;
      targetIndex = i;
    }
  }
  return { hit: false, lineIndex: targetIndex };
}

/**
 * Determine how many 128-byte transactions are needed for a set of addresses.
 * Addresses within the same 128-byte segment share one transaction.
 */
function computeTransactionCount(addresses: number[]): {
  transactionCount: number;
  isCoalesced: boolean;
} {
  const segments = new Set<number>();
  for (const addr of addresses) {
    segments.add(Math.floor(addr / CACHE_LINE_SIZE));
  }
  const transactionCount = segments.size;
  return {
    transactionCount,
    isCoalesced: transactionCount === 1,
  };
}

// --- Utility ---

/**
 * Counts the number of set bits in a 32-bit integer.
 */
function popcount(n: number): number {
  let count = 0;
  let val = n >>> 0;
  while (val) { count += val & 1; val >>>= 1; }
  return count;
}

// --- Core Engine Step Logic ---

/**
 * Create an event with deterministic ID assignment.
 */
function createEvent(
  ctx: EngineContext,
  type: SimEventType,
  componentId: string,
  details: SimEvent["details"]
): SimEvent {
  return {
    id: ctx.nextEventId++,
    type,
    cycle: ctx.cycle,
    componentId,
    details,
    ...(ctx.sourceLine !== undefined ? { sourceLine: ctx.sourceLine } : {}),
  };
}

/**
 * Process a LOAD or STORE instruction for a warp.
 * Generates memory_request, cache_hit/miss, and data_movement events.
 */
function processMemoryInstruction(
  warp: WarpState,
  instruction: Instruction,
  ctx: EngineContext,
  memHierarchy: MemoryHierarchyState,
  events: SimEvent[],
  opcode: "LOAD" | "STORE"
): number {
  // Lane mask of the warp performing this access. Every event emitted below
  // describes work done on behalf of exactly these lanes, so it is threaded
  // into all of the emitted detail objects.
  const laneMask = warp.activeMask >>> 0;

  // Collect addresses from all active threads
  const addresses: number[] = [];
  const baseRegister =
    instruction.opcode === "LOAD"
      ? (instruction.operands[1] as { type: "memory"; baseRegister: number; offset: number }).baseRegister
      : (instruction.operands[0] as { type: "memory"; baseRegister: number; offset: number }).baseRegister;

  for (let t = 0; t < WARP_SIZE; t++) {
    if ((warp.activeMask & (1 << t)) !== 0) {
      const addr = computeThreadAddress(baseRegister, warp.threads[t].globalId);
      addresses.push(addr);
      // Track recent addresses
      warp.threads[t].recentAddresses.push(addr);
      if (warp.threads[t].recentAddresses.length > 8) {
        warp.threads[t].recentAddresses.shift();
      }
    }
  }

  if (addresses.length === 0) return L1_HIT_LATENCY;

  const { transactionCount, isCoalesced } = computeTransactionCount(addresses);

  // Memory request event
  const memRequestDetails: MemoryRequestDetails = {
    warpId: warp.id,
    addresses,
    transactionCount,
    isCoalesced,
    level: "l1",
    activeMask: laneMask,
    isStore: opcode === "STORE",
  };
  events.push(
    createEvent(ctx, "memory_request", `sm-block${warp.blockId}-warp${warp.id}`, memRequestDetails)
  );

  // Check L1 cache for each unique segment
  const uniqueSegments = [...new Set(addresses.map((a) => Math.floor(a / CACHE_LINE_SIZE)))];
  let latency = 0;

  for (const segment of uniqueSegments) {
    const representativeAddr = segment * CACHE_LINE_SIZE;
    const l1Result = checkL1Cache(memHierarchy.l1Cache, representativeAddr, ctx.cycle);

    if (l1Result.hit) {
      // L1 hit
      memHierarchy.l1Cache.hits++;
      memHierarchy.l1Cache.lines[l1Result.lineIndex].lastAccess = ctx.cycle;
      memHierarchy.l1Cache.lines[l1Result.lineIndex].state = "hit";

      const cacheDetails: CacheAccessDetails = {
        level: "l1",
        lineIndex: l1Result.lineIndex,
        isHit: true,
        evictionPolicy: "LRU",
        activeMask: laneMask,
        ...(opcode === "STORE" ? { isWriteAllocate: true } : {}),
      };
      events.push(createEvent(ctx, "cache_hit", `l1-line${l1Result.lineIndex}`, cacheDetails));
      latency = Math.max(latency, L1_HIT_LATENCY);
    } else {
      // L1 miss
      memHierarchy.l1Cache.misses++;
      const prevState = memHierarchy.l1Cache.lines[l1Result.lineIndex].state;
      const wasEviction = prevState !== "empty";

      const l1MissDetails: CacheAccessDetails = {
        level: "l1",
        lineIndex: l1Result.lineIndex,
        isHit: false,
        evictedLine: wasEviction ? l1Result.lineIndex : undefined,
        evictionPolicy: "LRU",
        activeMask: laneMask,
        ...(opcode === "STORE" ? { isWriteAllocate: true } : {}),
      };
      events.push(createEvent(ctx, "cache_miss", `l1-line${l1Result.lineIndex}`, l1MissDetails));

      if (wasEviction) {
        events.push(createEvent(ctx, "cache_eviction", `l1-line${l1Result.lineIndex}`, l1MissDetails));
      }

      // Check L2
      const l2Result = checkL2Cache(memHierarchy.l2Cache, representativeAddr, ctx.cycle);

      if (l2Result.hit) {
        // L2 hit
        memHierarchy.l2Cache.hits++;
        memHierarchy.l2Cache.lines[l2Result.lineIndex].lastAccess = ctx.cycle;
        memHierarchy.l2Cache.lines[l2Result.lineIndex].state = "hit";

        const l2HitDetails: CacheAccessDetails = {
          level: "l2",
          lineIndex: l2Result.lineIndex,
          isHit: true,
          evictionPolicy: "LRU",
          activeMask: laneMask,
          ...(opcode === "STORE" ? { isWriteAllocate: true } : {}),
        };
        events.push(createEvent(ctx, "cache_hit", `l2-line${l2Result.lineIndex}`, l2HitDetails));

        // Data movement: L2 → L1
        const dmDetails: DataMovementDetails = {
          source: "l2",
          destination: "l1",
          bytes: CACHE_LINE_SIZE,
          direction: "read",
          activeMask: laneMask,
          ...(opcode === "STORE" ? { isWriteAllocate: true } : {}),
        };
        events.push(createEvent(ctx, "data_movement", `l2-to-l1`, dmDetails));
        latency = Math.max(latency, L2_HIT_LATENCY);
      } else {
        // L2 miss → VRAM
        memHierarchy.l2Cache.misses++;

        const l2MissDetails: CacheAccessDetails = {
          level: "l2",
          lineIndex: l2Result.lineIndex,
          isHit: false,
          evictedLine: memHierarchy.l2Cache.lines[l2Result.lineIndex].state !== "empty"
            ? l2Result.lineIndex : undefined,
          evictionPolicy: "LRU",
          activeMask: laneMask,
          ...(opcode === "STORE" ? { isWriteAllocate: true } : {}),
        };
        events.push(createEvent(ctx, "cache_miss", `l2-line${l2Result.lineIndex}`, l2MissDetails));

        // Data movement: VRAM → L2 → L1
        const dmVramToL2: DataMovementDetails = {
          source: "vram",
          destination: "l2",
          bytes: CACHE_LINE_SIZE,
          direction: "read",
          activeMask: laneMask,
          ...(opcode === "STORE" ? { isWriteAllocate: true } : {}),
        };
        events.push(createEvent(ctx, "data_movement", `vram-to-l2`, dmVramToL2));

        const dmL2ToL1: DataMovementDetails = {
          source: "l2",
          destination: "l1",
          bytes: CACHE_LINE_SIZE,
          direction: "read",
          activeMask: laneMask,
          ...(opcode === "STORE" ? { isWriteAllocate: true } : {}),
        };
        events.push(createEvent(ctx, "data_movement", `l2-to-l1`, dmL2ToL1));
        latency = Math.max(latency, VRAM_LATENCY);

        // Fill L2 cache line
        memHierarchy.l2Cache.lines[l2Result.lineIndex] = {
          tag: Math.floor(representativeAddr / CACHE_LINE_SIZE),
          state: "valid",
          data: new ArrayBuffer(CACHE_LINE_SIZE),
          lastAccess: ctx.cycle,
        };
      }

      // Fill L1 cache line
      memHierarchy.l1Cache.lines[l1Result.lineIndex] = {
        tag: Math.floor(representativeAddr / CACHE_LINE_SIZE),
        state: "valid",
        data: new ArrayBuffer(CACHE_LINE_SIZE),
        lastAccess: ctx.cycle,
      };
    }
  }

  // Update hit rates
  const l1Total = memHierarchy.l1Cache.hits + memHierarchy.l1Cache.misses;
  memHierarchy.l1Cache.hitRate = l1Total > 0 ? (memHierarchy.l1Cache.hits / l1Total) * 100 : 0;
  const l2Total = memHierarchy.l2Cache.hits + memHierarchy.l2Cache.misses;
  memHierarchy.l2Cache.hitRate = l2Total > 0 ? (memHierarchy.l2Cache.hits / l2Total) * 100 : 0;

  return latency;
}

/**
 * Process an ALU instruction (ADD, MUL) for a warp.
 * Generates instruction_issue, register_read, alu_execute, and register_write events. Takes 1 cycle.
 */
function processALUInstruction(
  warp: WarpState,
  instruction: Instruction,
  ctx: EngineContext,
  events: SimEvent[]
): void {
  // Determine source and destination registers
  const dstReg = (instruction.operands[0] as { type: "register"; index: number }).index;
  const srcRegs: number[] = [];
  for (let i = 1; i < instruction.operands.length; i++) {
    const op = instruction.operands[i] as { type: string; index?: number };
    if (op.type === "register" && op.index !== undefined) srcRegs.push(op.index);
  }

  // instruction_issue
  const issueDetails: InstructionIssueDetails = {
    warpId: warp.id,
    instruction,
    activeMask: warp.activeMask,
  };
  events.push(
    createEvent(ctx, "instruction_issue", `sm-block${warp.blockId}-warp${warp.id}`, issueDetails)
  );

  // Register read
  const regReadDetails: RegisterReadDetails = {
    warpId: warp.id,
    registers: srcRegs,
    registerNames: srcRegs.map(r => `R${r}`),
    activeMask: warp.activeMask,
    destination: "alu",
  };
  events.push(createEvent(ctx, "register_read", `sm-block${warp.blockId}-warp${warp.id}`, regReadDetails));

  // ALU execute
  const aluDetails: ALUExecuteDetails = {
    warpId: warp.id,
    operation: instruction.opcode,
    sourceRegisters: srcRegs.map(r => `R${r}`),
    destinationRegister: `R${dstReg}`,
    activeMask: warp.activeMask,
  };
  events.push(createEvent(ctx, "alu_execute", `sm-block${warp.blockId}-warp${warp.id}`, aluDetails));

  // Simulate ALU operation on active threads
  for (let t = 0; t < WARP_SIZE; t++) {
    if ((warp.activeMask & (1 << t)) !== 0) {
      const thread = warp.threads[t];
      if (instruction.opcode === "ADD" && instruction.operands.length >= 3) {
        const dst = (instruction.operands[0] as { type: "register"; index: number }).index;
        const src1 = (instruction.operands[1] as { type: "register"; index: number }).index;
        const src2 = (instruction.operands[2] as { type: "register"; index: number }).index;
        thread.registers[dst] = thread.registers[src1] + thread.registers[src2];
      } else if (instruction.opcode === "MUL" && instruction.operands.length >= 3) {
        const dst = (instruction.operands[0] as { type: "register"; index: number }).index;
        const src1 = (instruction.operands[1] as { type: "register"; index: number }).index;
        const src2 = (instruction.operands[2] as { type: "register"; index: number }).index;
        thread.registers[dst] = thread.registers[src1] * thread.registers[src2];
      }
      thread.lastInstruction = instruction.index;
    }
  }

  // Register write (result)
  const regWriteDetails: RegisterWriteDetails = {
    warpId: warp.id,
    register: dstReg,
    registerName: `R${dstReg}`,
    activeMask: warp.activeMask,
    source: "alu",
  };
  events.push(createEvent(ctx, "register_write", `sm-block${warp.blockId}-warp${warp.id}`, regWriteDetails));
}

/**
 * Process one cycle for a single warp, executing the current instruction.
 * Returns the number of stall cycles this instruction causes.
 */
function processWarpCycle(
  warp: WarpState,
  instructions: Instruction[],
  ctx: EngineContext,
  memHierarchy: MemoryHierarchyState,
  events: SimEvent[]
): number {
  if (warp.status === "completed" || warp.pc >= instructions.length) {
    // Mark warp as completed
    if (warp.status !== "completed") {
      warp.status = "completed";
      for (const thread of warp.threads) {
        if (thread.state === "active") {
          thread.state = "completed";
        }
      }
    }
    return 0;
  }

  // Check if we need to switch from Path A to Path B mask
  const pathBStart = (warp as unknown as { _pathBStartPC?: number })._pathBStartPC;
  const falseMaskStored = (warp as unknown as { _falseMask?: number })._falseMask;

  if (pathBStart !== undefined && falseMaskStored !== undefined && warp.pc === pathBStart) {
    // Switch active mask from trueMask to falseMask for Path B
    warp.activeMask = falseMaskStored;

    // Update thread states
    for (let t = 0; t < 32; t++) {
      if ((falseMaskStored & (1 << t)) !== 0) {
        warp.threads[t].state = "active";
      } else {
        warp.threads[t].state = "masked";
      }
    }

    // Clean up the path switch metadata (only switch once)
    delete (warp as unknown as { _pathBStartPC?: number })._pathBStartPC;
    delete (warp as unknown as { _falseMask?: number })._falseMask;
  }

  const instruction = instructions[warp.pc];
  let stallCycles = 0;

  // Publish the source line of the instruction being executed so that every
  // event emitted below (via createEvent) carries the line it originated from.
  ctx.sourceLine = instruction?.sourceLine;

  switch (instruction.opcode) {
    case "LOAD":
    case "STORE": {
      // Issue instruction event
      const issueDetails: InstructionIssueDetails = {
        warpId: warp.id,
        instruction,
        activeMask: warp.activeMask,
      };
      events.push(
        createEvent(ctx, "instruction_issue", `sm-block${warp.blockId}-warp${warp.id}`, issueDetails)
      );

      // For STORE: emit register_read before memory access (the value being stored comes from a register)
      if (instruction.opcode === "STORE") {
        const srcReg = (instruction.operands[1] as { type: "register"; index: number }).index;
        const regReadDetails: RegisterReadDetails = {
          warpId: warp.id,
          registers: [srcReg],
          registerNames: [`R${srcReg}`],
          activeMask: warp.activeMask,
          destination: "l1",
        };
        events.push(createEvent(ctx, "register_read", `sm-block${warp.blockId}-warp${warp.id}`, regReadDetails));
      }

      // Process memory
      stallCycles = processMemoryInstruction(warp, instruction, ctx, memHierarchy, events, instruction.opcode as "LOAD" | "STORE");

      // Update thread state for LOAD (simulate putting data in register)
      if (instruction.opcode === "LOAD") {
        const dstReg = (instruction.operands[0] as { type: "register"; index: number }).index;
        const laneMask = warp.activeMask >>> 0;

        for (let t = 0; t < WARP_SIZE; t++) {
          if ((warp.activeMask & (1 << t)) !== 0) {
            // Deterministic value based on thread global ID
            warp.threads[t].registers[dstReg] = warp.threads[t].globalId * 1.0;
            warp.threads[t].lastInstruction = instruction.index;
          }
        }

        // Data movement: L1 → Register (the loaded value reaches the register file)
        const dmL1ToReg: DataMovementDetails = {
          source: "l1",
          destination: "register",
          bytes: popcount(laneMask) * 4,
          direction: "read",
          activeMask: laneMask,
        };
        events.push(createEvent(ctx, "data_movement", `l1-to-register`, dmL1ToReg));

        // Register write
        const regWriteDetails: RegisterWriteDetails = {
          warpId: warp.id,
          register: dstReg,
          registerName: `R${dstReg}`,
          activeMask: laneMask,
          source: "l1",
        };
        events.push(createEvent(ctx, "register_write", `sm-block${warp.blockId}-warp${warp.id}`, regWriteDetails));
      } else {
        // STORE: update lastInstruction
        const laneMask = warp.activeMask >>> 0;

        for (let t = 0; t < WARP_SIZE; t++) {
          if ((warp.activeMask & (1 << t)) !== 0) {
            warp.threads[t].lastInstruction = instruction.index;
          }
        }

        // Data movement: Register → L1 (the actual store write)
        const dmRegToL1: DataMovementDetails = {
          source: "register",
          destination: "l1",
          bytes: popcount(laneMask) * 4,
          direction: "write",
          activeMask: laneMask,
        };
        events.push(createEvent(ctx, "data_movement", `register-to-l1`, dmRegToL1));
      }
      break;
    }

    case "ADD":
    case "MUL":
      processALUInstruction(warp, instruction, ctx, events);
      stallCycles = 0; // ALU: 1 cycle (no stall beyond current cycle)
      break;

    case "SYNC": {
      // Check if we need to reconverge from divergence
      const savedMask = (warp as unknown as { _savedMask?: number })._savedMask;

      if (savedMask !== undefined) {
        // Reconverge: restore original mask
        warp.activeMask = savedMask;
        warp.status = "executing";
        delete (warp as unknown as { _savedMask?: number })._savedMask;

        // Restore all threads to active
        for (let t = 0; t < 32; t++) {
          if ((savedMask & (1 << t)) !== 0) {
            warp.threads[t].state = "active";
          }
        }

        // Emit warp_converge event
        const convergeDetails: WarpStateChangeDetails = {
          warpId: warp.id,
          previousState: "diverged",
          newState: "executing",
          activeMask: savedMask,
        };
        events.push(
          createEvent(ctx, "warp_converge", `sm-block${warp.blockId}-warp${warp.id}`, convergeDetails)
        );
      }

      // Normal sync barrier event
      const issueDetails: InstructionIssueDetails = {
        warpId: warp.id,
        instruction,
        activeMask: warp.activeMask,
      };
      events.push(
        createEvent(ctx, "instruction_issue", `sm-block${warp.blockId}-warp${warp.id}`, issueDetails)
      );
      events.push(
        createEvent(ctx, "sync_barrier", `sm-block${warp.blockId}`, {
          warpId: warp.id,
          previousState: "executing" as const,
          newState: "executing" as const,
          activeMask: warp.activeMask,
        })
      );
      break;
    }

    case "BRANCH": {
      // Issue the branch instruction
      const issueDetails: InstructionIssueDetails = {
        warpId: warp.id,
        instruction,
        activeMask: warp.activeMask,
      };
      events.push(
        createEvent(ctx, "instruction_issue", `sm-block${warp.blockId}-warp${warp.id}`, issueDetails)
      );

      // Evaluate divergence if branchCondition is present
      if (instruction.branchCondition) {
        // Evaluate the predicate per-thread to compute true/false masks
        let trueMask = 0;
        let falseMask = 0;

        for (let t = 0; t < 32; t++) {
          if ((warp.activeMask & (1 << t)) === 0) continue; // skip inactive lanes

          // Evaluate the condition for this thread
          let conditionResult = false;
          const condition = instruction.branchCondition;

          if (condition === "threadId < 16") {
            conditionResult = t < 16;
          } else if (condition === "always") {
            conditionResult = true;
          } else if (condition === "never") {
            conditionResult = false;
          } else {
            // Generic: try to parse "threadId < N" pattern
            const match = /threadId\s*<\s*(\d+)/.exec(condition);
            if (match) {
              conditionResult = t < parseInt(match[1], 10);
            }
          }

          if (conditionResult) {
            trueMask |= (1 << t);
          } else {
            falseMask |= (1 << t);
          }
        }

        trueMask = trueMask >>> 0;
        falseMask = falseMask >>> 0;

        // Check if divergence actually occurs
        const isDivergent = trueMask !== 0 && falseMask !== 0;

        if (isDivergent) {
          // Emit warp_diverge event
          const divergeDetails: WarpStateChangeDetails = {
            warpId: warp.id,
            previousState: "executing",
            newState: "diverged",
            activeMask: warp.activeMask,
            wastedSlots: 32 - popcount(trueMask), // wasted on first path
          };
          events.push(
            createEvent(ctx, "warp_diverge", `sm-block${warp.blockId}-warp${warp.id}`, divergeDetails)
          );

          // Save the original active mask for reconvergence
          const savedMask = warp.activeMask;

          // Execute TRUE path with trueMask
          warp.activeMask = trueMask;
          warp.status = "diverged";

          // Mark threads accordingly
          for (let t = 0; t < 32; t++) {
            if ((trueMask & (1 << t)) !== 0) {
              warp.threads[t].state = "active";
            } else if ((falseMask & (1 << t)) !== 0) {
              warp.threads[t].state = "masked";
            }
          }

          // NOTE: The engine will continue executing subsequent instructions
          // with the split mask. The reconvergence happens at the SYNC instruction.
          // For now, we just set the mask and let the normal instruction flow continue.
          // The SYNC handler will restore the full mask.

          // Store the saved mask on the warp for reconvergence
          (warp as unknown as { _savedMask?: number })._savedMask = savedMask;

          // Store path boundary metadata for mask switching
          (warp as unknown as { _falseMask?: number })._falseMask = falseMask;
          (warp as unknown as { _pathBStartPC?: number })._pathBStartPC = instruction.pathBStartIndex ?? (warp.pc + 4);
        }
      }
      break;
    }

    case "NOP": {
      const issueDetails: InstructionIssueDetails = {
        warpId: warp.id,
        instruction,
        activeMask: warp.activeMask,
      };
      events.push(
        createEvent(ctx, "instruction_issue", `sm-block${warp.blockId}-warp${warp.id}`, issueDetails)
      );
      break;
    }
  }

  // Advance program counter
  warp.pc++;

  // Check if warp completed all instructions
  if (warp.pc >= instructions.length) {
    warp.status = "completed";
    for (const thread of warp.threads) {
      if (thread.state === "active") {
        thread.state = "completed";
      }
    }
  }

  return stallCycles;
}

// --- SimulationEngine Implementation ---

export const simulationEngine: SimulationEngine = {
  validateConfig(config: SimConfig): ValidationResult {
    const result = validateSimConfig(config);
    if (!result.ok) {
      return { valid: false, errors: result.errors };
    }

    // Additional architecture-specific checks
    const errors: ValidationError[] = [];
    const { launchParams, architectureProfile } = config;

    if (launchParams.blockSize > architectureProfile.maxThreadsPerBlock) {
      errors.push({
        field: "launchParams.blockSize",
        message: `Block size ${launchParams.blockSize} exceeds architecture limit of ${architectureProfile.maxThreadsPerBlock} max threads per block`,
        code: "architecture_limit_exceeded",
        constraint: {
          type: "max",
          value: architectureProfile.maxThreadsPerBlock,
        },
      });
    }

    if (errors.length > 0) {
      return { valid: false, errors };
    }

    return { valid: true, errors: [] };
  },

  init(config: SimConfig): SimState {
    const { launchParams, architectureProfile } = config;
    const totalThreads = launchParams.gridSize * launchParams.blockSize;
    const numBlocks = launchParams.gridSize;
    const smCount = architectureProfile.smCount;

    // Create blocks assigned to SMs in round-robin
    const blocks: BlockState[] = [];
    for (let b = 0; b < numBlocks; b++) {
      const smId = b % smCount;
      const globalBlockOffset = b * launchParams.blockSize;
      blocks.push(
        createBlock(b, smId, launchParams.blockSize, totalThreads, globalBlockOffset)
      );
    }

    const grid: GridState = { blocks };

    const memoryHierarchy: MemoryHierarchyState = {
      l1Cache: createL1Cache(),
      l2Cache: createL2Cache(),
      vram: createVRAM(),
    };

    return {
      cycle: 0,
      grid,
      memoryHierarchy,
      completed: false,
    };
  },

  step(state: SimState, config: SimConfig): { nextState: SimState; events: SimEvent[] } {
    if (state.completed) {
      return { nextState: state, events: [] };
    }

    const events: SimEvent[] = [];
    const ctx: EngineContext = {
      nextEventId: state.cycle * 1000, // Deterministic ID based on cycle
      cycle: state.cycle,
      config,
    };

    const instructions = config.kernel.instructions;
    const smCount = config.architectureProfile.smCount;

    // Group blocks by SM for round-robin warp scheduling
    const smBlocks: Map<number, BlockState[]> = new Map();
    for (const block of state.grid.blocks) {
      if (!smBlocks.has(block.smId)) {
        smBlocks.set(block.smId, []);
      }
      smBlocks.get(block.smId)!.push(block);
    }

    // Process one warp per SM this cycle (round-robin among active warps)
    let anyActive = false;

    for (let sm = 0; sm < smCount; sm++) {
      const blocks = smBlocks.get(sm);
      if (!blocks) continue;

      // Collect all active warps in this SM
      const activeWarps: { warp: WarpState; block: BlockState }[] = [];
      for (const block of blocks) {
        for (const warp of block.warps) {
          if (warp.status !== "completed") {
            activeWarps.push({ warp, block });
          }
        }
      }

      if (activeWarps.length === 0) continue;
      anyActive = true;

      // Round-robin: select warp based on cycle
      const selectedIndex = state.cycle % activeWarps.length;
      const { warp } = activeWarps[selectedIndex];

      processWarpCycle(warp, instructions, ctx, state.memoryHierarchy, events);
    }

    // Check if simulation is complete (all warps completed)
    const allCompleted = state.grid.blocks.every((block) =>
      block.warps.every((warp) => warp.status === "completed")
    );

    const nextState: SimState = {
      cycle: state.cycle + 1,
      grid: state.grid,
      memoryHierarchy: state.memoryHierarchy,
      completed: allCompleted || !anyActive,
    };

    return { nextState, events };
  },

  runToCompletion(config: SimConfig): EventLog {
    // Validate config first
    const validation = this.validateConfig(config);
    if (!validation.valid) {
      throw new Error(
        `Invalid configuration: ${validation.errors.map((e) => `${e.field}: ${e.message}`).join("; ")}`
      );
    }

    let state = this.init(config);
    const allEvents: SimEvent[] = [];
    let eventIdCounter = 0;

    while (!state.completed && state.cycle < MAX_CYCLES) {
      const { nextState, events } = this.step(state, config);

      // Re-number events with globally unique sequential IDs
      for (const event of events) {
        event.id = eventIdCounter++;
      }

      allEvents.push(...events);
      state = nextState;
    }

    const totalCycles = state.cycle;
    const checksum = computeChecksum(allEvents, totalCycles);

    return {
      events: allEvents,
      totalCycles,
      config,
      checksum,
    };
  },
};
