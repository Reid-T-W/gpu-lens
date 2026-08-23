"use client";

import type { GPULensConfig, GPULensDerivedState } from "@/lib/gpu-lens/types";
import { BLOCK_SIZE_OPTIONS, NUM_BLOCKS_OPTIONS } from "@/lib/gpu-lens/types";

interface GPULensControlsProps {
  config: GPULensConfig;
  derivedState: GPULensDerivedState;
  onConfigChange: (config: GPULensConfig) => void;
}

/**
 * Controls for the GPU Lens panel — block size and number of blocks selectors
 * with derived info displays showing how threads map to warps and blocks to SMs.
 */
export function GPULensControls({ config, derivedState, onConfigChange }: GPULensControlsProps) {
  return (
    <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)] p-4">
      <h3 className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-4">
        Configuration
      </h3>

      {/* Block Size selector */}
      <div className="mb-4">
        <div className="flex items-center justify-between mb-2">
          <label className="font-mono text-[11px] text-[var(--text-secondary)]">
            Block Size <span className="text-[var(--text-muted)]">(threads per block)</span>
          </label>
          <span className="font-mono text-[10px] text-[var(--accent-cyan)]">
            = {derivedState.warpsPerBlock} warp{derivedState.warpsPerBlock > 1 ? "s" : ""} per block
          </span>
        </div>
        <div className="flex gap-1.5">
          {BLOCK_SIZE_OPTIONS.map((size) => (
            <button
              key={size}
              type="button"
              onClick={() => onConfigChange({ ...config, blockSize: size })}
              className={`flex-1 rounded border px-3 py-2 font-mono text-[12px] transition-colors ${
                config.blockSize === size
                  ? "border-[var(--accent-green)] bg-[var(--accent-green)]/15 text-[var(--accent-green)] font-bold"
                  : "border-[var(--border-color)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:border-[var(--accent-green)]/50 hover:text-[var(--text-primary)]"
              }`}
            >
              {size}
            </button>
          ))}
        </div>
      </div>

      {/* Number of Blocks selector */}
      <div className="mb-4">
        <div className="flex items-center justify-between mb-2">
          <label className="font-mono text-[11px] text-[var(--text-secondary)]">
            Number of Blocks <span className="text-[var(--text-muted)]">(work groups)</span>
          </label>
          <span className="font-mono text-[10px] text-[var(--accent-cyan)]">
            = {config.numBlocks} SM{config.numBlocks > 1 ? "s" : ""} active
          </span>
        </div>
        <div className="flex gap-1.5">
          {NUM_BLOCKS_OPTIONS.map((num) => (
            <button
              key={num}
              type="button"
              onClick={() => onConfigChange({ ...config, numBlocks: num })}
              className={`flex-1 rounded border px-3 py-2 font-mono text-[12px] transition-colors ${
                config.numBlocks === num
                  ? "border-[var(--accent-green)] bg-[var(--accent-green)]/15 text-[var(--accent-green)] font-bold"
                  : "border-[var(--border-color)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:border-[var(--accent-green)]/50 hover:text-[var(--text-primary)]"
              }`}
            >
              {num}
            </button>
          ))}
        </div>
      </div>

      {/* Summary */}
      <div className="rounded border border-[var(--border-color)] bg-[var(--bg-secondary)] p-3">
        <p className="font-mono text-[10px] text-[var(--text-muted)] mb-1 uppercase tracking-wider">
          Thread Hierarchy
        </p>
        <p className="font-mono text-[11px] text-[var(--text-primary)] leading-relaxed">
          Grid: 1 × <span className="text-[var(--accent-green)]">{config.numBlocks}</span> blocks
          {" → "}
          <span className="text-[var(--accent-blue)]">{derivedState.totalWarps}</span> warps
          {" → "}
          <span className="text-[var(--accent-cyan)]">{derivedState.totalThreads}</span> threads
          {" across "}
          <span className="text-[var(--accent-green)]">4</span> SMs
        </p>
        <p className="font-mono text-[9px] text-[var(--text-muted)] mt-2 leading-relaxed">
          Each block of {config.blockSize} threads is split into {derivedState.warpsPerBlock} warp{derivedState.warpsPerBlock > 1 ? "s" : ""} of 32 threads.
          {config.numBlocks < 4 && ` ${4 - config.numBlocks} SM${4 - config.numBlocks > 1 ? "s" : ""} remain idle.`}
        </p>
      </div>
    </div>
  );
}
