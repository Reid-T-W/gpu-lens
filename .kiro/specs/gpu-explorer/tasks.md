# Implementation Plan: GPU Explorer

## Overview

This plan implements the GPU Explorer educational web application using Next.js, TypeScript, Tailwind CSS, shadcn/ui, Zustand, Web Workers, SVG/Canvas rendering, Zod validation, and Vitest with fast-check for testing. The implementation proceeds from foundational scaffolding through core simulation logic, state management, UI layout, visualization, guided experiments, and finally accessibility and testing.

## Tasks

- [x] 1. Project scaffolding and configuration
  - [x] 1.1 Initialize Next.js project with strict TypeScript, Tailwind CSS, and shadcn/ui
    - Create Next.js app with `tsconfig.json` (strict: true, no `any`)
    - Install and configure Tailwind CSS
    - Install and configure shadcn/ui components
    - Install core dependencies: zustand, zod, fast-check, vitest
    - Set up directory structure: `src/lib/sim/`, `src/lib/analyzers/`, `src/store/`, `src/components/`, `tests/`
    - _Requirements: 21.1, 21.2_

  - [x] 1.2 Configure Vitest with Web Worker support and fast-check integration
    - Set up `vitest.config.ts` with path aliases and coverage thresholds (80% line coverage)
    - Configure Web Worker mocking for test environment
    - Install `@fast-check/vitest` for property-based test integration
    - Create test directory structure matching design: `tests/unit/`, `tests/property/`, `tests/integration/`, `tests/a11y/`
    - _Requirements: 21.5_


- [x] 2. Core data models, Zod schemas, and architecture profiles
  - [x] 2.1 Define core TypeScript interfaces and types in `src/lib/sim/types.ts`
    - Implement `KernelDefinition`, `Instruction`, `OpCode`, `LaunchParams`, `SimConfig`
    - Implement `ArchitectureProfile` with all fields (smCount, warpSize, maxThreadsPerBlock, registerFileSize, sharedMemorySize, l1CacheSize, l2CacheSize, memoryBandwidth, computeCapability, peakFlops, tags)
    - Implement `SimState`, `GridState`, `BlockState`, `WarpState`, `ThreadState`
    - Implement `MemoryHierarchyState`, `CacheState`, `CacheLine`, `SharedMemoryState`, `SharedMemoryBank`
    - _Requirements: 3.4, 13.1_

  - [x] 2.2 Define simulation event types in `src/lib/sim/events.ts`
    - Implement `SimEvent`, `SimEventType`, and all `EventDetails` variants
    - Implement `EventLog` interface with events array, totalCycles, config, and checksum
    - _Requirements: 3.3_

  - [x] 2.3 Implement Zod validation schemas in `src/lib/sim/schemas.ts`
    - Create `LaunchParamsSchema` with gridSize [1, 65535], blockSize [32, 1024] multiple of 32
    - Create `ArchitectureProfileSchema` with all required fields and units
    - Create `SimConfigSchema` composing kernel, launch params, and architecture profile
    - Create `SerializedStateSchema` for state snapshot validation
    - Implement `validateSimConfig()` returning structured `ValidationError` with field path
    - _Requirements: 2.2, 2.4, 2.5, 20.4, 21.4_

  - [x] 2.4 Create pre-loaded architecture profiles in `src/lib/sim/profiles.ts`
    - Define at least 3 architecture profiles with all required fields
    - Tag each field as "universal" or "vendor-specific"
    - Validate profiles against `ArchitectureProfileSchema` at module load
    - _Requirements: 13.1, 13.4, 13.5_

  - [x] 2.5 Implement Vector Addition kernel definition in `src/lib/sim/kernels.ts`
    - Define the MVP kernel: `C[i] = A[i] + B[i]` with instruction sequence (LOAD, LOAD, ADD, STORE)
    - Include branch variants for divergence experiments
    - _Requirements: 2.1_


  - [ ]* 2.6 Write property tests for validation schemas (Property 3)
    - **Property 3: Launch Parameter Validation Correctness**
    - Generate random valid/invalid launch params across full ranges
    - Verify acceptance of all valid inputs and rejection of all invalid inputs with specific constraint messages
    - **Validates: Requirements 2.2, 2.4, 13.2**

  - [ ]* 2.7 Write property tests for serialization round-trip (Property 2)
    - **Property 2: Configuration Serialization Round-Trip**
    - Generate random `SimConfig` objects including edge-case floats
    - Verify serialize → deserialize → serialize produces byte-identical JSON
    - Verify floating-point preserved to 10 significant digits
    - **Validates: Requirements 20.1, 20.3**

- [x] 3. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 4. Simulation engine (Web Worker)
  - [x] 4.1 Implement simulation engine core in `src/lib/sim/engine.ts`
    - Implement `SimulationEngine.init(config)` → `SimState` (pure, deterministic)
    - Implement `SimulationEngine.step(state)` → `{ nextState, events }` (pure function)
    - Implement `SimulationEngine.runToCompletion(config)` → `EventLog`
    - Use deterministic PRNG (seeded) for any randomized aspects
    - Tag each event with integer cycle count starting at 0
    - Generate checksum for determinism verification
    - _Requirements: 3.2, 3.3, 3.4_

  - [x] 4.2 Implement Web Worker wrapper in `src/lib/sim/sim-worker.ts`
    - Handle `INIT_SIMULATION`, `RUN_SIMULATION`, `STEP_TO`, `ANALYZE_PERFORMANCE` messages
    - Transfer `EventLog` back to main thread via structured clone
    - Implement error handling: terminate within 1 second on unrecoverable errors, discard partial log
    - _Requirements: 3.1, 3.5_

  - [x] 4.3 Implement Web Worker manager in `src/lib/sim/worker-manager.ts`
    - Create `SimWorkerManager` class with worker lifecycle management
    - Implement crash detection and restart (up to 3 attempts)
    - Implement timeout for simulation execution based on estimated complexity
    - Expose promise-based API for main thread consumption
    - _Requirements: 3.1, 3.5_


  - [ ]* 4.4 Write property tests for simulation determinism (Property 1)
    - **Property 1: Simulation Determinism**
    - Generate random valid `SimConfig` with small grid sizes
    - Run simulation twice with identical inputs, verify byte-identical `EventLog`
    - **Validates: Requirements 2.3, 3.2**

- [x] 5. Analysis modules
  - [x] 5.1 Implement Coalescing Analyzer in `src/lib/analyzers/coalescing-analyzer.ts`
    - Accept `Uint32Array` of 32 thread addresses
    - Compute number of 128-byte memory transactions
    - Calculate efficiency: `(minTransactions / transactionCount) * 100`
    - Return `CoalescingResult` with transactionCount, minTransactions, efficiency, transactions
    - _Requirements: 7.1, 7.5_

  - [x] 5.2 Implement Divergence Detector in `src/lib/analyzers/divergence-detector.ts`
    - Accept `WarpState` and `BranchInstruction`
    - Compute 32-bit active masks for each execution path
    - Calculate wasted instruction slots as sum of inactive lanes across diverged instructions
    - Identify reconvergence point
    - _Requirements: 9.1, 9.4_

  - [x] 5.3 Implement Bank Conflict Analyzer in `src/lib/analyzers/bank-conflict-analyzer.ts`
    - Accept `Uint32Array` of 32 thread addresses
    - Compute bank assignments as `address % 32`
    - Calculate conflict degree (max threads per bank)
    - Detect broadcast (all 32 addresses identical → zero conflicts)
    - Detect conflict-free (all distinct banks)
    - _Requirements: 11.1, 11.5_

  - [x] 5.4 Implement Occupancy Calculator in `src/lib/analyzers/occupancy-calculator.ts`
    - Accept `OccupancyParams` (registers 1-255, shared memory, block size) and `ArchitectureProfile`
    - Compute warp limits by each resource (registers, shared memory, block size)
    - Calculate `achievedOccupancy = activeWarps / maxWarps` where `activeWarps = min(all limits)`
    - Identify limiting factor
    - Handle zero occupancy with specific error
    - _Requirements: 12.1, 12.6_

  - [x] 5.5 Implement Performance Analyzer in `src/lib/analyzers/performance-analyzer.ts`
    - Accept `EventLog` and analyze within 3 seconds
    - Identify bottlenecks exceeding 15% of total execution time or 30% throughput deviation
    - Return up to 10 `Bottleneck` entries sorted by severity descending
    - Include issue description, affected components, quantified impact, suggested optimization
    - _Requirements: 16.1, 16.2_

  - [x] 5.6 Implement Roofline Calculator in `src/lib/analyzers/roofline-calculator.ts`
    - Compute ridge point: `peakFlops / memoryBandwidth`
    - Classify intensity as "compute-bound" (≥ ridge) or "memory-bound" (< ridge)
    - Derive peak compute from SM count + clock, peak bandwidth from memory bandwidth field
    - Handle missing architecture data with specific error message
    - _Requirements: 23.1, 23.2, 23.5_


  - [ ]* 5.7 Write property tests for Coalescing Analyzer (Property 4)
    - **Property 4: Coalescing Analysis Correctness**
    - Generate random `Uint32Array(32)` with various access patterns
    - Verify: fully coalesced (single 128-byte segment) → 1 transaction; efficiency formula consistency; minTransactions ≤ transactionCount
    - **Validates: Requirements 7.1, 7.5**

  - [ ]* 5.8 Write property tests for Divergence Detector (Property 5)
    - **Property 5: Divergence Detection Invariants**
    - Generate random `WarpState` with non-zero `activeMask` and random `BranchInstruction`
    - Verify: bitwise OR of all result masks equals original activeMask; wasted slots = sum of (32 - popcount(mask))
    - **Validates: Requirements 9.1, 9.4**

  - [ ]* 5.9 Write property tests for Bank Conflict Analyzer (Property 6)
    - **Property 6: Bank Conflict Computation Correctness**
    - Generate random `Uint32Array(32)` addresses
    - Verify: bank = address % 32; conflict degree = max threads per bank; isConflictFree when all distinct banks; isBroadcast when all identical
    - **Validates: Requirements 11.1, 11.5**

  - [ ]* 5.10 Write property tests for Occupancy Calculator (Property 7)
    - **Property 7: Occupancy Calculation Correctness**
    - Generate random `OccupancyParams` within valid ranges and random `ArchitectureProfile`
    - Verify: achievedOccupancy = activeWarps / maxWarps; activeWarps = min(all limits); limitingFactor identifies minimum
    - **Validates: Requirements 12.1**

  - [ ]* 5.11 Write property tests for Roofline Classification (Property 10)
    - **Property 10: Roofline Classification Correctness**
    - Generate random `ArchitectureProfile` with valid peakFlops/memoryBandwidth and random intensity [0.1, 1000]
    - Verify: "memory-bound" when intensity < ridgePoint; "compute-bound" when intensity ≥ ridgePoint
    - **Validates: Requirements 23.2**

  - [ ]* 5.12 Write property tests for Bottleneck Thresholds (Property 9)
    - **Property 9: Bottleneck Threshold Compliance**
    - Generate synthesized `EventLog` with known bottleneck patterns
    - Verify: every returned bottleneck exceeds 15% execution time or 30% throughput deviation; sorted by severity; at most 10 entries
    - **Validates: Requirements 16.1**

- [~] 6. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.


- [ ] 7. Zustand state management
  - [~] 7.1 Implement Simulation slice in `src/store/simulation-slice.ts`
    - State: config, eventLog, stateSnapshots (Map<cycle, SimState>), status, error
    - Actions: initSimulation, runSimulation, resetSimulation
    - Wire to `SimWorkerManager` for dispatching to Web Worker
    - _Requirements: 19.1_

  - [~] 7.2 Implement UI slice in `src/store/ui-slice.ts`
    - State: panel visibility, panel sizes, selectedEntityId, zoomLevel, zoomTarget, activeMode, activeExperiment
    - Actions: selectEntity, setZoomLevel, togglePanel, resizePanel, setMode
    - _Requirements: 19.1_

  - [~] 7.3 Implement Playback slice in `src/store/playback-slice.ts`
    - State: currentIndex, totalEvents, speed, status, isAtStart, isAtEnd
    - Actions: play, pause, stepForward, stepBackward, jumpTo, setSpeed
    - Step forward advances by exactly 1 event; step backward reverts by exactly 1
    - Disable step-forward at end; disable step-backward at start
    - Auto-pause when playback reaches last event
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8, 19.1_

  - [~] 7.4 Create combined store in `src/store/index.ts`
    - Combine all slices into single Zustand store
    - Ensure subscriber notification within one animation frame (16ms)
    - Implement state serialization for snapshots
    - Handle subscriber callback failures (continue notifying remaining, log failure)
    - _Requirements: 19.1, 19.2, 19.3_

  - [~] 7.5 Implement state serialization and deserialization in `src/store/serialization.ts`
    - Serialize complete application state to JSON with 10 significant digits for floats
    - Deserialize with Zod schema validation, apply defaults for missing optional fields
    - Reject malformed/invalid input with field-path error messages
    - Reject inputs exceeding 10MB with size limit message
    - On deserialization failure, retain current state unchanged
    - _Requirements: 19.3, 19.4, 20.1, 20.2, 20.3, 20.4, 20.5_

  - [ ]* 7.6 Write property tests for Playback Navigation (Property 8)
    - **Property 8: Playback Navigation Consistency**
    - Generate random `EventLog` with N events and random position index i
    - Verify: stepForward from i → i+1; stepBackward from i → i-1; stepForward then stepBackward returns to i
    - **Validates: Requirements 4.2, 4.3**

  - [ ]* 7.7 Write property tests for Deserialization Rejection (Property 12)
    - **Property 12: Deserialization Rejection Preserves State**
    - Generate corrupted JSON, schema-violating data, and oversized inputs
    - Verify: deserialization fails without modifying current state; error identifies invalid field by full JSON path
    - **Validates: Requirements 19.4, 20.4, 20.5**


- [ ] 8. Workspace layout and panels
  - [~] 8.1 Implement `WorkspaceLayout` component with 4 resizable panels
    - Explorer_Panel (20% width, left), Central visualization, Inspector_Panel (20% width, right), Timeline (25% viewport height, min 150px)
    - Resizable dividers maintaining minimum sizes: 200px for side panels, 150px for Timeline
    - Prevent dividers from crossing panel boundaries
    - Professional color palette (no 3D effects, neon colors, or gamer aesthetics)
    - _Requirements: 1.1, 1.2, 1.4_

  - [~] 8.2 Implement responsive behavior for viewports below 1024px
    - Collapse Explorer_Panel and Inspector_Panel into overlays
    - Provide labeled toggle buttons indicating each panel name
    - _Requirements: 1.3_

  - [~] 8.3 Implement `ExplorerPanel` with GPU hierarchy tree navigation
    - Display GPU component hierarchy (Grid → Blocks → Warps → Threads)
    - Clicking a node navigates central visualization to that component at appropriate zoom level
    - Transition animation completing within 500ms
    - _Requirements: 6.5_

  - [~] 8.4 Implement `InspectorPanel` for selected element details
    - Display properties, registers (up to 16), memory addresses (up to 8 recent), current instruction, execution state
    - Show thread state: executing, stalled, completed, or diverged
    - For inactive threads, display last known state before deactivation
    - _Requirements: 8.2, 8.5_

  - [ ]* 8.5 Write property tests for Panel Resize Invariants (Property 13)
    - **Property 13: Panel Resize Invariants**
    - Generate random viewport sizes and resize sequences
    - Verify: Explorer/Inspector ≥ 200px; Timeline ≥ 150px; no divider crosses another boundary; sum of panels equals viewport width
    - **Validates: Requirements 1.2**

- [~] 9. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.


- [ ] 10. Playback controls and Timeline
  - [~] 10.1 Implement `PlaybackControls` component
    - Play, pause, step-forward, step-backward buttons with mouse click and keyboard shortcuts
    - Speed control with multipliers: 0.25x, 0.5x, 1x, 2x, 4x (update within 100ms)
    - Display current event index and total event count while paused
    - Disable step-forward at last event; disable step-backward at first event
    - _Requirements: 4.1, 4.4, 4.5, 4.6, 4.7_

  - [~] 10.2 Implement `TimelinePanel` with event track
    - Horizontal chronological sequence supporting 1000+ events with horizontal scrolling
    - Visual markers distinguishing event types (instruction, memory, synchronization, stall)
    - Click event marker to update all panels to that event state within 500ms
    - Highlight current event with distinct marker; auto-scroll during playback
    - Tooltip on hover: event type, cycle count, affected component (within 200ms)
    - Display "No events to display. Run a simulation to populate the timeline." when empty
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6_

- [ ] 11. Visualization system (SVG/Canvas)
  - [~] 11.1 Implement `GPUComponentRenderer` with SVG/Canvas rendering
    - Render GPU component tree at current zoom level
    - Draw Grid, Blocks, Warps, Threads, SM components, Memory hierarchy
    - Use SVG or Canvas elements only (no WebGL or 3D libraries)
    - Professional visual style with color encoding meaning
    - _Requirements: 21.3, 1.4_

  - [~] 11.2 Implement `SemanticZoomController` with progressive disclosure
    - At least 3 discrete semantic zoom levels: conceptual, execution, sm, memory
    - Default to Conceptual level (Kernel→Grid→Blocks→Threads)
    - Zoom into Block → reveal Warp-level detail with thread indicators and warp boundaries
    - Zoom into SM → reveal Warp_Scheduler, Register File, Shared Memory, L1 Cache, Execution Units
    - Zoom into Memory → reveal data movement paths (register→L1→L2→Memory Controller→VRAM)
    - Show only immediate children without exposing deeper internals
    - Zoom out collapses detail back with transition animation within 500ms
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.6_

  - [~] 11.3 Implement `AnimationEngine` for simulation-driven animations
    - Data movement animations along physical memory hierarchy paths
    - State change animations (in-place color/pattern transitions)
    - Duration between 200ms and 2000ms at 1x speed, scaled by playback speed
    - Directional encoding: toward processor = read, away = write
    - Queue animations for sequential playback without overlapping
    - Concurrent animations render independently without merging
    - No decorative animations; every animation represents simulation state
    - _Requirements: 22.1, 22.2, 22.3, 22.4, 22.5, 10.6_

  - [~] 11.4 Implement Warp visualization (4×8 thread grid)
    - Render warps as 4-row by 8-column grid of 32 thread indicators
    - Thread states: active, inactive, masked, diverged
    - Animate thread indicators during warp execution
    - Use shape or pattern in addition to color for state (accessibility)
    - _Requirements: 8.1, 8.3, 8.4_


  - [~] 11.5 Implement Memory Coalescing Visualization
    - Draw thread-to-memory-address mappings as animated connections (32 lanes → 128-byte segments)
    - Highlight single transaction (coalesced) with "efficient" color
    - Highlight multiple transactions (non-coalesced) with "inefficient" color + transaction count
    - Display efficiency metrics: transaction count, minimum transactions, efficiency percentage
    - _Requirements: 7.2, 7.3, 7.4, 7.5_

  - [~] 11.6 Implement Warp Divergence Visualization
    - Animate warp splitting into two groups with 32-bit active mask overlay
    - Animate threads merging at reconvergence point with all lanes active
    - Display total wasted instruction slots
    - Display "No divergence detected — all threads followed the same path" when applicable
    - _Requirements: 9.2, 9.3, 9.6_

  - [~] 11.7 Implement Cache Visualization (L1/L2)
    - Render L1 and L2 caches as grids of up to 64 cache lines per level
    - Visual states: empty, valid, hit, miss, evicted
    - Animate cache hit highlight (500ms–2000ms depending on speed)
    - Animate cache miss with data movement from next level
    - Animate eviction showing evicted line leaving and new line arriving, display eviction policy name (LRU)
    - Display running stats: total hits, misses, hit rate percentage
    - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.5_

  - [~] 11.8 Implement Shared Memory and Bank Conflict Visualization
    - Render shared memory as grid of 32 banks with thread access lines (32 lanes → bank slots)
    - Highlight conflicting accesses with serialization cost (N-way conflict degree)
    - Highlight conflict-free with "optimal" indicator
    - Display "broadcast" indicator when all threads access same address
    - _Requirements: 11.2, 11.3, 11.4, 11.5_

  - [~] 11.9 Implement Occupancy Visualization
    - Display occupancy as bar chart/meter: active warps vs maximum warps
    - Numeric breakdown showing warp limit by each resource
    - Indicate limiting factor with distinct highlight
    - Update within 100ms when parameters change
    - Display error when zero occupancy with constraint identification
    - _Requirements: 12.2, 12.3, 12.4, 12.6_

- [~] 12. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.


- [ ] 13. Guided Experiments framework and MVP experiments
  - [~] 13.1 Implement `GuidedExperiment` framework in `src/lib/experiments/framework.ts`
    - Define `GuidedExperiment` interface: id, name, learningObjective, description, kernel, defaultParams, parameterRanges, annotations
    - Load predefined kernel and parameters within 2 seconds
    - Display instructional annotations
    - Re-run simulation and update visualization within 500ms on parameter change
    - Validate parameter values against defined ranges, reject with allowed range message
    - Provide "Reset to Defaults" control
    - _Requirements: 14.1, 14.2, 14.3, 14.4, 14.6_

  - [~] 13.2 Implement Memory Coalescing experiment
    - Controls to switch between sequential, strided (stride 1–32), and random access patterns
    - Display transaction efficiency metrics for each pattern
    - _Requirements: 7.6, 14.5_

  - [~] 13.3 Implement Warp Divergence experiment
    - Controls to modify branch conditions
    - Display divergence split count (number of times divergence occurs)
    - Observe resulting divergence patterns
    - _Requirements: 9.5, 14.5_

  - [~] 13.4 Implement Shared Memory Bank Conflicts experiment
    - Stride control (range 1–32 elements)
    - Modify access patterns and observe resulting bank conflict patterns
    - _Requirements: 11.6, 14.5_

  - [~] 13.5 Implement Occupancy experiment
    - Sliders: 1 register step, 256 bytes for shared memory, 32 threads for block size
    - Display occupancy changes in real time
    - _Requirements: 12.5, 14.5_

- [ ] 14. Architecture Explorer and comparison
  - [~] 14.1 Implement Architecture Explorer selection UI
    - List pre-loaded architecture profiles for selection
    - On selection, constrain simulation parameters to match architecture limits
    - Reject parameters exceeding limits with constraint violation message
    - _Requirements: 13.2, 13.5_

  - [~] 14.2 Implement Architecture comparison view
    - Display two profiles side by side in row-aligned format
    - Highlight numerical differences with distinct color
    - Show "Universal" and "Vendor-specific" tags for each field
    - _Requirements: 13.3, 13.4_


- [ ] 15. Roofline Chart
  - [~] 15.1 Implement `RooflineChart` component
    - Plot achievable performance (FLOPS) vs arithmetic intensity (FLOPS/byte)
    - Derive axes from Architecture_Profile (peak compute, peak bandwidth)
    - Explicitly mark ridge point
    - Visually distinguish compute-bound and memory-bound regions with distinct fill patterns
    - Update kernel position within 100ms on arithmetic intensity slider change (range 0.1–1000)
    - Display "Compute-bound" or "Memory-bound" classification label
    - Display error when Architecture_Profile lacks sufficient data
    - _Requirements: 23.1, 23.2, 23.3, 23.5_

  - [~] 15.2 Implement Arithmetic Intensity guided experiment
    - Allow user to adjust operation count and data transfer size independently
    - Observe resulting shift on roofline chart
    - _Requirements: 23.4_

- [ ] 16. Learning Path
  - [~] 16.1 Define 20 lessons data in `src/lib/learning/lessons.ts`
    - Each lesson: title, conceptual explanation (markdown), 3–10 key terms from Glossary, linked simulation/experiment ID, pre-configured params, prerequisite ID
    - Sequential order with prerequisite chaining
    - _Requirements: 17.1_

  - [~] 16.2 Implement `LearningPathView` component
    - Display 20 lessons in sequential order
    - Responsive layout for viewports 320px–1440px, minimum text size 16px
    - "Complete Lesson" control marking lesson done and unlocking next within 1 second
    - Display prerequisite message with link when attempting locked lesson
    - Clicking simulation link loads referenced simulation with pre-configured params (verified by name matching)
    - _Requirements: 17.1, 17.2, 17.3, 17.4, 17.5_

  - [~] 16.3 Implement learning progress persistence with local storage
    - Persist `LearningProgress` (completed lessons, current lesson, last accessed)
    - Restore progress on subsequent visits
    - _Requirements: 17.6_

  - [ ]* 16.4 Write property tests for Learning Progress Persistence (Property 11)
    - **Property 11: Learning Progress Persistence Round-Trip**
    - Generate random `LearningProgress` objects (completed lesson IDs subset of [1..20])
    - Verify: serialize to localStorage → deserialize produces equivalent object
    - **Validates: Requirements 17.6**


- [ ] 17. Event Explanation Mode ("What Actually Happened?")
  - [~] 17.1 Implement Event Explanation Mode
    - Display Event_Log as ordered list of plain-language explanations alongside visualization
    - Each explanation is a single sentence using only Glossary-defined terms
    - Selecting an event in the list jumps Timeline and highlights relevant components
    - Display "No events recorded. Run a simulation first." when Event_Log is empty
    - _Requirements: 15.1, 15.2, 15.3, 15.4_

- [ ] 18. Performance Investigation Mode ("Why Is This Slow?")
  - [~] 18.1 Implement Performance Investigation Mode
    - Analyze Event_Log within 3 seconds on activation
    - Display expandable diagnostic cards ranked by severity (max 10)
    - Each card: issue description, affected components, quantified impact, suggested optimization
    - Click card to highlight affected events and components in visualization and Timeline
    - Display "No significant bottlenecks detected" when none exceed threshold
    - _Requirements: 16.1, 16.2, 16.3, 16.4_

- [~] 19. Checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 20. Accessibility
  - [~] 20.1 Implement keyboard navigation and focus management
    - Full keyboard navigation with logical tab order (left-to-right, top-to-bottom)
    - Panel switching, playback controls, timeline navigation, component selection all keyboard-accessible
    - No keyboard traps
    - Visible focus indicator with at least 3:1 contrast ratio
    - _Requirements: 18.1, 18.5_

  - [~] 20.2 Implement ARIA labels and live regions
    - ARIA labels for all interactive components describing purpose and current state
    - ARIA live regions announcing dynamic content changes within 1 second
    - _Requirements: 18.2_

  - [~] 20.3 Implement reduced motion support
    - Detect `prefers-reduced-motion` OS preference
    - Replace all animations with instantaneous state transitions when enabled
    - _Requirements: 18.3_

  - [~] 20.4 Implement color-independent state encoding
    - Encode all state information using shape or pattern in addition to color
    - Minimum contrast ratio 4.5:1 for text, 3:1 for interactive component boundaries
    - _Requirements: 18.4, 18.5_


- [ ] 21. Integration tests and final wiring
  - [ ]* 21.1 Write integration test: Simulation → Playback → Visualization pipeline
    - Submit config, verify events flow through state to visualization
    - _Requirements: 3.3, 4.2, 19.2_

  - [ ]* 21.2 Write integration test: Worker communication protocol
    - Verify message protocol handles all message types including errors
    - _Requirements: 3.1, 3.5_

  - [ ]* 21.3 Write integration test: Guided Experiment lifecycle
    - Start experiment → modify params → verify re-simulation → reset to defaults
    - _Requirements: 14.2, 14.3, 14.6_

  - [ ]* 21.4 Write integration test: Learning Path → Simulation link
    - Click lesson simulation link → verify correct config is loaded
    - _Requirements: 17.4_

  - [ ]* 21.5 Write accessibility tests
    - axe-core integration for ARIA and contrast violations
    - Automated tab-order tests verifying logical flow
    - Reduced motion preference test verifying animations disabled
    - _Requirements: 18.1, 18.2, 18.3, 18.4, 18.5_

- [~] 22. Final checkpoint - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation
- Property tests validate universal correctness properties from the design document (13 properties total)
- Unit tests validate specific examples and edge cases
- The design uses TypeScript throughout — all implementation uses TypeScript with strict mode
- Web Worker isolation ensures simulation never blocks UI thread
- All Zod schemas provide structured validation errors with full field paths
- Animation semantics: every animation represents simulation state (no decorative motion)

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2"] },
    { "id": 1, "tasks": ["2.1", "2.2"] },
    { "id": 2, "tasks": ["2.3", "2.4", "2.5"] },
    { "id": 3, "tasks": ["2.6", "2.7", "4.1"] },
    { "id": 4, "tasks": ["4.2", "4.3", "5.1", "5.2", "5.3", "5.4"] },
    { "id": 5, "tasks": ["4.4", "5.5", "5.6", "5.7", "5.8", "5.9", "5.10", "5.11"] },
    { "id": 6, "tasks": ["5.12", "7.1", "7.2", "7.3"] },
    { "id": 7, "tasks": ["7.4", "7.5"] },
    { "id": 8, "tasks": ["7.6", "7.7", "8.1"] },
    { "id": 9, "tasks": ["8.2", "8.3", "8.4", "8.5"] },
    { "id": 10, "tasks": ["10.1", "10.2"] },
    { "id": 11, "tasks": ["11.1", "11.2", "11.3"] },
    { "id": 12, "tasks": ["11.4", "11.5", "11.6", "11.7", "11.8", "11.9"] },
    { "id": 13, "tasks": ["13.1"] },
    { "id": 14, "tasks": ["13.2", "13.3", "13.4", "13.5", "14.1"] },
    { "id": 15, "tasks": ["14.2", "15.1", "15.2"] },
    { "id": 16, "tasks": ["16.1"] },
    { "id": 17, "tasks": ["16.2", "16.3"] },
    { "id": 18, "tasks": ["16.4", "17.1", "18.1"] },
    { "id": 19, "tasks": ["20.1", "20.2", "20.3", "20.4"] },
    { "id": 20, "tasks": ["21.1", "21.2", "21.3", "21.4", "21.5"] }
  ]
}
```
