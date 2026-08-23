"use client";

import { useState, useMemo } from "react";
import type { GPULensConfig, BlockSize, NumBlocks } from "@/lib/gpu-lens/types";
import { computeGPULensState } from "@/lib/gpu-lens/compute";
import { GPULensDiagram } from "./GPULensDiagram";
import { GPULensControls } from "./GPULensControls";
import { GPULensAIPanel } from "./GPULensAIPanel";

interface GPULensPanelProps {
  onNavigate: (nav: string) => void;
}

/**
 * Full GPU Lens panel page — the landing view of the app.
 * Teaches GPU thread hierarchy through an interactive structural diagram.
 *
 * Layout: left = intro + diagram + controls, right = AI panel
 * Bottom: prominent "Go to Kernel Inspector" button
 */
export function GPULensPanel({ onNavigate }: GPULensPanelProps) {
  const [config, setConfig] = useState<GPULensConfig>({
    blockSize: 64,
    numBlocks: 2,
  });

  const derivedState = useMemo(() => computeGPULensState(config), [config]);

  const handleConfigChange = (newConfig: GPULensConfig) => {
    // Validate bounds (defensive, controls already enforce this)
    const blockSize = ([32, 64, 96, 128].includes(newConfig.blockSize)
      ? newConfig.blockSize
      : 64) as BlockSize;
    const numBlocks = ([1, 2, 3, 4].includes(newConfig.numBlocks)
      ? newConfig.numBlocks
      : 2) as NumBlocks;
    setConfig({ blockSize, numBlocks });
  };

  return (
    <div className="flex h-full flex-col overflow-hidden bg-[var(--bg-secondary)]">
      {/* Main content area: stacked on mobile, side-by-side on desktop */}
      <div className="flex flex-1 min-h-0 flex-col md:flex-row overflow-hidden">
        {/* Left: Intro + Diagram + Controls */}
        <div className="flex flex-1 flex-col overflow-y-auto p-4 gap-4">
          {/* Intro */}
          <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)] p-4">
            <h2 className="font-mono text-sm font-bold text-[var(--text-primary)] mb-2">
              <span className="text-[var(--accent-green)]">GPU</span> Thread Hierarchy
            </h2>
            <p className="font-mono text-[11px] text-[var(--text-secondary)] leading-relaxed">
              Explore how GPU hardware organizes computation. Threads are grouped into
              <span className="text-[var(--accent-green)]"> blocks</span>, and the GPU divides each
              block&apos;s threads into
              <span className="text-[var(--accent-blue)]"> warps</span> (typically 32 threads each).
              Blocks are then scheduled onto
              <span className="text-[var(--accent-cyan)]"> Streaming Multiprocessors (SMs)</span>.
              Adjust the controls below to see how changing block size and block count affects the mapping.
            </p>
          </div>

          {/* Diagram */}
          <GPULensDiagram derivedState={derivedState} blockSize={config.blockSize} />

          {/* Controls */}
          <GPULensControls
            config={config}
            derivedState={derivedState}
            onConfigChange={handleConfigChange}
          />
        </div>

        {/* Right: AI Panel — below on mobile, side on desktop */}
        <div className="w-full md:w-[320px] shrink-0 border-t md:border-t-0 md:border-l border-[var(--border-color)] p-3">
          <GPULensAIPanel config={config} derivedState={derivedState} />
        </div>
      </div>

      {/* Bottom: Go to Kernel Inspector button */}
      <div className="shrink-0 border-t border-[var(--border-color)] bg-[var(--bg-primary)] p-4">
        <button
          type="button"
          onClick={() => onNavigate("core-inspector")}
          className="w-full rounded-lg bg-[var(--accent-green)] px-6 py-3 font-mono text-sm font-bold text-[#0a0a0a] transition-all hover:bg-[var(--accent-green)]/90 hover:shadow-[0_0_20px_var(--accent-green)/30] active:scale-[0.99]"
        >
          Go to Kernel Inspector →
        </button>
        <p className="mt-2 text-center font-mono text-[10px] text-[var(--text-muted)]">
          See how threads actually execute a vector addition kernel step-by-step
        </p>
      </div>
    </div>
  );
}
