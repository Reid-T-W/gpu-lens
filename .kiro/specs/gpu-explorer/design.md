# GPU Explorer — Technical Design Document

## Overview

GPU Explorer is an interactive educational web application that enables learners to visually explore GPU architecture through deterministic simulations with progressive disclosure. The application provides a desktop laboratory-style interface where users can run GPU kernel simulations, observe execution at multiple abstraction levels, and learn through guided experiments.

### Design Goals

1. **Determinism**: Identical inputs always produce identical simulation outputs
2. **Separation of Concerns**: Simulation logic is fully decoupled from rendering
3. **Progressive Complexity**: Users start simple and drill down on demand
4. **Performance**: UI remains responsive during heavy simulation computation
5. **Accessibility**: Full keyboard navigation, screen reader support, reduced motion

### Scope

The MVP delivers a single Vector Addition kernel with four guided experiments (Memory Coalescing, Warp Divergence, Shared Memory Bank Conflicts, Occupancy), a 20-lesson learning path, and architecture comparison capabilities.

---

## Architecture

### High-Level System Architecture

```mermaid
graph TB
    subgraph Browser Main Thread
        UI[React UI Layer<br/>Next.js + shadcn/ui]
        State[Zustand State Store<br/>Simulation | UI | Playback slices]
        Viz[Visualization Renderer<br/>SVG/Canvas]
    end

    subgraph Web Worker
        Sim[Simulation Engine]
        Analyzers[Analysis Modules]
    end

    UI -->|dispatch actions| State
    State -->|subscribe| UI
    State -->|subscribe| Viz
    State <-->|postMessage| Sim
    Sim --> Analyzers
    Sim -->|EventLog + snapshots| State
```

### Layer Responsibilities

| Layer | Responsibility | Thread |
|-------|---------------|--------|
| React UI Layer | Panel layout, user input, playback controls, learning path | Main |
| Zustand State Store | Single source of truth for all app state | Main |
| Visualization Renderer | SVG/Canvas rendering of GPU components and animations | Main |
| Simulation Engine | Deterministic kernel execution, event log generation | Worker |
| Analysis Modules | Coalescing, divergence, bank conflicts, occupancy, perf analysis | Worker |

### Communication Protocol

The main thread and Web Worker communicate via structured messages:

```mermaid
sequenceDiagram
    participant UI as Main Thread
    participant W as Web Worker

    UI->>W: { type: "INIT_SIMULATION", payload: SimConfig }
    W-->>UI: { type: "SIMULATION_READY", payload: { totalEvents: number } }
    UI->>W: { type: "RUN_SIMULATION" }
    W-->>UI: { type: "EVENT_BATCH", payload: SimEvent[] }
    W-->>UI: { type: "SIMULATION_COMPLETE", payload: EventLog }
    UI->>W: { type: "ANALYZE_PERFORMANCE", payload: EventLog }
    W-->>UI: { type: "ANALYSIS_RESULT", payload: Bottleneck[] }
```

### Data Flow

1. User configures kernel + launch parameters → validated by Zod schemas
2. Configuration sent to Web Worker via `postMessage`
3. Simulation Engine executes deterministically, producing an `EventLog`
4. `EventLog` transferred back to main thread, stored in Zustand
5. Playback Controller indexes into `EventLog` to drive visualization state
6. Visualization Renderer reads current state slice and renders SVG/Canvas

---

## Components and Interfaces

### Component Hierarchy

```mermaid
graph TD
    App[App Shell]
    App --> Layout[WorkspaceLayout]
    Layout --> EP[ExplorerPanel]
    Layout --> CV[CentralVisualization]
    Layout --> IP[InspectorPanel]
    Layout --> TL[TimelinePanel]

    CV --> ZoomCtrl[SemanticZoomController]
    CV --> GPURenderer[GPUComponentRenderer]
    CV --> AnimEngine[AnimationEngine]

    TL --> Playback[PlaybackController]
    TL --> EventTrack[EventTrack]

    subgraph "Analysis Views"
        CoalViz[CoalescingVisualization]
        DivViz[DivergenceVisualization]
        CacheViz[CacheVisualization]
        BankViz[BankConflictVisualization]
        OccViz[OccupancyVisualization]
        RoofViz[RooflineVisualization]
    end

    CV --> CoalViz
    CV --> DivViz
    CV --> CacheViz
    CV --> BankViz
    CV --> OccViz
    CV --> RoofViz
```

### Core Interfaces

#### Simulation Engine (Web Worker)

```typescript
// sim-worker.ts — Web Worker entry point
interface SimWorkerMessage {
  type: "INIT_SIMULATION" | "RUN_SIMULATION" | "STEP_TO" | "ANALYZE_PERFORMANCE";
  payload?: SimConfig | number | EventLog;
}

interface SimWorkerResponse {
  type: "SIMULATION_READY" | "EVENT_BATCH" | "SIMULATION_COMPLETE"
       | "ANALYSIS_RESULT" | "ERROR";
  payload?: SimReadyPayload | SimEvent[] | EventLog | Bottleneck[] | SimError;
}

interface SimulationEngine {
  /** Initialize simulation from validated config. Pure, deterministic. */
  init(config: SimConfig): SimState;

  /** Execute one cycle, returning new state + emitted events. Pure function. */
  step(state: SimState): { nextState: SimState; events: SimEvent[] };

  /** Run full simulation to completion, returning complete EventLog. */
  runToCompletion(config: SimConfig): EventLog;

  /** Validate launch parameters against architecture limits. */
  validateConfig(config: SimConfig): ValidationResult;
}
```

#### Analysis Modules

```typescript
interface CoalescingAnalyzer {
  /** Compute memory transactions for 32 thread addresses within a warp. */
  analyze(threadAddresses: Uint32Array): CoalescingResult;
}

interface CoalescingResult {
  transactionCount: number;
  minTransactions: number;
  efficiency: number; // percentage 0-100
  transactions: MemoryTransaction[];
}

interface DivergenceDetector {
  /** Identify branch divergence, compute active masks per path. */
  detect(warpState: WarpState, instruction: BranchInstruction): DivergenceResult;
}

interface DivergenceResult {
  isDiverged: boolean;
  activeMasks: Uint32Array[]; // one per execution path
  wastedSlots: number;
  reconvergencePoint: number; // instruction index
}

interface BankConflictAnalyzer {
  /** Compute bank conflicts for 32 thread addresses accessing shared memory. */
  analyze(threadAddresses: Uint32Array): BankConflictResult;
}

interface BankConflictResult {
  conflictDegree: number; // N-way conflict (max threads per bank)
  isBroadcast: boolean;
  isConflictFree: boolean;
  bankAccessMap: Map<number, number[]>; // bank -> thread indices
}

interface OccupancyCalculator {
  /** Compute occupancy given resource usage and architecture limits. */
  compute(params: OccupancyParams, profile: ArchitectureProfile): OccupancyResult;
}

interface OccupancyParams {
  registersPerThread: number;  // 1-255
  sharedMemoryPerBlock: number; // bytes
  blockSize: number; // 32-1024, multiple of 32
}

interface OccupancyResult {
  achievedOccupancy: number; // ratio 0-1
  activeWarps: number;
  maxWarps: number;
  limitingFactor: "registers" | "shared_memory" | "block_size";
  warpLimitByRegisters: number;
  warpLimitBySharedMemory: number;
  warpLimitByBlockSize: number;
}
```

#### Playback Controller

```typescript
interface PlaybackController {
  /** Current position in the event log (0-indexed). */
  currentIndex: number;
  totalEvents: number;
  speed: PlaybackSpeed;
  status: "playing" | "paused";

  play(): void;
  pause(): void;
  stepForward(): void;
  stepBackward(): void;
  jumpTo(index: number): void;
  setSpeed(speed: PlaybackSpeed): void;
}

type PlaybackSpeed = 0.25 | 0.5 | 1 | 2 | 4;
```

#### Visualization Renderer

```typescript
interface VisualizationRenderer {
  /** Render GPU component tree at current zoom level. */
  render(state: VisualizationState): void;

  /** Transition to a specific zoom level with animation. */
  zoomTo(target: ComponentId, level: ZoomLevel): Promise<void>;

  /** Queue an animation for sequential playback. */
  queueAnimation(animation: SimAnimation): void;

  /** Get current semantic zoom level. */
  getCurrentZoomLevel(): ZoomLevel;
}

type ZoomLevel = "conceptual" | "execution" | "sm" | "memory";

interface SimAnimation {
  type: "data_movement" | "state_change";
  source: ComponentId;
  target?: ComponentId;
  duration: number; // ms, 200-2000
  path?: PathSegment[];
}
```

#### Guided Experiment Framework

```typescript
interface GuidedExperiment {
  id: string;
  name: string;
  learningObjective: string;
  description: string;
  kernel: KernelDefinition;
  defaultParams: ExperimentParams;
  parameterRanges: ParameterRange[];
  annotations: Annotation[];
}

interface ParameterRange {
  name: string;
  label: string;
  min: number;
  max: number;
  step: number;
  unit?: string;
}
```

### Key React Components

| Component | Purpose | State Dependencies |
|-----------|---------|-------------------|
| `WorkspaceLayout` | Four-panel resizable layout | UI slice (panel sizes) |
| `ExplorerPanel` | GPU hierarchy tree navigation | Simulation slice (architecture) |
| `InspectorPanel` | Selected element detail view | UI slice (selection), Simulation slice |
| `TimelinePanel` | Event timeline + playback | Playback slice, Simulation slice |
| `PlaybackControls` | Play/pause/step/speed UI | Playback slice |
| `GPUComponentRenderer` | SVG/Canvas GPU visualization | Simulation + Playback slices |
| `SemanticZoomController` | Zoom level management | UI slice (zoom level) |
| `GuidedExperimentView` | Experiment parameter controls | Simulation slice |
| `LearningPathView` | 20-lesson curriculum | Persisted local storage state |
| `RooflineChart` | Performance roofline visualization | Simulation slice (architecture) |

---

## Data Models

### Core Simulation Types

```typescript
// --- Kernel and Launch Configuration ---

interface KernelDefinition {
  id: string;
  name: string;
  source: string; // Pseudo-C kernel source
  instructions: Instruction[];
}

interface Instruction {
  index: number;
  opcode: OpCode;
  operands: Operand[];
  isBranch: boolean;
  branchCondition?: string;
}

type OpCode = "LOAD" | "STORE" | "ADD" | "MUL" | "BRANCH" | "SYNC" | "NOP";

interface LaunchParams {
  gridSize: number;   // 1-65535
  blockSize: number;  // 1-1024, multiple of 32
}

interface SimConfig {
  kernel: KernelDefinition;
  launchParams: LaunchParams;
  architectureProfile: ArchitectureProfile;
}

// --- Architecture Profile ---

interface ArchitectureProfile {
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
```

### Simulation State and Events

```typescript
// --- Simulation State (immutable snapshots) ---

interface SimState {
  cycle: number;
  grid: GridState;
  memoryHierarchy: MemoryHierarchyState;
  completed: boolean;
}

interface GridState {
  blocks: BlockState[];
}

interface BlockState {
  id: number;
  smId: number;
  warps: WarpState[];
  sharedMemory: SharedMemoryState;
}

interface WarpState {
  id: number;
  blockId: number;
  threads: ThreadState[];
  activeMask: number; // 32-bit bitmask
  pc: number; // program counter (instruction index)
  status: "executing" | "stalled" | "completed" | "diverged";
  stallReason?: "memory" | "sync" | "dependency";
}

interface ThreadState {
  id: number; // 0-31 within warp
  globalId: number;
  registers: Float64Array; // up to 16 registers
  state: "active" | "inactive" | "masked" | "diverged" | "completed";
  lastInstruction: number;
  recentAddresses: number[]; // up to 8 most recent
}

interface MemoryHierarchyState {
  l1Cache: CacheState;
  l2Cache: CacheState;
  vram: VRAMState;
}

interface CacheState {
  lines: CacheLine[];
  hits: number;
  misses: number;
  hitRate: number;
}

interface CacheLine {
  tag: number;
  state: "empty" | "valid" | "hit" | "miss" | "evicted";
  data: ArrayBuffer;
  lastAccess: number; // cycle
}

interface SharedMemoryState {
  banks: SharedMemoryBank[];
}

interface SharedMemoryBank {
  id: number; // 0-31
  data: ArrayBuffer;
  accessingThreads: number[]; // thread IDs accessing this bank
}
```

### Event Log

```typescript
// --- Event Types ---

type SimEventType =
  | "instruction_issue"
  | "memory_request"
  | "cache_hit"
  | "cache_miss"
  | "cache_eviction"
  | "warp_stall"
  | "warp_resume"
  | "warp_diverge"
  | "warp_converge"
  | "sync_barrier"
  | "bank_conflict"
  | "data_movement";

interface SimEvent {
  id: number;
  type: SimEventType;
  cycle: number; // integer, starts at 0
  componentId: string;
  details: EventDetails;
}

type EventDetails =
  | InstructionIssueDetails
  | MemoryRequestDetails
  | CacheAccessDetails
  | WarpStateChangeDetails
  | BankConflictDetails
  | DataMovementDetails;

interface InstructionIssueDetails {
  warpId: number;
  instruction: Instruction;
  activeMask: number;
}

interface MemoryRequestDetails {
  warpId: number;
  addresses: number[];
  transactionCount: number;
  isCoalesced: boolean;
  level: "l1" | "l2" | "vram";
}

interface CacheAccessDetails {
  level: "l1" | "l2";
  lineIndex: number;
  isHit: boolean;
  evictedLine?: number;
  evictionPolicy: "LRU";
}

interface WarpStateChangeDetails {
  warpId: number;
  previousState: WarpState["status"];
  newState: WarpState["status"];
  activeMask: number;
  wastedSlots?: number;
}

interface BankConflictDetails {
  bankId: number;
  conflictDegree: number;
  accessingThreads: number[];
  isBroadcast: boolean;
}

interface DataMovementDetails {
  source: MemoryLevel;
  destination: MemoryLevel;
  bytes: number;
  direction: "read" | "write";
}

type MemoryLevel = "register" | "l1" | "l2" | "memory_controller" | "vram";

// --- Complete Event Log ---

interface EventLog {
  events: SimEvent[];
  totalCycles: number;
  config: SimConfig;
  checksum: string; // determinism verification
}
```

### Zustand State Store

```typescript
// --- State Slices ---

interface SimulationSlice {
  config: SimConfig | null;
  eventLog: EventLog | null;
  stateSnapshots: Map<number, SimState>; // cycle -> snapshot for O(1) jump
  status: "idle" | "configuring" | "running" | "complete" | "error";
  error: string | null;

  // Actions
  initSimulation: (config: SimConfig) => void;
  runSimulation: () => void;
  resetSimulation: () => void;
}

interface UISlice {
  explorerPanelVisible: boolean;
  inspectorPanelVisible: boolean;
  panelSizes: { explorer: number; inspector: number; timeline: number };
  selectedEntityId: string | null;
  zoomLevel: ZoomLevel;
  zoomTarget: string | null;
  activeMode: "normal" | "what_happened" | "why_slow";
  activeExperiment: string | null;

  // Actions
  selectEntity: (id: string | null) => void;
  setZoomLevel: (level: ZoomLevel, target?: string) => void;
  togglePanel: (panel: "explorer" | "inspector") => void;
  resizePanel: (panel: string, size: number) => void;
  setMode: (mode: UISlice["activeMode"]) => void;
}

interface PlaybackSlice {
  currentIndex: number;
  totalEvents: number;
  speed: PlaybackSpeed;
  status: "playing" | "paused";
  isAtStart: boolean;
  isAtEnd: boolean;

  // Actions
  play: () => void;
  pause: () => void;
  stepForward: () => void;
  stepBackward: () => void;
  jumpTo: (index: number) => void;
  setSpeed: (speed: PlaybackSpeed) => void;
}

type AppState = SimulationSlice & UISlice & PlaybackSlice;
```

### Zod Validation Schemas

```typescript
import { z } from "zod";

const LaunchParamsSchema = z.object({
  gridSize: z.number().int().min(1).max(65535),
  blockSize: z.number().int().min(32).max(1024)
    .refine(v => v % 32 === 0, "Block size must be a multiple of 32"),
});

const ArchitectureProfileSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  smCount: z.number().int().positive(),
  warpSize: z.number().int().positive(),
  maxThreadsPerBlock: z.number().int().positive(),
  registerFileSize: z.number().positive(),
  sharedMemorySize: z.number().nonneg(),
  l1CacheSize: z.number().positive(),
  l2CacheSize: z.number().positive(),
  memoryBandwidth: z.number().positive(),
  computeCapability: z.string(),
  peakFlops: z.number().positive(),
  tags: z.record(z.enum(["universal", "vendor-specific"])),
});

const SimConfigSchema = z.object({
  kernel: KernelDefinitionSchema,
  launchParams: LaunchParamsSchema,
  architectureProfile: ArchitectureProfileSchema,
});

const SerializedStateSchema = z.object({
  version: z.literal(1),
  config: SimConfigSchema,
  eventLog: EventLogSchema.optional(),
  playbackPosition: z.number().int().nonneg().optional(),
});
```

### Learning Path Data Model

```typescript
interface Lesson {
  id: number; // 1-20
  title: string;
  conceptExplanation: string; // markdown content
  keyTerms: string[]; // 3-10 terms from Glossary
  linkedSimulation: string; // experiment or simulation ID
  preConfiguredParams: Partial<SimConfig>;
  prerequisiteId: number | null;
}

interface LearningProgress {
  completedLessons: number[]; // lesson IDs
  currentLesson: number;
  lastAccessedAt: string; // ISO date
}
```

### Performance Analysis Models

```typescript
interface Bottleneck {
  id: string;
  severity: number; // 0-1, higher = worse
  issueDescription: string;
  affectedComponents: string[];
  quantifiedImpact: string; // e.g., "35% of total cycles"
  suggestedOptimization: string;
  relatedEvents: number[]; // event indices
}

interface RooflinePoint {
  arithmeticIntensity: number; // FLOPS/byte
  achievedPerformance: number; // GFLOPS
  classification: "compute-bound" | "memory-bound";
  peakCompute: number; // GFLOPS
  peakBandwidth: number; // GB/s
  ridgePoint: number; // FLOPS/byte where roof meets bandwidth slope
}
```

---

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

<!-- Prework Analysis Summary:

Acceptance Criteria Testing Prework:

1.1 Panel layout rendering
  Thoughts: This is a UI rendering requirement about specific pixel proportions. Best tested as a snapshot/example test.
  Classification: EXAMPLE

1.2 Panel resize constraints
  Thoughts: This is about maintaining invariants during panel resize operations. For ANY resize operation, minimum sizes must be preserved and dividers must not cross. This varies with input (drag position, starting sizes). Property-testable.
  Classification: PROPERTY

1.3 Responsive collapse below 1024px
  Thoughts: This is a single threshold behavior. Example test.
  Classification: EXAMPLE

1.4 No gamer aesthetics
  Thoughts: Visual design constraint, not computationally testable.
  Classification: N/A

2.2 Parameter validation
  Thoughts: For ANY input to launch parameters, valid inputs should pass and invalid inputs should fail with appropriate errors. The input space is large (grid size 1-65535, block size 1-1024). We can generate random valid/invalid params and verify validation behavior.
  Classification: PROPERTY

2.3 Deterministic simulation
  Thoughts: For ANY valid configuration, running the simulation twice should produce identical event logs. This is a fundamental invariant. Very suitable for PBT.
  Classification: PROPERTY

2.4 Architecture limit exceeded error
  Thoughts: For ANY params exceeding architecture limits, a specific error identifying the violated constraint should be returned.
  Classification: PROPERTY

2.5 Empty/non-numeric validation
  Thoughts: Edge case of validation. Covered by 2.2 property.
  Classification: EDGE_CASE

3.2 Byte-identical EventLog
  Thoughts: Same as 2.3 - determinism property. For ANY identical inputs, outputs are identical.
  Classification: PROPERTY

3.3 Event_Log completeness
  Thoughts: For ANY completed simulation, the event log should contain entries for every instruction issue, memory transaction, etc. We can verify that all expected event types are present.
  Classification: PROPERTY

3.5 Error termination
  Thoughts: For ANY error condition, the engine terminates, discards partial log, and returns error. Edge case testing.
  Classification: EDGE_CASE

4.2 Step forward advances by one
  Thoughts: For ANY event log and current position, stepping forward should advance by exactly one event. This is an invariant that holds universally.
  Classification: PROPERTY

4.3 Step backward reverts by one
  Thoughts: For ANY event log and current position > 0, stepping backward should go back exactly one event.
  Classification: PROPERTY

4.6 Step forward at end = no-op
  Thoughts: Edge case of step-forward at boundary.
  Classification: EDGE_CASE

4.7 Step backward at start = no-op
  Thoughts: Edge case of step-backward at boundary.
  Classification: EDGE_CASE

7.1 Coalescing transaction computation
  Thoughts: For ANY set of 32 thread addresses, the coalescing analyzer should compute the correct number of 128-byte transactions. Fully coalesced = 1 transaction. The input space is huge (32 addresses). Pure function, highly suitable for PBT.
  Classification: PROPERTY

7.5 Efficiency metrics correctness
  Thoughts: For ANY coalescing result, efficiency = minTransactions / actualTransactions * 100. This is a metamorphic/invariant property.
  Classification: PROPERTY

9.1 Divergence detection active masks
  Thoughts: For ANY warp state and branch instruction, the divergence detector should produce valid active masks where the union of all masks equals the original active mask. Pure computation, suitable for PBT.
  Classification: PROPERTY

9.4 Wasted slots computation
  Thoughts: For ANY divergence result, wasted slots = sum of inactive lanes across diverged instructions. Derived from the active masks.
  Classification: PROPERTY

11.1 Bank conflict computation
  Thoughts: For ANY set of 32 thread addresses, bank conflicts should be correctly computed. Bank = address % 32. Pure function, large input space.
  Classification: PROPERTY

11.5 Broadcast detection
  Thoughts: For ANY set of 32 addresses that are all identical, report zero conflicts and broadcast. Special case of 11.1.
  Classification: EDGE_CASE (covered by 11.1 property)

12.1 Occupancy computation
  Thoughts: For ANY valid resource parameters and architecture profile, occupancy is computed correctly as active/max warps. Pure mathematical function with large input space.
  Classification: PROPERTY

12.6 Zero occupancy error
  Thoughts: For ANY params that result in zero occupancy, error should identify the constraint. Edge case.
  Classification: EDGE_CASE

13.2 Architecture constraint enforcement
  Thoughts: For ANY architecture profile and parameters exceeding its limits, the system should reject with specific constraint message. Property-testable.
  Classification: PROPERTY

14.4 Experiment parameter validation
  Thoughts: For ANY parameter value outside valid range, rejection should occur. Covered by general validation property.
  Classification: PROPERTY

16.1 Bottleneck identification thresholds
  Thoughts: For ANY event log, identified bottlenecks should each account for >15% execution time or >30% throughput deviation. Pure analysis of event data.
  Classification: PROPERTY

17.6 Learning progress persistence round-trip
  Thoughts: For ANY learning progress state, persisting to local storage and reading back should produce identical state. Round-trip property.
  Classification: PROPERTY

19.4 Deserialization failure handling
  Thoughts: For ANY invalid serialized state, deserialization should fail gracefully retaining current state.
  Classification: PROPERTY

20.1 Serialization precision
  Thoughts: For ANY config with floating-point values, serialized JSON should maintain 10 significant digits. Testable across random floats.
  Classification: PROPERTY

20.3 Serialization round-trip
  Thoughts: For ALL valid configs, serialize → deserialize → serialize produces byte-identical JSON. Classic round-trip property explicitly stated in requirements.
  Classification: PROPERTY

20.4 Invalid JSON error reporting
  Thoughts: For ANY malformed JSON or invalid config, error should identify the invalid field by full path.
  Classification: PROPERTY

20.5 Size limit rejection
  Thoughts: For ANY config exceeding 10MB, rejection with size error.
  Classification: EDGE_CASE

23.2 Roofline classification
  Thoughts: For ANY arithmetic intensity and architecture profile, the classification (compute-bound vs memory-bound) should be correct based on whether intensity is above or below the ridge point.
  Classification: PROPERTY

Consolidation Notes:
- 2.3 and 3.2 are the same determinism property → combine into one
- 7.1 and 7.5 are related but test different aspects (computation vs derived metric) → keep separate, but 7.5 is an invariant OF 7.1 results → combine
- 9.1 and 9.4 are related (mask computation and derived wasted slots) → combine into one comprehensive divergence property
- 4.2 and 4.3 are inverse operations on playback position → combine into round-trip/navigation property
- 2.2/2.4/13.2 all test validation rejection with specific error → combine into one validation property
- 14.4 is subsumed by general validation property
- 17.6 and 20.3 are both round-trip properties but for different data types → keep separate

Final consolidated properties:
1. Simulation Determinism (2.3, 3.2)
2. Configuration Serialization Round-Trip (20.3)
3. Launch Parameter Validation (2.2, 2.4, 13.2)
4. Coalescing Analysis Correctness (7.1, 7.5)
5. Divergence Detection Invariants (9.1, 9.4)
6. Bank Conflict Computation (11.1)
7. Occupancy Calculation (12.1)
8. Playback Navigation Consistency (4.2, 4.3)
9. Bottleneck Threshold Compliance (16.1)
10. Roofline Classification (23.2)
11. Learning Progress Persistence Round-Trip (17.6)
12. Deserialization Rejection Preserves State (19.4, 20.4)
13. Panel Resize Invariants (1.2)
-->

### Property 1: Simulation Determinism

*For any* valid `SimConfig` (kernel, launch parameters, architecture profile), executing the simulation engine twice with identical inputs SHALL produce byte-for-byte identical `EventLog` output, including the same event sequence, cycle counts, and component references.

**Validates: Requirements 2.3, 3.2**

### Property 2: Configuration Serialization Round-Trip

*For any* valid `SimConfig` object, serializing to JSON then deserializing back then serializing again SHALL produce byte-identical JSON output. Floating-point values SHALL be preserved to 10 significant digits.

**Validates: Requirements 20.1, 20.3**

### Property 3: Launch Parameter Validation Correctness

*For any* launch parameter input, the validation function SHALL accept all inputs where `gridSize` is in [1, 65535] and `blockSize` is in [32, 1024] and a multiple of 32 and within `ArchitectureProfile.maxThreadsPerBlock`, AND SHALL reject all inputs outside these bounds with an error message identifying the specific violated constraint.

**Validates: Requirements 2.2, 2.4, 13.2**

### Property 4: Coalescing Analysis Correctness

*For any* set of 32 thread addresses (as a `Uint32Array` of length 32), the `CoalescingAnalyzer` SHALL compute the correct number of 128-byte memory transactions where: (a) if all addresses fall within a single 128-byte segment the transaction count is 1, (b) the efficiency percentage equals `(minTransactions / transactionCount) * 100`, and (c) `minTransactions` is always ≤ `transactionCount`.

**Validates: Requirements 7.1, 7.5**

### Property 5: Divergence Detection Invariants

*For any* `WarpState` with a non-zero `activeMask` and any `BranchInstruction`, the `DivergenceDetector` SHALL produce active masks whose bitwise OR equals the original `activeMask` (no threads are created or destroyed), and the `wastedSlots` SHALL equal the sum of `(32 - popcount(mask))` across all diverged instruction executions.

**Validates: Requirements 9.1, 9.4**

### Property 6: Bank Conflict Computation Correctness

*For any* set of 32 thread addresses (as a `Uint32Array` of length 32), the `BankConflictAnalyzer` SHALL compute bank assignments as `address % 32`, the conflict degree as the maximum count of threads mapping to the same bank, report `isConflictFree = true` when all 32 threads map to distinct banks, and report `isBroadcast = true` with zero conflict cost when all 32 addresses are identical.

**Validates: Requirements 11.1, 11.5**

### Property 7: Occupancy Calculation Correctness

*For any* valid `OccupancyParams` (registers 1-255, shared memory 0 to profile max, block size 32-1024 multiples of 32) and any `ArchitectureProfile`, the `OccupancyCalculator` SHALL compute `achievedOccupancy` as `activeWarps / maxWarps` where `activeWarps = min(warpLimitByRegisters, warpLimitBySharedMemory, warpLimitByBlockSize)`, and `limitingFactor` SHALL identify the resource producing the minimum warp count.

**Validates: Requirements 12.1**

### Property 8: Playback Navigation Consistency

*For any* `EventLog` with N events and any valid position index `i` where `0 < i < N-1`, performing `stepForward` from position `i` SHALL result in position `i+1`, and performing `stepBackward` from position `i` SHALL result in position `i-1`. Additionally, for any position `i`, calling `stepForward` then `stepBackward` (or vice versa) SHALL return to the original position `i`.

**Validates: Requirements 4.2, 4.3**

### Property 9: Bottleneck Threshold Compliance

*For any* non-empty `EventLog`, every `Bottleneck` returned by the performance analyzer SHALL have either (a) an impact exceeding 15% of total execution cycles, or (b) a throughput deviation exceeding 30% from peak. The returned list SHALL be sorted by severity descending and contain at most 10 entries.

**Validates: Requirements 16.1**

### Property 10: Roofline Classification Correctness

*For any* `ArchitectureProfile` with valid `peakFlops` and `memoryBandwidth`, and *for any* arithmetic intensity value in [0.1, 1000], the classification SHALL be "memory-bound" when `intensity < ridgePoint` and "compute-bound" when `intensity >= ridgePoint`, where `ridgePoint = peakFlops / memoryBandwidth`.

**Validates: Requirements 23.2**

### Property 11: Learning Progress Persistence Round-Trip

*For any* valid `LearningProgress` object (containing completed lesson IDs as a subset of [1..20] and a current lesson in [1..20]), serializing to local storage and deserializing back SHALL produce an equivalent `LearningProgress` object with the same completed lessons and current position.

**Validates: Requirements 17.6**

### Property 12: Deserialization Rejection Preserves State

*For any* invalid serialized input (malformed JSON, schema-violating data, or data exceeding 10MB), deserialization SHALL fail without modifying the current application state, and the error message SHALL identify the specific invalid field by its full JSON path (e.g., `"config.launchParams.blockSize"`).

**Validates: Requirements 19.4, 20.4, 20.5**

### Property 13: Panel Resize Invariants

*For any* sequence of panel resize operations (dragging a divider to any position), the resulting layout SHALL satisfy: (a) Explorer and Inspector panels are each ≥ 200px, (b) Timeline is ≥ 150px, (c) no divider crosses another panel boundary, and (d) the sum of all panel widths equals the viewport width.

**Validates: Requirements 1.2**

---

## Error Handling

### Error Categories

| Category | Source | Handling Strategy |
|----------|--------|-------------------|
| Validation Error | User input (params, config) | Inline field-level errors via Zod, prevent submission |
| Simulation Error | Web Worker execution failure | Terminate within 1s, discard partial log, show error banner |
| Deserialization Error | Corrupted/invalid state snapshots | Reject snapshot, retain current state, show toast notification |
| Worker Communication Error | postMessage failure, worker crash | Restart worker, show "Simulation engine restarting" message |
| Architecture Constraint Error | Params exceed profile limits | Inline error identifying violated constraint field |
| Size Limit Error | Config > 10MB | Reject with size limit message |

### Error Flow

```mermaid
graph TD
    Input[User Input] --> Validate{Zod Validation}
    Validate -->|Pass| Engine[Simulation Engine]
    Validate -->|Fail| InlineErr[Inline Error Display]
    
    Engine -->|Success| EventLog[EventLog Produced]
    Engine -->|Error| Terminate[Terminate & Discard]
    Terminate --> ErrorBanner[Error Banner with Cause]
    
    Deserialize[Load Snapshot] --> Schema{Schema Check}
    Schema -->|Pass| Restore[Restore State]
    Schema -->|Fail| Reject[Reject & Retain Current]
    Reject --> Toast[Toast with Field Path]
```

### Validation Error Format

```typescript
interface ValidationError {
  field: string;       // Full JSON path, e.g., "config.launchParams.blockSize"
  message: string;     // Human-readable description
  code: string;        // Machine-readable error code
  constraint?: {
    type: "min" | "max" | "multiple" | "required" | "type";
    value: number | string;
  };
}

// Example Zod integration
function validateSimConfig(input: unknown): Result<SimConfig, ValidationError[]> {
  const result = SimConfigSchema.safeParse(input);
  if (!result.success) {
    return {
      ok: false,
      errors: result.error.issues.map(issue => ({
        field: issue.path.join("."),
        message: issue.message,
        code: issue.code,
      })),
    };
  }
  return { ok: true, data: result.data };
}
```

### Web Worker Error Recovery

```typescript
// Worker crash detection and restart
class SimWorkerManager {
  private worker: Worker | null = null;
  private restartAttempts = 0;
  private readonly maxRestarts = 3;

  /** Restart the worker after an unexpected termination. */
  handleWorkerError(error: ErrorEvent): void {
    this.worker?.terminate();
    this.worker = null;

    if (this.restartAttempts < this.maxRestarts) {
      this.restartAttempts++;
      this.worker = new Worker(new URL("./sim-worker.ts", import.meta.url));
      // Notify UI of restart
      useAppStore.getState().setSimStatus("idle");
      useAppStore.getState().showNotification("Simulation engine restarted.");
    } else {
      useAppStore.getState().setSimError("Simulation engine failed to recover. Please reload the page.");
    }
  }
}
```

### Simulation Timeout

```typescript
// 1-second timeout for unrecoverable errors (Requirement 3.5)
const SIMULATION_TIMEOUT_MS = 1000;

function runWithTimeout(worker: Worker, config: SimConfig): Promise<EventLog> {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      worker.terminate();
      reject(new Error("Simulation exceeded maximum execution time"));
    }, computeMaxDuration(config)); // Based on estimated complexity

    worker.onmessage = (e) => {
      if (e.data.type === "SIMULATION_COMPLETE") {
        clearTimeout(timeout);
        resolve(e.data.payload);
      } else if (e.data.type === "ERROR") {
        clearTimeout(timeout);
        reject(new Error(e.data.payload.message));
      }
    };
  });
}
```

---

## Testing Strategy

### Dual Testing Approach

This project uses a complementary combination of:
- **Property-based tests**: Verify universal correctness properties across randomized inputs (using `fast-check` with Vitest)
- **Unit tests**: Verify specific examples, edge cases, integration points, and error conditions

### Property-Based Testing Configuration

- **Library**: [fast-check](https://github.com/dubzzz/fast-check) integrated with Vitest
- **Minimum iterations**: 100 per property test
- **Coverage target**: 80% line coverage (Requirement 21.5)
- **Tag format**: `Feature: gpu-explorer, Property {N}: {description}`

Each correctness property from the design maps to exactly one property-based test:

| Property | Test File | Generator Strategy |
|----------|-----------|-------------------|
| P1: Simulation Determinism | `sim-engine.prop.test.ts` | Random valid SimConfigs with small grid sizes |
| P2: Serialization Round-Trip | `serialization.prop.test.ts` | Random SimConfigs including edge-case floats |
| P3: Validation Correctness | `validation.prop.test.ts` | Mix of valid/invalid params across full ranges |
| P4: Coalescing Analysis | `coalescing.prop.test.ts` | Random Uint32Array(32) with various patterns |
| P5: Divergence Detection | `divergence.prop.test.ts` | Random WarpStates + BranchInstructions |
| P6: Bank Conflicts | `bank-conflicts.prop.test.ts` | Random Uint32Array(32) addresses |
| P7: Occupancy Calculation | `occupancy.prop.test.ts` | Random OccupancyParams within valid ranges |
| P8: Playback Navigation | `playback.prop.test.ts` | Random EventLogs + random position indices |
| P9: Bottleneck Thresholds | `performance.prop.test.ts` | Synthesized EventLogs with known bottlenecks |
| P10: Roofline Classification | `roofline.prop.test.ts` | Random ArchitectureProfiles + intensities |
| P11: Learning Progress Round-Trip | `learning-path.prop.test.ts` | Random subsets of lesson IDs |
| P12: Deserialization Rejection | `deserialization.prop.test.ts` | Corrupted JSON, invalid schemas, oversized inputs |
| P13: Panel Resize Invariants | `layout.prop.test.ts` | Random viewport sizes + resize sequences |

### Example Property Test Structure

```typescript
import { describe, it, expect } from "vitest";
import { fc } from "@fast-check/vitest";
import { CoalescingAnalyzer } from "@/lib/sim/coalescing-analyzer";

describe("CoalescingAnalyzer", () => {
  // Feature: gpu-explorer, Property 4: Coalescing Analysis Correctness
  it.prop([fc.uint32Array({ minLength: 32, maxLength: 32 })], { numRuns: 100 })(
    "efficiency equals minTransactions / transactionCount * 100",
    (addresses) => {
      const result = CoalescingAnalyzer.analyze(addresses);

      // minTransactions <= transactionCount always
      expect(result.minTransactions).toBeLessThanOrEqual(result.transactionCount);

      // Efficiency formula is consistent
      const expectedEfficiency = (result.minTransactions / result.transactionCount) * 100;
      expect(result.efficiency).toBeCloseTo(expectedEfficiency, 10);

      // Transaction count is at least 1
      expect(result.transactionCount).toBeGreaterThanOrEqual(1);
    }
  );
});
```

### Unit Test Coverage

Unit tests target specific examples, edge cases, and integration points:

| Area | Test Focus | Examples |
|------|-----------|----------|
| Simulation Engine | Specific kernel execution traces | Vector Addition with gridSize=1, blockSize=32 produces expected events |
| Coalescing Analyzer | Known patterns | Sequential access → 1 transaction; stride-2 → 2 transactions |
| Bank Conflicts | Known conflict patterns | Stride-1 → conflict-free; stride-32 → 32-way conflict |
| Occupancy Calculator | Known architecture limits | SM with 65536 registers, 48KB shared memory |
| Playback Controller | Boundary conditions | Step forward at end (no-op); step backward at start (no-op) |
| Serialization | Edge cases | NaN handling, Infinity, empty config, max-size config |
| Timeline | Empty state | "No events to display" message when no simulation has run |
| Learning Path | Prerequisite enforcement | Attempting locked lesson shows prerequisite message |
| Layout | Responsive breakpoint | Panels collapse at < 1024px |
| Validation | Specific error messages | blockSize=33 → "must be multiple of 32" |

### Integration Tests

Integration tests verify component interactions:

1. **Simulation → Playback → Visualization pipeline**: Submit config, verify events flow through state to visualization
2. **Worker communication**: Verify message protocol handles all message types including errors
3. **Guided Experiment lifecycle**: Start experiment → modify params → verify re-simulation → reset to defaults
4. **Learning Path → Simulation link**: Click lesson simulation link → verify correct config is loaded
5. **Performance Analysis Mode**: Run simulation → activate "Why Is This Slow?" → verify bottleneck cards appear

### Accessibility Testing

- **Automated**: axe-core integration with Vitest for ARIA and contrast violations
- **Keyboard navigation**: Automated tab-order tests verifying logical flow
- **Reduced motion**: Test that `prefers-reduced-motion` media query disables all CSS/JS animations

### Test Directory Structure

```
tests/
├── unit/
│   ├── sim-engine/
│   ├── analyzers/
│   │   ├── coalescing.test.ts
│   │   ├── divergence.test.ts
│   │   ├── bank-conflicts.test.ts
│   │   └── occupancy.test.ts
│   ├── playback/
│   ├── serialization/
│   ├── validation/
│   └── layout/
├── property/
│   ├── sim-engine.prop.test.ts
│   ├── serialization.prop.test.ts
│   ├── validation.prop.test.ts
│   ├── coalescing.prop.test.ts
│   ├── divergence.prop.test.ts
│   ├── bank-conflicts.prop.test.ts
│   ├── occupancy.prop.test.ts
│   ├── playback.prop.test.ts
│   ├── performance.prop.test.ts
│   ├── roofline.prop.test.ts
│   ├── learning-path.prop.test.ts
│   ├── deserialization.prop.test.ts
│   └── layout.prop.test.ts
├── integration/
│   ├── simulation-pipeline.test.ts
│   ├── worker-communication.test.ts
│   ├── guided-experiments.test.ts
│   └── learning-path.test.ts
└── a11y/
    ├── aria.test.ts
    ├── keyboard-nav.test.ts
    └── reduced-motion.test.ts
```

---
