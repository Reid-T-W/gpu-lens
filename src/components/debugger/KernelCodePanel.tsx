"use client";

import { useAppStore } from "@/store";
import type { SimEventType } from "@/lib/sim/events";
import { NoteWithHover } from "@/components/debugger/NoteWithHover";

/**
 * KernelCodePanel — Dark-themed CUDA kernel source viewer.
 *
 * Shows the kernel source with syntax highlighting, line numbers,
 * and indicates the currently executing line based on the active simulation event.
 */

// Default kernel source lines
const DEFAULT_KERNEL_LINES = [
  "// Vector Addition Kernel - GPU Execution",
  "// Grid: 1 block × 32 threads",
  "",
  "__global__ void vectorAdd(float* A, float* B, float* C) {",
  "    // Calculate global thread index",
  "    int i = blockIdx.x * blockDim.x + threadIdx.x;",
  "",
  "    // Load operands from global memory",
  "    float a = A[i];  // → LOAD: triggers L1/L2/VRAM access",
  "    float b = B[i];  // → LOAD: memory coalescing check",
  "",
  "    // Compute result",
  "    C[i] = a + b;    // → ADD + STORE: write back to global",
  "}",
];

/**
 * Fallback event-type → line mapping, used only when the current event carries
 * no `sourceLine`. The indices below refer to DEFAULT_KERNEL_LINES, so this is
 * a best-effort guess for kernels whose instructions lack source-line info.
 */
function getActiveLineForEvent(eventType: SimEventType | null): number | null {
  if (!eventType) return null;
  switch (eventType) {
    case "instruction_issue":
      return 5; // int i = blockIdx.x * blockDim.x + threadIdx.x;
    case "memory_request":
    case "cache_hit":
    case "cache_miss":
    case "cache_eviction":
      return 8; // float a = A[i];  (first LOAD)
    case "data_movement":
      return 9; // float b = B[i];  (second LOAD)
    case "warp_stall":
    case "warp_resume":
    case "warp_diverge":
    case "warp_converge":
    case "sync_barrier":
    case "bank_conflict":
      return 12; // C[i] = a + b;  (ADD + STORE)
    default:
      return null;
  }
}

// Simple syntax coloring via CSS classes mapped to token types
function tokenizeLine(line: string): React.ReactNode[] {
  const tokens: React.ReactNode[] = [];
  const keywords = new Set(["__global__", "void", "int", "float", "return", "if", "else", "for", "while"]);

  // Simple regex-based tokenization
  const regex = /(__global__|void|int|float|return|if|else|for|while)|(\b\d+\b)|(\/\/.*$)|("[^"]*")|(\b(?:blockIdx|blockDim|threadIdx)\.\w+)|([A-Z]\[\w+\])|(\w+)/g;

  let match: RegExpExecArray | null;
  let lastIndex = 0;

  while ((match = regex.exec(line)) !== null) {
    // Add any non-matched text before this token
    if (match.index > lastIndex) {
      tokens.push(
        <span key={`pre-${lastIndex}`} className="text-[var(--text-primary)]">
          {line.slice(lastIndex, match.index)}
        </span>
      );
    }

    const text = match[0];

    if (keywords.has(text)) {
      tokens.push(
        <span key={`kw-${match.index}`} className="text-[var(--accent-purple)]">
          {text}
        </span>
      );
    } else if (match[2]) {
      // Numbers
      tokens.push(
        <span key={`num-${match.index}`} className="text-[var(--accent-amber)]">
          {text}
        </span>
      );
    } else if (match[3]) {
      // Comments
      tokens.push(
        <span key={`cmt-${match.index}`} className="text-[var(--text-muted)] italic">
          {text}
        </span>
      );
    } else if (match[4]) {
      // Strings
      tokens.push(
        <span key={`str-${match.index}`} className="text-[var(--accent-green)]">
          {text}
        </span>
      );
    } else if (match[5]) {
      // Built-in GPU variables (blockIdx, threadIdx, blockDim)
      tokens.push(
        <span key={`blt-${match.index}`} className="text-[var(--accent-cyan)]">
          {text}
        </span>
      );
    } else if (match[6]) {
      // Array accesses like A[i]
      tokens.push(
        <span key={`arr-${match.index}`} className="text-[var(--accent-blue)]">
          {text}
        </span>
      );
    } else {
      tokens.push(
        <span key={`id-${match.index}`} className="text-[var(--text-primary)]">
          {text}
        </span>
      );
    }

    lastIndex = match.index + text.length;
  }

  // Trailing text
  if (lastIndex < line.length) {
    tokens.push(
      <span key={`end-${lastIndex}`} className="text-[var(--text-primary)]">
        {line.slice(lastIndex)}
      </span>
    );
  }

  return tokens;
}

export function KernelCodePanel() {
  const currentIndex = useAppStore((s) => s.currentIndex);
  const eventLog = useAppStore((s) => s.eventLog);
  const config = useAppStore((s) => s.config);

  const currentEvent = eventLog?.events?.[currentIndex] ?? null;

  const kernelName = config?.kernel?.name ?? "vectorAdd";

  // Render the ACTIVE kernel's own source. The `sourceLine` indices carried by
  // events are relative to `KernelDefinition.source`, so the listing must be
  // that same source for the highlight to land on the right line.
  const kernelSource = config?.kernel?.source ?? "";
  const lines =
    kernelSource.length > 0 ? kernelSource.split("\n") : DEFAULT_KERNEL_LINES;

  // Prefer the event's own source line; fall back to the event-type mapping.
  const activeLine =
    currentEvent?.sourceLine ?? getActiveLineForEvent(currentEvent?.type ?? null);

  return (
    <div className="h-full rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)] overflow-hidden flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[var(--border-color)] px-4 py-2">
        <span className="font-mono text-xs text-[var(--text-secondary)]">
          KERNEL SOURCE
        </span>
        <span className="font-mono text-xs text-[var(--text-muted)]">
          {kernelName}.cu
        </span>
      </div>

      {/* Code area */}
      <div className="flex-1 overflow-y-auto p-0 font-mono text-[13px] leading-6">
        {lines.map((line, idx) => {
          const isActive = activeLine === idx;
          return (
            <div
              key={idx}
              className={`flex items-center px-2 ${
                isActive
                  ? "bg-[var(--accent-green)]/10 border-l-2 border-l-[var(--accent-green)]"
                  : "border-l-2 border-l-transparent"
              }`}
            >
              {/* Line number */}
              <span className="w-8 shrink-0 text-right pr-3 text-[var(--text-muted)] select-none text-xs">
                {idx + 1}
              </span>
              {/* Active line indicator */}
              <span className="w-4 shrink-0 text-[var(--accent-green)]">
                {isActive ? "→" : ""}
              </span>
              {/* Code */}
              <span className="whitespace-pre">
                {tokenizeLine(line)}
              </span>
            </div>
          );
        })}
      </div>

      {/* Execution Model (bottom) */}
      <div className="border-t border-[var(--border-color)] px-4 py-2 bg-[var(--bg-primary)] shrink-0">
        <NoteWithHover
          label="Execution Model:"
          text="Each thread computes one element C[i] = A[i] + B[i]. All 32 threads in the warp execute in lockstep — no divergence. Two global memory loads (A[i], B[i]) traverse the cache hierarchy (L1 → L2 → VRAM on miss). The ADD executes in a single cycle on the FP32 ALU. The result is stored back via L1 write-through. Memory coalescing groups 32 consecutive 4-byte accesses into a single 128-byte cache line transaction."
        />
      </div>
    </div>
  );
}
