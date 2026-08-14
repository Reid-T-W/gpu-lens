# GPU Explorer (gpu-lens)

An interactive educational web application for exploring GPU architecture through deterministic simulations with progressive disclosure.

[![Next.js](https://img.shields.io/badge/Next.js-16-black)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-blue)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-blue)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-38bdf8)](https://tailwindcss.com/)

---

## Table of Contents

- [Overview](#overview)
- [Features](#features)
- [Getting Started](#getting-started)
  - [Prerequisites](#prerequisites)
  - [Installation](#installation)
  - [Scripts](#scripts)
- [Application Layout](#application-layout)
- [Usage Guide](#usage-guide)
  - [GPU Architecture Visualization](#gpu-architecture-visualization)
  - [Semantic Zoom](#semantic-zoom)
  - [Deterministic Simulation](#deterministic-simulation)
  - [Event Playback](#event-playback)
  - [Guided Experiments](#guided-experiments)
  - [Architecture Explorer](#architecture-explorer)
  - [Roofline Chart](#roofline-chart)
  - [Learning Path](#learning-path)
  - [Event Explanation Mode](#event-explanation-mode)
  - [Performance Investigation Mode](#performance-investigation-mode)
- [Keyboard Shortcuts](#keyboard-shortcuts)
- [Architecture Profiles](#architecture-profiles)
- [Project Structure](#project-structure)
- [Tech Stack](#tech-stack)
- [Accessibility](#accessibility)
- [Testing](#testing)
- [Contributing](#contributing)
- [License](#license)

---

## Overview

GPU Explorer is a browser-based educational tool that lets you visualize and interact with GPU architecture concepts. Rather than reading static diagrams, you can run deterministic simulations of GPU kernels and observe — cycle by cycle — how threads execute, how memory is accessed, and where performance bottlenecks arise.

The application is designed around **progressive disclosure**: start with a high-level conceptual view and zoom in to see execution details at the SM, warp, or thread level.

---

## Features

| Feature | Description |
|---------|-------------|
| **GPU Architecture Visualization** | Interactive SVG rendering of GPU components: Grid, Blocks, Warps, Threads, SMs, and the Memory Hierarchy |
| **Semantic Zoom** | 4 zoom levels (Conceptual, Execution, SM, Memory) — each reveals progressively more detail |
| **Deterministic Simulation** | Run the Vector Addition kernel (`C[i] = A[i] + B[i]`) and observe every cycle |
| **Event Playback** | Step through simulation events one by one, or play at variable speed (0.25x–4x) |
| **5 Guided Experiments** | Hands-on explorations of Memory Coalescing, Warp Divergence, Bank Conflicts, Occupancy, and Arithmetic Intensity |
| **Architecture Explorer** | Compare 3 GPU profiles side-by-side (EduCore 101, Nova 3060, Titan 4090) |
| **Roofline Chart** | Interactive SVG log-log chart showing compute-bound vs memory-bound regions |
| **20-Lesson Learning Path** | Progressive curriculum from "What is a GPU Thread?" to "Optimization Strategies" |
| **Event Explanation Mode** | Every simulation event explained in plain language ("What Actually Happened?") |
| **Performance Investigation Mode** | Bottleneck detection with ranked diagnostic cards ("Why Is This Slow?") |
| **Full Accessibility** | Keyboard navigation, ARIA live regions, reduced motion support, color-independent state encoding |

---

## Getting Started

### Prerequisites

- **Node.js** 18+ (LTS recommended)
- **npm** 9+

### Installation

```bash
git clone https://github.com/Reid-T-W/gpu-lens.git
cd gpu-lens
npm install
```

### Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start the development server (with hot reload) |
| `npm run build` | Create a production build |
| `npm start` | Start the production server |
| `npm test` | Run all tests (Vitest) |
| `npm run test:watch` | Run tests in watch mode |
| `npm run lint` | Run ESLint |

Start the development server and open [http://localhost:3000](http://localhost:3000) in your browser.

---

## Application Layout

GPU Explorer uses a **4-panel resizable layout**:

```
┌───────────────┬──────────────────────────────┬───────────────┐
│               │                              │               │
│   Explorer    │     Central Visualization    │   Inspector   │
│   (20%)       │          (center)            │   (20%)       │
│               │                              │               │
│  Component    │   GPU Renderer / Experiments │  Component    │
│  hierarchy    │   Zoom controls              │  details      │
│  tree         │                              │  (registers,  │
│               │                              │   memory,     │
│               │                              │   state)      │
├───────────────┴──────────────────────────────┴───────────────┤
│                     Timeline (25vh)                           │
│        Event timeline + Playback controls                    │
│        (Play/Pause/Step/Speed)                               │
└──────────────────────────────────────────────────────────────┘
```

| Panel | Purpose |
|-------|---------|
| **Explorer** (left, 20%) | GPU component hierarchy tree. Click nodes to navigate the visualization. |
| **Central** (center) | Main visualization area with zoom controls, GPU renderer, and guided experiments. |
| **Inspector** (right, 20%) | Details of the selected component — registers, memory addresses, execution state. |
| **Timeline** (bottom, 25vh) | Event timeline with playback controls: Play, Pause, Step Forward/Back, Speed (0.25x–4x). |

---

## Usage Guide

### GPU Architecture Visualization

The central panel renders GPU components as interactive SVG elements:

- **Grid** — The top-level container for all thread blocks
- **Blocks** — Groups of threads that execute together on a Streaming Multiprocessor (SM)
- **Warps** — Groups of 32 threads executing in lockstep (SIMT)
- **Threads** — Individual execution units
- **Memory Hierarchy** — Global memory, shared memory, L1/L2 caches, registers

Click on any component in the Explorer tree or directly on the visualization to select it. The Inspector panel will show its details.

### Semantic Zoom

The visualization supports 4 zoom levels that progressively reveal more detail:

| Level | What You See |
|-------|-------------|
| **Conceptual** | High-level GPU architecture overview (Grid, SMs, Memory) |
| **Execution** | Block-level execution, warp scheduling |
| **SM** | Internal SM details — warp states, register files, shared memory banks |
| **Memory** | Cache lines, memory transactions, coalescing behavior |

Use the zoom controls in the central panel or scroll to change zoom levels.

### Deterministic Simulation

GPU Explorer simulates the **Vector Addition kernel** (`C[i] = A[i] + B[i]`):

1. The simulation runs in a **Web Worker** so the UI remains responsive
2. Every cycle produces deterministic events — the same inputs always produce the same output
3. Events include: thread dispatches, memory requests, cache hits/misses, warp stalls, and completions

The simulation starts automatically when you load the application. You can control playback from the Timeline panel.

### Event Playback

The Timeline panel provides full playback control:

- **Play/Pause** — Start or stop automatic event advancement
- **Step Forward** — Advance one event at a time
- **Step Backward** — Go back one event
- **Speed Control** — Adjust playback speed: 0.25x, 0.5x, 1x, 2x, 4x
- **Jump to Start/End** — Use Home/End keys to jump to the first or last event

Each event on the timeline is clickable. Selecting an event updates the visualization to show the GPU state at that point.

### Guided Experiments

GPU Explorer includes 5 hands-on experiments that let you explore core GPU performance concepts:

#### How to Use

1. In the central panel, locate the **Guided Experiments** section
2. Select one of the 5 experiments
3. Read the **Learning Objective** and instructional annotations
4. Adjust parameters using the sliders and input controls
5. Observe how metrics change in real-time as you modify parameters
6. Use **"Reset to Defaults"** to restore original values
7. Invalid parameter values display error messages with allowed ranges

#### Available Experiments

**1. Memory Coalescing**
Explore how memory access patterns affect transaction efficiency.
- Access patterns: Sequential, Strided, Random
- Observe: Number of memory transactions, bandwidth utilization, coalescing efficiency

**2. Warp Divergence**
See how conditional branches cause warps to split and serialize.
- Modify: Branch threshold values
- Observe: Active mask, divergent paths, serialization overhead

**3. Shared Memory Bank Conflicts**
Understand how stride patterns cause bank conflicts and serialization.
- Modify: Access stride pattern
- Observe: Conflict count, serialized accesses, bank utilization

**4. Occupancy**
See how resource usage affects how many warps can run simultaneously.
- Modify: Registers per thread, shared memory per block, block size
- Observe: Theoretical occupancy, active warps per SM, limiting factor

**5. Arithmetic Intensity**
Explore the relationship between compute and memory operations.
- Modify: FLOPS per byte ratio
- Observe: Roofline classification (compute-bound vs memory-bound), achieved performance

### Architecture Explorer

Compare GPU architectures side-by-side:

1. Open the Architecture Explorer from the central panel
2. Select up to 3 GPU profiles to compare
3. View specifications, SM counts, memory configurations, and theoretical performance

See [Architecture Profiles](#architecture-profiles) for available GPU profiles.

### Roofline Chart

The Roofline Chart is an interactive SVG log-log plot that shows:

- **X-axis**: Arithmetic intensity (FLOPS/byte)
- **Y-axis**: Performance (GFLOPS)
- **Roofline boundary**: The maximum achievable performance given memory bandwidth and compute limits
- **Operating point**: Where your current kernel configuration sits on the chart

Points below the memory bandwidth slope are **memory-bound**; points below the compute ceiling are **compute-bound**.

### Learning Path

A structured 20-lesson curriculum that progresses from fundamentals to optimization:

#### How to Use

1. The Learning Path shows 20 sequential lessons
2. **Lesson 1** is unlocked by default; subsequent lessons unlock after completing the prerequisite
3. Expand a lesson to see its concept explanation, key terms, and linked simulation
4. Click **"Complete Lesson"** to mark it done and unlock the next lesson
5. Click **"Open Simulation"** to load the referenced experiment with pre-configured parameters
6. Progress persists in **localStorage** across browser sessions

#### Curriculum Range

- Lesson 1: "What is a GPU Thread?"
- ...through progressive topics...
- Lesson 20: "Optimization Strategies"

### Event Explanation Mode

**"What Actually Happened?"**

Toggle Event Explanation Mode to see every simulation event described in plain language:

- Each event shows a human-readable description of what occurred
- Explains cause and effect (e.g., "Thread 42 requested address 0x1000 → L1 cache miss → forwarded to L2")
- Helps build intuition for GPU execution patterns

### Performance Investigation Mode

**"Why Is This Slow?"**

Toggle Performance Investigation Mode to get automated bottleneck analysis:

- Detects performance issues: memory stalls, bank conflicts, low occupancy, warp divergence
- Presents ranked **diagnostic cards** ordered by impact
- Each card explains the problem and suggests what parameter changes could help
- Links directly to the relevant guided experiment

---

## Keyboard Shortcuts

### Panel Navigation

| Shortcut | Action |
|----------|--------|
| `Alt + 1` | Focus Explorer panel |
| `Alt + 2` | Focus Central panel |
| `Alt + 3` | Focus Inspector panel |
| `Alt + 4` | Focus Timeline panel |

### Playback Controls

| Shortcut | Action |
|----------|--------|
| `Space` | Play / Pause simulation |
| `Arrow Left` | Step backward one event |
| `Arrow Right` | Step forward one event |
| `Home` | Jump to first event (in Timeline) |
| `End` | Jump to last event (in Timeline) |

### Navigation

| Shortcut | Action |
|----------|--------|
| `Arrow Up` | Navigate up in Explorer tree |
| `Arrow Down` | Navigate down in Explorer tree |
| `Escape` | Close overlay panels (mobile) |

---

## Architecture Profiles

GPU Explorer includes 3 GPU profiles for comparison:

| Profile | SMs | Max Threads/Block | Registers/SM | Shared Memory/SM |
|---------|-----|-------------------|--------------|------------------|
| **EduCore 101** (Educational) | 4 | 512 | 32 KB | 16 KB |
| **Nova 3060** (Mid-range) | 28 | 1024 | 256 KB | 48 KB |
| **Titan 4090** (High-end) | 128 | 1024 | 256 KB | 100 KB |

---

## Project Structure

```
src/
├── app/                        # Next.js App Router
│   ├── page.tsx                # Root page
│   ├── AppShell.tsx            # Application shell with panel layout
│   └── layout.tsx              # Root layout with metadata
├── components/
│   ├── accessibility/          # LiveRegionAnnouncer, SimulationStatusAnnouncer
│   ├── architecture/           # ArchitectureExplorer, ArchitectureComparison
│   ├── experiments/            # GuidedExperimentView, MemoryCoalescing, WarpDivergence, etc.
│   ├── learning/               # LearningPathView
│   ├── modes/                  # EventExplanationMode, PerformanceInvestigationMode
│   ├── playback/               # PlaybackControls, TimelinePanel
│   ├── ui/                     # shadcn/ui components (Button, LoadingIndicator)
│   ├── visualization/          # GPUComponentRenderer, SemanticZoomController, WarpVisualization, etc.
│   └── workspace/              # WorkspaceLayout, ExplorerPanel, InspectorPanel
├── hooks/                      # Custom React hooks
│   ├── useKeyboardNavigation.ts
│   ├── useMediaQuery.ts
│   └── useAnimationEngine.ts
├── lib/
│   ├── accessibility/          # keyboard-navigation, reduced-motion, state-patterns
│   ├── analyzers/              # coalescing, divergence, bank-conflict, occupancy, performance, roofline
│   ├── animation/              # AnimationEngine
│   ├── experiments/            # framework, patterns, scenarios, use-experiment hook
│   ├── explanations/           # event-explainer
│   ├── learning/               # lessons data, progress persistence
│   └── sim/                    # engine, types, events, schemas, profiles, kernels, worker
├── store/                      # Zustand state management
│   ├── simulation slice        # Simulation state (kernel, events, results)
│   ├── ui slice                # UI state (panels, zoom, selections)
│   └── playback slice          # Playback state (position, speed, playing)
tests/
├── unit/                       # Unit tests for all modules
├── a11y/                       # Accessibility tests (ARIA, keyboard, reduced motion)
└── accessibility/              # State pattern encoding tests
```

---

## Tech Stack

| Technology | Purpose |
|-----------|---------|
| **Next.js 16** | React framework with App Router |
| **React 19** | UI library with concurrent features |
| **TypeScript** (strict mode) | Type-safe development |
| **Tailwind CSS 4** | Utility-first styling |
| **shadcn/ui** | Accessible UI component primitives |
| **Zustand 5** | Lightweight state management (3 slices: Simulation, UI, Playback) |
| **Web Workers** | Non-blocking simulation execution |
| **Vitest** | Unit and integration testing |
| **fast-check** | Property-based testing |

### Architecture Highlights

- **Simulation runs in a Web Worker** — The UI thread is never blocked by simulation computation
- **Zustand with 3 slices** — Clean separation of concerns (Simulation, UI, Playback)
- **SVG/Canvas rendering** — GPU components rendered as interactive vector graphics with semantic zoom
- **Deterministic engine** — Same inputs always produce the same simulation trace

---

## Accessibility

GPU Explorer is built with accessibility as a first-class concern:

- **Keyboard navigation** — All panels and interactive elements are reachable via keyboard (see [Keyboard Shortcuts](#keyboard-shortcuts))
- **ARIA live regions** — Simulation state changes are announced to screen readers
- **Reduced motion** — Respects `prefers-reduced-motion` media query; disables animations when set
- **Color-independent encoding** — State information is conveyed through shape, pattern, and text — not color alone
- **Focus management** — Panel focus is managed programmatically with clear focus indicators
- **Semantic HTML** — Proper heading hierarchy, landmark regions, and role attributes

---

## Testing

Run the full test suite:

```bash
npm test
```

Run tests in watch mode during development:

```bash
npm run test:watch
```

The test suite includes:

- **Unit tests** — Core logic for analyzers, simulation engine, state management
- **Property-based tests** — Using fast-check for invariant verification across random inputs
- **Accessibility tests** — ARIA attribute correctness, keyboard navigation flows, reduced motion behavior

---

## Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/my-feature`)
3. Make your changes
4. Run tests (`npm test`) and linting (`npm run lint`)
5. Commit with a descriptive message
6. Open a Pull Request

---

## License

This project is part of the GPU Explorer educational initiative.

---

<p align="center">
  Built with curiosity about how GPUs actually work.
</p>
