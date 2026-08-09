# Requirements Document

## Introduction

GPU Explorer is an interactive educational web application that enables users to visually explore GPU architecture from high-level concepts down to detailed execution and memory behavior. The platform provides deterministic, reproducible simulations with progressive disclosure, allowing learners to see GPU operations in action rather than merely reading about them. The MVP delivers one polished end-to-end experience centered on a Vector Addition kernel with four guided experiments (Memory Coalescing, Warp Divergence, Shared Memory Bank Conflicts, and Occupancy).

## Glossary

- **Simulation_Engine**: The core module responsible for executing GPU kernel simulations deterministically in a Web Worker, producing timestamped execution events
- **Visualization_System**: The rendering subsystem that draws 2D diagrams (SVG/Canvas) representing GPU components, data movement, and execution state
- **Explorer_Panel**: The left-side navigation panel displaying the GPU component hierarchy for drill-down exploration
- **Inspector_Panel**: The right-side panel showing detailed properties, registers, memory contents, and state for a selected element
- **Timeline**: The bottom panel displaying a chronological sequence of simulation events with playback controls
- **Playback_Controller**: The UI component providing play, pause, step-forward, step-backward, and speed controls for simulation playback
- **Kernel**: A user-selected or user-written GPU program that serves as input to the simulation
- **Grid**: The top-level execution domain comprising all thread blocks dispatched by a kernel launch
- **Block**: A group of threads that execute on the same Streaming Multiprocessor and share shared memory
- **Warp**: A group of 32 threads scheduled and executed together in lockstep
- **Thread**: The smallest unit of execution, each with its own registers and program counter
- **SM (Streaming Multiprocessor)**: A GPU processing unit containing warp schedulers, register files, shared memory, L1 cache, and execution units
- **Warp_Scheduler**: The SM component that selects eligible warps for execution each cycle
- **Memory_Hierarchy**: The layered memory system comprising registers, L1 cache, L2 cache, and VRAM
- **Coalescing_Analyzer**: The module that evaluates thread memory access patterns and determines memory transaction efficiency
- **Divergence_Detector**: The module that identifies branch divergence within warps and computes active masks
- **Bank_Conflict_Analyzer**: The module that detects shared memory bank conflicts from thread access patterns
- **Occupancy_Calculator**: The module that computes occupancy based on resource usage (registers, shared memory, block size) against SM limits
- **Architecture_Profile**: A data-driven description of a specific GPU architecture's capabilities and constraints (SM count, register file size, cache sizes, etc.)
- **Guided_Experiment**: A structured learning activity with predefined scenarios, parameter controls, and explanatory annotations
- **Semantic_Zoom**: A rendering technique that progressively reveals more architectural detail as the user zooms into a component
- **Event_Log**: The ordered list of simulation events (instruction issue, memory request, cache hit/miss, warp stall, etc.) produced during execution
- **Learning_Path**: A structured 20-lesson progression linking conceptual explanations to interactive simulations

## Requirements

### Requirement 1: Simulation Workspace Layout

**User Story:** As a learner, I want a clear desktop laboratory layout with distinct panels, so that I can simultaneously explore GPU structure, observe visualizations, inspect details, and follow execution chronology.

#### Acceptance Criteria

1. THE Visualization_System SHALL render the workspace with four distinct regions: Explorer_Panel (20% width) on the left, a central visualization area, Inspector_Panel (20% width) on the right, and Timeline (25% viewport height, minimum 150px) at the bottom.
2. WHEN the user resizes a panel divider, THE Visualization_System SHALL adjust adjacent panel dimensions while maintaining minimum panel sizes of 200px for side panels and 150px for the Timeline, and SHALL prevent a divider from crossing another panel boundary.
3. WHEN the viewport width is less than 1024px, THE Visualization_System SHALL collapse the Explorer_Panel and Inspector_Panel into overlays with labeled toggle buttons indicating each panel name.
4. THE Visualization_System SHALL render all panels without 3D effects, neon colors, or gamer-oriented aesthetics, using a restrained professional color palette where color encodes meaning.

### Requirement 2: Kernel Selection and Loading

**User Story:** As a learner, I want to choose or write a simple GPU kernel to simulate, so that I can observe how specific code executes on GPU hardware.

#### Acceptance Criteria

1. THE Simulation_Engine SHALL provide a built-in Vector Addition kernel (C[i] = A[i] + B[i]) as the default MVP kernel.
2. WHEN the user selects a kernel and configures launch parameters (grid size in range 1–65535, block size in range 1–1024 as a multiple of 32), THE Simulation_Engine SHALL validate parameters using Zod schemas and display inline error messages adjacent to invalid fields before simulation starts.
3. WHEN valid launch parameters are submitted, THE Simulation_Engine SHALL initialize a deterministic simulation producing identical Event_Log output for identical inputs across executions.
4. IF the user provides launch parameters exceeding Architecture_Profile limits, THEN THE Simulation_Engine SHALL display a specific error message identifying which limit was exceeded.
5. IF the user submits empty or non-numeric parameter values, THEN THE Simulation_Engine SHALL display an inline validation error specifying that a numeric value within the allowed range is required.

### Requirement 3: Deterministic Simulation Execution

**User Story:** As a learner, I want the simulation to produce identical results every time I run the same configuration, so that I can reliably compare scenarios and understand cause-and-effect.

#### Acceptance Criteria

1. THE Simulation_Engine SHALL execute all simulation logic inside a Web Worker to avoid blocking the main UI thread.
2. THE Simulation_Engine SHALL produce a byte-for-byte identical Event_Log for identical kernel code, launch parameters, and Architecture_Profile inputs, regardless of wall-clock timing or host system load.
3. WHEN the simulation completes, THE Simulation_Engine SHALL emit a complete Event_Log containing entries for each instruction issue, memory transaction, cache access, warp state change, and synchronization event, each tagged with an integer cycle count starting at zero.
4. THE Simulation_Engine SHALL model execution at four levels of abstraction: Conceptual (Kernel→Grid→Blocks→Threads), Execution (Grid/Block/Warp/Thread hierarchy), SM Level (Warp_Scheduler, Register File, Shared Memory, L1 Cache, Execution Units), and Memory Level (Register→L1→L2→Memory Controller→VRAM).
5. IF the Simulation_Engine encounters an unrecoverable error during simulation, THEN THE Simulation_Engine SHALL terminate execution within 1 second, discard any partial Event_Log, and return an error message describing the failure cause.

### Requirement 4: Playback Controls

**User Story:** As a learner, I want to play, pause, step through, and control the speed of simulation playback, so that I can observe execution at my own pace and examine specific moments.

#### Acceptance Criteria

1. THE Playback_Controller SHALL provide play, pause, step-forward, and step-backward controls accessible via both mouse click and keyboard shortcuts.
2. WHEN the user presses the step-forward control, THE Playback_Controller SHALL advance the simulation by exactly one event in the Event_Log.
3. WHEN the user presses the step-backward control, THE Playback_Controller SHALL revert the visualization to the state at the previous event in the Event_Log.
4. WHEN the user adjusts the speed control, THE Playback_Controller SHALL update playback rate to the selected multiplier (0.25x, 0.5x, 1x, 2x, 4x) within 100ms.
5. WHILE the simulation is paused, THE Playback_Controller SHALL display the current event index and total event count.
6. WHEN the current event is the last event in the Event_Log and the user presses step-forward, THE Playback_Controller SHALL disable the step-forward control and leave the display unchanged.
7. WHEN the current event is the first event in the Event_Log and the user presses step-backward, THE Playback_Controller SHALL disable the step-backward control and leave the display unchanged.
8. WHEN playback reaches the last event in the Event_Log during play mode, THE Playback_Controller SHALL auto-pause and display the final simulation state.

### Requirement 5: Timeline and Event Navigation

**User Story:** As a learner, I want a visual timeline of simulation events, so that I can click on any point to jump directly to that execution state.

#### Acceptance Criteria

1. THE Timeline SHALL display a horizontal chronological sequence of at least 1000 simulation events with horizontal scrolling, using visual markers that distinguish event types (instruction, memory, synchronization, stall).
2. WHEN the user clicks an event marker on the Timeline, THE Visualization_System SHALL update all panels to reflect the simulation state at that event within 500ms.
3. WHILE the simulation is playing, THE Timeline SHALL highlight the current event position and auto-scroll to keep the current position visible.
4. WHEN the user hovers over an event marker, THE Timeline SHALL display a tooltip containing the event type, cycle count, and affected component within 200ms.
5. THE Timeline SHALL visually indicate the currently selected event with a distinct highlight marker distinguishable from unselected markers.
6. WHEN no simulation has been run, THE Timeline SHALL display a message stating "No events to display. Run a simulation to populate the timeline."

### Requirement 6: Progressive Disclosure and Semantic Zoom

**User Story:** As a learner, I want to start with a simple high-level view and drill down into detail progressively, so that I am not overwhelmed by complexity when first learning.

#### Acceptance Criteria

1. THE Visualization_System SHALL render the GPU hierarchy starting at the Conceptual level (Kernel→Grid→Blocks→Threads) by default with at least 3 discrete semantic zoom levels.
2. WHEN the user zooms into a Block component, THE Visualization_System SHALL reveal Warp-level detail including individual thread indicators and warp boundaries, showing only immediate children without exposing deeper internals.
3. WHEN the user zooms into an SM component, THE Visualization_System SHALL reveal the Warp_Scheduler, Register File, Shared Memory banks, L1 Cache lines, and Execution Units, showing only immediate children without exposing deeper internals.
4. WHEN the user zooms into a memory component, THE Visualization_System SHALL reveal data movement animation showing register→L1→L2→Memory Controller→VRAM paths.
5. WHEN the user clicks a component in the Explorer_Panel hierarchy, THE Visualization_System SHALL navigate the central visualization to that component at the appropriate zoom level with a transition animation completing within 500ms.
6. WHEN the user zooms out from a component, THE Visualization_System SHALL collapse the previously expanded detail back into its parent representation with a transition animation completing within 500ms.

### Requirement 7: Memory Coalescing Visualization

**User Story:** As a learner, I want to see how thread access patterns map to memory transactions, so that I can understand the performance difference between coalesced and non-coalesced access.

#### Acceptance Criteria

1. THE Coalescing_Analyzer SHALL compute the number of 128-byte memory transactions required for a given set of 32 thread addresses within a warp, where a fully coalesced access produces exactly 1 transaction.
2. THE Visualization_System SHALL draw thread-to-memory-address mappings as animated connections from 32 thread lanes to 128-byte memory segments.
3. WHEN a coalesced access pattern is active, THE Visualization_System SHALL highlight the single memory transaction serving all thread requests with a distinct "efficient" color.
4. WHEN a non-coalesced access pattern is active, THE Visualization_System SHALL highlight multiple memory transactions with a distinct "inefficient" color and display the transaction count.
5. THE Visualization_System SHALL display efficiency metrics for the current access pattern: transaction count, minimum possible transactions, and efficiency percentage (minimum transactions divided by actual transactions times 100).
6. THE Guided_Experiment for Memory Coalescing SHALL provide controls to switch between sequential, strided (stride range 1–32 elements), and random access patterns and display transaction efficiency metrics for each.

### Requirement 8: Warp Visualization and Thread Inspection

**User Story:** As a learner, I want to see individual threads within a warp and inspect their state, so that I can understand how warps execute in lockstep.

#### Acceptance Criteria

1. THE Visualization_System SHALL render warps as a 4-row by 8-column grid of 32 thread indicators showing thread state: active, inactive, masked, or diverged.
2. WHEN the user selects a thread indicator, THE Inspector_Panel SHALL display that thread's register values (up to 16 registers), memory addresses accessed (up to 8 most recent), current instruction, and execution state (executing, stalled, completed, or diverged).
3. WHILE a warp is executing, THE Visualization_System SHALL animate thread indicators to show which threads are active during each instruction.
4. THE Visualization_System SHALL visually distinguish thread states using shape or pattern in addition to color to maintain accessibility for color-blind users.
5. WHEN the user selects an inactive thread, THE Inspector_Panel SHALL display that thread's last known state before deactivation including final register values and last executed instruction.

### Requirement 9: Warp Divergence Visualization

**User Story:** As a learner, I want to see how branches cause warp divergence and thread masking, so that I can understand the performance cost of divergent control flow.

#### Acceptance Criteria

1. THE Divergence_Detector SHALL identify branch instructions in the kernel and compute a 32-bit active mask for each execution path.
2. WHEN a branch causes divergence, THE Visualization_System SHALL animate the warp splitting into two groups with the 32-bit active mask overlay showing which threads take each path.
3. WHEN diverged paths rejoin at a reconvergence point, THE Visualization_System SHALL animate threads merging back with all lanes active.
4. THE Visualization_System SHALL display the total number of wasted instruction slots computed as the sum of inactive thread-lanes across all diverged instructions.
5. THE Guided_Experiment for Warp Divergence SHALL provide controls to modify branch conditions, display the divergence split count (number of times divergence occurs), and observe resulting divergence patterns.
6. WHEN no divergence occurs during simulation execution, THE Visualization_System SHALL display an indicator confirming "No divergence detected — all threads followed the same path."

### Requirement 10: Cache Visualization

**User Story:** As a learner, I want to see cache behavior (hits, misses, evictions) as memory is accessed, so that I can understand how caching affects performance.

#### Acceptance Criteria

1. THE Visualization_System SHALL render L1 and L2 caches as grids of up to 64 cache lines per level with distinct visual states for empty, valid, hit, miss, and evicted.
2. WHEN a memory access results in a cache hit, THE Visualization_System SHALL highlight the matched cache line with a "hit" indicator for a duration between 500ms and 2000ms depending on playback speed.
3. WHEN a memory access results in a cache miss, THE Visualization_System SHALL highlight the cache line being filled and animate data movement from the next memory level with an animation duration between 500ms and 2000ms.
4. WHEN a cache eviction occurs, THE Visualization_System SHALL animate the evicted line leaving and the new line arriving, displaying the name of the eviction policy applied (e.g., LRU).
5. THE Visualization_System SHALL display running cache statistics: total hits, total misses, and hit rate percentage, updated after each memory access event.
6. WHEN multiple cache access animations are pending, THE Visualization_System SHALL queue animations for sequential playback without overlapping or merging concurrent events.

### Requirement 11: Shared Memory and Bank Conflict Visualization

**User Story:** As a learner, I want to see shared memory bank access patterns and conflicts, so that I can understand how to write conflict-free code.

#### Acceptance Criteria

1. THE Bank_Conflict_Analyzer SHALL accept 32 thread addresses as input and compute the number of bank conflicts, where the serialization cost equals the N-way conflict degree (the maximum number of threads accessing the same bank simultaneously).
2. THE Visualization_System SHALL render shared memory as a grid of 32 banks with thread access lines connecting 32 thread lanes to bank slots.
3. WHEN multiple threads in a warp access the same bank simultaneously, THE Visualization_System SHALL highlight the conflicting accesses and display the serialization cost as the N-way conflict degree.
4. WHEN all threads access distinct banks, THE Visualization_System SHALL highlight the conflict-free access pattern with an "optimal" indicator.
5. WHEN all threads in a warp access the same address (broadcast), THE Bank_Conflict_Analyzer SHALL report zero conflicts and THE Visualization_System SHALL display a "broadcast" indicator.
6. THE Guided_Experiment for Shared Memory SHALL provide a stride control (range 1–32 elements) to modify access patterns and observe resulting bank conflict patterns.

### Requirement 12: Occupancy Calculation and Visualization

**User Story:** As a learner, I want to see how resource usage affects occupancy, so that I can understand what limits parallelism on the GPU.

#### Acceptance Criteria

1. THE Occupancy_Calculator SHALL compute achieved occupancy as the ratio of active warps to maximum supported warps per SM, given register usage per thread (range 1–255), shared memory per block (range 0 to Architecture_Profile maximum in bytes), and block size (range 32–1024 in multiples of 32).
2. THE Visualization_System SHALL display occupancy as a bar chart or meter showing active warps versus maximum warps with a numeric breakdown showing the warp limit imposed by each resource (registers, shared memory, block size).
3. WHEN the user adjusts kernel resource parameters, THE Occupancy_Calculator SHALL recompute occupancy within 100ms and THE Visualization_System SHALL update the display.
4. THE Visualization_System SHALL indicate which resource (registers, shared memory, or block size) is the occupancy-limiting factor with a distinct highlight.
5. THE Guided_Experiment for Occupancy SHALL provide sliders with step increments of 1 register, 256 bytes for shared memory, and 32 threads for block size, and display occupancy changes in real time.
6. IF the user selects parameter values that result in zero occupancy, THEN THE Occupancy_Calculator SHALL display an error message identifying which resource constraint caused zero achievable warps.

### Requirement 13: Architecture Explorer

**User Story:** As a learner, I want to compare GPU architectures with data-driven profiles, so that I can understand how different hardware designs affect performance characteristics.

#### Acceptance Criteria

1. THE Architecture_Profile SHALL define a structured data format (validated by Zod schema) capturing SM count, warp size, max threads per block, register file size (KB), shared memory size (KB), L1/L2 cache sizes (KB), memory bandwidth (GB/s), and compute capability, with units specified for all numeric fields.
2. WHEN the user selects an Architecture_Profile, THE Simulation_Engine SHALL constrain simulation parameters to match that architecture's limits and reject parameters that exceed those limits with a message identifying the violated constraint.
3. THE Visualization_System SHALL provide a comparison view displaying two Architecture_Profiles side by side in row-aligned format with numerical differences highlighted using a distinct color.
4. THE Architecture_Profile data SHALL clearly distinguish universal GPU concepts from vendor-specific implementation details using visible tags labeled "Universal" or "Vendor-specific."
5. THE Simulation_Engine SHALL include at least 3 pre-loaded Architecture_Profiles available for selection without additional configuration.

### Requirement 14: Guided Experiments Framework

**User Story:** As a learner, I want structured experiments with predefined scenarios and parameter controls, so that I can systematically explore GPU behavior through hands-on experimentation.

#### Acceptance Criteria

1. THE Guided_Experiment framework SHALL provide predefined scenarios with a learning objective, explanatory descriptions, adjustable parameters with labeled valid ranges, and annotated results for each experiment type.
2. WHEN the user starts a Guided_Experiment, THE Visualization_System SHALL load the predefined kernel, set initial parameters, and display instructional annotations within 2 seconds.
3. WHEN the user modifies an experiment parameter, THE Simulation_Engine SHALL re-run the simulation and THE Visualization_System SHALL update within 500ms for the MVP kernel size.
4. IF the user enters a parameter value outside the defined valid range, THEN THE Guided_Experiment SHALL reject the value and display a message indicating the allowed range.
5. THE Guided_Experiment SHALL provide at minimum four experiments for MVP: Memory Coalescing, Warp Divergence, Shared Memory Bank Conflicts, and Occupancy.
6. THE Guided_Experiment SHALL provide a "Reset to Defaults" control that restores all parameters to their initial predefined values.

### Requirement 15: Event Explanation Mode

**User Story:** As a learner, I want a "What Actually Happened?" mode that explains simulation events in plain language, so that I can understand the chronological sequence of operations without prior expertise.

#### Acceptance Criteria

1. WHEN the user activates "What Actually Happened?" mode, THE Visualization_System SHALL display the Event_Log as an ordered list of plain-language explanations alongside the visualization, where each explanation is a single sentence using only terms defined in the Glossary.
2. WHEN the user selects an event in the explanation list, THE Timeline SHALL jump to that event and THE Visualization_System SHALL highlight the relevant components.
3. THE Event_Log explanations SHALL use terminology defined in the Glossary and avoid undefined abbreviations.
4. WHEN "What Actually Happened?" mode is activated and the Event_Log is empty, THE Visualization_System SHALL display a message stating "No events recorded. Run a simulation first."

### Requirement 16: Performance Investigation Mode

**User Story:** As a learner, I want a "Why Is This Slow?" mode that identifies performance bottlenecks and explains their causes, so that I can learn to recognize and fix common GPU performance issues.

#### Acceptance Criteria

1. WHEN the user activates "Why Is This Slow?" mode, THE Simulation_Engine SHALL analyze the Event_Log within 3 seconds and identify performance bottlenecks where any single issue accounts for more than 15% of total execution time or causes more than 30% throughput deviation from peak.
2. THE Visualization_System SHALL display identified bottlenecks as expandable diagnostic cards ranked by severity (highest impact first), limited to a maximum of 10 cards, each containing the issue description, affected components, quantified impact, and a suggested optimization.
3. WHEN the user clicks a diagnostic card, THE Visualization_System SHALL highlight the affected simulation events and components in the central visualization and Timeline.
4. WHEN analysis identifies no bottlenecks exceeding the threshold, THE Visualization_System SHALL display a message stating "No significant bottlenecks detected. Execution appears efficient for the current configuration."

### Requirement 17: Learning Path

**User Story:** As a learner, I want a structured 20-lesson progression linking concepts to simulations, so that I can follow a guided curriculum from basics to advanced GPU understanding.

#### Acceptance Criteria

1. THE Learning_Path SHALL present 20 lessons in sequential order, each containing a conceptual explanation, 3–10 key terms defined in the Glossary, and a link to a relevant simulation or Guided_Experiment identified by name.
2. WHEN the user activates the "Complete Lesson" control, THE Learning_Path SHALL mark the lesson as completed and unlock the next lesson within 1 second.
3. THE Learning_Path lesson pages SHALL use a responsive layout for viewports between 320px and 1440px width with a minimum text size of 16px.
4. WHEN the user clicks a simulation link within a lesson, THE Visualization_System SHALL load the referenced simulation (confirmed by name matching the lesson reference) with pre-configured parameters matching the lesson context.
5. WHEN the user attempts to access a locked lesson, THE Learning_Path SHALL display a message identifying the prerequisite lesson with a link to navigate to that prerequisite.
6. THE Learning_Path SHALL persist lesson completion state across browser sessions using local storage, restoring the user's progress on subsequent visits.

### Requirement 18: Accessibility

**User Story:** As a learner with accessibility needs, I want the application to support keyboard navigation, screen readers, and reduced motion, so that I can use GPU Explorer regardless of ability.

#### Acceptance Criteria

1. THE Visualization_System SHALL support full keyboard navigation with a logical tab order matching the visual layout (left-to-right, top-to-bottom) for all interactive elements, including panel switching, playback controls, timeline navigation, and component selection, with no keyboard traps.
2. THE Visualization_System SHALL provide ARIA labels for all interactive components and visualization elements describing their purpose and current state, and SHALL use ARIA live regions to announce dynamic content changes within 1 second of the change occurring.
3. WHEN the user has enabled reduced motion in their operating system preferences, THE Visualization_System SHALL replace all animations with instantaneous state transitions.
4. THE Visualization_System SHALL encode all state information using shape or pattern in addition to color, ensuring no information is conveyed by color alone.
5. THE Visualization_System SHALL maintain a minimum contrast ratio of 4.5:1 for all text and 3:1 for all interactive component boundaries, and SHALL display a visible focus indicator with at least 3:1 contrast ratio against adjacent colors on all focusable elements.

### Requirement 19: State Management

**User Story:** As a developer, I want centralized predictable state management, so that simulation state, UI state, and visualization state remain consistent across all panels.

#### Acceptance Criteria

1. THE Simulation_Engine SHALL manage all application state through Zustand stores with clearly separated slices: simulation state (kernel data, Architecture_Profile, Event_Log, current cycle count), UI state (panel visibility, selected entities, user preferences), and playback state (current position, speed multiplier, play/pause status).
2. WHEN a simulation event updates state, THE Simulation_Engine SHALL notify all subscribed Visualization_System components within one animation frame (16ms); IF a subscriber callback fails, THEN THE Simulation_Engine SHALL continue notifying remaining subscribers and log the failure.
3. THE Simulation_Engine SHALL support serialization of the complete application state to enable state snapshots for debugging and sharing.
4. IF deserialization of a state snapshot fails, THEN THE Simulation_Engine SHALL reject the snapshot, retain the current application state unchanged, and display an error indication identifying the corruption or incompatibility.

### Requirement 20: Simulation Data Serialization

**User Story:** As a developer, I want simulation configurations and results to be reliably serialized and deserialized, so that experiments can be saved, shared, and reproduced.

#### Acceptance Criteria

1. THE Simulation_Engine SHALL serialize simulation configuration (kernel, launch parameters, Architecture_Profile) to JSON format, representing floating-point values to 10 significant digits.
2. THE Simulation_Engine SHALL deserialize JSON configuration back into a valid simulation configuration object, applying schema-defined default values for any optional fields not present in the input.
3. FOR ALL valid simulation configurations, serializing then deserializing then serializing SHALL produce byte-identical JSON output (round-trip property).
4. IF the Simulation_Engine receives malformed JSON or a configuration failing Zod schema validation, THEN THE Simulation_Engine SHALL return a descriptive error message identifying the invalid field by its full path (e.g., "config.launchParams.blockSize").
5. IF the Simulation_Engine receives a serialized configuration exceeding 10 MB in size, THEN THE Simulation_Engine SHALL reject the input with an error message stating the size limit.

### Requirement 21: Technology Stack Compliance

**User Story:** As a developer, I want the application built with the specified technology stack, so that the codebase is maintainable, performant, and consistent.

#### Acceptance Criteria

1. THE Simulation_Engine SHALL be implemented using Next.js with strict TypeScript (tsconfig strict: true, no use of the `any` type).
2. THE Visualization_System SHALL use Tailwind CSS and shadcn/ui for layout and UI components.
3. THE Visualization_System SHALL render GPU visualizations using SVG or Canvas elements (not WebGL or 3D libraries).
4. THE Simulation_Engine SHALL validate all external inputs and configuration data using Zod schemas, returning structured validation errors containing the field path and violation description.
5. THE Simulation_Engine SHALL include a test suite using Vitest with property-based tests achieving a minimum of 80% line coverage.

### Requirement 22: Animation Semantics

**User Story:** As a learner, I want animations to convey meaning about GPU operations rather than being decorative, so that visual motion helps me understand execution flow.

#### Acceptance Criteria

1. THE Visualization_System SHALL use animation exclusively to represent data movement, state transitions, or temporal sequences in the simulation, with each animation lasting between 200ms and 2000ms at default (1x) playback speed.
2. THE Visualization_System SHALL not use decorative animations, loading spinners exceeding 2 seconds display, or attention-seeking motion unrelated to simulation state.
3. WHEN an animation represents data movement between memory levels, THE Visualization_System SHALL animate along the physical path in the memory hierarchy with consistent directional encoding: movement toward the processor represents a read and movement away from the processor represents a write.
4. WHEN multiple animations are active simultaneously, THE Visualization_System SHALL render each animation concurrently without merging them into a single animation.
5. THE Visualization_System SHALL use distinct animation styles for data movement (translation along a path) versus state changes (in-place visual transition such as color or pattern change).

### Requirement 23: Roofline and Compute vs Memory Bound Exploration

**User Story:** As a learner, I want to interactively explore arithmetic intensity and understand whether a kernel is compute-bound or memory-bound, so that I can reason about GPU performance limits.

#### Acceptance Criteria

1. THE Visualization_System SHALL render a roofline chart plotting achievable performance (FLOPS) against arithmetic intensity (FLOPS/byte) for the active Architecture_Profile, with both axes derived from Architecture_Profile values (peak compute from SM count and clock, peak bandwidth from memory bandwidth field) and the ridge point explicitly marked.
2. WHEN the user adjusts the arithmetic intensity slider (range 0.1–1000 FLOPS/byte), THE Visualization_System SHALL update the kernel's position on the roofline chart within 100ms and display a classification label indicating "Compute-bound" or "Memory-bound."
3. THE Visualization_System SHALL visually distinguish the compute-bound region from the memory-bound region on the roofline chart using distinct fill patterns.
4. THE Guided_Experiment for Arithmetic Intensity SHALL allow the user to adjust operation count and data transfer size independently and observe the resulting shift on the roofline chart.
5. IF the active Architecture_Profile does not contain sufficient data to derive both axes (peak FLOPS and peak bandwidth), THEN THE Visualization_System SHALL display a message stating which Architecture_Profile field is missing and disable the roofline chart.
