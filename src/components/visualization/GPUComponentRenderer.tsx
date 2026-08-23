"use client";

import { useState, useCallback, useRef, useEffect } from "react";
import { useAppStore } from "@/store";
import type { SimEvent, SimEventType } from "@/lib/sim/events";
import { explainEvent } from "@/lib/explanations/event-explainer";
import { ThreadDetailModal } from "@/components/debugger/ThreadDetailModal";

/**
 * GPUComponentRenderer — Full chip architecture diagram.
 *
 * Renders a unified SVG showing all GPU components simultaneously:
 * - 4 SMs (with scheduler, warp grid, registers, shared memory, L1)
 * - Interconnect bus
 * - L2 Cache
 * - Memory Controller
 * - VRAM
 *
 * Reacts to the current playback event to highlight affected components
 * and shows an event info bar at the bottom.
 *
 * Requirements: 21.3, 1.4
 */

// --- Color Palette ---

const COLORS = {
  // Structure — Dark theme
  background: "#1e293b", // slate-800
  gridBorder: "#475569", // slate-600
  blockFill: "#334155", // slate-700
  blockStroke: "#475569", // slate-600
  // States
  active: "#4ade80", // green-400
  inactive: "#475569", // slate-600
  stalled: "#fbbf24", // amber-400
  completed: "#4ade80", // green-400
  // Divergence is purple, NOT red: red is reserved for cache misses in the
  // legend, and reusing it made every warp_diverge read as "cache miss".
  diverged: "#a78bfa", // purple-400
  // Selection
  selectedStroke: "#60a5fa", // blue-400
  selectedGlow: "#60a5fa", // blue-400
  // SM components — Dark fills
  schedulerFill: "#3b1f7a", // dark violet
  registerFill: "#422006", // dark amber
  sharedMemFill: "#064e3b", // dark emerald
  l1CacheFill: "#1e3a5f", // dark blue
  execUnitFill: "#4a0d2b", // dark pink
  // Memory hierarchy — Dark fills
  registerLayerFill: "#422006", // dark amber
  l1LayerFill: "#1e3a5f", // dark blue
  l2LayerFill: "#1e1b4b", // dark indigo
  controllerFill: "#2e1065", // dark purple
  vramFill: "#0f172a", // slate-900
  arrowStroke: "#818cf8", // indigo-400
  // Text — Light on dark
  labelText: "#f1f5f9", // slate-100
  dimText: "#94a3b8", // slate-400
  // Event highlights — Vibrant accents
  highlightInstruction: "#60a5fa", // blue-400
  highlightMemory: "#a78bfa", // purple-400
  highlightCacheHit: "#4ade80", // green-400
  highlightCacheMiss: "#f87171", // red-400
  highlightDiverge: "#a78bfa", // purple-400
  highlightStall: "#fbbf24", // amber-400
  highlightDataMovement: "#22d3ee", // cyan-400
  // Chip-level colors — Dark theme
  chipBorder: "#475569", // slate-600
  smBackground: "#334155", // slate-700
  interconnectFill: "#818cf8", // indigo-400
  cacheEmpty: "#475569", // slate-600
  cacheValid: "#60a5fa", // blue-400
  cacheHit: "#4ade80", // green-400
  cacheMiss: "#f87171", // red-400
  cacheEvicted: "#fbbf24", // amber-400
} as const;

// --- Event component parsing ---

interface ParsedEventComponent {
  blockId?: number;
  warpId?: number;
  smId?: number;
  cacheLevel?: string;
  lineIndex?: number;
  memoryLevel?: string;
}

function parseEventComponent(componentId: string): ParsedEventComponent {
  const blockMatch = /block(\d+)/.exec(componentId);
  const warpMatch = /warp(\d+)/.exec(componentId);
  const l1Match = /l1-line(\d+)/.exec(componentId);
  const l2Match = /l2-line(\d+)/.exec(componentId);
  const smMatch = /sm(\d+)/.exec(componentId);

  let memoryLevel: string | undefined;
  if (componentId.includes("vram")) memoryLevel = "vram";
  else if (componentId.includes("l2")) memoryLevel = "l2";
  else if (componentId.includes("l1")) memoryLevel = "l1";
  else if (componentId.includes("register")) memoryLevel = "register";

  let cacheLevel: string | undefined;
  if (l1Match) cacheLevel = "l1";
  else if (l2Match) cacheLevel = "l2";

  let lineIndex: number | undefined;
  if (l1Match) lineIndex = Number.parseInt(l1Match[1], 10);
  else if (l2Match) lineIndex = Number.parseInt(l2Match[1], 10);

  return {
    blockId: blockMatch ? Number.parseInt(blockMatch[1], 10) : undefined,
    warpId: warpMatch ? Number.parseInt(warpMatch[1], 10) : undefined,
    smId: smMatch ? Number.parseInt(smMatch[1], 10) : undefined,
    cacheLevel,
    lineIndex,
    memoryLevel,
  };
}

// --- Highlight color from event type ---

function getHighlightColor(eventType: SimEventType): string {
  switch (eventType) {
    case "instruction_issue":
      return COLORS.highlightInstruction;
    case "memory_request":
      return COLORS.highlightMemory;
    case "cache_hit":
      return COLORS.highlightCacheHit;
    case "cache_miss":
      return COLORS.highlightCacheMiss;
    case "cache_eviction":
      return COLORS.highlightCacheMiss;
    case "warp_stall":
      return COLORS.highlightStall;
    case "warp_resume":
      return COLORS.highlightInstruction;
    case "warp_diverge":
      return COLORS.highlightDiverge;
    case "warp_converge":
      return COLORS.highlightCacheHit;
    case "data_movement":
      return COLORS.highlightDataMovement;
    case "bank_conflict":
      return COLORS.highlightStall;
    case "sync_barrier":
      return COLORS.highlightMemory;
    case "register_write":
    case "register_read":
      return COLORS.highlightInstruction;
    case "alu_execute":
      return "#e879f9";
    default:
      return COLORS.highlightInstruction;
  }
}

// --- Determine which SM is affected by current event ---

function getAffectedSM(
  currentEvent: SimEvent | null,
  smCount: number
): number | null {
  if (!currentEvent) return null;
  const parsed = parseEventComponent(currentEvent.componentId);
  if (parsed.smId !== undefined) return parsed.smId;
  if (parsed.blockId !== undefined) return parsed.blockId % smCount;
  return null;
}

// --- SM Sub-component ---

interface SMProps {
  readonly smIndex: number;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly isActive: boolean;
  readonly isHighlighted: boolean;
  readonly highlightColor: string | null;
  readonly activeWarpId: number | null;
  readonly currentEvent: SimEvent | null;
  readonly onThreadClick?: (threadId: number) => void;
}

function SMComponent({
  smIndex,
  x,
  y,
  width,
  height,
  isActive,
  isHighlighted,
  highlightColor,
  activeWarpId,
  currentEvent,
  onThreadClick,
}: SMProps) {
  const padding = 8;
  const innerWidth = width - padding * 2;
  const headerHeight = 20;
  const schedulerHeight = 18;
  const warpGridHeight = 80;
  const registerHeight = 16;
  const sharedMemHeight = 24;
  const l1Height = 24;
  const gap = 6;

  // Thread dot colors based on event
  let threadColor: string = COLORS.active;
  if (currentEvent && isHighlighted) {
    switch (currentEvent.type) {
      case "warp_stall":
        threadColor = COLORS.stalled;
        break;
      case "warp_diverge":
        threadColor = COLORS.diverged;
        break;
      case "warp_converge":
        threadColor = COLORS.completed;
        break;
      case "instruction_issue":
        threadColor = "#4ade80"; // green — matches "Instruction" legend
        break;
      case "cache_hit":
        threadColor = "#60a5fa"; // blue — matches "Cache Hit" legend
        break;
      case "cache_miss":
      case "cache_eviction":
        threadColor = "#f87171"; // red — matches "Cache Miss" legend
        break;
      case "memory_request":
        threadColor = "#38bdf8"; // sky-400 — memory request issued
        break;
      case "data_movement":
        threadColor = "#22d3ee"; // cyan — data moving between hierarchy levels
        break;
      case "register_write":
      case "register_read":
        threadColor = "#4ade80"; // green — register operation
        break;
      case "alu_execute":
        threadColor = "#e879f9"; // fuchsia-400 — ALU operation
        break;
      default:
        threadColor = COLORS.active;
    }
  }

  // Which SM component to highlight internally
  let highlightInternal: string | null = null;
  if (currentEvent && isHighlighted) {
    switch (currentEvent.type) {
      case "cache_hit":
      case "cache_miss":
      case "cache_eviction":
        highlightInternal = "l1";
        break;
      case "bank_conflict":
        highlightInternal = "shared";
        break;
      case "instruction_issue":
      case "warp_stall":
      case "warp_resume":
      case "warp_diverge":
      case "warp_converge":
        highlightInternal = "scheduler";
        break;
      case "register_write":
      case "register_read":
        highlightInternal = "register";
        break;
      case "alu_execute":
        highlightInternal = "scheduler";
        break;
      case "memory_request":
        highlightInternal = "l1";
        break;
      case "data_movement": {
        const dmDetails = currentEvent?.details as { source?: string; destination?: string } | undefined;
        if (dmDetails?.source === "register" || dmDetails?.destination === "register") {
          highlightInternal = "register";
        } else if (dmDetails?.source === "l1" || dmDetails?.destination === "l1") {
          highlightInternal = "l1";
        }
        break;
      }
      default:
        break;
    }
  }

  return (
    <g data-testid={`sm-${smIndex}`}>
      {/* Highlight glow */}
      {isHighlighted && highlightColor && (
        <rect
          x={x - 3}
          y={y - 3}
          width={width + 6}
          height={height + 6}
          rx={8}
          fill="none"
          stroke={highlightColor}
          strokeWidth={2.5}
          opacity={0.8}
          data-testid={`event-highlight-sm-${smIndex}`}
        >
          <animate
            attributeName="opacity"
            values="0.8;0.4;0.8"
            dur="1.5s"
            repeatCount="indefinite"
          />
        </rect>
      )}

      {/* SM background */}
      <rect
        x={x}
        y={y}
        width={width}
        height={height}
        rx={6}
        fill={COLORS.smBackground}
        stroke={isHighlighted ? highlightColor! : COLORS.blockStroke}
        strokeWidth={isHighlighted ? 1.5 : 1}
      />

      {/* SM Header */}
      <text
        x={x + width / 2}
        y={y + headerHeight - 6}
        textAnchor="middle"
        fill={COLORS.labelText}
        fontSize={10}
        fontWeight={600}
      >
        SM {smIndex}
      </text>

      {/* Scheduler bar */}
      <rect
        x={x + padding}
        y={y + headerHeight}
        width={innerWidth}
        height={schedulerHeight}
        rx={3}
        fill={
          highlightInternal === "scheduler"
            ? `${highlightColor}30`
            : COLORS.schedulerFill
        }
        stroke={
          highlightInternal === "scheduler" ? highlightColor! : COLORS.blockStroke
        }
        strokeWidth={highlightInternal === "scheduler" ? 1.5 : 0.5}
      />
      <text
        x={x + width / 2}
        y={y + headerHeight + schedulerHeight / 2 + 3}
        textAnchor="middle"
        fill={COLORS.dimText}
        fontSize={7}
      >
        Scheduler
      </text>

      {/* Warp grid or idle text */}
      {isActive && activeWarpId !== null ? (
        <g>
          {/* Warp label */}
          <text
            x={x + padding + 2}
            y={y + headerHeight + schedulerHeight + gap + 8}
            fill={COLORS.dimText}
            fontSize={7}
          >
            W{activeWarpId}
          </text>
          {/* 4x8 thread dots */}
          {Array.from({ length: 32 }, (_, tIdx) => {
            const col = tIdx % 8;
            const row = Math.floor(tIdx / 8);
            const dotSize = Math.min(
              (innerWidth - 20) / 8 - 1,
              (warpGridHeight - 16) / 4 - 1
            );
            const dotGap = 1.5;
            const gridOffsetX =
              x + padding + 14;
            const gridOffsetY =
              y + headerHeight + schedulerHeight + gap + 14;
            const tx = gridOffsetX + col * (dotSize + dotGap);
            const ty = gridOffsetY + row * (dotSize + dotGap);

            // Determine if this specific lane is active based on the event's activeMask
            let dotColor = threadColor;
            let dotOpacity = 0.9;

            // The warp_diverge event is deliberately excluded: every lane
            // evaluates the branch predicate, and that event carries the
            // pre-branch (full) mask, so dimming there would be misleading.
            if (
              currentEvent &&
              isHighlighted &&
              currentEvent.type !== "warp_diverge"
            ) {
              const details = currentEvent.details as
                | { activeMask?: number; warpId?: number }
                | undefined;
              const rawMask = details?.activeMask;

              // No `!== 0xFFFFFFFF` special case: a full mask dims nothing on
              // its own, so short-circuiting it would only hide mask bugs.
              if (rawMask !== undefined) {
                const mask = rawMask >>> 0;
                // CacheAccessDetails and DataMovementDetails carry no warpId,
                // so their mask is applied to the warp currently being drawn.
                // Correct for today's single-warp config; revisit if multiple
                // warps are ever rendered at once.
                const appliesToThisWarp =
                  details?.warpId === undefined ||
                  details.warpId === activeWarpId;

                if (appliesToThisWarp) {
                  const isLaneActive = ((mask >>> tIdx) & 1) !== 0;
                  if (!isLaneActive) {
                    dotColor = "#475569"; // slate-600 — masked/inactive
                    dotOpacity = 0.4;
                  }
                }
              }
            }

            return (
              <circle
                key={tIdx}
                cx={tx + dotSize / 2}
                cy={ty + dotSize / 2}
                r={dotSize / 2}
                fill={dotColor}
                opacity={dotOpacity}
                className="cursor-pointer hover:opacity-100"
                onClick={(e) => {
                  e.stopPropagation();
                  onThreadClick?.(tIdx);
                }}
              />
            );
          })}
        </g>
      ) : (
        <text
          x={x + width / 2}
          y={
            y +
            headerHeight +
            schedulerHeight +
            gap +
            warpGridHeight / 2
          }
          textAnchor="middle"
          fill={COLORS.inactive}
          fontSize={9}
          fontStyle="italic"
        >
          idle
        </text>
      )}

      {/* Registers bar */}
      {(() => {
        const regY =
          y + headerHeight + schedulerHeight + gap + warpGridHeight + gap;
        return (
          <>
            <rect
              x={x + padding}
              y={regY}
              width={innerWidth}
              height={registerHeight}
              rx={2}
              fill={
                highlightInternal === "register"
                  ? `${highlightColor}30`
                  : COLORS.registerFill
              }
              stroke={
                highlightInternal === "register" ? highlightColor! : COLORS.blockStroke
              }
              strokeWidth={highlightInternal === "register" ? 1.5 : 0.5}
            />
            <text
              x={x + width / 2}
              y={regY + registerHeight / 2 + 3}
              textAnchor="middle"
              fill={COLORS.dimText}
              fontSize={7}
            >
              Registers
            </text>
          </>
        );
      })()}

      {/* Shared Memory bar with bank indicators */}
      {(() => {
        const sharedY =
          y +
          headerHeight +
          schedulerHeight +
          gap +
          warpGridHeight +
          gap +
          registerHeight +
          gap;
        const bankCount = 8;
        const bankWidth = (innerWidth - 4) / bankCount;
        return (
          <>
            <rect
              x={x + padding}
              y={sharedY}
              width={innerWidth}
              height={sharedMemHeight}
              rx={2}
              fill={
                highlightInternal === "shared"
                  ? `${highlightColor}20`
                  : COLORS.sharedMemFill
              }
              stroke={
                highlightInternal === "shared"
                  ? highlightColor!
                  : COLORS.blockStroke
              }
              strokeWidth={highlightInternal === "shared" ? 1.5 : 0.5}
            />
            <text
              x={x + width / 2}
              y={sharedY + 8}
              textAnchor="middle"
              fill={COLORS.dimText}
              fontSize={6}
            >
              Shared Mem
            </text>
            {/* 8 bank indicators */}
            {Array.from({ length: bankCount }, (_, bIdx) => (
              <rect
                key={bIdx}
                x={x + padding + 2 + bIdx * bankWidth}
                y={sharedY + 12}
                width={bankWidth - 2}
                height={8}
                rx={1}
                fill={
                  highlightInternal === "shared" && currentEvent?.type === "bank_conflict"
                    ? COLORS.cacheEvicted
                    : "#a7f3d0"
                }
                stroke={COLORS.blockStroke}
                strokeWidth={0.3}
              />
            ))}
          </>
        );
      })()}

      {/* L1 Cache row */}
      {(() => {
        const l1Y =
          y +
          headerHeight +
          schedulerHeight +
          gap +
          warpGridHeight +
          gap +
          registerHeight +
          gap +
          sharedMemHeight +
          gap;
        const lineCount = 8;
        const lineWidth = (innerWidth - 4) / lineCount;
        return (
          <>
            <rect
              x={x + padding}
              y={l1Y}
              width={innerWidth}
              height={l1Height}
              rx={2}
              fill={
                highlightInternal === "l1"
                  ? `${highlightColor}20`
                  : COLORS.l1CacheFill
              }
              stroke={
                highlightInternal === "l1" ? highlightColor! : COLORS.blockStroke
              }
              strokeWidth={highlightInternal === "l1" ? 1.5 : 0.5}
            />
            <text
              x={x + width / 2}
              y={l1Y + 8}
              textAnchor="middle"
              fill={COLORS.dimText}
              fontSize={6}
            >
              L1 Cache
            </text>
            {/* 8 cache line indicators */}
            {Array.from({ length: lineCount }, (_, lIdx) => {
              let lineFill: string = COLORS.cacheEmpty;
              if (
                highlightInternal === "l1" &&
                currentEvent
              ) {
                if (currentEvent.type === "cache_hit") lineFill = COLORS.cacheHit;
                else if (currentEvent.type === "cache_miss") lineFill = COLORS.cacheMiss;
                else if (currentEvent.type === "cache_eviction")
                  lineFill = COLORS.cacheEvicted;
              }
              return (
                <rect
                  key={lIdx}
                  x={x + padding + 2 + lIdx * lineWidth}
                  y={l1Y + 12}
                  width={lineWidth - 2}
                  height={8}
                  rx={1}
                  fill={lineFill}
                  stroke={COLORS.blockStroke}
                  strokeWidth={0.3}
                />
              );
            })}
          </>
        );
      })()}
    </g>
  );
}

// --- L2 Cache Component ---

interface L2CacheProps {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly currentEvent: SimEvent | null;
  readonly highlightColor: string | null;
  readonly isHighlighted: boolean;
  readonly highlightedLineIndex: number | undefined;
}

function L2CacheComponent({
  x,
  y,
  width,
  height,
  currentEvent,
  highlightColor,
  isHighlighted,
  highlightedLineIndex,
}: L2CacheProps) {
  const lineCount = 16;
  const padding = 10;
  const lineWidth = (width - padding * 2 - 60) / lineCount;

  return (
    <g data-testid="l2-cache">
      {isHighlighted && highlightColor && (
        <rect
          x={x - 3}
          y={y - 3}
          width={width + 6}
          height={height + 6}
          rx={6}
          fill="none"
          stroke={highlightColor}
          strokeWidth={2.5}
          opacity={0.7}
        >
          <animate
            attributeName="opacity"
            values="0.7;0.3;0.7"
            dur="1.5s"
            repeatCount="indefinite"
          />
        </rect>
      )}
      <rect
        x={x}
        y={y}
        width={width}
        height={height}
        rx={4}
        fill={isHighlighted ? `${highlightColor}12` : COLORS.l2LayerFill}
        stroke={isHighlighted ? highlightColor! : COLORS.blockStroke}
        strokeWidth={isHighlighted ? 1.5 : 1}
      />
      <text
        x={x + 10}
        y={y + height / 2 + 4}
        fill={COLORS.labelText}
        fontSize={10}
        fontWeight={500}
      >
        L2 Cache
      </text>
      {/* 16 cache line squares */}
      {Array.from({ length: lineCount }, (_, i) => {
        let fill: string = COLORS.cacheEmpty;
        if (isHighlighted && currentEvent) {
          if (highlightedLineIndex !== undefined && i === highlightedLineIndex % lineCount) {
            if (currentEvent.type === "cache_hit") fill = COLORS.cacheHit;
            else if (currentEvent.type === "cache_miss") fill = COLORS.cacheMiss;
            else if (currentEvent.type === "cache_eviction") fill = COLORS.cacheEvicted;
          } else if (highlightedLineIndex === undefined) {
            // Highlight all lines subtly
            fill = `${highlightColor}40`;
          }
        }
        return (
          <rect
            key={i}
            x={x + 70 + i * lineWidth}
            y={y + (height - 12) / 2}
            width={lineWidth - 2}
            height={12}
            rx={2}
            fill={fill}
            stroke={COLORS.blockStroke}
            strokeWidth={0.4}
          />
        );
      })}
    </g>
  );
}

// --- Data Movement Arrow ---

interface DataArrowProps {
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
  readonly color: string;
}

function DataMovementArrow({ x1, y1, x2, y2, color }: DataArrowProps) {
  return (
    <line
      x1={x1}
      y1={y1}
      x2={x2}
      y2={y2}
      stroke={color}
      strokeWidth={2}
      strokeDasharray="6 3"
      markerEnd="url(#dataArrowhead)"
      opacity={0.9}
    >
      <animate
        attributeName="stroke-dashoffset"
        from="0"
        to="-18"
        dur="0.8s"
        repeatCount="indefinite"
      />
    </line>
  );
}

// --- Event Info Overlay (HTML hover-to-expand) ---

function EventInfoOverlay({ eventIndex, explanation }: { eventIndex: number; explanation: string }) {
  const [hovered, setHovered] = useState(false);

  return (
    <div
      className="absolute bottom-3 left-3 right-14 z-10"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      data-testid="event-info-bar"
    >
      {/* Expanded hover panel */}
      {hovered && (
        <div className="absolute bottom-full left-0 right-0 mb-2 rounded-lg border border-[#475569] bg-[#1e293b] p-4 shadow-xl shadow-black/50 z-20">
          <p className="font-mono text-sm text-[#f1f5f9] leading-relaxed">
            <span className="text-[#22d3ee] font-semibold">Event {eventIndex}:</span>{" "}
            {explanation}
          </p>
        </div>
      )}

      {/* Compact default bar */}
      <div className="rounded-md bg-[#1f2937]/90 border border-[#475569]/50 px-3 py-1.5 cursor-default">
        <p className="font-mono text-[11px] text-[#f9fafb] truncate">
          <span className="text-[#22d3ee]">Event {eventIndex}:</span>{" "}
          {explanation}
        </p>
      </div>
    </div>
  );
}

// --- Main GPUComponentRenderer ---

export function GPUComponentRenderer() {
  const zoomLevel = useAppStore((s) => s.zoomLevel);
  const config = useAppStore((s) => s.config);
  const _selectedEntityId = useAppStore((s) => s.selectedEntityId); // kept for compatibility
  const currentIndex = useAppStore((s) => s.currentIndex);
  const eventLog = useAppStore((s) => s.eventLog);

  const currentEvent = eventLog?.events?.[currentIndex] ?? null;

  // Zoom/Pan state
  const [viewBox, setViewBox] = useState({ x: 0, y: 0, width: 1000, height: 800 });
  const svgRef = useRef<SVGSVGElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Thread detail modal state
  const [selectedThread, setSelectedThread] = useState<{
    threadId: number;
    warpId: number;
    blockId: number;
    smId: number;
  } | null>(null);

  // Pan tracking via refs (avoids re-renders during drag)
  const isPanningRef = useRef(false);
  const panStartRef = useRef({ x: 0, y: 0 });

  // Mirror viewBox state in a ref so the native wheel listener avoids stale closures
  const viewBoxRef = useRef(viewBox);
  useEffect(() => { viewBoxRef.current = viewBox; }, [viewBox]);

  // Native wheel listener with passive: false to reliably prevent page zoom
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const handleNativeWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();

      const zoomFactor = e.deltaY > 0 ? 1.1 : 0.9;
      const svg = svgRef.current;
      if (!svg) return;

      const rect = svg.getBoundingClientRect();
      const mouseX = ((e.clientX - rect.left) / rect.width) * viewBoxRef.current.width + viewBoxRef.current.x;
      const mouseY = ((e.clientY - rect.top) / rect.height) * viewBoxRef.current.height + viewBoxRef.current.y;

      const newWidth = viewBoxRef.current.width * zoomFactor;
      const newHeight = viewBoxRef.current.height * zoomFactor;

      if (newWidth > 2000 || newWidth < 200) return;

      const newX = mouseX - (mouseX - viewBoxRef.current.x) * zoomFactor;
      const newY = mouseY - (mouseY - viewBoxRef.current.y) * zoomFactor;

      setViewBox({ x: newX, y: newY, width: newWidth, height: newHeight });
    };

    container.addEventListener("wheel", handleNativeWheel, { passive: false });
    return () => container.removeEventListener("wheel", handleNativeWheel);
  }, []);

  // Zoom in/out button handlers
  const handleZoomIn = useCallback(() => {
    setViewBox(prev => {
      const factor = 0.8; // zoom in = shrink viewBox
      const newWidth = prev.width * factor;
      const newHeight = prev.height * factor;
      if (newWidth < 200) return prev;
      const cx = prev.x + prev.width / 2;
      const cy = prev.y + prev.height / 2;
      return {
        x: cx - newWidth / 2,
        y: cy - newHeight / 2,
        width: newWidth,
        height: newHeight,
      };
    });
  }, []);

  const handleZoomOut = useCallback(() => {
    setViewBox(prev => {
      const factor = 1.25; // zoom out = grow viewBox
      const newWidth = prev.width * factor;
      const newHeight = prev.height * factor;
      if (newWidth > 2000) return prev;
      const cx = prev.x + prev.width / 2;
      const cy = prev.y + prev.height / 2;
      return {
        x: cx - newWidth / 2,
        y: cy - newHeight / 2,
        width: newWidth,
        height: newHeight,
      };
    });
  }, []);

  // Pan handler (mouse drag with document-level listeners for robustness)
  const handleMouseDown = useCallback((e: React.MouseEvent<SVGSVGElement>) => {
    if (e.button !== 0) return; // Only left click
    e.preventDefault();
    isPanningRef.current = true;
    panStartRef.current = { x: e.clientX, y: e.clientY };
    document.body.style.cursor = "grabbing";
    document.body.style.userSelect = "none";

    const handleDocMouseMove = (moveEvent: MouseEvent) => {
      if (!isPanningRef.current) return;
      const svg = svgRef.current;
      if (!svg) return;

      const rect = svg.getBoundingClientRect();
      const dx = ((moveEvent.clientX - panStartRef.current.x) / rect.width) * viewBoxRef.current.width;
      const dy = ((moveEvent.clientY - panStartRef.current.y) / rect.height) * viewBoxRef.current.height;

      setViewBox(prev => ({
        ...prev,
        x: prev.x - dx,
        y: prev.y - dy,
      }));
      panStartRef.current = { x: moveEvent.clientX, y: moveEvent.clientY };
    };

    const handleDocMouseUp = () => {
      isPanningRef.current = false;
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      document.removeEventListener("mousemove", handleDocMouseMove);
      document.removeEventListener("mouseup", handleDocMouseUp);
    };

    document.addEventListener("mousemove", handleDocMouseMove);
    document.addEventListener("mouseup", handleDocMouseUp);
  }, []);

  // Reset zoom
  const handleResetZoom = useCallback(() => {
    setViewBox({ x: 0, y: 0, width: 1000, height: 800 });
  }, []);

  const isZoomed = viewBox.width !== 1000 || viewBox.x !== 0 || viewBox.y !== 0;

  if (!config) {
    return (
      <div
        className="w-full h-full flex items-center justify-center"
        data-testid="gpu-renderer-no-config"
      >
        <p className="text-sm text-slate-500">
          No simulation configured
        </p>
      </div>
    );
  }

  // Architecture info
  const smCount = config.architectureProfile.smCount;
  const visualSmCount = Math.min(smCount, 4); // Cap at 4 for layout
  const gridSize = config.launchParams.gridSize;

  // Determine which SM is affected by current event
  const affectedSM = getAffectedSM(currentEvent, smCount);
  const highlightColor = currentEvent ? getHighlightColor(currentEvent.type) : null;

  // Determine active warp per SM based on event
  const parsed = currentEvent
    ? parseEventComponent(currentEvent.componentId)
    : null;

  // Compute which SM each block is assigned to (round-robin)
  // Determine if each visual SM has an active block/warp
  function getActiveWarpForSM(smIdx: number): number | null {
    if (!currentEvent) return null;
    if (parsed?.blockId !== undefined) {
      const assignedSM = parsed.blockId % smCount;
      if (assignedSM === smIdx) {
        return parsed.warpId ?? 0;
      }
    }
    return null;
  }

  function isSMActive(smIdx: number): boolean {
    // An SM is active if any block is assigned to it
    for (let b = 0; b < gridSize; b++) {
      if (b % smCount === smIdx) return true;
    }
    return false;
  }

  // L2 cache highlight logic
  const isL2Highlighted =
    currentEvent !== null &&
    parsed?.cacheLevel === "l2";
  const isL2DataMovement =
    currentEvent !== null &&
    currentEvent.type === "data_movement" &&
    (currentEvent.componentId.includes("l2") ||
      currentEvent.componentId.includes("vram-to-l2"));

  // VRAM / Memory Controller highlight
  const isVRAMHighlighted =
    currentEvent !== null &&
    (parsed?.memoryLevel === "vram" ||
      currentEvent.componentId.includes("vram"));
  const isControllerHighlighted =
    currentEvent !== null &&
    currentEvent.type === "data_movement";

  // Data movement arrow logic — suppress when source or destination is "register"
  // (getLayerCenterY has no case for "register", so it would draw to the wrong position)
  const dataMovementDetails = currentEvent?.details as
    | { source?: string; destination?: string }
    | undefined;
  const showDataArrow = currentEvent?.type === "data_movement"
    && dataMovementDetails?.source !== "register"
    && dataMovementDetails?.destination !== "register";

  // Layout constants
  const svgWidth = 1000;
  const svgHeight = 800;
  const chipPadding = 20;
  const smAreaTop = 50;
  const smAreaHeight = 380;
  const smGap = 16;
  const smWidth =
    (svgWidth - chipPadding * 2 - smGap * (visualSmCount - 1)) / visualSmCount;
  const smHeight = smAreaHeight - 30;

  const interconnectY = smAreaTop + smAreaHeight + 10;
  const interconnectHeight = 20;

  const l2Y = interconnectY + interconnectHeight + 15;
  const l2Height = 40;

  const controllerY = l2Y + l2Height + 20;
  const controllerHeight = 30;

  const vramY = controllerY + controllerHeight + 20;
  const vramHeight = 40;

  // Data arrow positions
  function getLayerCenterY(layer: string): number {
    switch (layer) {
      case "l1":
        return smAreaTop + smAreaHeight - 20;
      case "l2":
        return l2Y + l2Height / 2;
      case "memory_controller":
        return controllerY + controllerHeight / 2;
      case "vram":
        return vramY + vramHeight / 2;
      default:
        return l2Y;
    }
  }

  return (
    <div ref={containerRef} className="w-full h-full relative overflow-hidden" style={{ touchAction: "none", overscrollBehavior: "contain" }}>
      <svg
        ref={svgRef}
        viewBox={`${viewBox.x} ${viewBox.y} ${viewBox.width} ${viewBox.height}`}
        className="w-full h-full cursor-grab"
        preserveAspectRatio="xMidYMid meet"
        style={{ minHeight: "100%", minWidth: "100%" }}
        onMouseDown={handleMouseDown}
        aria-label={`GPU chip architecture diagram at ${zoomLevel} level`}
        data-testid="gpu-renderer-svg"
      >
      {/* SVG Defs */}
      <defs>
        <marker
          id="arrowhead"
          markerWidth="8"
          markerHeight="6"
          refX="8"
          refY="3"
          orient="auto"
        >
          <polygon points="0 0, 8 3, 0 6" fill={COLORS.arrowStroke} />
        </marker>
        <marker
          id="dataArrowhead"
          markerWidth="8"
          markerHeight="6"
          refX="8"
          refY="3"
          orient="auto"
        >
          <polygon points="0 0, 8 3, 0 6" fill={COLORS.highlightDataMovement} />
        </marker>
      </defs>

      {/* Background */}
      <rect width={svgWidth} height={svgHeight} fill={COLORS.background} />

      {/* GPU Chip border */}
      <rect
        x={8}
        y={8}
        width={svgWidth - 16}
        height={svgHeight - 56}
        rx={10}
        fill="none"
        stroke={COLORS.chipBorder}
        strokeWidth={2}
      />

      {/* Chip title */}
      <text
        x={svgWidth / 2}
        y={30}
        textAnchor="middle"
        fill={COLORS.labelText}
        fontSize={13}
        fontWeight={700}
      >
        GPU CHIP
      </text>

      {/* SMs */}
      {Array.from({ length: visualSmCount }, (_, i) => {
        const smX = chipPadding + i * (smWidth + smGap);
        const smY = smAreaTop;
        const active = isSMActive(i);
        const highlighted = affectedSM === i;
        const activeWarp = getActiveWarpForSM(i);

        return (
          <SMComponent
            key={i}
            smIndex={i}
            x={smX}
            y={smY}
            width={smWidth}
            height={smHeight}
            isActive={active}
            isHighlighted={highlighted}
            highlightColor={highlighted ? highlightColor : null}
            activeWarpId={activeWarp}
            currentEvent={highlighted ? currentEvent : null}
            onThreadClick={(threadId) => setSelectedThread({
              threadId,
              warpId: activeWarp ?? 0,
              blockId: parsed?.blockId ?? 0,
              smId: i,
            })}
          />
        );
      })}

      {/* Interconnect */}
      <rect
        x={chipPadding}
        y={interconnectY}
        width={svgWidth - chipPadding * 2}
        height={interconnectHeight}
        rx={3}
        fill={COLORS.interconnectFill}
        opacity={0.3}
      />
      <text
        x={svgWidth / 2}
        y={interconnectY + interconnectHeight / 2 + 4}
        textAnchor="middle"
        fill={COLORS.interconnectFill}
        fontSize={10}
        fontWeight={600}
      >
        INTERCONNECT
      </text>

      {/* L2 Cache */}
      <L2CacheComponent
        x={chipPadding}
        y={l2Y}
        width={svgWidth - chipPadding * 2}
        height={l2Height}
        currentEvent={currentEvent}
        highlightColor={highlightColor}
        isHighlighted={isL2Highlighted || isL2DataMovement}
        highlightedLineIndex={parsed?.lineIndex}
      />

      {/* Down arrow between L2 and Controller */}
      <text
        x={svgWidth / 2}
        y={l2Y + l2Height + 13}
        textAnchor="middle"
        fill={COLORS.arrowStroke}
        fontSize={14}
      >
        ↕
      </text>

      {/* Memory Controller */}
      <rect
        x={chipPadding}
        y={controllerY}
        width={svgWidth - chipPadding * 2}
        height={controllerHeight}
        rx={4}
        fill={
          isControllerHighlighted
            ? `${highlightColor}15`
            : COLORS.controllerFill
        }
        stroke={
          isControllerHighlighted ? highlightColor! : COLORS.blockStroke
        }
        strokeWidth={isControllerHighlighted ? 1.5 : 1}
        data-testid="memory-controller"
      />
      <text
        x={svgWidth / 2}
        y={controllerY + controllerHeight / 2 + 4}
        textAnchor="middle"
        fill={COLORS.labelText}
        fontSize={10}
        fontWeight={500}
      >
        Memory Controller
      </text>

      {/* Down arrow between Controller and VRAM */}
      <text
        x={svgWidth / 2}
        y={controllerY + controllerHeight + 13}
        textAnchor="middle"
        fill={COLORS.arrowStroke}
        fontSize={14}
      >
        ↕
      </text>

      {/* VRAM */}
      <rect
        x={chipPadding}
        y={vramY}
        width={svgWidth - chipPadding * 2}
        height={vramHeight}
        rx={4}
        fill={isVRAMHighlighted ? `${highlightColor}15` : COLORS.vramFill}
        stroke={isVRAMHighlighted ? highlightColor! : COLORS.blockStroke}
        strokeWidth={isVRAMHighlighted ? 1.5 : 1}
        data-testid="vram"
      />
      <text
        x={svgWidth / 2}
        y={vramY + vramHeight / 2}
        textAnchor="middle"
        fill={COLORS.labelText}
        fontSize={11}
        fontWeight={500}
      >
        VRAM
      </text>
      <text
        x={svgWidth / 2}
        y={vramY + vramHeight / 2 + 14}
        textAnchor="middle"
        fill={COLORS.dimText}
        fontSize={9}
      >
        (Global Memory)
      </text>

      {/* Data movement arrows (animated dashed lines between layers) */}
      {showDataArrow && dataMovementDetails && (
        <DataMovementArrow
          x1={svgWidth / 2 - 30}
          y1={getLayerCenterY(dataMovementDetails.source ?? "vram")}
          x2={svgWidth / 2 - 30}
          y2={getLayerCenterY(dataMovementDetails.destination ?? "l1")}
          color={COLORS.highlightDataMovement}
        />
      )}
    </svg>

      {/* Event info overlay — HTML for hover behavior */}
      {currentEvent && (
        <EventInfoOverlay
          eventIndex={currentIndex + 1}
          explanation={explainEvent(currentEvent)}
        />
      )}

      {/* Zoom controls overlay - bottom right */}
      <div className="absolute bottom-3 right-3 flex flex-col gap-1">
        <button
          type="button"
          onClick={handleZoomIn}
          className="flex h-7 w-7 items-center justify-center rounded bg-[#1e293b] border border-[#475569] text-[#f1f5f9] text-sm font-bold hover:bg-[#334155] transition-colors"
          title="Zoom in"
          aria-label="Zoom in"
        >
          +
        </button>
        <button
          type="button"
          onClick={handleZoomOut}
          className="flex h-7 w-7 items-center justify-center rounded bg-[#1e293b] border border-[#475569] text-[#f1f5f9] text-sm font-bold hover:bg-[#334155] transition-colors"
          title="Zoom out"
          aria-label="Zoom out"
        >
          −
        </button>
        {/* Reset zoom button - only shown when zoomed */}
        {isZoomed && (
          <button
            type="button"
            onClick={handleResetZoom}
            className="flex h-7 w-7 items-center justify-center rounded bg-[#1e293b] border border-[#475569] font-mono text-[9px] text-[#94a3b8] hover:bg-[#334155] hover:text-[#f1f5f9] transition-colors"
            title="Reset zoom to default view"
            aria-label="Reset zoom"
          >
            ⟲
          </button>
        )}
      </div>

      {/* Thread Detail Modal */}
      {selectedThread && (
        <ThreadDetailModal
          threadId={selectedThread.threadId}
          warpId={selectedThread.warpId}
          blockId={selectedThread.blockId}
          smId={selectedThread.smId}
          isOpen={true}
          onClose={() => setSelectedThread(null)}
        />
      )}
    </div>
  );
}
