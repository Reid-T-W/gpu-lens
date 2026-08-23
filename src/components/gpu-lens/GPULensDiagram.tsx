"use client";

import { useState } from "react";
import type { GPULensDerivedState, WarpInfo } from "@/lib/gpu-lens/types";

interface GPULensDiagramProps {
  derivedState: GPULensDerivedState;
  blockSize: number;
}

/**
 * Interactive diagram showing 4 SMs in a 2×2 grid.
 * Each active SM shows its warps. Hovering a warp reveals 32 thread IDs.
 */
export function GPULensDiagram({ derivedState, blockSize }: GPULensDiagramProps) {
  const { smAssignments } = derivedState;

  return (
    <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)] p-4">
      {/* Grid label */}
      <div className="mb-3 flex items-center gap-2">
        <span className="inline-block h-3 w-3 rounded bg-[var(--accent-cyan)]/30 border border-[var(--accent-cyan)]" />
        <span className="font-mono text-[11px] text-[var(--text-secondary)]">
          Grid (1 × {derivedState.totalWarps > 0 ? smAssignments.filter(sm => sm.blockId !== null).length : 0} blocks)
        </span>
      </div>

      {/* 2×2 SM grid — single column on small mobile */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {smAssignments.map((sm) => (
          <SMBox key={sm.smId} sm={sm} blockSize={blockSize} />
        ))}
      </div>

      {/* Summary stats */}
      <div className="mt-3 flex items-center gap-4 font-mono text-[10px] text-[var(--text-muted)]">
        <span>
          <span className="text-[var(--accent-green)]">{smAssignments.filter(s => s.blockId !== null).length}</span> active SMs
        </span>
        <span>
          <span className="text-[var(--accent-blue)]">{derivedState.totalWarps}</span> warps
        </span>
        <span>
          <span className="text-[var(--accent-cyan)]">{derivedState.totalThreads}</span> threads
        </span>
      </div>
    </div>
  );
}

// --- SM Box ---

function SMBox({ sm, blockSize }: { sm: GPULensDerivedState["smAssignments"][number]; blockSize: number }) {
  const isActive = sm.blockId !== null;

  return (
    <div
      className={`rounded-lg border p-3 transition-colors ${
        isActive
          ? "border-[var(--accent-green)]/40 bg-[var(--bg-secondary)]"
          : "border-[var(--border-color)] bg-[var(--bg-primary)] opacity-40"
      }`}
    >
      {/* SM header */}
      <div className="mb-2 flex items-center justify-between">
        <span className="font-mono text-[11px] font-bold text-[var(--text-primary)]">
          SM {sm.smId}
        </span>
        {isActive ? (
          <span className="rounded-full bg-[var(--accent-green)]/20 px-2 py-0.5 font-mono text-[9px] text-[var(--accent-green)]">
            Block {sm.blockId}
          </span>
        ) : (
          <span className="rounded-full bg-[var(--bg-elevated)] px-2 py-0.5 font-mono text-[9px] text-[var(--text-muted)]">
            Idle
          </span>
        )}
      </div>

      {/* Warps */}
      {isActive ? (
        <div className="flex flex-col gap-1.5">
          {sm.warps.map((warp) => (
            <WarpBox key={warp.warpId} warp={warp} blockId={sm.blockId!} blockSize={blockSize} />
          ))}
        </div>
      ) : (
        <div className="flex h-12 items-center justify-center">
          <span className="font-mono text-[10px] text-[var(--text-muted)] italic">
            No block assigned
          </span>
        </div>
      )}
    </div>
  );
}

// --- Warp Box with hover-to-reveal threads ---

function WarpBox({ warp, blockId, blockSize }: { warp: WarpInfo; blockId: number; blockSize: number }) {
  const [isHovered, setIsHovered] = useState(false);

  return (
    <div
      className="relative"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      {/* Warp rectangle */}
      <div
        className={`rounded border px-2 py-1.5 cursor-pointer transition-all ${
          isHovered
            ? "border-[var(--accent-blue)] bg-[var(--accent-blue)]/10 shadow-[0_0_8px_var(--accent-blue)/20]"
            : "border-[var(--border-color)] bg-[var(--bg-elevated)] hover:border-[var(--accent-blue)]/50"
        }`}
      >
        <div className="flex items-center justify-between">
          <span className="font-mono text-[10px] text-[var(--text-primary)]">
            Warp {warp.warpId}
          </span>
          <span className="font-mono text-[9px] text-[var(--text-muted)]">
            32 threads
          </span>
        </div>

        {/* Thread IDs grid — shown on hover */}
        {isHovered && (
          <div className="mt-2 border-t border-[var(--border-color)] pt-2">
            <p className="mb-1 font-mono text-[8px] uppercase tracking-wider text-[var(--text-muted)]">
              Thread IDs <span className="normal-case">(hover for calculation)</span>
            </p>
            <div className="grid grid-cols-8 gap-[3px]">
              {warp.threadIds.map((tid, localIdx) => {
                // threadIdx.x = warpId * 32 + lane index within warp
                const threadIdxX = warp.warpId * 32 + localIdx;
                return (
                  <ThreadCell
                    key={tid}
                    globalId={tid}
                    threadIdxX={threadIdxX}
                    blockIdxX={blockId}
                    blockDimX={blockSize}
                  />
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// --- Individual Thread Cell with tooltip showing ID calculation ---

function ThreadCell({
  globalId,
  threadIdxX,
  blockIdxX,
  blockDimX,
}: {
  globalId: number;
  threadIdxX: number;
  blockIdxX: number;
  blockDimX: number;
}) {
  const [showTooltip, setShowTooltip] = useState(false);

  return (
    <div
      className="relative"
      onMouseEnter={() => setShowTooltip(true)}
      onMouseLeave={() => setShowTooltip(false)}
    >
      <div className="flex h-5 w-full items-center justify-center rounded bg-[var(--accent-blue)]/15 font-mono text-[8px] text-[var(--accent-cyan)] hover:bg-[var(--accent-blue)]/30 transition-colors cursor-default">
        {globalId}
      </div>

      {/* Tooltip with calculation */}
      {showTooltip && (
        <div className="absolute z-50 bottom-full left-1/2 -translate-x-1/2 mb-1 pointer-events-none">
          <div className="whitespace-nowrap rounded border border-[var(--border-color)] bg-[var(--bg-primary)] px-2 py-1.5 shadow-lg">
            <p className="font-mono text-[8px] text-[var(--text-muted)] mb-0.5">Global Thread ID:</p>
            <p className="font-mono text-[9px] text-[var(--accent-cyan)]">
              blockIdx.x × blockDim.x + threadIdx.x
            </p>
            <p className="font-mono text-[9px] text-[var(--text-primary)]">
              {blockIdxX} × {blockDimX} + {threadIdxX} = <span className="text-[var(--accent-green)] font-bold">{globalId}</span>
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
