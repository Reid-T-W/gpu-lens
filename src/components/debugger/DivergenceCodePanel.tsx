"use client";

import { useCallback, useMemo, useState } from "react";
import { useAppStore } from "@/store";
import type { SimEvent } from "@/lib/sim/events";
import type { Instruction } from "@/lib/sim/types";
import { NoteWithHover } from "@/components/debugger/NoteWithHover";

/**
 * DivergenceCodePanel — Correct warp divergence simulator.
 *
 * Implements a proper divergence state machine:
 * - Per-lane predicate evaluation
 * - Active mask tracking
 * - Divergence stack with reconvergence
 * - Path-specific execution with correct masking
 */

// ============================================================
// DIVERGENCE STATE MACHINE
// ============================================================

interface DivergenceState {
  stepIndex: number;
  label: string;
  description: string;
  activeMask: number; // 32-bit bitmask
  activeLanes: string; // human-readable
  inactiveLanes: string;
  instruction: string;
  isDiverged: boolean;
  currentPath: "none" | "A" | "B" | "reconverged";
  // For branch step
  trueMask?: number;
  falseMask?: number;
  predicate?: string;
}

// The divergence trace: a fixed sequence of states that the panel steps through
const DIVERGENCE_TRACE: DivergenceState[] = [
  {
    stepIndex: 0,
    label: "INITIAL",
    description:
      "Warp begins with all 32 lanes active. No divergence yet.",
    activeMask: 0xffffffff,
    activeLanes: "0-31",
    inactiveLanes: "none",
    instruction: "int tid = threadIdx.x;",
    isDiverged: false,
    currentPath: "none",
  },
  {
    stepIndex: 1,
    label: "BRANCH",
    description:
      "Evaluate predicate tid < 16 for each lane. Lanes 0-15 evaluate TRUE, lanes 16-31 evaluate FALSE. Since both outcomes exist in the same warp, the branch is DIVERGENT.",
    activeMask: 0xffffffff,
    activeLanes: "0-31",
    inactiveLanes: "none",
    instruction: "if (tid < 16)",
    isDiverged: true,
    currentPath: "none",
    trueMask: 0x0000ffff,
    falseMask: 0xffff0000,
    predicate: "tid < 16",
  },
  {
    stepIndex: 2,
    label: "PATH A",
    description:
      "Execute the TRUE path. Only lanes 0-15 are active. Lanes 16-31 are masked (they still exist in the warp but do not execute this instruction).",
    activeMask: 0x0000ffff,
    activeLanes: "0-15",
    inactiveLanes: "16-31 (masked)",
    instruction: "C[tid] = A[tid] * 2.0f;",
    isDiverged: true,
    currentPath: "A",
  },
  {
    stepIndex: 3,
    label: "PATH B",
    description:
      "Execute the FALSE path. Only lanes 16-31 are active. Lanes 0-15 are masked (they completed their path and wait for reconvergence).",
    activeMask: 0xffff0000,
    activeLanes: "16-31",
    inactiveLanes: "0-15 (masked)",
    instruction: "C[tid] = B[tid] + 1.0f;",
    isDiverged: true,
    currentPath: "B",
  },
  {
    stepIndex: 4,
    label: "RECONVERGENCE",
    description:
      "Both paths have completed. Pop the divergence stack and restore the full active mask. All 32 lanes are active again.",
    activeMask: 0xffffffff,
    activeLanes: "0-31",
    inactiveLanes: "none",
    instruction: "// reconvergence point (branch join)",
    isDiverged: false,
    currentPath: "reconverged",
  },
  {
    stepIndex: 5,
    label: "BARRIER",
    description:
      "All 32 lanes execute __syncthreads() together. The full warp participates in the barrier.",
    activeMask: 0xffffffff,
    activeLanes: "0-31",
    inactiveLanes: "none",
    instruction: "__syncthreads();",
    isDiverged: false,
    currentPath: "reconverged",
  },
];

// Kernel source lines
const KERNEL_LINES = [
  "// Divergent Kernel — Warp Divergence Demo",
  "// One warp: 32 threads, lanes 0-31",
  "",
  "__global__ void divergentKernel(float* A, float* B, float* C) {",
  "    int tid = threadIdx.x;",
  "",
  "    if (tid < 16) {",
  "        // Path A: TRUE lanes (0-15)",
  "        C[tid] = A[tid] * 2.0f;",
  "    } else {",
  "        // Path B: FALSE lanes (16-31)",
  "        C[tid] = B[tid] + 1.0f;",
  "    }",
  "",
  "    // Reconvergence point — all 32 lanes active",
  "    __syncthreads();",
  "}",
];

// Map step index to highlighted source line (fallback when no engine event sourceLine)
function getHighlightedLine(stepIndex: number): number | null {
  switch (stepIndex) {
    case 0:
      return 4; // int tid = threadIdx.x;
    case 1:
      return 6; // if (tid < 16)
    case 2:
      return 8; // C[tid] = A[tid] * 2.0f;
    case 3:
      return 11; // C[tid] = B[tid] + 1.0f;
    case 4:
      return 14; // reconvergence comment
    case 5:
      return 15; // __syncthreads();
    default:
      return null;
  }
}

/**
 * Maps engine sourceLine (from KernelDefinition.source, 0-indexed) to
 * KERNEL_LINES index. The engine's source array is the compact 9-line kernel,
 * while KERNEL_LINES is the 17-line annotated version with comments/spacing.
 */
function engineSourceToKernelLine(engineLine: number): number | null {
  switch (engineLine) {
    case 0: return 3;  // __global__ void divergentKernel(...)
    case 1: return 4;  // int tid = threadIdx.x;
    case 2: return 6;  // if (tid < 16) {
    case 3: return 8;  // C[tid] = A[tid] * 2.0f;
    case 4: return 9;  // } else {
    case 5: return 11; // C[tid] = B[tid] + 1.0f;
    case 6: return 12; // }
    case 7: return 15; // __syncthreads();
    case 8: return 16; // }
    default: return null;
  }
}

// ============================================================
// PHASE DERIVATION FROM THE GLOBAL EVENT LOG
// ============================================================

const FULL_MASK = 0xffffffff;
const PATH_A_MASK = 0x0000ffff;
const PATH_B_MASK = 0xffff0000;

/** Phase indices into DIVERGENCE_TRACE. */
const PHASE_INITIAL = 0;
const PHASE_BRANCH = 1;
const PHASE_PATH_A = 2;
const PHASE_PATH_B = 3;
const PHASE_RECONVERGENCE = 4;
const PHASE_BARRIER = 5;

/**
 * Classify a single event into a divergence phase.
 * Returns `null` when the event carries no phase signal, so the caller can
 * keep the previous phase rather than snapping back to INITIAL.
 */
function classifyEvent(event: SimEvent | undefined): number | null {
  if (!event) return null;

  if (event.type === "warp_diverge") return PHASE_BRANCH;
  if (event.type === "warp_converge") return PHASE_RECONVERGENCE;

  const details = event.details as
    | { activeMask?: number; instruction?: Instruction }
    | undefined;
  const rawMask = details?.activeMask;
  const mask = rawMask === undefined ? undefined : rawMask >>> 0;

  // The SYNC instruction executing with a full mask is the barrier.
  if (
    event.type === "instruction_issue" &&
    details?.instruction?.opcode === "SYNC" &&
    mask === FULL_MASK
  ) {
    return PHASE_BARRIER;
  }

  if (mask === PATH_A_MASK) return PHASE_PATH_A;
  if (mask === PATH_B_MASK) return PHASE_PATH_B;

  // Full mask outside of the cases above (e.g. the pre-branch instruction
  // issue, or the sync_barrier that trails the SYNC issue) is ambiguous.
  return null;
}

/**
 * Fold the event log up to `currentIndex` into a phase, carrying the last
 * unambiguous phase forward. Folding (rather than looking only at the current
 * event) keeps the phase stable and correct when the user scrubs backwards.
 */
function derivePhases(
  events: readonly SimEvent[] | undefined,
  currentIndex: number
): { phaseIndex: number; phaseStartIndex: number[] } {
  const phaseStartIndex = Array.from(
    { length: DIVERGENCE_TRACE.length },
    () => -1
  );

  if (!events?.length) {
    return { phaseIndex: PHASE_INITIAL, phaseStartIndex };
  }

  let phase = PHASE_INITIAL;
  let phaseAtCurrent = PHASE_INITIAL;
  const upTo = Math.max(0, Math.min(currentIndex, events.length - 1));

  for (let i = 0; i < events.length; i++) {
    const classified = classifyEvent(events[i]);
    if (classified !== null) phase = classified;
    if (phaseStartIndex[phase] === -1) phaseStartIndex[phase] = i;
    if (i === upTo) phaseAtCurrent = phase;
  }

  return { phaseIndex: phaseAtCurrent, phaseStartIndex };
}

// Format a 32-bit mask as binary string with grouping
function formatMask(mask: number): string {
  const binary = (mask >>> 0).toString(2).padStart(32, "0");
  return binary.match(/.{4}/g)?.join(" ") ?? binary;
}

// Format mask as hex
function formatHex(mask: number): string {
  return "0x" + (mask >>> 0).toString(16).toUpperCase().padStart(8, "0");
}

// Count set bits
function popcount(mask: number): number {
  let count = 0;
  let m = mask >>> 0;
  while (m) {
    count += m & 1;
    m >>>= 1;
  }
  return count;
}

// ============================================================
// MAIN COMPONENT
// ============================================================

export function DivergenceCodePanel() {
  const [traceExpanded, setTraceExpanded] = useState(false);

  // The global event log is the single source of truth for the current phase —
  // this panel no longer keeps its own step counter, which used to drift out of
  // sync with playback.
  const currentIndex = useAppStore((s) => s.currentIndex);
  const eventLog = useAppStore((s) => s.eventLog);
  const jumpTo = useAppStore((s) => s.jumpTo);

  const { phaseIndex: stepIndex, phaseStartIndex } = useMemo(
    () => derivePhases(eventLog?.events, currentIndex),
    [eventLog, currentIndex]
  );

  const state = DIVERGENCE_TRACE[stepIndex];
  const totalSteps = DIVERGENCE_TRACE.length;

  // Prefer the engine event's sourceLine for highlighting so the code panel
  // stays in sync with the event explanation overlay.
  const currentEvent = eventLog?.events?.[currentIndex];
  const eventSourceLine = (currentEvent as { sourceLine?: number } | undefined)?.sourceLine;
  const highlightedLine =
    eventSourceLine !== undefined
      ? engineSourceToKernelLine(eventSourceLine) ?? getHighlightedLine(stepIndex)
      : getHighlightedLine(stepIndex);

  // Nearest reachable phases in either direction (some phases may not appear
  // in a given event log).
  const prevPhase = useMemo(() => {
    for (let p = stepIndex - 1; p >= 0; p--) {
      if (phaseStartIndex[p] >= 0) return p;
    }
    return null;
  }, [stepIndex, phaseStartIndex]);

  const nextPhase = useMemo(() => {
    for (let p = stepIndex + 1; p < DIVERGENCE_TRACE.length; p++) {
      if (phaseStartIndex[p] >= 0) return p;
    }
    return null;
  }, [stepIndex, phaseStartIndex]);

  // ◀/▶ move GLOBAL playback to the first event of the adjacent phase.
  const handleStepForward = useCallback(() => {
    if (nextPhase === null) return;
    jumpTo(phaseStartIndex[nextPhase]);
  }, [jumpTo, nextPhase, phaseStartIndex]);

  const handleStepBackward = useCallback(() => {
    if (prevPhase === null) return;
    jumpTo(phaseStartIndex[prevPhase]);
  }, [jumpTo, prevPhase, phaseStartIndex]);

  const handleReset = useCallback(() => {
    jumpTo(0);
  }, [jumpTo]);

  return (
    <div className="h-full flex flex-col bg-[var(--bg-secondary)] overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[var(--border-color)] px-4 py-2 shrink-0">
        <span className="font-mono text-xs text-[var(--text-secondary)]">
          DIVERGENCE INSPECTOR
        </span>
        <span className="font-mono text-xs text-[var(--text-muted)]">
          divergentKernel.cu
        </span>
      </div>

      {/* Scrollable content area — kernel code + collapsible sections all scroll together */}
      <div className="flex-1 overflow-y-auto">
        {/* Kernel Source Code */}
        <div className="p-0 font-mono text-[13px] leading-6">
        {KERNEL_LINES.map((line, idx) => {
          const isActive = highlightedLine === idx;
          const isPathA = idx >= 7 && idx <= 8;
          const isPathB = idx >= 10 && idx <= 11;

          let bgClass = "";
          if (isActive) {
            bgClass =
              "bg-[var(--accent-green)]/10 border-l-2 border-l-[var(--accent-green)]";
          } else if (isPathA && state.currentPath === "A") {
            bgClass =
              "bg-[var(--accent-blue)]/5 border-l-2 border-l-[var(--accent-blue)]/30";
          } else if (isPathB && state.currentPath === "B") {
            bgClass =
              "bg-[var(--accent-amber)]/5 border-l-2 border-l-[var(--accent-amber)]/30";
          } else {
            bgClass = "border-l-2 border-l-transparent";
          }

          return (
            <div key={idx} className={`flex items-center px-2 ${bgClass}`}>
              <span className="w-8 shrink-0 text-right pr-3 text-[var(--text-muted)] select-none text-xs">
                {idx + 1}
              </span>
              <span className="w-4 shrink-0 text-[var(--accent-green)]">
                {isActive ? "→" : ""}
              </span>
              <span className="whitespace-pre text-[var(--text-primary)]">
                {line}
              </span>
            </div>
          );
        })}
        </div>

      {/* Divergence State — collapsed by default */}
      <div className="border-t border-[var(--border-color)] bg-[var(--bg-primary)]">
        <button
          type="button"
          onClick={() => setTraceExpanded(prev => !prev)}
          className="w-full flex items-center justify-between px-4 py-1.5 hover:bg-[var(--bg-elevated)] transition-colors"
        >
          <div className="flex items-center gap-2">
            <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
              Divergence State
            </span>
            {/* Show the current step badge inline so user knows the state even when collapsed */}
            <span
              className={`font-mono text-[9px] font-bold uppercase px-1.5 py-0.5 rounded ${
                state.label === "BRANCH"
                  ? "bg-[var(--accent-red)]/20 text-[var(--accent-red)]"
                  : state.label === "PATH A"
                    ? "bg-[var(--accent-blue)]/20 text-[var(--accent-blue)]"
                    : state.label === "PATH B"
                      ? "bg-[var(--accent-amber)]/20 text-[var(--accent-amber)]"
                      : state.label === "RECONVERGENCE"
                        ? "bg-[var(--accent-green)]/20 text-[var(--accent-green)]"
                        : "bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
              }`}
            >
              {state.label}
            </span>
            <span className="font-mono text-[9px] text-[var(--text-muted)]">
              {popcount(state.activeMask)}/32 lanes
            </span>
          </div>
          <span className="text-[var(--text-muted)] text-[11px]">
            {traceExpanded ? "▾" : "▸"}
          </span>
        </button>
        {traceExpanded && (
          <div>
            {/* Divergence Trace Card content */}
            <div className="border-t border-[var(--border-color)] px-4 py-3">
              {/* Step label + navigation */}
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <span
                    className={`font-mono text-[11px] font-bold uppercase px-2 py-0.5 rounded ${
                      state.label === "BRANCH"
                        ? "bg-[var(--accent-red)]/20 text-[var(--accent-red)]"
                        : state.label === "PATH A"
                          ? "bg-[var(--accent-blue)]/20 text-[var(--accent-blue)]"
                          : state.label === "PATH B"
                            ? "bg-[var(--accent-amber)]/20 text-[var(--accent-amber)]"
                            : state.label === "RECONVERGENCE"
                              ? "bg-[var(--accent-green)]/20 text-[var(--accent-green)]"
                              : "bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
                    }`}
                  >
                    [{state.label}]
                  </span>
                  <span className="font-mono text-[10px] text-[var(--text-muted)]">
                    Step {stepIndex + 1}/{totalSteps}
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={handleReset}
                    className="rounded px-2 py-0.5 font-mono text-[9px] text-[var(--text-muted)] bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] transition-colors"
                  >
                    Reset
                  </button>
                  <button
                    type="button"
                    onClick={handleStepBackward}
                    disabled={prevPhase === null}
                    className="rounded px-2 py-0.5 font-mono text-[10px] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:bg-[var(--border-color)] disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                  >
                    ◀
                  </button>
                  <button
                    type="button"
                    onClick={handleStepForward}
                    disabled={nextPhase === null}
                    className="rounded px-2 py-0.5 font-mono text-[10px] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:bg-[var(--border-color)] disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                  >
                    ▶
                  </button>
                </div>
              </div>

              {/* Instruction */}
              <div className="font-mono text-[11px] text-[var(--accent-cyan)] mb-2">
                PC:{" "}
                <span className="text-[var(--text-primary)]">
                  {state.instruction}
                </span>
              </div>

              {/* Masks */}
              <div className="grid grid-cols-2 gap-x-4 gap-y-1 font-mono text-[10px]">
                <div className="flex justify-between">
                  <span className="text-[var(--text-muted)]">Active Lanes</span>
                  <span className="text-[var(--accent-green)]">
                    {state.activeLanes}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--text-muted)]">Inactive Lanes</span>
                  <span className="text-[var(--text-secondary)]">
                    {state.inactiveLanes}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--text-muted)]">Diverged</span>
                  <span
                    className={
                      state.isDiverged
                        ? "text-[var(--accent-red)]"
                        : "text-[var(--accent-green)]"
                    }
                  >
                    {state.isDiverged ? "YES" : "NO"}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--text-muted)]">Active Count</span>
                  <span className="text-[var(--text-primary)]">
                    {popcount(state.activeMask)}/32
                  </span>
                </div>
              </div>

              {/* Branch-specific info */}
              {state.trueMask !== undefined && state.falseMask !== undefined && (
                <div className="mt-2 pt-2 border-t border-[var(--border-color)] grid grid-cols-2 gap-x-4 gap-y-1 font-mono text-[10px]">
                  <div className="flex justify-between">
                    <span className="text-[var(--text-muted)]">Predicate</span>
                    <span className="text-[var(--accent-cyan)]">
                      {state.predicate}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--text-muted)]">DIVERGENT</span>
                    <span className="text-[var(--accent-red)]">YES</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--text-muted)]">TRUE mask</span>
                    <span className="text-[var(--accent-blue)]">
                      {formatHex(state.trueMask)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--text-muted)]">FALSE mask</span>
                    <span className="text-[var(--accent-amber)]">
                      {formatHex(state.falseMask)}
                    </span>
                  </div>
                </div>
              )}

              {/* Description */}
              <p className="mt-2 font-mono text-[9px] text-[var(--text-muted)] leading-relaxed">
                {state.description}
              </p>
            </div>

            {/* Active Mask Visualization (32 lanes) */}
            <div className="flex items-center gap-1 border-t border-[var(--border-color)] px-4 py-2">
              <span className="font-mono text-[9px] text-[var(--text-muted)] w-16 shrink-0">
                MASK:
              </span>
              <div className="flex gap-[1px]">
                {Array.from({ length: 32 }, (_, i) => {
                  const isActive = (state.activeMask & (1 << i)) !== 0;
                  let color: string;
                  if (!isActive) {
                    color = "var(--bg-elevated)"; // masked/inactive
                  } else if (state.currentPath === "A") {
                    color = "var(--accent-blue)";
                  } else if (state.currentPath === "B") {
                    color = "var(--accent-amber)";
                  } else {
                    color = "var(--accent-green)"; // full warp
                  }
                  return (
                    <div
                      key={i}
                      className="w-2 h-4 rounded-[1px]"
                      style={{ backgroundColor: color }}
                      title={`Lane ${i}: ${isActive ? "ACTIVE" : "MASKED"}`}
                    />
                  );
                })}
              </div>
              <span className="font-mono text-[8px] text-[var(--text-muted)] ml-2">
                {formatHex(state.activeMask)}
              </span>
            </div>

            {/* Binary mask display */}
            <div className="px-4 py-1 border-t border-[var(--border-color)]">
              <span className="font-mono text-[8px] text-[var(--text-muted)]">
                {formatMask(state.activeMask)}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Trace Summary (bottom) */}
      <div className="border-t border-[var(--border-color)] px-4 py-2 bg-[var(--bg-primary)]">
        <NoteWithHover
          label="SIMD Divergence Cost:"
          text="When a warp encounters a divergent branch, both paths execute serially on the same hardware. Each issued instruction occupies all 32 SIMD lanes, but only 16 are active — the other 16 are masked off and produce no useful work. With 3 instructions per path (LOAD, ALU, STORE), 6 instruction slots total are consumed where a non-divergent warp would need only 3. Effective SIMD utilization drops to 50%. The warp reconverges at the join point and all 32 lanes resume execution together at __syncthreads()."
        />
      </div>
      </div>
    </div>
  );
}
