# Memory Map View — Technical Documentation

## Overview

The Memory Map view is a GPU memory bandwidth visualization that demonstrates how increasing the number of elements (N) in a vector addition kernel creates more memory traffic and eventually saturates the physical memory interface. It is rendered when the user selects "Memory Map" from the left navigation in the GPULens application.

**File:** `src/components/debugger/MemoryMapView.tsx`
**Integration:** `src/app/AppShell.tsx` — renders `<MemoryMapView />` when `activeNav === "memory-map"`

## Constants & Simulation Parameters

The simulation model is defined by these hardcoded constants at the top of the file:

| Constant | Value | Meaning |
|----------|-------|---------|
| `DEFAULT_N` | 10,000,000 | Default number of vector elements |
| `BUS_WIDTH_BITS` | 256 | Total memory bus width in bits |
| `CHANNELS` | 8 | Number of physical memory channels |
| `BITS_PER_CHANNEL` | 32 | Bits per individual channel (256/8) |
| `DATA_RATE_GTS` | 20.0 | Memory data rate in gigatransfers per second |
| `PEAK_BANDWIDTH_GBS` | 640 | Theoretical peak bandwidth: 256 bits × 20 GT/s = 640 GB/s |
| `BYTES_PER_ELEMENT` | 4 | Size of one FP32 float |
| `ARRAYS` | 3 | Number of arrays accessed (A, B, C in vectorAdd) |

## State Management

The component uses two pieces of React state:

1. **`n`** (useState, default 10,000,000) — The number of vector elements. Currently fixed but designed to be adjustable.
2. **`cycle`** (useState, starts at 0) — An animation counter that increments every 50ms via `setInterval`. This drives the memory bus animation pattern.

## Metrics Computation (useMemo)

All derived metrics are computed in a single `useMemo` block dependent on `n`. Here's each formula:

### Total Memory Traffic
```
totalMemoryBytes = N × BYTES_PER_ELEMENT × ARRAYS
totalMemoryMB = totalMemoryBytes / (1024 × 1024)
```
For N=10M: `10,000,000 × 4 × 3 = 120,000,000 bytes = 114.44 MB`

### Bus Utilization (Saturation Model)
```
utilizationRaw = min(0.95, 1 - e^(-N / 2,000,000))
utilization = utilizationRaw × 100  (percentage)
```
This is a **negative exponential saturation curve**:
- At N=0: utilization ≈ 0%
- At N=2M: utilization ≈ 63.2% (1 - 1/e)
- At N=10M: utilization ≈ 99.3% but capped at 95%
- The cap of 0.95 (95%) represents the practical maximum — a real GPU can never achieve 100% bus utilization due to command overhead, refresh cycles, etc.

### Achievable Bandwidth
```
achievableBandwidth = (utilization / 100) × PEAK_BANDWIDTH_GBS
```
Simply scales the peak (640 GB/s) by the utilization fraction. At 82.4% utilization → 527 GB/s.

### Execution Time
```
executionTimeMs = (totalMemoryBytes / (achievableBandwidth × 1e9)) × 1000
```
Time = data size / bandwidth. Converts from seconds to milliseconds.

### Active Requests
```
activeRequests = min(2048, floor(N / 8000))
```
Models the number of outstanding memory requests. Linearly increases with N but caps at 2048 (hardware queue depth limit).

### Bytes Per Cycle
```
bytesPerCycle = floor((achievableBandwidth × 1e9) / (DATA_RATE_GTS × 1e9) × 64)
```
How many bytes are transferred per memory clock cycle. The ×64 factor accounts for burst length.

### Average Latency
```
avgLatencyNs = 120 + (utilization / 100) × 80
```
Base latency of 120ns plus up to 80ns additional queuing delay as utilization increases. At 82.4% utilization → ~186ns.

## Component Architecture

The view renders 7 sections vertically:

### 1. WorkloadOverview
**Props:** `n`, `metrics`

A 3-column grid showing:
- **Column 1 (Configuration):** Static workload parameters — operation (C[i]=A[i]+B[i]), data type (FP32), N value, ops/element (1), access pattern (Sequential)
- **Column 2 (Traffic Stats):** Computed values — total memory traffic (MB), active requests count, bytes/cycle
- **Column 3 (Theoretical Bandwidth):** The formula: Bus Width × Data Rate = 256-bit × 20 GT/s = 640 GB/s peak

### 2. ArchitectureOverview
**Props:** None (static)

An SVG block diagram (`viewBox="0 0 800 200"`) showing the GPU memory hierarchy:
- **Top row:** 4 SM boxes (SM 0-3), each containing 8 green thread dots
- **Second row:** 4 L1 Cache boxes (one per SM)
- **Third row:** 1 wide L2 Cache box (shared)
- **Bottom row:** 8 Memory Controller boxes (MC 0-7)
- Vertical arrows connect each layer

This is purely illustrative — it doesn't change with simulation state.

### 3. MemoryBusVisualization (Hero Section)
**Props:** `cycle`, `utilization`

This is the main visual feature. It shows the physical memory bus with animated data transfer patterns.

**Channel Generation Logic:**
```javascript
channels = Array(8 channels) → Array(32 segments each)

For each segment:
  hash = (cycle × 7 + channelIndex × 31 + segmentIndex × 13) % 100
  isActive = hash < utilization    // probability matches utilization %
  isCommand = !isActive && hash < utilization + 3  // 3% command overhead
```

This creates a **pseudo-random but deterministic pattern** that:
- Changes every cycle (because `cycle` changes every 50ms)
- Has approximately `utilization%` of segments lit up as active
- Has ~3% of remaining segments shown as command/address
- Is different per channel (due to `chIdx × 31` offset)
- Is different per segment position (due to `segIdx × 13` offset)

**Visual representation:**
- Each segment is a 12×16px rectangle
- Active (data transfer): green with glow shadow
- Command/Address: purple
- Idle: dark with subtle border

**Left metrics panel** shows:
- Bus Utilization percentage with a progress bar
- Achievable Bandwidth (calculated as utilization × peak)
- Peak Bandwidth (640 GB/s, static)
- Average Latency (calculated from base + queuing delay)

**Right timing panel** shows:
- Memory Clock: 20.0 GT/s
- Cycle counter (animated, incrementing)
- Data Burst size: 32 bytes per burst per channel
- Bus width annotation: 32-bit/channel, 256-bit total

### 4. VRAMSection
**Props:** None (static)

Renders 8 channel modules in a horizontal row, each as a small labeled rectangle with a vertical line above it (representing the data path from the bus). Purely visual — shows the physical memory devices.

### 5. PerformanceGraphs
**Props:** `n`

Generates 4 mini SVG charts by sweeping N logarithmically from 1,000 to 100,000,000 (10 data points):

```javascript
nValues = [1e3, 1e3.56, 1e4.11, ..., 1e8]  // 10 points, log-spaced
```

**Chart A — Bandwidth vs N:**
Uses the same saturation formula: `min(0.95, 1 - e^(-N/2M)) × 640`
Shows bandwidth rising and flattening toward 640 GB/s ceiling.

**Chart B — Bus Utilization vs N:**
Same formula but in percentage. Includes a dashed line at 95% showing the saturation cap.

**Chart C — Execution Time vs N:**
`(N × 4 × 3) / (utilization × 640e9) × 1000`
Shows execution time increasing with N (more data to transfer).

**Chart D — Requests in Flight vs N:**
`min(2048, floor(N / 8000))`
Linear increase capped at 2048.

Each chart is rendered as a 200×100px SVG with:
- Y-axis (vertical line) and X-axis (horizontal line)
- A polyline connecting the 10 data points
- Y-axis labels (0 and max value)
- X-axis labels ("1K" and "100M")
- Optional dashed horizontal line (for saturation ceiling)

### 6. EducationalStrip
**Props:** `n`, `metrics`

Contains:
- A paragraph explaining bandwidth saturation in plain language
- A **causal chain** visualization: N → Traffic → Utilization → Bandwidth → Time
- Each node shows its current computed value with color coding

### 7. CoreInspectorButton
**Props:** None

A styled button that allows the user to navigate back to the Core Inspector view (the SM-level GPU chip diagram).

## Animation System

The animation is driven by a single `setInterval` that runs every 50ms (~20fps):

```javascript
useEffect(() => {
  const timer = setInterval(() => {
    setCycle(prev => prev + 1);
  }, 50);
  return () => clearInterval(timer);
}, []);
```

The `cycle` value is passed to `MemoryBusVisualization` where it's used in the hash function to create different segment patterns each tick. This creates the visual effect of data bursts flowing across the memory channels.

## Integration with AppShell

In `src/app/AppShell.tsx`:

1. The `activeNav` state is managed at the `AppShell` component level
2. It's passed down to both `LeftSidebar` (for highlighting the active nav item) and `MainContent` (for conditional rendering)
3. When `activeNav === "memory-map"`, `MainContent` renders `<MemoryMapView />` instead of the default GPU chip diagram + metrics + kernel code

```tsx
if (activeNav === "memory-map") {
  return (
    <main className="flex flex-1 flex-col overflow-hidden bg-[var(--bg-secondary)]">
      <MemoryMapView />
    </main>
  );
}
```

## Educational Purpose

The visualization teaches one key concept: **memory bandwidth saturation**.

The story it tells:
1. The vectorAdd kernel needs to read A[] and B[] and write C[] — that's `3 × N × 4` bytes of memory traffic
2. The GPU's memory bus has a fixed physical capacity: 256 bits wide, 20 GT/s → 640 GB/s maximum
3. As N increases, more memory requests are generated, filling more of the bus capacity
4. The bus utilization follows a saturation curve (exponential approach to a maximum)
5. Once the bus is nearly saturated (~95%), adding more work doesn't increase throughput — it only increases execution time
6. This is why large kernels become "memory-bound" — they're limited by the physical memory interface, not by compute

## Styling

Uses the GPULens dark theme CSS variables:
- `--bg-primary`: #0f172a (darkest navy)
- `--bg-secondary`: #1e293b (dark slate)
- `--border-color`: #334155 (subtle borders)
- `--text-primary`: #f1f5f9 (bright text)
- `--text-secondary`: #94a3b8 (medium text)
- `--text-muted`: #64748b (dim text)
- `--accent-green`: #4ade80 (data transfer / active)
- `--accent-blue`: #60a5fa (bandwidth / info)
- `--accent-purple`: #a78bfa (command/address / cache)
- `--accent-cyan`: #22d3ee (timing / identifiers)
- `--accent-amber`: #fbbf24 (execution time / warnings)

All typography uses monospace fonts at small sizes (7-13px) for a technical/engineering aesthetic.
