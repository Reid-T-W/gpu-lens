"use client";

/**
 * AppShell — Dark-themed GPU execution debugger/educational simulator.
 *
 * Layout:
 * - Header bar: GPULens branding, kernel info, status, action buttons
 * - Left sidebar: Playback controls, legend, navigation
 * - Main area: GPU chip diagram, metric cards, kernel code panel
 * - Right sidebar: Simulation log, hardware specs, thread inspector
 * - Bottom bar: Timeline with playback controls and event dots
 */

import { useState, useEffect, useRef, useCallback } from "react";
import { LiveRegionProvider, SimulationStatusAnnouncer } from "@/components/accessibility";
import { GPUComponentRenderer } from "@/components/visualization/GPUComponentRenderer";
import { KernelCodePanel } from "@/components/debugger/KernelCodePanel";
import { MetricCards } from "@/components/debugger/MetricCards";
import { SimulationLog } from "@/components/debugger/SimulationLog";
import { HardwareSpecs } from "@/components/debugger/HardwareSpecs";
import { MemoryMapView } from "@/components/debugger/MemoryMapView";
import { AIAssistantPanel } from "@/components/debugger/AIAssistantPanel";
import { useAppStore } from "@/store";
import { VECTOR_ADDITION_KERNEL } from "@/lib/sim/kernels";
import { ARCHITECTURE_PROFILES } from "@/lib/sim/profiles";

// --- Navigation items ---

type NavItem = "core-inspector" | "memory-map" | "profiler" | "console";

const NAV_ITEMS: { id: NavItem; label: string; icon: string }[] = [
  { id: "core-inspector", label: "Core Inspector", icon: "⚡" },
  { id: "memory-map", label: "Memory Map", icon: "🗺" },
  { id: "profiler", label: "Profiler", icon: "📊" },
  { id: "console", label: "Console", icon: "⌨" },
];

// --- Legend items ---

const LEGEND_ITEMS = [
  { label: "Instruction", color: "var(--accent-green)" },
  { label: "Stall", color: "var(--accent-amber)" },
  { label: "Cache Hit", color: "var(--accent-blue)" },
  { label: "Cache Miss", color: "var(--accent-red)" },
];

// --- Event dot color helper ---

function getEventDotColor(type: string): string {
  switch (type) {
    case "instruction_issue": return "var(--accent-green)";
    case "cache_hit": return "var(--accent-blue)";
    case "cache_miss": return "var(--accent-red)";
    case "warp_stall": return "var(--accent-amber)";
    case "data_movement": return "var(--accent-cyan)";
    default: return "var(--text-muted)";
  }
}

// --- Header Component ---

function DebuggerHeader() {
  const config = useAppStore((s) => s.config);
  const currentIndex = useAppStore((s) => s.currentIndex);
  const simulationStatus = useAppStore((s) => s.simulationStatus);
  const stepForward = useAppStore((s) => s.stepForward);

  const kernelName = config?.kernel.name ?? "vectorAdd";
  const cycle = currentIndex;
  const gridSize = config?.launchParams.gridSize ?? 32;
  const blockSize = config?.launchParams.blockSize ?? 32;

  const statusLabel = simulationStatus === "running" ? "ACTIVE - RUNNING"
    : simulationStatus === "completed" ? "COMPLETED"
    : simulationStatus === "error" ? "ERROR"
    : "IDLE";

  const statusDotColor = simulationStatus === "running" ? "var(--accent-green)"
    : simulationStatus === "completed" ? "var(--accent-blue)"
    : simulationStatus === "error" ? "var(--accent-red)"
    : "var(--text-muted)";

  return (
    <header className="flex items-center justify-between border-b border-[var(--border-color)] bg-[var(--bg-primary)] px-4 py-2">
      {/* Left: Logo */}
      <div className="flex items-center gap-3">
        <h1 className="font-mono text-sm font-bold text-[var(--text-primary)]">
          <span className="text-[var(--accent-green)]">GPU</span>Lens
          <span className="ml-1 text-[10px] text-[var(--text-muted)]">v1.0</span>
        </h1>
      </div>

      {/* Center: Simulation Info */}
      <div className="flex items-center gap-4 font-mono text-xs text-[var(--text-secondary)]">
        <span>Kernel: <span className="text-[var(--accent-cyan)]">{kernelName}</span></span>
        <span className="text-[var(--text-muted)]">|</span>
        <span>Cycle <span className="text-[var(--text-primary)]">{cycle}</span></span>
        <span className="text-[var(--text-muted)]">|</span>
        <span>Grid <span className="text-[var(--text-primary)]">1×{gridSize}</span></span>
        <span className="text-[var(--text-muted)]">|</span>
        <span>Block <span className="text-[var(--text-primary)]">{blockSize}</span></span>
      </div>

      {/* Right: Status + Actions */}
      <div className="flex items-center gap-3">
        {/* Status badge */}
        <div className="flex items-center gap-1.5 rounded-full border border-[var(--border-color)] px-3 py-1">
          <span
            className="inline-block h-2 w-2 rounded-full"
            style={{ backgroundColor: statusDotColor }}
          />
          <span className="font-mono text-[10px] text-[var(--text-secondary)]">
            {statusLabel}
          </span>
        </div>

        {/* Next Event button */}
        <button
          type="button"
          onClick={stepForward}
          className="rounded border border-[var(--accent-green)]/50 bg-transparent px-3 py-1 font-mono text-[11px] text-[var(--accent-green)] transition-colors hover:bg-[var(--accent-green)]/10"
        >
          Next Event
        </button>

        {/* Export Trace button */}
        <button
          type="button"
          className="rounded border border-[var(--border-color)] bg-transparent px-3 py-1 font-mono text-[11px] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-elevated)]"
        >
          Export Trace
        </button>
      </div>
    </header>
  );
}

// --- Left Sidebar Component ---

function LeftSidebar({ activeNav, setActiveNav }: { activeNav: NavItem; setActiveNav: (nav: NavItem) => void }) {
  const speed = useAppStore((s) => s.speed);
  const status = useAppStore((s) => s.status);
  const currentIndex = useAppStore((s) => s.currentIndex);
  const stepForward = useAppStore((s) => s.stepForward);
  const stepBackward = useAppStore((s) => s.stepBackward);
  const play = useAppStore((s) => s.play);
  const pause = useAppStore((s) => s.pause);

  const isPlaying = status === "playing";

  return (
    <aside className="flex w-[200px] shrink-0 flex-col border-r border-[var(--border-color)] bg-[var(--bg-primary)]">
      {/* Playback Section */}
      <div className="border-b border-[var(--border-color)] p-3">
        <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-2">
          Playback
        </p>
        {/* Time display */}
        <div className="mb-3 text-center font-mono text-lg text-[var(--text-primary)]">
          {String(Math.floor(currentIndex / 60)).padStart(2, "0")}:{String(currentIndex % 60).padStart(2, "0")}
        </div>
        {/* Transport controls */}
        <div className="flex items-center justify-center gap-2">
          <button
            type="button"
            onClick={stepBackward}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--bg-elevated)] font-mono text-xs text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]/80"
            aria-label="Step backward"
          >
            ◀◀
          </button>
          <button
            type="button"
            onClick={isPlaying ? pause : play}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--accent-green)]/20 text-[var(--accent-green)] hover:bg-[var(--accent-green)]/30"
            aria-label={isPlaying ? "Pause" : "Play"}
          >
            {isPlaying ? "⏸" : "▶"}
          </button>
          <button
            type="button"
            onClick={stepForward}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--bg-elevated)] font-mono text-xs text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]/80"
            aria-label="Step forward"
          >
            ▶▶
          </button>
        </div>
        {/* Speed indicator */}
        <div className="mt-2 text-center font-mono text-[10px] text-[var(--text-muted)]">
          Speed: {speed}x
        </div>
      </div>

      {/* Legend Section */}
      <div className="border-b border-[var(--border-color)] p-3">
        <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-2">
          Simulation Legend
        </p>
        <div className="flex flex-col gap-1.5">
          {LEGEND_ITEMS.map((item) => (
            <div key={item.label} className="flex items-center gap-2">
              <span
                className="inline-block h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: item.color }}
              />
              <span className="font-mono text-[11px] text-[var(--text-secondary)]">
                {item.label}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Navigation Section */}
      <div className="flex-1 p-3">
        <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-2">
          Navigation
        </p>
        <nav className="flex flex-col gap-1">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveNav(item.id)}
              className={`flex items-center gap-2 rounded px-2 py-1.5 text-left font-mono text-[11px] transition-colors ${
                activeNav === item.id
                  ? "bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                  : "text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]/50 hover:text-[var(--text-primary)]"
              }`}
            >
              <span>{item.icon}</span>
              <span>{item.label}</span>
            </button>
          ))}
        </nav>
      </div>
    </aside>
  );
}

// --- Right Sidebar Component ---

function RightSidebar() {
  const [aiMaximized, setAiMaximized] = useState(false);
  const currentIndex = useAppStore((s) => s.currentIndex);
  const eventLog = useAppStore((s) => s.eventLog);
  const currentEvent = eventLog?.events[currentIndex] ?? null;

  return (
    <aside className="flex w-[250px] shrink-0 flex-col gap-3 border-l border-[var(--border-color)] bg-[var(--bg-primary)] p-3 overflow-y-auto">
      {/* AI Assistant */}
      <AIAssistantPanel
        isMaximized={aiMaximized}
        onToggleMaximize={() => setAiMaximized((prev) => !prev)}
      />

      {/* Only show other panels when AI is not maximized */}
      {!aiMaximized && (
        <>
          {/* Simulation Log */}
          <SimulationLog />

          {/* Hardware Specs */}
          <HardwareSpecs />

          {/* Thread Inspector */}
          <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)] overflow-hidden">
            <div className="border-b border-[var(--border-color)] px-3 py-2">
              <span className="font-mono text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                Thread Inspector
              </span>
            </div>
            <div className="p-3">
              {currentEvent ? (
                <div className="flex flex-col gap-2 font-mono text-[11px]">
                  <div className="flex justify-between">
                    <span className="text-[var(--text-muted)]">Event Type</span>
                    <span className="text-[var(--accent-cyan)]">{currentEvent.type}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--text-muted)]">Component</span>
                    <span className="text-[var(--text-primary)]">{currentEvent.componentId}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--text-muted)]">Cycle</span>
                    <span className="text-[var(--text-primary)]">{currentEvent.cycle}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--text-muted)]">Event ID</span>
                    <span className="text-[var(--text-primary)]">#{currentEvent.id}</span>
                  </div>
                </div>
              ) : (
                <p className="font-mono text-[11px] text-[var(--text-muted)] italic">
                  No active thread selected
                </p>
              )}
            </div>
          </div>
        </>
      )}
    </aside>
  );
}

// --- Bottom Timeline Bar Component ---

function TimelineBar() {
  const currentIndex = useAppStore((s) => s.currentIndex);
  const totalEvents = useAppStore((s) => s.totalEvents);
  const eventLog = useAppStore((s) => s.eventLog);
  const speed = useAppStore((s) => s.speed);
  const setSpeed = useAppStore((s) => s.setSpeed);
  const stepForward = useAppStore((s) => s.stepForward);
  const stepBackward = useAppStore((s) => s.stepBackward);
  const play = useAppStore((s) => s.play);
  const pause = useAppStore((s) => s.pause);
  const status = useAppStore((s) => s.status);
  const jumpTo = useAppStore((s) => s.jumpTo);

  const isPlaying = status === "playing";
  const speeds = [0.25, 0.5, 1, 2, 4] as const;

  // Generate event dots for the timeline (max 40 visible)
  const maxDots = 40;
  const events = eventLog?.events ?? [];
  const step = Math.max(1, Math.floor(events.length / maxDots));
  const visibleEvents = events.filter((_, idx) => idx % step === 0).slice(0, maxDots);

  return (
    <footer className="flex items-center gap-4 border-t border-[var(--border-color)] bg-[var(--bg-primary)] px-4 py-2">
      {/* Transport controls */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={stepBackward}
          className="rounded bg-[var(--bg-elevated)] px-2 py-1 font-mono text-[11px] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]/80"
          aria-label="Step backward"
        >
          ◀◀
        </button>
        <button
          type="button"
          onClick={isPlaying ? pause : play}
          className="rounded bg-[var(--accent-green)]/20 px-2.5 py-1 font-mono text-[11px] text-[var(--accent-green)] hover:bg-[var(--accent-green)]/30"
          aria-label={isPlaying ? "Pause" : "Play"}
        >
          {isPlaying ? "⏸" : "▶"}
        </button>
        <button
          type="button"
          onClick={stepForward}
          className="rounded bg-[var(--bg-elevated)] px-2 py-1 font-mono text-[11px] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]/80"
          aria-label="Step forward"
        >
          ▶▶
        </button>
      </div>

      {/* Speed selector */}
      <div className="flex items-center gap-1">
        {speeds.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setSpeed(s)}
            className={`rounded px-1.5 py-0.5 font-mono text-[10px] transition-colors ${
              speed === s
                ? "bg-[var(--accent-blue)]/20 text-[var(--accent-blue)]"
                : "text-[var(--text-muted)] hover:text-[var(--text-secondary)]"
            }`}
          >
            {s}x
          </button>
        ))}
      </div>

      {/* Timeline dots */}
      <div className="flex flex-1 items-center gap-0.5 overflow-hidden">
        {visibleEvents.length > 0 ? (
          visibleEvents.map((event, idx) => (
            <button
              key={event.id}
              type="button"
              onClick={() => jumpTo(idx * step)}
              className="h-2.5 w-2.5 shrink-0 rounded-full transition-transform hover:scale-150"
              style={{ backgroundColor: getEventDotColor(event.type) }}
              aria-label={`Jump to event ${idx * step + 1}`}
            />
          ))
        ) : (
          // Placeholder dots
          Array.from({ length: 20 }, (_, i) => (
            <span
              key={i}
              className="h-2 w-2 shrink-0 rounded-full bg-[var(--bg-elevated)]"
            />
          ))
        )}
      </div>

      {/* Event counter */}
      <div className="shrink-0 font-mono text-[11px] text-[var(--text-muted)]">
        Event {totalEvents > 0 ? `${currentIndex + 1}/${totalEvents}` : "0/0"}
      </div>
    </footer>
  );
}

// --- Main Content Area ---

function MainContent({ activeNav }: { activeNav: NavItem }) {
  const [topHeight, setTopHeight] = useState(55); // percentage
  const [bottomHeight, setBottomHeight] = useState(30); // percentage
  const containerRef = useRef<HTMLDivElement>(null);

  const handleTopDividerDrag = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    const startY = e.clientY;
    const startHeight = topHeight;

    const onMove = (moveEvent: MouseEvent) => {
      const container = containerRef.current;
      if (!container) return;
      const containerHeight = container.clientHeight;
      const delta = ((moveEvent.clientY - startY) / containerHeight) * 100;
      const newTop = Math.max(20, Math.min(70, startHeight + delta));
      setTopHeight(newTop);
    };

    const onUp = () => {
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", onUp);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };

    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", onUp);
    document.body.style.cursor = "row-resize";
    document.body.style.userSelect = "none";
  }, [topHeight]);

  const handleBottomDividerDrag = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    const startY = e.clientY;
    const startHeight = bottomHeight;

    const onMove = (moveEvent: MouseEvent) => {
      const container = containerRef.current;
      if (!container) return;
      const containerHeight = container.clientHeight;
      const delta = ((startY - moveEvent.clientY) / containerHeight) * 100;
      const newBottom = Math.max(15, Math.min(60, startHeight + delta));
      setBottomHeight(newBottom);
    };

    const onUp = () => {
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", onUp);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };

    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", onUp);
    document.body.style.cursor = "row-resize";
    document.body.style.userSelect = "none";
  }, [bottomHeight]);

  const middleHeight = Math.max(10, 100 - topHeight - bottomHeight - 2); // 2% for dividers

  // If memory-map is active, render the MemoryMapView instead of the default content
  if (activeNav === "memory-map") {
    return (
      <main className="flex flex-1 flex-col overflow-hidden bg-[var(--bg-secondary)]">
        <MemoryMapView />
      </main>
    );
  }

  // Default: GPU chip diagram + metrics + kernel code (existing content)
  return (
    <main ref={containerRef} className="flex flex-1 flex-col overflow-hidden bg-[var(--bg-secondary)] p-4">
      {/* GPU Chip Diagram */}
      <div className="overflow-hidden rounded-lg border border-[var(--border-color)]" style={{ height: `${topHeight}%` }}>
        <GPUComponentRenderer />
      </div>

      {/* Resize divider 1 */}
      <div
        className="h-[6px] cursor-row-resize flex items-center justify-center shrink-0 group"
        onMouseDown={handleTopDividerDrag}
      >
        <div className="w-8 h-[3px] rounded-full bg-[var(--border-color)] group-hover:bg-[var(--accent-blue)] transition-colors" />
      </div>

      {/* Metric Cards */}
      <div className="shrink-0 overflow-hidden" style={{ height: `${middleHeight}%` }}>
        <MetricCards />
      </div>

      {/* Resize divider 2 */}
      <div
        className="h-[6px] cursor-row-resize flex items-center justify-center shrink-0 group"
        onMouseDown={handleBottomDividerDrag}
      >
        <div className="w-8 h-[3px] rounded-full bg-[var(--border-color)] group-hover:bg-[var(--accent-blue)] transition-colors" />
      </div>

      {/* Kernel Code Panel */}
      <div className="overflow-hidden" style={{ height: `${bottomHeight}%` }}>
        <KernelCodePanel />
      </div>
    </main>
  );
}

// --- AppShell Export ---

export function AppShell() {
  const [activeNav, setActiveNav] = useState<NavItem>("core-inspector");
  const initSimulation = useAppStore((s) => s.initSimulation);
  const runSimulation = useAppStore((s) => s.runSimulation);
  const simulationStatus = useAppStore((s) => s.simulationStatus);
  const status = useAppStore((s) => s.status);
  const speed = useAppStore((s) => s.speed);
  const isAtEnd = useAppStore((s) => s.isAtEnd);

  const hasInitialized = useRef(false);

  // Auto-start simulation on mount with default vectorAdd config
  useEffect(() => {
    if (hasInitialized.current) return;
    if (simulationStatus === "idle") {
      hasInitialized.current = true;
      const defaultConfig = {
        kernel: VECTOR_ADDITION_KERNEL,
        launchParams: { gridSize: 1, blockSize: 32 },
        architectureProfile: ARCHITECTURE_PROFILES[0],
      };
      initSimulation(defaultConfig);
      runSimulation();
    }
  }, [simulationStatus, initSimulation, runSimulation]);

  // Auto-play timer: advance currentIndex when status is "playing"
  useEffect(() => {
    if (status !== "playing") return;

    const intervalMs = 1000 / speed;
    const timer = setInterval(() => {
      const currentState = useAppStore.getState();
      if (currentState.isAtEnd) {
        currentState.pause();
        return;
      }
      currentState.stepForward();
    }, intervalMs);

    return () => clearInterval(timer);
  }, [status, speed]);

  return (
    <LiveRegionProvider>
      <div className="flex h-screen flex-col overflow-hidden bg-[var(--bg-primary)]">
        {/* Header */}
        <DebuggerHeader />

        {/* Body: Left Sidebar + Main + Right Sidebar */}
        <div className="flex flex-1 min-h-0 overflow-hidden">
          <LeftSidebar activeNav={activeNav} setActiveNav={setActiveNav} />
          <MainContent activeNav={activeNav} />
          <RightSidebar />
        </div>

        {/* Bottom Timeline */}
        <TimelineBar />
      </div>
      <SimulationStatusAnnouncer />
    </LiveRegionProvider>
  );
}
