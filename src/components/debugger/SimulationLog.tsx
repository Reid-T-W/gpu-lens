"use client";

import { useRef, useEffect } from "react";
import { useAppStore } from "@/store";
import type { SimEvent, SimEventType } from "@/lib/sim/events";
import type {
  InstructionIssueDetails,
  MemoryRequestDetails,
  CacheAccessDetails,
  DataMovementDetails,
  RegisterWriteDetails,
  RegisterReadDetails,
  ALUExecuteDetails,
} from "@/lib/sim/events";

/**
 * SimulationLog — Scrollable dark log panel showing timestamped simulation events.
 *
 * Color-coded by event type, auto-scrolls to latest entry.
 */

function getEventColor(type: SimEventType): string {
  switch (type) {
    case "instruction_issue":
      return "var(--accent-green)";
    case "cache_hit":
      return "var(--accent-blue)";
    case "cache_miss":
      return "var(--accent-red)";
    case "cache_eviction":
      return "var(--accent-amber)";
    case "memory_request":
      return "var(--accent-purple)";
    case "data_movement":
      return "var(--accent-cyan)";
    case "warp_stall":
      return "var(--accent-amber)";
    case "warp_resume":
      return "var(--accent-green)";
    // Purple, not red — red is reserved for cache misses.
    case "warp_diverge":
      return "var(--accent-purple)";
    case "warp_converge":
      return "var(--accent-green)";
    case "bank_conflict":
      return "var(--accent-amber)";
    case "sync_barrier":
      return "var(--accent-purple)";
    case "register_write":
      return "var(--accent-green)";
    case "register_read":
      return "var(--accent-cyan)";
    case "alu_execute":
      return "#e879f9";
    default:
      return "var(--text-secondary)";
  }
}

function formatLevel(level?: string): string {
  switch (level) {
    case "register": return "Register";
    case "l1": return "L1";
    case "l2": return "L2";
    case "vram": return "VRAM";
    case "memory_controller": return "MemCtrl";
    default: return level ?? "?";
  }
}

function formatEventMessage(event: SimEvent): string {
  switch (event.type) {
    case "instruction_issue": {
      const details = event.details as InstructionIssueDetails;
      const op = details?.instruction?.opcode ?? "???";
      return `ISSUE → ${op} dispatched`;
    }
    case "cache_hit": {
      const details = event.details as CacheAccessDetails;
      const level = details?.level === "l2" ? "L2" : "L1";
      if (details?.isWriteAllocate) {
        return `${level} HIT → write-allocate (STORE)`;
      }
      return `${level} HIT → data found`;
    }
    case "cache_miss": {
      const details = event.details as CacheAccessDetails;
      const level = details?.level === "l2" ? "L2" : "L1";
      const nextLevel = details?.level === "l1" ? "→ L2 lookup" : "→ VRAM fetch";
      if (details?.isWriteAllocate) {
        return `${level} MISS → allocate for STORE ${nextLevel}`;
      }
      return `${level} MISS ${nextLevel}`;
    }
    case "cache_eviction":
      return "EVICT → cache line replaced";
    case "memory_request": {
      const details = event.details as MemoryRequestDetails;
      if (details?.isStore) {
        return "MEM → STORE request issued";
      }
      return "MEM → LOAD request issued";
    }
    case "data_movement": {
      const details = event.details as DataMovementDetails;
      const src = formatLevel(details?.source);
      const dst = formatLevel(details?.destination);
      if (details?.isWriteAllocate) {
        return `XFER → ${src} → ${dst} (write-allocate)`;
      }
      return `XFER → ${src} → ${dst}`;
    }
    case "warp_stall":
      return "STALL → warp waiting";
    case "warp_resume":
      return "RESUME → warp active";
    case "warp_diverge":
      return "DIVERGE → branch split";
    case "warp_converge":
      return "CONVERGE → warp unified";
    case "bank_conflict":
      return "CONFLICT → bank collision";
    case "sync_barrier":
      return "SYNC → barrier reached";
    case "register_write": {
      const details = event.details as RegisterWriteDetails;
      return `REG ← ${details?.registerName ?? "?"} written`;
    }
    case "register_read": {
      const details = event.details as RegisterReadDetails;
      return `REG → read ${details?.registerNames?.join(", ") ?? "?"}`;
    }
    case "alu_execute": {
      const details = event.details as ALUExecuteDetails;
      return `ALU → ${details?.operation ?? "?"} ${details?.sourceRegisters?.join(", ") ?? ""} → ${details?.destinationRegister ?? "?"}`;
    }
    default:
      return "EVENT";
  }
}

function formatCycleTimestamp(cycle: number): string {
  const padded = String(cycle).padStart(6, "0");
  return `[${padded}]`;
}

// Default log entries when no simulation is running
const DEFAULT_LOG_ENTRIES = [
  { timestamp: "000001", message: "System initialized.", color: "var(--text-secondary)" },
  { timestamp: "000002", message: "Kernel vectorAdd loaded.", color: "var(--accent-green)" },
  { timestamp: "000003", message: "Grid 1×32 configured.", color: "var(--accent-blue)" },
  { timestamp: "000004", message: "Awaiting simulation start...", color: "var(--text-muted)" },
];

export function SimulationLog() {
  const eventLog = useAppStore((s) => s.eventLog);
  const currentIndex = useAppStore((s) => s.currentIndex);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to bottom when events change
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [currentIndex]);

  const eventsToShow = eventLog
    ? eventLog.events.slice(0, currentIndex + 1).slice(-20)
    : null;

  return (
    <div className="flex flex-col rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)] overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[var(--border-color)] px-3 py-2">
        <span className="font-mono text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
          Simulation Log
        </span>
        <span className="font-mono text-[10px] text-[var(--text-muted)]">
          {eventLog ? `${currentIndex + 1}/${eventLog.events.length}` : "—"}
        </span>
      </div>

      {/* Log entries */}
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto p-2 max-h-[200px]"
      >
        {eventsToShow ? (
          eventsToShow.map((event) => (
            <div
              key={event.id}
              className="flex gap-2 py-0.5 font-mono text-[11px] leading-5"
            >
              <span className="shrink-0 text-[var(--text-muted)]">
                {formatCycleTimestamp(event.cycle)}
              </span>
              <span style={{ color: getEventColor(event.type) }}>
                {formatEventMessage(event)}
              </span>
            </div>
          ))
        ) : (
          DEFAULT_LOG_ENTRIES.map((entry, idx) => (
            <div
              key={idx}
              className="flex gap-2 py-0.5 font-mono text-[11px] leading-5"
            >
              <span className="shrink-0 text-[var(--text-muted)]">
                [{entry.timestamp}]
              </span>
              <span style={{ color: entry.color }}>
                {entry.message}
              </span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
