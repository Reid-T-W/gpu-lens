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
import { SimulationLog } from "@/components/debugger/SimulationLog";
import { HardwareSpecs } from "@/components/debugger/HardwareSpecs";
import { MemoryMapView } from "@/components/debugger/MemoryMapView";
import { AIAssistantPanel } from "@/components/debugger/AIAssistantPanel";
import { DivergenceCodePanel } from "@/components/debugger/DivergenceCodePanel";
import { GPULensPanel } from "@/components/gpu-lens";
import { useAppStore } from "@/store";
import { VECTOR_ADDITION_KERNEL, DIVERGENT_KERNEL } from "@/lib/sim/kernels";
import { ARCHITECTURE_PROFILES } from "@/lib/sim/profiles";
import { exportTracePDF } from "@/lib/export/trace-pdf";

// --- Navigation items ---

type NavItem = "gpu-lens" | "core-inspector" | "memory-map" | "divergence-inspector";

// --- Legend items ---

const LEGEND_ITEMS = [
  { label: "Instruction", color: "var(--accent-green)" },
  { label: "Memory Request", color: "#38bdf8" },
  { label: "Stall", color: "var(--accent-amber)" },
  { label: "Cache Hit", color: "var(--accent-blue)" },
  { label: "Cache Miss", color: "var(--accent-red)" },
  { label: "Data Movement", color: "var(--accent-cyan)" },
  { label: "Register Op", color: "var(--accent-green)" },
  { label: "ALU Execute", color: "#e879f9" },
  { label: "Divergent Branch", color: "var(--accent-purple)" },
  { label: "Masked Lane", color: "#475569" },
];

// --- Event dot color helper ---

function getEventDotColor(type: string): string {
  switch (type) {
    case "instruction_issue": return "var(--accent-green)";
    case "cache_hit": return "var(--accent-blue)";
    case "cache_miss": return "var(--accent-red)";
    case "warp_stall": return "var(--accent-amber)";
    // Purple, not red — red is Cache Miss in the legend.
    case "warp_diverge": return "var(--accent-purple)";
    case "data_movement": return "var(--accent-cyan)";
    case "register_write":
    case "register_read": return "var(--accent-green)";
    case "alu_execute": return "#e879f9";
    default: return "var(--text-muted)";
  }
}

// --- Header Component ---

function DebuggerHeader({ onMenuToggle, mobileNavOpen }: { onMenuToggle: () => void; mobileNavOpen: boolean }) {
  const config = useAppStore((s) => s.config);
  const simulationStatus = useAppStore((s) => s.simulationStatus);
  const stepForward = useAppStore((s) => s.stepForward);
  const eventLog = useAppStore((s) => s.eventLog);
  const jumpTo = useAppStore((s) => s.jumpTo);
  const currentIndex = useAppStore((s) => s.currentIndex);

  const [exporting, setExporting] = useState(false);

  const kernelName = config?.kernel.name ?? "vectorAdd";
  const gridSize = config?.launchParams.gridSize ?? 32;
  const blockSize = config?.launchParams.blockSize ?? 32;

  const eventCount = useAppStore((s) => s.eventLog?.events?.length ?? 0);

  const statusLabel = simulationStatus === "running" ? "RUNNING"
    : simulationStatus === "completed" ? `DONE · ${eventCount} events`
    : simulationStatus === "error" ? "ERROR"
    : "IDLE";

  const statusDotColor = simulationStatus === "running" ? "var(--accent-green)"
    : simulationStatus === "completed" ? "var(--accent-blue)"
    : simulationStatus === "error" ? "var(--accent-red)"
    : "var(--text-muted)";

  const handleExport = useCallback(async () => {
    if (!eventLog || exporting) return;

    // Find the GPU visualization panel — use the SVG element's parent container
    const svgEl = document.querySelector('[data-testid="gpu-renderer-svg"]');
    const panel = (svgEl?.parentElement ?? svgEl?.closest('[class*="overflow-hidden"]')) as HTMLElement | null;
    if (!panel) return;

    setExporting(true);
    const kName = config?.kernel?.name ?? "Unknown Kernel";

    try {
      await exportTracePDF(eventLog, currentIndex, kName, panel, jumpTo);
    } catch (err) {
      console.error("Export failed:", err);
    } finally {
      setExporting(false);
    }
  }, [eventLog, exporting, config, jumpTo, currentIndex]);

  return (
    <header className="flex items-center justify-between border-b border-[var(--border-color)] bg-[var(--bg-primary)] px-4 py-2">
      {/* Left: Logo + mobile menu toggle */}
      <div className="flex items-center gap-3">
        {/* Mobile hamburger */}
        <button
          type="button"
          onClick={onMenuToggle}
          className="md:hidden flex h-8 w-8 items-center justify-center rounded text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
          aria-label={mobileNavOpen ? "Close navigation" : "Open navigation"}
        >
          {mobileNavOpen ? "✕" : "☰"}
        </button>
        <h1 className="font-mono text-sm font-bold text-[var(--text-primary)]">
          <span className="text-[var(--accent-green)]">GPU</span>Lens
          <span className="ml-1 text-[10px] text-[var(--text-muted)]">v1.0</span>
        </h1>
      </div>

      {/* Center: Simulation Info — hidden on mobile */}
      <div className="hidden md:flex items-center gap-4 font-mono text-xs text-[var(--text-secondary)]">
        <span>Kernel: <span className="text-[var(--accent-cyan)]">{kernelName}</span></span>
        <span className="text-[var(--text-muted)]">|</span>
        <span>Grid <span className="text-[var(--text-primary)]">1×{gridSize}</span></span>
        <span className="text-[var(--text-muted)]">|</span>
        <span>Block <span className="text-[var(--text-primary)]">{blockSize}</span></span>
      </div>

      {/* Right: Status + Actions — buttons hidden on mobile */}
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
          className="hidden md:inline-flex rounded border border-[var(--accent-green)]/50 bg-transparent px-3 py-1 font-mono text-[11px] text-[var(--accent-green)] transition-colors hover:bg-[var(--accent-green)]/10"
        >
          Next Event
        </button>

        {/* Export Trace button */}
        <button
          type="button"
          onClick={handleExport}
          disabled={!eventLog || exporting}
          className="hidden md:inline-flex rounded border border-[var(--border-color)] bg-transparent px-3 py-1 font-mono text-[11px] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-elevated)] disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {exporting ? "Exporting..." : "Export Trace"}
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

  const [kernelInspectorExpanded, setKernelInspectorExpanded] = useState(false);

  const isPlaying = status === "playing";
  const isGPULens = activeNav === "gpu-lens";
  const isInspectorView = activeNav === "core-inspector" || activeNav === "divergence-inspector";

  return (
    <aside className="flex w-[200px] shrink-0 flex-col border-r border-[var(--border-color)] bg-[var(--bg-primary)] h-full overflow-y-auto">
      {/* Playback Section — hidden when on GPU Lens (no simulation running) */}
      {!isGPULens && (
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
      )}

      {/* Legend Section — only shown for inspector views */}
      {isInspectorView && (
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
      )}

      {/* Navigation Section — hierarchical */}
      <div className="flex-1 p-3">
        <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-2">
          Navigation
        </p>
        <nav className="flex flex-col gap-1">
          {/* 1. GPU Lens */}
          <button
            type="button"
            onClick={() => setActiveNav("gpu-lens")}
            className={`flex items-center gap-2 rounded px-2 py-1.5 text-left font-mono text-[11px] transition-colors ${
              activeNav === "gpu-lens"
                ? "bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                : "text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]/50 hover:text-[var(--text-primary)]"
            }`}
          >
            <span>🔍</span>
            <span>GPU Lens</span>
          </button>

          {/* 2. Kernel Inspector — expandable */}
          <button
            type="button"
            onClick={() => setKernelInspectorExpanded((prev) => !prev)}
            className={`flex items-center gap-2 rounded px-2 py-1.5 text-left font-mono text-[11px] transition-colors ${
              isInspectorView
                ? "bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                : "text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]/50 hover:text-[var(--text-primary)]"
            }`}
          >
            <span>⚡</span>
            <span>Kernel Inspector</span>
            <span className="ml-auto text-[9px] text-[var(--text-muted)]">
              {kernelInspectorExpanded ? "▾" : "▸"}
            </span>
          </button>

          {/* Kernel Inspector sub-items */}
          {kernelInspectorExpanded && (
            <div className="ml-4 flex flex-col gap-1 border-l border-[var(--border-color)] pl-2">
              <button
                type="button"
                onClick={() => setActiveNav("core-inspector")}
                className={`flex items-center gap-2 rounded px-2 py-1 text-left font-mono text-[10px] transition-colors ${
                  activeNav === "core-inspector"
                    ? "bg-[var(--accent-green)]/10 text-[var(--accent-green)]"
                    : "text-[var(--text-muted)] hover:text-[var(--text-secondary)]"
                }`}
              >
                <span>Vector Addition</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveNav("divergence-inspector")}
                className={`flex items-center gap-2 rounded px-2 py-1 text-left font-mono text-[10px] transition-colors ${
                  activeNav === "divergence-inspector"
                    ? "bg-[var(--accent-purple)]/10 text-[var(--accent-purple)]"
                    : "text-[var(--text-muted)] hover:text-[var(--text-secondary)]"
                }`}
              >
                <span>Divergence</span>
              </button>
            </div>
          )}

          {/* 3. Compute vs Memory Bound */}
          <button
            type="button"
            onClick={() => setActiveNav("memory-map")}
            className={`flex items-center gap-2 rounded px-2 py-1.5 text-left font-mono text-[11px] transition-colors ${
              activeNav === "memory-map"
                ? "bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                : "text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]/50 hover:text-[var(--text-primary)]"
            }`}
          >
            <span>📊</span>
            <span>Compute vs Memory</span>
          </button>
        </nav>
      </div>
    </aside>
  );
}

// --- Right Sidebar Component ---

function RightSidebar() {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [sidebarWidth, setSidebarWidth] = useState(250);
  const [aiMaximized, setAiMaximized] = useState(false);
  const [logExpanded, setLogExpanded] = useState(false);
  const [specsExpanded, setSpecsExpanded] = useState(false);
  const [inspectorExpanded, setInspectorExpanded] = useState(false);
  const currentIndex = useAppStore((s) => s.currentIndex);
  const eventLog = useAppStore((s) => s.eventLog);
  const currentEvent = eventLog?.events?.[currentIndex] ?? null;

  const handleWidthDrag = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startWidth = sidebarWidth;

    const onMove = (moveEvent: MouseEvent) => {
      // Dragging left = wider, dragging right = narrower
      const delta = startX - moveEvent.clientX;
      const newWidth = Math.max(200, Math.min(500, startWidth + delta));
      setSidebarWidth(newWidth);
    };

    const onUp = () => {
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", onUp);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };

    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", onUp);
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
  }, [sidebarWidth]);

  if (isCollapsed) {
    return (
      <aside className="flex w-[32px] shrink-0 flex-col items-center border-l border-[var(--border-color)] bg-[var(--bg-primary)] py-3">
        <button
          type="button"
          onClick={() => setIsCollapsed(false)}
          className="text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors text-sm"
          title="Expand panel"
          aria-label="Expand right panel"
        >
          ◀
        </button>
      </aside>
    );
  }

  return (
    <aside className="flex shrink-0 flex-row" style={{ width: sidebarWidth }}>
      {/* Resize handle (left edge) */}
      <div
        className="w-[5px] cursor-col-resize flex items-center justify-center shrink-0 group hover:bg-[var(--accent-blue)]/10"
        onMouseDown={handleWidthDrag}
      >
        <div className="w-[2px] h-8 rounded-full bg-[var(--border-color)] group-hover:bg-[var(--accent-blue)] transition-colors" />
      </div>

      {/* Sidebar content */}
      <div className="flex flex-1 flex-col gap-3 border-l border-[var(--border-color)] bg-[var(--bg-primary)] p-3 overflow-y-auto">
        {/* Collapse button */}
        <button
          type="button"
          onClick={() => setIsCollapsed(true)}
          className="self-end text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors text-[11px] font-mono"
          title="Collapse panel"
          aria-label="Collapse right panel"
        >
          ▶ Hide
        </button>

        {/* AI Assistant */}
        <AIAssistantPanel
          isMaximized={aiMaximized}
          onToggleMaximize={() => setAiMaximized((prev) => !prev)}
        />

        {/* Only show other panels when AI is not maximized */}
        {!aiMaximized && (
          <>
            {/* Simulation Log — collapsed by default */}
            <div>
              <button
                type="button"
                onClick={() => setLogExpanded(prev => !prev)}
                className="flex w-full items-center justify-between rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)] px-3 py-2 hover:bg-[var(--bg-elevated)]/30 transition-colors"
              >
                <span className="font-mono text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                  Simulation Log
                </span>
                <span className="text-[var(--text-muted)] text-[11px]">
                  {logExpanded ? "▾" : "▸"}
                </span>
              </button>
              {logExpanded && <SimulationLog />}
            </div>

            {/* Hardware Specs — collapsed by default */}
            <div>
              <button
                type="button"
                onClick={() => setSpecsExpanded(prev => !prev)}
                className="flex w-full items-center justify-between rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)] px-3 py-2 hover:bg-[var(--bg-elevated)]/30 transition-colors"
              >
                <span className="font-mono text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                  Hardware Specs
                </span>
                <span className="text-[var(--text-muted)] text-[11px]">
                  {specsExpanded ? "▾" : "▸"}
                </span>
              </button>
              {specsExpanded && <HardwareSpecs />}
            </div>

            {/* Thread Inspector — collapsed by default */}
            <div>
              <button
                type="button"
                onClick={() => setInspectorExpanded(prev => !prev)}
                className="flex w-full items-center justify-between rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)] px-3 py-2 hover:bg-[var(--bg-elevated)]/30 transition-colors"
              >
                <span className="font-mono text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                  Thread Inspector
                </span>
                <span className="text-[var(--text-muted)] text-[11px]">
                  {inspectorExpanded ? "▾" : "▸"}
                </span>
              </button>
              {inspectorExpanded && (
                <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)] p-3">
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
              )}
            </div>
          </>
        )}
      </div>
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

  // Tooltip state
  const [tooltip, setTooltip] = useState<{
    text: string;
    color: string;
    x: number;
    y: number;
  } | null>(null);

  // Generate event dots for the timeline (max 40 visible)
  const maxDots = 40;
  const events = eventLog?.events ?? [];
  const step = Math.max(1, Math.floor(events.length / maxDots));
  const visibleEvents = events.filter((_, idx) => idx % step === 0).slice(0, maxDots);

  const handleDotHover = useCallback((e: React.MouseEvent, event: { type: string; cycle: number }) => {
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    setTooltip({
      text: `${event.type.replace(/_/g, " ")} · cycle ${event.cycle}`,
      color: getEventDotColor(event.type),
      x: rect.left + rect.width / 2,
      y: rect.top - 8,
    });
  }, []);

  const handleDotLeave = useCallback(() => {
    setTooltip(null);
  }, []);

  return (
    <footer className="flex items-center gap-4 border-t border-[var(--border-color)] bg-[var(--bg-primary)] px-4 py-2">
      {/* Fixed-position tooltip (rendered above everything) */}
      {tooltip && (
        <div
          className="fixed z-[9999] pointer-events-none"
          style={{
            left: tooltip.x,
            top: tooltip.y,
            transform: "translate(-50%, -100%)",
          }}
        >
          <div className="whitespace-nowrap rounded border border-[var(--border-color)] bg-[var(--bg-primary)] px-2 py-1 font-mono text-[9px] text-[var(--text-secondary)] shadow-lg">
            <span style={{ color: tooltip.color }}>●</span> {tooltip.text}
          </div>
        </div>
      )}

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
          visibleEvents.map((event, idx) => {
            const eventIndex = idx * step;
            const isActive = eventIndex === currentIndex;
            return (
              <button
                key={event.id}
                type="button"
                onClick={() => jumpTo(eventIndex)}
                onMouseEnter={(e) => handleDotHover(e, event)}
                onMouseLeave={handleDotLeave}
                className={`h-2.5 w-2.5 shrink-0 rounded-full transition-all ${
                  isActive
                    ? "scale-[1.8] ring-2 ring-white/80 ring-offset-1 ring-offset-[var(--bg-primary)]"
                    : "hover:scale-150"
                }`}
                style={{ backgroundColor: getEventDotColor(event.type) }}
                aria-label={`Jump to event ${eventIndex + 1}: ${event.type.replace(/_/g, " ")}`}
              />
            );
          })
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

function MainContent({ activeNav, setActiveNav }: { activeNav: NavItem; setActiveNav: (nav: NavItem) => void }) {
  const [leftWidth, setLeftWidth] = useState(70); // percentage for GPU diagram
  const containerRef = useRef<HTMLDivElement>(null);

  const handleDividerDrag = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startWidth = leftWidth;

    const onMove = (moveEvent: MouseEvent) => {
      const container = containerRef.current;
      if (!container) return;
      const containerWidth = container.clientWidth;
      const delta = ((moveEvent.clientX - startX) / containerWidth) * 100;
      const newLeft = Math.max(30, Math.min(85, startWidth + delta));
      setLeftWidth(newLeft);
    };

    const onUp = () => {
      document.removeEventListener("mousemove", onMove);
      document.removeEventListener("mouseup", onUp);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };

    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseup", onUp);
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
  }, [leftWidth]);

  // GPU Lens panel — the landing view
  if (activeNav === "gpu-lens") {
    return (
      <main className="flex flex-1 flex-col overflow-hidden bg-[var(--bg-secondary)]">
        <GPULensPanel onNavigate={(nav) => setActiveNav(nav as NavItem)} />
      </main>
    );
  }

  // If memory-map is active, render the MemoryMapView instead of the default content
  if (activeNav === "memory-map") {
    return (
      <main className="flex flex-1 flex-col overflow-hidden bg-[var(--bg-secondary)]">
        <MemoryMapView />
      </main>
    );
  }

  // If divergence-inspector is active, render GPU chip + divergence code panel
  if (activeNav === "divergence-inspector") {
    return (
      <main ref={containerRef} className="flex flex-1 flex-col md:flex-row overflow-auto md:overflow-hidden bg-[var(--bg-secondary)] p-4 gap-4 md:gap-0">
        {/* GPU Chip Diagram */}
        <div className="overflow-hidden rounded-lg border border-[var(--border-color)] min-h-[300px] md:min-h-0 w-full" style={{ flex: `0 0 ${leftWidth}%` }}>
          <GPUComponentRenderer />
        </div>

        {/* Vertical resize divider — hidden on mobile */}
        <div
          className="hidden md:flex w-[6px] cursor-col-resize items-center justify-center shrink-0 group"
          onMouseDown={handleDividerDrag}
        >
          <div className="h-8 w-[3px] rounded-full bg-[var(--border-color)] group-hover:bg-[var(--accent-blue)] transition-colors" />
        </div>

        {/* Divergence Kernel Code Panel */}
        <div className="flex-1 overflow-hidden rounded-lg border border-[var(--border-color)] min-h-[200px] md:min-h-0">
          <DivergenceCodePanel />
        </div>
      </main>
    );
  }

  // Default: GPU chip diagram (left) + kernel code (right) — stacked on mobile, side by side on desktop
  return (
    <main ref={containerRef} className="flex flex-1 flex-col md:flex-row overflow-auto md:overflow-hidden bg-[var(--bg-secondary)] p-4 gap-4 md:gap-0">
      {/* GPU Chip Diagram */}
      <div className="overflow-hidden rounded-lg border border-[var(--border-color)] min-h-[300px] md:min-h-0 w-full" style={{ flex: `0 0 ${leftWidth}%` }}>
        <GPUComponentRenderer />
      </div>

      {/* Vertical resize divider — hidden on mobile */}
      <div
        className="hidden md:flex w-[6px] cursor-col-resize items-center justify-center shrink-0 group"
        onMouseDown={handleDividerDrag}
      >
        <div className="h-8 w-[3px] rounded-full bg-[var(--border-color)] group-hover:bg-[var(--accent-blue)] transition-colors" />
      </div>

      {/* Kernel Code Panel */}
      <div className="flex-1 overflow-hidden rounded-lg border border-[var(--border-color)] min-h-[200px] md:min-h-0">
        <KernelCodePanel />
      </div>
    </main>
  );
}

// --- AppShell Export ---

export function AppShell() {
  const [activeNav, setActiveNav] = useState<NavItem>("gpu-lens");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const initSimulation = useAppStore((s) => s.initSimulation);
  const runSimulation = useAppStore((s) => s.runSimulation);
  const status = useAppStore((s) => s.status);
  const speed = useAppStore((s) => s.speed);

  const prevNavRef = useRef<NavItem | null>(null);

  // Single effect: run appropriate simulation when nav changes or on initial mount
  useEffect(() => {
    // Skip if nav hasn't changed (prevents re-runs from other state changes)
    if (prevNavRef.current === activeNav) return;
    prevNavRef.current = activeNav;

    // Only run simulation for inspector views (not memory-map or gpu-lens)
    if (activeNav === "divergence-inspector") {
      const config = {
        kernel: DIVERGENT_KERNEL,
        launchParams: { gridSize: 1, blockSize: 32 },
        architectureProfile: ARCHITECTURE_PROFILES[0],
      };
      initSimulation(config);
      runSimulation();
    } else if (activeNav === "core-inspector") {
      const config = {
        kernel: VECTOR_ADDITION_KERNEL,
        launchParams: { gridSize: 1, blockSize: 32 },
        architectureProfile: ARCHITECTURE_PROFILES[0],
      };
      initSimulation(config);
      runSimulation();
    }
    // memory-map and gpu-lens don't need a simulation
  }, [activeNav, initSimulation, runSimulation]);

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

  const isGPULens = activeNav === "gpu-lens";

  // Close mobile nav when navigating
  const handleSetActiveNav = useCallback((nav: NavItem) => {
    setActiveNav(nav);
    setMobileNavOpen(false);
  }, []);

  return (
    <LiveRegionProvider>
      <div className="flex h-screen flex-col overflow-hidden bg-[var(--bg-primary)]">
        {/* Header */}
        <DebuggerHeader onMenuToggle={() => setMobileNavOpen((p) => !p)} mobileNavOpen={mobileNavOpen} />

        {/* Body: Left Sidebar + Main + Right Sidebar (conditionally) */}
        <div className="flex flex-1 min-h-0 overflow-hidden relative">
          {/* Mobile overlay backdrop */}
          {mobileNavOpen && (
            <div
              className="md:hidden fixed inset-0 z-40 bg-black/50"
              onClick={() => setMobileNavOpen(false)}
            />
          )}

          {/* Left sidebar: hidden on mobile unless open, always visible on md+ */}
          <div className={`
            fixed inset-y-0 left-0 z-50 transform transition-transform duration-200 md:relative md:translate-x-0 md:z-auto
            ${mobileNavOpen ? "translate-x-0" : "-translate-x-full"}
          `}>
            <LeftSidebar activeNav={activeNav} setActiveNav={handleSetActiveNav} />
          </div>

          <MainContent activeNav={activeNav} setActiveNav={handleSetActiveNav} />
          {!isGPULens && activeNav !== "memory-map" && <div className="hidden md:block"><RightSidebar /></div>}
        </div>

        {/* Bottom Timeline — hidden on GPU Lens and on mobile */}
        {!isGPULens && <div className="hidden md:block"><TimelineBar /></div>}
      </div>
      <SimulationStatusAnnouncer />
    </LiveRegionProvider>
  );
}
