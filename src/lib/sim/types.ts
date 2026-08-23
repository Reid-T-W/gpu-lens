// Core simulation data model types for GPU Explorer
// Defines all interfaces for kernel definitions, architecture profiles,
// simulation state, memory hierarchy, and events.

// --- Operand Types (discriminated union) ---

export interface RegisterOperand {
  type: "register";
  index: number;
}

export interface ImmediateOperand {
  type: "immediate";
  value: number;
}

export interface MemoryOperand {
  type: "memory";
  baseRegister: number;
  offset: number;
}

export type Operand = RegisterOperand | ImmediateOperand | MemoryOperand;

// --- OpCode ---

export type OpCode = "LOAD" | "STORE" | "ADD" | "MUL" | "BRANCH" | "SYNC" | "NOP";

// --- Instruction ---

export interface Instruction {
  index: number;
  opcode: OpCode;
  operands: Operand[];
  isBranch: boolean;
  branchCondition?: string;
  /**
   * 0-indexed line within the kernel's `source` listing that this instruction
   * corresponds to. Used to drive the code-highlight in the UI.
   */
  sourceLine?: number;
  /** For BRANCH instructions: the instruction index where Path B (FALSE path) begins. */
  pathBStartIndex?: number;
}

// --- Kernel and Launch Configuration ---

export interface KernelDefinition {
  id: string;
  name: string;
  source: string; // Pseudo-C kernel source
  instructions: Instruction[];
}

export interface LaunchParams {
  gridSize: number;   // 1-65535
  blockSize: number;  // 1-1024, multiple of 32
}

// --- Architecture Profile ---

export interface ArchitectureProfile {
  id: string;
  name: string;
  smCount: number;
  warpSize: number; // always 32 for MVP
  maxThreadsPerBlock: number;
  registerFileSize: number; // KB
  sharedMemorySize: number; // KB
  l1CacheSize: number; // KB
  l2CacheSize: number; // KB
  memoryBandwidth: number; // GB/s
  computeCapability: string;
  peakFlops: number; // TFLOPS
  tags: Record<string, "universal" | "vendor-specific">;
}

// --- Simulation Config ---

export interface SimConfig {
  kernel: KernelDefinition;
  launchParams: LaunchParams;
  architectureProfile: ArchitectureProfile;
}

// --- Thread State ---

export interface ThreadState {
  id: number; // 0-31 within warp
  globalId: number;
  registers: Float64Array; // up to 16 registers
  state: "active" | "inactive" | "masked" | "diverged" | "completed";
  lastInstruction: number;
  recentAddresses: number[]; // up to 8 most recent
}

// --- Warp State ---

export interface WarpState {
  id: number;
  blockId: number;
  threads: ThreadState[];
  activeMask: number; // 32-bit bitmask
  pc: number; // program counter (instruction index)
  status: "executing" | "stalled" | "completed" | "diverged";
  stallReason?: "memory" | "sync" | "dependency";
}

// --- Shared Memory ---

export interface SharedMemoryBank {
  id: number; // 0-31
  data: ArrayBuffer;
  accessingThreads: number[]; // thread IDs accessing this bank
}

export interface SharedMemoryState {
  banks: SharedMemoryBank[];
}

// --- Block State ---

export interface BlockState {
  id: number;
  smId: number;
  warps: WarpState[];
  sharedMemory: SharedMemoryState;
}

// --- Grid State ---

export interface GridState {
  blocks: BlockState[];
}

// --- Cache State ---

export interface CacheLine {
  tag: number;
  state: "empty" | "valid" | "hit" | "miss" | "evicted";
  data: ArrayBuffer;
  lastAccess: number; // cycle
}

export interface CacheState {
  lines: CacheLine[];
  hits: number;
  misses: number;
  hitRate: number;
}

// --- VRAM State ---

export interface VRAMState {
  capacity: number; // bytes
  data: ArrayBuffer;
}

// --- Memory Hierarchy State ---

export interface MemoryHierarchyState {
  l1Cache: CacheState;
  l2Cache: CacheState;
  vram: VRAMState;
}

// --- Simulation State (immutable snapshots) ---

export interface SimState {
  cycle: number;
  grid: GridState;
  memoryHierarchy: MemoryHierarchyState;
  completed: boolean;
}
