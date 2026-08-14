"use client";

import { useMemo } from "react";
import { useAppStore } from "@/store";
import type { ThreadState, WarpState, BlockState } from "@/lib/sim/types";

/**
 * InspectorPanel — Displays detailed properties of the currently selected entity.
 *
 * Parses the selectedEntityId to determine entity type and renders
 * the appropriate detail view (Thread, Warp, Block).
 *
 * Requirements: 8.2, 8.5
 */

// --- Entity ID Parsing ---

type EntityType = "thread" | "warp" | "block" | null;

interface ParsedEntity {
  type: EntityType;
  blockId: number;
  warpId?: number;
  threadId?: number;
}

/**
 * Parse an entity ID string like:
 * - "block-0" → Block
 * - "block-0-warp-2" → Warp
 * - "block-0-warp-0-thread-5" → Thread
 */
function parseEntityId(entityId: string | null): ParsedEntity | null {
  if (!entityId) return null;

  const threadMatch = entityId.match(
    /^block-(\d+)-warp-(\d+)-thread-(\d+)$/
  );
  if (threadMatch) {
    return {
      type: "thread",
      blockId: parseInt(threadMatch[1], 10),
      warpId: parseInt(threadMatch[2], 10),
      threadId: parseInt(threadMatch[3], 10),
    };
  }

  const warpMatch = entityId.match(/^block-(\d+)-warp-(\d+)$/);
  if (warpMatch) {
    return {
      type: "warp",
      blockId: parseInt(warpMatch[1], 10),
      warpId: parseInt(warpMatch[2], 10),
    };
  }

  const blockMatch = entityId.match(/^block-(\d+)$/);
  if (blockMatch) {
    return {
      type: "block",
      blockId: parseInt(blockMatch[1], 10),
    };
  }

  return null;
}

// --- State Badge Component ---

interface StateBadgeProps {
  state: string;
  variant: "thread" | "warp";
}

const THREAD_STATE_STYLES: Record<string, { bg: string; text: string; pattern: string }> = {
  active: { bg: "bg-emerald-100 dark:bg-emerald-900/30", text: "text-emerald-800 dark:text-emerald-300", pattern: "●" },
  inactive: { bg: "bg-zinc-100 dark:bg-zinc-800", text: "text-zinc-600 dark:text-zinc-400", pattern: "○" },
  masked: { bg: "bg-amber-100 dark:bg-amber-900/30", text: "text-amber-800 dark:text-amber-300", pattern: "◐" },
  diverged: { bg: "bg-rose-100 dark:bg-rose-900/30", text: "text-rose-800 dark:text-rose-300", pattern: "◆" },
  completed: { bg: "bg-blue-100 dark:bg-blue-900/30", text: "text-blue-800 dark:text-blue-300", pattern: "✓" },
};

const WARP_STATUS_STYLES: Record<string, { bg: string; text: string; pattern: string }> = {
  executing: { bg: "bg-emerald-100 dark:bg-emerald-900/30", text: "text-emerald-800 dark:text-emerald-300", pattern: "▶" },
  stalled: { bg: "bg-amber-100 dark:bg-amber-900/30", text: "text-amber-800 dark:text-amber-300", pattern: "⏸" },
  completed: { bg: "bg-blue-100 dark:bg-blue-900/30", text: "text-blue-800 dark:text-blue-300", pattern: "✓" },
  diverged: { bg: "bg-rose-100 dark:bg-rose-900/30", text: "text-rose-800 dark:text-rose-300", pattern: "◆" },
};

function StateBadge({ state, variant }: StateBadgeProps) {
  const styles = variant === "thread" ? THREAD_STATE_STYLES : WARP_STATUS_STYLES;
  const style = styles[state] ?? { bg: "bg-zinc-100 dark:bg-zinc-800", text: "text-zinc-600 dark:text-zinc-400", pattern: "?" };

  return (
    <span
      className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-medium ${style.bg} ${style.text}`}
      data-testid={`state-badge-${state}`}
      aria-label={`State: ${state}`}
    >
      <span aria-hidden="true">{style.pattern}</span>
      {state}
    </span>
  );
}

// --- Section Header ---

function SectionHeader({ title }: { title: string }) {
  return (
    <h3 className="mb-1 mt-3 text-[10px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500 first:mt-0">
      {title}
    </h3>
  );
}

// --- Key-Value Row ---

function KeyValue({ label, value, mono = false }: { label: string; value: React.ReactNode; mono?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-2 py-0.5">
      <span className="text-xs text-zinc-500 dark:text-zinc-400">{label}</span>
      <span className={`text-xs text-zinc-900 dark:text-zinc-100 ${mono ? "font-mono" : ""}`}>
        {value}
      </span>
    </div>
  );
}

// --- Mock Data Generation (used when SimState is unavailable) ---

function getMockThreadState(threadId: number, blockId: number, warpId: number): ThreadState {
  return {
    id: threadId,
    globalId: blockId * 256 + warpId * 32 + threadId,
    registers: new Float64Array(16).fill(0).map((_, i) => i * 1.5 + threadId),
    state: threadId < 28 ? "active" : "inactive",
    lastInstruction: 3,
    recentAddresses: Array.from({ length: Math.min(8, threadId + 1) }, (_, i) => 0x1000 + i * 4),
  };
}

function getMockWarpState(warpId: number, blockId: number): WarpState {
  return {
    id: warpId,
    blockId,
    threads: Array.from({ length: 32 }, (_, i) => getMockThreadState(i, blockId, warpId)),
    activeMask: 0xFFFFFFF0,
    pc: 2,
    status: "executing",
  };
}

function getMockBlockState(blockId: number): BlockState {
  return {
    id: blockId,
    smId: blockId % 4,
    warps: Array.from({ length: 8 }, (_, i) => getMockWarpState(i, blockId)),
    sharedMemory: {
      banks: Array.from({ length: 32 }, (_, i) => ({
        id: i,
        data: new ArrayBuffer(128),
        accessingThreads: [],
      })),
    },
  };
}

// --- Thread Detail View ---

function ThreadDetailView({ thread }: { thread: ThreadState }) {
  const registerEntries = Array.from(thread.registers.slice(0, 16));

  return (
    <div data-testid="thread-details">
      <SectionHeader title="Thread Info" />
      <KeyValue label="Thread ID" value={thread.id} />
      <KeyValue label="Global ID" value={thread.globalId} />
      <div className="flex items-baseline justify-between gap-2 py-0.5">
        <span className="text-xs text-zinc-500 dark:text-zinc-400">State</span>
        <StateBadge state={thread.state} variant="thread" />
      </div>

      <SectionHeader title="Current Instruction" />
      <KeyValue label="Last Instruction" value={`#${thread.lastInstruction}`} mono />

      <SectionHeader title="Registers" />
      <div className="grid grid-cols-2 gap-x-3 gap-y-0.5">
        {registerEntries.map((val, i) => (
          <div key={i} className="flex items-baseline justify-between">
            <span className="text-[10px] text-zinc-400 dark:text-zinc-500 font-mono">R{i}</span>
            <span className="text-[10px] text-zinc-900 dark:text-zinc-100 font-mono">
              {val.toFixed(2)}
            </span>
          </div>
        ))}
      </div>

      <SectionHeader title="Recent Addresses" />
      <div className="space-y-0.5">
        {thread.recentAddresses.slice(0, 8).map((addr, i) => (
          <div key={i} className="text-[10px] font-mono text-zinc-700 dark:text-zinc-300">
            0x{addr.toString(16).toUpperCase().padStart(8, "0")}
          </div>
        ))}
        {thread.recentAddresses.length === 0 && (
          <span className="text-[10px] text-zinc-400 dark:text-zinc-500">No recent addresses</span>
        )}
      </div>
    </div>
  );
}

// --- Warp Detail View ---

function WarpDetailView({ warp }: { warp: WarpState }) {
  const activeCount = popcount(warp.activeMask);
  const maskHex = `0x${(warp.activeMask >>> 0).toString(16).toUpperCase().padStart(8, "0")}`;

  return (
    <div data-testid="warp-details">
      <SectionHeader title="Warp Info" />
      <KeyValue label="Warp ID" value={warp.id} />
      <div className="flex items-baseline justify-between gap-2 py-0.5">
        <span className="text-xs text-zinc-500 dark:text-zinc-400">Status</span>
        <StateBadge state={warp.status} variant="warp" />
      </div>

      <SectionHeader title="Execution" />
      <KeyValue label="Active Mask" value={maskHex} mono />
      <KeyValue label="Active Threads" value={`${activeCount}/32`} />
      <KeyValue label="Program Counter" value={`#${warp.pc}`} mono />
      {warp.stallReason && (
        <KeyValue label="Stall Reason" value={warp.stallReason} />
      )}
    </div>
  );
}

// --- Block Detail View ---

function BlockDetailView({ block }: { block: BlockState }) {
  return (
    <div data-testid="block-details">
      <SectionHeader title="Block Info" />
      <KeyValue label="Block ID" value={block.id} />
      <KeyValue label="SM ID" value={block.smId} />

      <SectionHeader title="Resources" />
      <KeyValue label="Warps" value={block.warps.length} />
      <KeyValue label="Shared Memory Banks" value={block.sharedMemory.banks.length} />
    </div>
  );
}

// --- Helper ---

function popcount(n: number): number {
  // Count bits set in a 32-bit integer
  let count = 0;
  let v = n >>> 0; // ensure unsigned
  while (v) {
    count += v & 1;
    v >>>= 1;
  }
  return count;
}

// --- Main InspectorPanel Component ---

export function InspectorPanel() {
  const selectedEntityId = useAppStore((s) => s.selectedEntityId);

  const parsed = useMemo(() => parseEntityId(selectedEntityId), [selectedEntityId]);

  // For the MVP, use mock data when actual SimState isn't wired yet.
  // Later, this will read from the simulation state snapshots.
  const content = useMemo(() => {
    if (!parsed) return null;

    switch (parsed.type) {
      case "thread": {
        const thread = getMockThreadState(parsed.threadId!, parsed.blockId, parsed.warpId!);
        return <ThreadDetailView thread={thread} />;
      }
      case "warp": {
        const warp = getMockWarpState(parsed.warpId!, parsed.blockId);
        return <WarpDetailView warp={warp} />;
      }
      case "block": {
        const block = getMockBlockState(parsed.blockId);
        return <BlockDetailView block={block} />;
      }
      default:
        return null;
    }
  }, [parsed]);

  if (!content) {
    return (
      <section
        data-testid="inspector-empty"
        className="flex h-full items-center justify-center p-4"
        aria-label="Inspector panel"
      >
        <p className="text-center text-sm text-zinc-400 dark:text-zinc-500">
          Select a component from the Explorer panel to view details
        </p>
      </section>
    );
  }

  return (
    <section
      data-testid="inspector-content"
      className="p-3 space-y-1"
      aria-label={`Inspector: ${parsed?.type ?? "entity"} details`}
      aria-live="polite"
    >
      {content}
    </section>
  );
}

// Export for testing
export { parseEntityId, popcount };
