/**
 * Formats the GPU Lens panel state into a context string
 * that can be sent to the AI for context-aware answers about
 * GPU architecture (threads, warps, blocks, SMs).
 */

import type { GPULensConfig, GPULensDerivedState } from "@/lib/gpu-lens/types";
import { GPU_LENS_SM_COUNT, WARP_SIZE } from "@/lib/gpu-lens/types";

export interface GPULensAIContext {
  panelDescription: string;
  currentConfig: Record<string, unknown>;
}

/**
 * Build the AI context object from the GPU Lens state.
 * Returns both a human-readable description and structured data.
 */
export function buildGPULensContext(
  config: GPULensConfig,
  derived: GPULensDerivedState
): GPULensAIContext {
  const activeSMs = derived.smAssignments.filter(sm => sm.blockId !== null).length;
  const idleSMs = GPU_LENS_SM_COUNT - activeSMs;

  const panelDescription = [
    `The user is viewing the GPU Lens structural overview panel.`,
    `Current configuration:`,
    `- Grid: 1 grid with ${config.numBlocks} block${config.numBlocks > 1 ? "s" : ""}`,
    `- Block size: ${config.blockSize} threads per block`,
    `- Warps per block: ${derived.warpsPerBlock} (each warp = ${WARP_SIZE} threads)`,
    `- Total warps: ${derived.totalWarps}`,
    `- Total threads: ${derived.totalThreads}`,
    `- GPU model: ${GPU_LENS_SM_COUNT} Streaming Multiprocessors (SMs)`,
    `- Active SMs: ${activeSMs} (each running 1 block)`,
    idleSMs > 0 ? `- Idle SMs: ${idleSMs} (no work assigned)` : "",
    ``,
    `Block-to-SM assignment:`,
    ...derived.smAssignments.map(sm =>
      sm.blockId !== null
        ? `- SM${sm.smId}: Block ${sm.blockId} (${sm.warps.length} warps, threads ${sm.warps[0]?.threadIds[0]}–${sm.warps[sm.warps.length - 1]?.threadIds[31]})`
        : `- SM${sm.smId}: Idle`
    ),
    ``,
    `The user is learning about GPU thread hierarchy. Answer questions about how threads are organized into warps, warps into blocks, and blocks scheduled onto SMs. Keep answers focused on structural concepts, not performance optimization.`,
  ].filter(Boolean).join("\n");

  const currentConfig: Record<string, unknown> = {
    blockSize: config.blockSize,
    numBlocks: config.numBlocks,
    warpsPerBlock: derived.warpsPerBlock,
    totalWarps: derived.totalWarps,
    totalThreads: derived.totalThreads,
    smCount: GPU_LENS_SM_COUNT,
    activeSMs,
    idleSMs,
    warpSize: WARP_SIZE,
  };

  return { panelDescription, currentConfig };
}
