"use client";

/**
 * TimelinePanel — Horizontal event track for GPU Explorer.
 *
 * Displays a scrollable horizontal sequence of simulation events as visual markers.
 * Supports click-to-jump, hover tooltips, auto-scroll during playback, and
 * distinguishes event types with different shapes/colors.
 *
 * Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6
 */

import { useCallback, useEffect, useRef } from "react";
import { useAppStore } from "@/store";
import { handleTimelineKeyDown } from "@/lib/accessibility/keyboard-navigation";
import type { SimEventType } from "@/lib/sim/events";

// --- Constants ---

/** Spacing between event markers in pixels */
const MARKER_SPACING = 20;

/** Base marker size in pixels */
const MARKER_SIZE = 12;

/** Highlighted (current) marker scale factor */
const HIGHLIGHT_SCALE = 1.5;

// --- Event type visual configuration ---

interface EventMarkerConfig {
  /** CSS class for the marker shape/color */
  className: string;
  /** Shape character for accessible label */
  label: string;
  /** Data attribute value for testing */
  category: "instruction" | "memory" | "cache" | "warp" | "sync" | "conflict" | "movement" | "register" | "alu";
}

const EVENT_TYPE_CONFIG: Record<SimEventType, EventMarkerConfig> = {
  instruction_issue: {
    className: "bg-blue-500 rounded-full",
    label: "Instruction",
    category: "instruction",
  },
  memory_request: {
    className: "bg-emerald-500 rotate-0",
    label: "Memory Request",
    category: "memory",
  },
  cache_hit: {
    className: "bg-teal-500 rotate-45",
    label: "Cache Hit",
    category: "cache",
  },
  cache_miss: {
    className: "bg-orange-500 rotate-45",
    label: "Cache Miss",
    category: "cache",
  },
  cache_eviction: {
    className: "bg-orange-600 rotate-45",
    label: "Cache Eviction",
    category: "cache",
  },
  warp_stall: {
    className: "bg-amber-500",
    label: "Warp Stall",
    category: "warp",
  },
  warp_resume: {
    className: "bg-amber-400",
    label: "Warp Resume",
    category: "warp",
  },
  warp_diverge: {
    // violet-400 (#a78bfa), not rose — red/rose is reserved for cache misses.
    className: "border-2 border-violet-400 bg-transparent rotate-45",
    label: "Warp Diverge",
    category: "warp",
  },
  warp_converge: {
    className: "border-2 border-rose-400 bg-transparent rotate-45",
    label: "Warp Converge",
    category: "warp",
  },
  sync_barrier: {
    className: "bg-purple-500 rounded-sm",
    label: "Sync Barrier",
    category: "sync",
  },
  bank_conflict: {
    className: "bg-red-500 rotate-45",
    label: "Bank Conflict",
    category: "conflict",
  },
  data_movement: {
    className: "bg-cyan-500 rounded-r-full",
    label: "Data Movement",
    category: "movement",
  },
  register_write: {
    className: "bg-lime-500 rounded-full",
    label: "Reg Write",
    category: "register",
  },
  register_read: {
    className: "bg-sky-500 rounded-full",
    label: "Reg Read",
    category: "register",
  },
  alu_execute: {
    className: "bg-fuchsia-400 rounded-full",
    label: "ALU",
    category: "alu",
  },
};

// --- Shape classes for visual distinction (requirement 18.4: shape in addition to color) ---

function getMarkerShapeClass(type: SimEventType): string {
  switch (type) {
    case "instruction_issue":
      return "rounded-full"; // circle
    case "memory_request":
      return "rounded-sm"; // square
    case "cache_hit":
    case "cache_miss":
    case "cache_eviction":
      return "rotate-45 rounded-sm"; // diamond
    case "warp_stall":
    case "warp_resume":
      return "clip-triangle"; // triangle (via clip-path)
    case "warp_diverge":
    case "warp_converge":
      return "rotate-45 rounded-sm"; // diamond outline
    case "sync_barrier":
      return "rounded-none"; // double-line bar
    case "bank_conflict":
      return "rotate-45 rounded-none"; // cross rotated
    case "data_movement":
      return "rounded-r-full rounded-l-none"; // arrow-like
    case "register_write":
    case "register_read":
      return "rounded-full"; // circle
    case "alu_execute":
      return "rounded-full"; // circle
    default:
      return "rounded-full";
  }
}

function getMarkerColorClass(type: SimEventType): string {
  switch (type) {
    case "instruction_issue":
      return "bg-blue-500";
    case "memory_request":
      return "bg-emerald-500";
    case "cache_hit":
      return "bg-teal-500";
    case "cache_miss":
      return "bg-orange-500";
    case "cache_eviction":
      return "bg-orange-600";
    case "warp_stall":
      return "bg-amber-500";
    case "warp_resume":
      return "bg-amber-400";
    case "warp_diverge":
      // violet-400 (#a78bfa), not rose — red/rose is reserved for cache misses.
      return "border-2 border-violet-400 bg-transparent";
    case "warp_converge":
      return "border-2 border-rose-400 bg-transparent";
    case "sync_barrier":
      return "bg-purple-500";
    case "bank_conflict":
      return "bg-red-500";
    case "data_movement":
      return "bg-cyan-500";
    case "register_write":
      return "bg-lime-500";
    case "register_read":
      return "bg-sky-500";
    case "alu_execute":
      return "bg-fuchsia-400";
    default:
      return "bg-zinc-400";
  }
}

function getEventCategory(type: SimEventType): string {
  return EVENT_TYPE_CONFIG[type]?.category ?? "instruction";
}

function getEventLabel(type: SimEventType): string {
  return EVENT_TYPE_CONFIG[type]?.label ?? type;
}

// --- Component ---

export function TimelinePanel() {
  const eventLog = useAppStore((s) => s.eventLog);
  const currentIndex = useAppStore((s) => s.currentIndex);
  const totalEvents = useAppStore((s) => s.totalEvents);
  const status = useAppStore((s) => s.status);
  const jumpTo = useAppStore((s) => s.jumpTo);

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const currentMarkerRef = useRef<HTMLButtonElement>(null);

  const events = eventLog?.events ?? [];
  const hasEvents = events.length > 0;

  // Auto-scroll to current event during playback
  useEffect(() => {
    if (status === "playing" && currentMarkerRef.current && scrollContainerRef.current) {
      const container = scrollContainerRef.current;
      const marker = currentMarkerRef.current;
      const containerRect = container.getBoundingClientRect();
      const markerRect = marker.getBoundingClientRect();

      // Check if marker is outside visible area
      const isOutsideLeft = markerRect.left < containerRect.left;
      const isOutsideRight = markerRect.right > containerRect.right;

      if (isOutsideLeft || isOutsideRight) {
        marker.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
      }
    }
  }, [currentIndex, status]);

  // Click handler for event markers
  const handleMarkerClick = useCallback(
    (index: number) => {
      jumpTo(index);
    },
    [jumpTo]
  );

  // Keyboard handler for timeline marker navigation
  const handleMarkerKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      handleTimelineKeyDown(e, currentIndex, totalEvents, jumpTo);
    },
    [currentIndex, totalEvents, jumpTo]
  );

  // --- Empty state ---

  if (!hasEvents) {
    return (
      <section
        data-testid="timeline-empty"
        className="flex h-full items-center justify-center px-4"
        aria-label="Timeline"
      >
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          No events to display. Run a simulation to populate the timeline.
        </p>
      </section>
    );
  }

  // --- Event track ---

  const trackWidth = events.length * MARKER_SPACING + MARKER_SPACING;

  return (
    <section
      data-testid="timeline-track"
      className="flex h-full flex-col"
      aria-label="Timeline"
    >
      {/* Event count info */}
      <div className="flex items-center gap-2 px-3 py-1 text-xs text-zinc-500 dark:text-zinc-400">
        <span aria-live="polite" aria-atomic="true" data-testid="timeline-event-counter">
          Event {currentIndex + 1} of {totalEvents}
        </span>
      </div>

      {/* Scrollable event track */}
      <div
        ref={scrollContainerRef}
        data-testid="timeline-scroll-container"
        className="flex-1 overflow-x-auto overflow-y-hidden px-2"
        aria-label="Simulation events"
      >
        <div
          className="relative flex h-full items-center"
          style={{ width: trackWidth, minHeight: MARKER_SIZE * HIGHLIGHT_SCALE + 8 }}
        >
          {events.map((event, index) => {
            const isCurrent = index === currentIndex;
            const shapeClass = getMarkerShapeClass(event.type);
            const colorClass = getMarkerColorClass(event.type);
            const category = getEventCategory(event.type);
            const label = getEventLabel(event.type);

            const size = isCurrent ? MARKER_SIZE * HIGHLIGHT_SCALE : MARKER_SIZE;

            return (
              <button
                key={event.id}
                id={`timeline-event-${index}`}
                ref={isCurrent ? currentMarkerRef : undefined}
                type="button"
                aria-current={isCurrent ? "true" : undefined}
                aria-label={`${label}, cycle ${event.cycle}, component ${event.componentId}`}
                data-testid="timeline-marker"
                data-event-type={event.type}
                data-event-category={category}
                data-current={isCurrent ? "true" : undefined}
                title={`${label} | Cycle: ${event.cycle} | Component: ${event.componentId}`}
                className={[
                  "absolute flex items-center justify-center transition-transform duration-100",
                  "focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-1 dark:focus-visible:ring-blue-400",
                  "hover:scale-125",
                  isCurrent
                    ? "ring-2 ring-blue-400 ring-offset-1 ring-offset-zinc-50 dark:ring-offset-zinc-950 z-10"
                    : "opacity-80 hover:opacity-100",
                ].join(" ")}
                style={{
                  left: index * MARKER_SPACING + MARKER_SPACING / 2,
                  width: size,
                  height: size,
                  transform: `translateX(-50%)`,
                }}
                onClick={() => handleMarkerClick(index)}
                onKeyDown={handleMarkerKeyDown}
                tabIndex={isCurrent ? 0 : -1}
              >
                <span
                  className={[
                    "block w-full h-full",
                    shapeClass,
                    colorClass,
                  ].join(" ")}
                  aria-hidden="true"
                />
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
