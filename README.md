# GPU Lens

An interactive educational web application for exploring GPU architecture through deterministic simulations and progressive disclosure. Learn how threads, warps, blocks, and Streaming Multiprocessors work — visually.

[![Next.js](https://img.shields.io/badge/Next.js-16-black)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-blue)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-blue)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-38bdf8)](https://tailwindcss.com/)

---

## Table of Contents

- [Overview](#overview)
- [Features](#features)
- [Application Layout](#application-layout)
- [Getting Started](#getting-started)
- [Configuration](#configuration)
- [Usage Guide](#usage-guide)
- [How Kiro Was Used](#how-kiro-was-used)
- [Rate Limits and Usage Restrictions](#rate-limits-and-usage-restrictions)
- [Testing](#testing)
- [Project Structure](#project-structure)
- [Tech Stack](#tech-stack)
- [Architecture Highlights](#architecture-highlights)
- [Attribution](#attribution)
- [License](#license)

---

## Overview

GPU Lens is a browser-based educational tool that lets you visualize and interact with GPU architecture concepts. Rather than reading static diagrams, you can:

- **Explore the thread hierarchy** — see how threads are grouped into blocks, and how the GPU divides each block's threads into warps. Blocks are then scheduled onto Streaming Multiprocessors (SMs).
- **Run deterministic simulations** — step through a vector addition kernel cycle-by-cycle and observe memory accesses, cache behavior, and warp execution
- **Inspect warp divergence** — watch how conditional branches split a warp into serialized paths with active masks
- **Analyze compute vs memory bottlenecks** — understand arithmetic intensity and the Roofline model through interactive parameter tuning
- **Ask an AI assistant** — each panel includes a context-aware AI that can explain what you're seeing using the actual values from the current state

The application is designed around progressive disclosure: start with the GPU Lens structural overview to learn the basics, then move to the Kernel Inspector to see execution in action, and finally analyze performance characteristics.

---

## Features

| Feature | Description |
|---------|-------------|
| **GPU Lens Panel** | Interactive structural diagram: 4 SMs in a 1x2 grid, configurable block size (32–128) and block count (1–4). Hover warps to see 32 thread IDs with `blockIdx.x * blockDim.x + threadIdx.x` calculation tooltips. |
| **Vector Addition Inspector** | Full kernel simulation with cycle-by-cycle event playback. GPU chip diagram with interactive components (SMs, warps, caches, registers). Paired with annotated kernel source code highlighting the current instruction. |
| **Divergence Inspector** | Simulates a divergent branch (`if threadId < 16`) showing how a warp splits into two paths with active masks, masked lanes, and reconvergence at a sync barrier. |
| **Compute vs Memory Bound** | Roofline-model analysis tool. Select between a memory-bound (vector addition) and compute-bound (iterative multiply-add) kernel, adjust problem size N from 1K to 100M, and see derived metrics: arithmetic intensity, bottleneck classification, memory/compute time breakdown. |
| **AI Assistant (per panel)** | Context-aware AI in each panel that receives the full current state. Supports beginner/mid/expert levels. Renders responses with markdown and LaTeX math via KaTeX. |
| **Thread Detail Modal** | Click any thread in the GPU chip diagram to open a detailed execution visualization showing the pipeline stages (fetch, decode, register read, ALU, memory, register write) with AI explanation. |
| **Event Playback** | Play/pause/step through simulation events at configurable speed (0.25x–4x). Timeline bar shows event dots color-coded by type with hover tooltips. |
| **Export Trace** | Export the current simulation trace as a PDF document. |

---

## Application Layout

### Desktop Layout

```
┌──────────────────────────────────────────────────────────────┐
│  Header: GPULens branding | Kernel info | Status | Actions   │
├──────────┬───────────────────────────────────┬───────────────┤
│          │                                   │               │
│  Left    │        Main Content Area          │    Right      │
│  Sidebar │                                   │    Sidebar    │
│          │  GPU Lens: Diagram + Controls     │               │
│  Nav:    │   OR                              │  AI Assistant │
│  - GPU   │  Inspector: GPU Chip + Code       │  Sim Log      │
│    Lens  │   OR                              │  HW Specs     │
│  - Kernel│  Memory Map: Analysis Dashboard   │  Thread Info  │
│    Insp. │                                   │               │
│  - Comp  │                                   │               │
│    vs Mem│                                   │               │
├──────────┴───────────────────────────────────┴───────────────┤
│  Timeline: Playback controls | Speed | Event dots | Counter  │
└──────────────────────────────────────────────────────────────┘
```

### Navigation Hierarchy

| Nav Item | Description |
|----------|-------------|
| **GPU Lens** (default) | Structural overview — learn what warps, blocks, and SMs are |
| **Kernel Inspector** (expandable) | Two sub-options: Vector Addition Inspector and Divergence Inspector |
| **Compute vs Memory Bound** | Performance analysis with the Roofline model |

### Panel Visibility Rules

- **GPU Lens**: Right sidebar and timeline are hidden (AI is inline in the panel)
- **Kernel Inspectors**: All panels visible — left sidebar with playback/legend, right sidebar with AI + diagnostics, bottom timeline
- **Compute vs Memory Bound**: Right sidebar hidden (self-contained analysis dashboard)

---

## Getting Started

### Live Demo

The app is deployed and accessible at: **[https://gpu-lens.vercel.app/](https://gpu-lens.vercel.app/)**

> **Note:** GPU Lens is currently best viewed on a desktop browser. Mobile responsiveness has not been fully implemented — some panels and visualizations may not display optimally on smaller screens.

### Local Setup

If you prefer to run the app locally:

#### Prerequisites

- **Node.js** 18+ (LTS recommended)
- **npm** 9+
- **Gemini API key** (for the AI assistant feature) — get one from [Google AI Studio](https://aistudio.google.com/apikey)

### Installation

```bash
git clone https://github.com/Reid-T-W/gpu-lens.git
cd gpu-lens
npm install
```

### Environment Setup

Copy the example environment file and add your API key:

```bash
cp .env.local.example .env.local
```

Edit `.env.local` and set your Gemini API key:

```
GEMINI_API_KEY=your_gemini_api_key_here
```

### Running the App

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

### Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start the development server (hot reload) |
| `npm run build` | Create a production build |
| `npm start` | Start the production server |
| `npm test` | Run all tests (Vitest, single run) |
| `npm run test:watch` | Run tests in watch mode |
| `npm run lint` | Run ESLint |

---

## Configuration

### Required Environment Variables

| Variable | Description | Required |
|----------|-------------|----------|
| `GEMINI_API_KEY` | Google Gemini API key for the AI assistant | Yes (for AI features) |

The AI assistant will show "AI service not configured. GEMINI_API_KEY is missing." if the key is missing or invalid. The rest of the application (simulations, visualizations, analysis) works fully without it.

### API Key Setup

1. Go to [Google AI Studio](https://aistudio.google.com/apikey)
2. Create a new API key
3. Add it to your `.env.local` file as `GEMINI_API_KEY=your_key`

### Service Costs

The AI assistant uses the **Gemini 3.6 Flash** model via the Google Generative AI API. Gemini Flash has a generous free tier. Costs depend on your usage volume — typical educational queries are very short and stay well within free limits. See [Google's Gemini pricing](https://ai.google.dev/pricing) for current rates.

---

## Usage Guide

### 1. GPU Lens (Start Here)

This is the landing page. It teaches the fundamental thread hierarchy:

- **Adjust block size** (32, 64, 96, 128) to see how threads are divided into warps
- **Adjust number of blocks** (1–4) to see how blocks are assigned to SMs
- **Hover any warp** to reveal all 32 thread IDs
- **Hover any thread** to see the calculation: `blockIdx.x * blockDim.x + threadIdx.x`
- **Ask the AI** questions like "What is a warp?" or "Why 32 threads?"
- **Click "Go to Kernel Inspector"** when ready to see execution in action

### 2. Kernel Inspector — Vector Addition

Simulates `C[i] = A[i] + B[i]` for 32 threads:

- The **GPU chip diagram** (left) shows SMs, warps, caches, and registers with real-time state highlighting
- The **kernel code panel** (right) highlights the current instruction being executed
- Use **playback controls** (left sidebar or timeline) to step through events
- The **timeline bar** at the bottom shows every event as a color-coded dot — hover to see the event type and cycle
- **Expand the Simulation Log** panel (right sidebar) to read the exact sequence of events as they happen (instruction issues, cache hits/misses, data movement, register operations)
- **Ask the AI assistant** (right sidebar) about the current simulation state — it knows which event you're on, what component is active, and can explain what's happening and why
- **Click a thread dot** to open the Thread Detail Modal with pipeline visualization

### 3. Kernel Inspector — Divergence

Simulates a kernel with `if (threadIdx.x < 16)` branching:

- Watch how the warp **diverges** into two paths (threads 0–15 vs 16–31)
- See **active masks** change as the GPU serializes divergent paths
- Observe **masked lanes** (wasted compute slots) during each path
- See **reconvergence** at the sync barrier where the full mask is restored
- The **timeline bar** at the bottom shows divergence and convergence events — step through to see the exact sequence
- **Expand the Simulation Log** (right sidebar) to read each event in detail: branch instruction, warp_diverge, path A execution, path B execution, warp_converge
- **Ask the AI assistant** about the current state — e.g., "Why is this warp diverged?" or "What are masked lanes?" — it sees the active masks and current event and will explain using the actual simulation values

### 4. Compute vs Memory Bound

Interactive performance analysis:

- **Select a kernel** — Vector Addition (memory-bound) or Iterative Computation (compute-bound)
- **Adjust problem size N** (1K to 100M) to see how pipeline fill affects bandwidth utilization
- **Read derived metrics** — total bytes, total FLOPs, arithmetic intensity
- **See the bottleneck** — the panel classifies the kernel as memory-bound, compute-bound, or balanced based on modeled execution times
- **Tune model assumptions** (expand the assumptions panel) to adjust theoretical bandwidth and compute throughput

---

## How Kiro Was Used

GPU Lens was designed, planned, and implemented using **Kiro** as the primary AI development partner across 17 collaborative sessions. The project followed Kiro's spec-driven development workflow.

### Development Process

**Phase 1 — Specification.** The developer provided Kiro with a comprehensive 42-section product specification covering GPU architecture visualization requirements, simulation behavior, UX principles, and educational design. Kiro transformed this into a formal requirements document (23 testable requirements), a technical design document (defining the Web Worker simulation engine, Zustand state architecture, TypeScript interfaces, and component hierarchy), and a 22-task implementation plan with dependency tracking.

**Phase 2 — Structured Implementation.** Tasks were executed in dependency order, with Kiro handling parallel subtasks when possible (e.g., five analysis modules built concurrently). Each task cycle included implementation, test execution, and build verification before proceeding.

**Phase 3 — Iterative Refinement.** The developer tested the running application after each batch of tasks, reported issues (runtime errors, simulation inaccuracies, UI problems), and directed corrections. The developer's GPU architecture expertise was essential for validating simulation correctness — particularly for divergence modeling, active mask behavior, and memory hierarchy semantics.

### Collaboration Model

The developer served as architect, domain expert, and feature designer: defining what to build, what to remove, verifying correctness of GPU execution semantics, and making all key design decisions. Beyond the initial specification, the developer continuously suggested features aimed at making GPU concepts easier to understand — for example, the Thread Detail Modal that visualizes exact ALU operations and register values at each pipeline stage, the hover-to-reveal thread ID calculation tooltips showing `blockIdx.x * blockDim.x + threadIdx.x`, the context-aware AI panels that receive the full current state, and the GPU Lens structural overview as a gentler entry point before diving into execution. Many such feature suggestions originated from the developer's understanding of what learners struggle with when first encountering GPU architecture.

Kiro served as implementation partner: translating specifications and feature ideas into code, managing file structure, running builds and tests, and executing multi-file refactors. The developer directed pixel-level UI adjustments, corrected simulation logic, chose API models when issues arose, and demanded accuracy over completion speed.

### Key Outcomes

- Spec-first approach prevented scope creep and maintained architectural coherence
- Parallel task execution accelerated implementation of independent modules
- Iterative testing caught compounding errors early
- The hardest problems (divergence simulation accuracy, active mask modeling) required multiple correction passes guided by domain expertise

---

## Rate Limits and Usage Restrictions

The only rate limit affecting this application is the one imposed by the **Google Gemini API** (accessed via a personal API key).

If you hit rate limits, the AI assistant will display an error message. The rest of the application (simulations, visualizations, structural diagrams, analysis) continues to work normally without any API dependency.

There are no other rate limits, authentication requirements, or usage restrictions for the application itself.

---

## Testing

### Running Tests

```bash
# Run all tests (single pass)
npm test

# Run tests in watch mode during development
npm run test:watch
```

### Test Suite

The project uses **Vitest** as the test runner with the following test categories:

- **Unit tests** — Core simulation engine logic, analysis modules (coalescing, divergence, bank conflicts, occupancy), state management
- **Property-based tests** — Using `fast-check` for invariant verification across random inputs (determinism, serialization round-trips, parameter validation)

### Test Credentials

No test credentials are required. The test suite runs entirely offline without API calls. The AI assistant feature is not tested in the automated suite (it requires a live Gemini API key).

### Build Verification

```bash
npm run build
```

A successful build confirms TypeScript type-checking passes and all pages compile correctly.

---

## Project Structure

```
src/
├── app/                              # Next.js App Router
│   ├── api/ai/explain/
│   │   ├── route.ts                  # Non-streaming AI endpoint
│   │   └── stream/route.ts           # SSE streaming AI endpoint
│   ├── AppShell.tsx                   # Main shell: header, nav, content routing, sidebars
│   ├── globals.css                    # Global styles + markdown/KaTeX styles
│   ├── layout.tsx                     # Root layout with metadata and fonts
│   └── page.tsx                       # Root page (renders AppShell)
├── components/
│   ├── accessibility/
│   │   ├── index.ts                   # Barrel export
│   │   ├── LiveRegionAnnouncer.tsx    # ARIA live region provider and announcer
│   │   └── SimulationStatusAnnouncer.tsx  # Announces simulation state changes
│   ├── debugger/
│   │   ├── AIAssistantPanel.tsx       # Main AI assistant (kernel inspector sidebar)
│   │   ├── DivergenceCodePanel.tsx    # Divergence kernel source with line highlighting
│   │   ├── HardwareSpecs.tsx          # Architecture specs display
│   │   ├── KernelCodePanel.tsx        # Vector addition kernel source with highlighting
│   │   ├── MemoryMapView.tsx          # Compute vs Memory Bound analysis dashboard
│   │   ├── NoteWithHover.tsx          # Inline annotation tooltips for code panels
│   │   ├── SimulationLog.tsx          # Event log display
│   │   ├── ThreadDetailAI.tsx         # AI for thread detail modal
│   │   └── ThreadDetailModal.tsx      # Thread pipeline detail modal
│   ├── gpu-lens/
│   │   ├── GPULensAIPanel.tsx         # Lightweight AI panel for structural questions
│   │   ├── GPULensControls.tsx        # Block size and block count selectors
│   │   ├── GPULensDiagram.tsx         # Interactive SM/warp/thread diagram
│   │   ├── GPULensPanel.tsx           # Composed panel (diagram + controls + AI)
│   │   └── index.ts                   # Barrel export
│   ├── ui/
│   │   ├── button.tsx                 # Button component
│   │   └── MarkdownRenderer.tsx       # Markdown + LaTeX math renderer
│   └── visualization/
│       └── GPUComponentRenderer.tsx   # Interactive SVG GPU chip diagram
├── hooks/
│   └── useStreamingAI.ts             # Hook for streaming AI responses via SSE
├── lib/
│   ├── ai/
│   │   ├── context-extractor.ts      # Extracts app state for AI (kernel inspector)
│   │   └── gpu-lens-context.ts       # Formats GPU Lens state for AI
│   ├── explanations/
│   │   └── event-explainer.ts        # Human-readable event descriptions
│   ├── export/
│   │   └── trace-pdf.ts             # PDF export of simulation traces
│   ├── gpu-lens/
│   │   ├── compute.ts               # Pure function: config → derived state
│   │   ├── index.ts                  # Barrel export
│   │   └── types.ts                  # GPULensConfig, GPULensDerivedState interfaces
│   ├── sim/
│   │   ├── engine.ts                 # Deterministic kernel execution engine
│   │   ├── events.ts                 # SimEvent types and detail interfaces
│   │   ├── kernels.ts               # Kernel definitions (vector add, divergent)
│   │   ├── profiles.ts              # Architecture profiles
│   │   ├── schemas.ts              # Zod validation schemas
│   │   ├── sim-worker.ts           # Web Worker entry point
│   │   ├── types.ts                # SimState, WarpState, ThreadState, etc.
│   │   ├── worker-manager.ts       # Worker lifecycle management
│   │   └── worker-types.ts         # Worker message type definitions
│   └── utils.ts                     # Utility functions (cn, etc.)
└── store/
    ├── index.ts                      # Combined Zustand store
    ├── playback-slice.ts             # Playback state (position, speed, play/pause)
    ├── simulation-slice.ts           # Simulation state (config, events, status)
    └── ui-slice.ts                   # UI state (selections, panel visibility)

tests/
├── setup.ts                          # Test setup (jsdom, testing-library)
├── a11y/
│   └── aria-labels-live-regions.test.tsx  # ARIA live region and announcer tests
└── unit/
    ├── smoke.test.ts                 # Basic smoke test
    ├── components/
    │   └── gpu-component-renderer.test.tsx  # GPU renderer tests
    ├── explanations/
    │   └── event-explainer.test.ts   # Event explanation logic tests
    ├── sim-engine/
    │   ├── engine.test.ts            # Simulation engine tests
    │   └── worker-manager.test.ts    # Worker manager tests
    ├── store/
    │   ├── index.test.ts             # Store integration tests
    │   ├── playback-slice.test.ts    # Playback slice tests
    │   ├── simulation-slice.test.ts  # Simulation slice tests
    │   └── ui-slice.test.ts          # UI slice tests
    └── validation/
        └── schemas.test.ts           # Zod schema validation tests
```

---

## Tech Stack

| Technology | Version | Purpose |
|-----------|---------|---------|
| **Next.js** | 16 | React framework with App Router and API routes |
| **React** | 19 | UI rendering |
| **TypeScript** | 5.8 (strict) | Type-safe development |
| **Tailwind CSS** | 4 | Utility-first styling |
| **Zustand** | 5 | Lightweight state management (simulation, UI, playback slices) |
| **Zod** | 3 | Runtime schema validation for simulation config |
| **react-markdown** | 10 | Markdown rendering in AI responses |
| **remark-math + rehype-katex** | 6/7 | LaTeX math rendering in AI responses |
| **KaTeX** | 0.18 | Math typesetting engine |
| **Vitest** | 3.2 | Test runner |
| **fast-check** | 4 | Property-based testing |
| **jsPDF + html2canvas** | — | PDF export of simulation traces |
| **Google Gemini API** | 2.0 Flash | AI assistant backend |

---

## Architecture Highlights

- **Deterministic simulation engine** — The same kernel config always produces the same event log. Events include instruction issues, memory requests, cache hits/misses, data movement, register reads/writes, warp divergence, and reconvergence.
- **Zustand with 3 slices** — Clean separation: Simulation slice (kernel config, event log, sim status), Playback slice (current index, speed, play/pause), UI slice (selections, panel state).
- **Streaming AI with SSE** — The `/api/ai/explain/stream` endpoint sends the full panel context (current simulation state, selected component, kernel source) to Gemini and streams the response token-by-token via Server-Sent Events.
- **Context-aware AI per panel** — Each panel (GPU Lens, Kernel Inspector, Thread Detail Modal) builds its own context object describing exactly what the user is seeing, so the AI gives relevant answers grounded in current state.
- **Progressive disclosure navigation** — GPU Lens (structural) → Kernel Inspector (behavioral) → Compute vs Memory (analytical) creates a natural learning arc from "what is a GPU?" to "why is my kernel slow?"

---

## Attribution

### Frameworks and Libraries

| Library | License | Purpose |
|---------|---------|---------|
| [Next.js](https://nextjs.org/) | MIT | React framework |
| [React](https://react.dev/) | MIT | UI library |
| [Tailwind CSS](https://tailwindcss.com/) | MIT | Utility CSS framework |
| [Zustand](https://github.com/pmndrs/zustand) | MIT | State management |
| [Zod](https://zod.dev/) | MIT | Schema validation |
| [react-markdown](https://github.com/remarkjs/react-markdown) | MIT | Markdown rendering |
| [remark-math](https://github.com/remarkjs/remark-math) | MIT | Math syntax parsing |
| [rehype-katex](https://github.com/remarkjs/remark-math/tree/main/packages/rehype-katex) | MIT | KaTeX integration |
| [KaTeX](https://katex.org/) | MIT | Math typesetting |
| [jsPDF](https://github.com/parallax/jsPDF) | MIT | PDF generation |
| [html2canvas](https://html2canvas.hertzen.com/) | MIT | HTML-to-canvas rendering |
| [Vitest](https://vitest.dev/) | MIT | Test runner |
| [fast-check](https://github.com/dubzzz/fast-check) | MIT | Property-based testing |
| [shadcn/ui](https://ui.shadcn.com/) | MIT | UI component primitives |
| [Lucide React](https://lucide.dev/) | ISC | Icon library |

### APIs and Services

| Service | Purpose | Cost |
|---------|---------|------|
| [Google Gemini API](https://ai.google.dev/) | AI assistant responses | Free tier available; pay-as-you-go beyond limits |

### Development Tools

| Tool | Purpose |
|------|---------|
| [Kiro](https://kiro.dev/) | AI-powered development environment used for design, planning, and implementation |

---

## License

ISC

---

<p align="center">
  Built to make GPU architecture tangible and explorable.
</p>
