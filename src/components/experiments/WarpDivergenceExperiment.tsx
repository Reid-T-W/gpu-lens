/**
 * WarpDivergenceExperiment Component
 *
 * A specialized experiment component for warp divergence exploration.
 * Provides controls to modify the branch threshold and displays divergence
 * metrics including split count, active masks, wasted slots, and thread paths.
 *
 * Requirements: 9.5, 14.5
 */

"use client";

import { useMemo, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { LoadingIndicator } from "@/components/ui/LoadingIndicator";
import { useExperiment } from "@/lib/experiments/use-experiment";
import {
  analyzeDivergence,
  computeGridDivergenceSplitCount,
} from "@/lib/experiments/divergence-scenarios";
import { popcount } from "@/lib/analyzers/divergence-detector";

// --- Constants ---

const COLS = 8;
const ROWS = 4;

const PATH_COLORS = {
  taken: "bg-blue-500",
  notTaken: "bg-amber-500",
  inactive: "bg-zinc-300",
} as const;

const PATH_TEXT_COLORS = {
  taken: "text-blue-700",
  notTaken: "text-amber-700",
} as const;

// --- Helpers ---

/**
 * Format a 32-bit number as a hex string.
 */
function toHex(value: number): string {
  return "0x" + (value >>> 0).toString(16).toUpperCase().padStart(8, "0");
}

/**
 * Format a 32-bit mask as a binary string with grouping.
 */
function toBinary(value: number): string {
  return (value >>> 0).toString(2).padStart(32, "0");
}

// --- Thread Grid Sub-Component ---

interface ThreadGridProps {
  readonly threshold: number;
}

/**
 * Renders a 4x8 grid of thread cells color-coded by which path they take.
 * Threads 0..(threshold-1) take the branch (blue), threshold..31 do not (amber).
 */
function ThreadGrid({ threshold }: ThreadGridProps) {
  return (
    <div
      className="grid grid-cols-8 gap-1"
      role="img"
      aria-label={`Thread grid: ${threshold} threads take the branch, ${32 - threshold} do not`}
    >
      {Array.from({ length: 32 }, (_, i) => {
        const row = Math.floor(i / COLS);
        const col = i % COLS;
        const threadId = row * COLS + col;
        const isTaken = threadId < threshold;

        const colorClass =
          threshold === 0 || threshold >= 32
            ? "bg-green-500" // All same path — no divergence
            : isTaken
              ? PATH_COLORS.taken
              : PATH_COLORS.notTaken;

        return (
          <div
            key={threadId}
            data-testid={`thread-cell-${threadId}`}
            data-path={
              threshold === 0 || threshold >= 32
                ? "uniform"
                : isTaken
                  ? "taken"
                  : "not-taken"
            }
            className={`flex h-7 w-7 items-center justify-center rounded text-[10px] font-mono text-white ${colorClass}`}
            title={`Thread ${threadId}: ${
              threshold === 0 || threshold >= 32
                ? "uniform path"
                : isTaken
                  ? "taken"
                  : "not-taken"
            }`}
            aria-label={`Thread ${threadId}: ${
              threshold === 0 || threshold >= 32
                ? "uniform path"
                : isTaken
                  ? "taken"
                  : "not-taken"
            }`}
          >
            {threadId}
          </div>
        );
      })}
    </div>
  );
}

// --- Active Mask Display Sub-Component ---

interface MaskDisplayProps {
  readonly label: string;
  readonly mask: number;
  readonly colorClass: string;
}

function MaskDisplay({ label, mask, colorClass }: MaskDisplayProps) {
  const count = popcount(mask);
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-2">
        <div className={`h-3 w-3 rounded-sm ${colorClass}`} />
        <span className="text-xs font-medium text-foreground">{label}</span>
        <span className="text-xs text-muted-foreground">({count} threads)</span>
      </div>
      <div className="ml-5 font-mono text-xs text-muted-foreground">
        {toHex(mask)}
      </div>
      <div className="ml-5 max-w-full overflow-x-auto font-mono text-[9px] text-muted-foreground">
        {toBinary(mask)}
      </div>
    </div>
  );
}

// --- Main Component ---

/**
 * WarpDivergenceExperiment: Specialized experiment UI for warp divergence.
 *
 * - Integrates with the useExperiment hook and the experiment framework
 * - Modifies the branchThreshold parameter to control divergence
 * - Displays divergence metrics, active masks, wasted slots, thread grid
 * - Shows divergence split count for the entire grid
 */
export function WarpDivergenceExperiment() {
  const {
    experiment,
    params,
    validationErrors,
    isLoading,
    isSimulating,
    activeAnnotations,
    error,
    loadExperiment,
    updateParam,
    handleResetToDefaults,
    unloadExperiment,
  } = useExperiment();

  // Load the warp-divergence experiment on mount if not already loaded
  const handleLoad = useCallback(() => {
    loadExperiment("warp-divergence");
  }, [loadExperiment]);

  // Current threshold parameter
  const threshold = params.branchThreshold ?? 16;
  const gridSize = params.gridSize ?? 1;
  const blockSize = params.blockSize ?? 32;

  // Compute divergence analysis for current threshold
  const divergenceResult = useMemo(() => analyzeDivergence(threshold), [threshold]);

  // Compute grid-level divergence split count
  const gridDivergence = useMemo(
    () => computeGridDivergenceSplitCount(gridSize, blockSize, threshold),
    [gridSize, blockSize, threshold]
  );

  // Build error map for field-level errors
  const errorMap = new Map(validationErrors.map((e) => [e.field, e.message]));

  // If experiment isn't loaded yet, show a load button
  if (!experiment || experiment.id !== "warp-divergence") {
    return (
      <div className="flex flex-col items-center gap-4 p-6">
        <h2 className="text-lg font-semibold text-foreground">
          Warp Divergence Experiment
        </h2>
        <p className="text-sm text-muted-foreground text-center max-w-md">
          Explore how branch conditions cause warp divergence and learn to minimize
          divergent execution.
        </p>
        <Button onClick={handleLoad} disabled={isLoading}>
          {isLoading ? "Loading..." : "Start Experiment"}
        </Button>
        {error && (
          <p className="text-sm text-destructive" role="alert">
            {error}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5 p-4 overflow-y-auto">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold text-foreground">
          Warp Divergence Experiment
        </h2>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handleResetToDefaults}
            aria-label="Reset to Defaults"
          >
            Reset to Defaults
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={unloadExperiment}
            aria-label="Close experiment"
          >
            Close
          </Button>
        </div>
      </div>

      {/* Learning Objective */}
      <div className="rounded-md bg-muted/50 p-3">
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          Learning Objective
        </p>
        <p className="mt-1 text-sm text-foreground">
          {experiment.learningObjective}
        </p>
      </div>

      {/* Annotations */}
      {activeAnnotations.length > 0 && (
        <div className="flex flex-col gap-2">
          {activeAnnotations.map((annotation, index) => (
            <div
              key={`${annotation.trigger}-${index}`}
              className="rounded-md border border-primary/30 bg-primary/5 p-3 text-sm text-foreground"
              role="note"
            >
              {annotation.text}
            </div>
          ))}
        </div>
      )}

      {/* Branch Threshold Control */}
      <div className="flex flex-col gap-3">
        <h3 className="text-sm font-semibold text-foreground">Branch Condition</h3>
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <label
              htmlFor="branch-threshold"
              className="text-sm font-medium text-foreground"
            >
              Branch Threshold
            </label>
            <div className="flex items-center gap-1.5">
              <input
                id="branch-threshold"
                type="number"
                min={0}
                max={32}
                step={1}
                value={threshold}
                onChange={(e) => updateParam("branchThreshold", Number(e.target.value))}
                className="h-7 w-16 rounded border border-border bg-background px-2 text-right text-sm tabular-nums focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/50"
                aria-describedby={
                  errorMap.has("branchThreshold")
                    ? "branch-threshold-error"
                    : undefined
                }
                aria-invalid={errorMap.has("branchThreshold")}
              />
              <span className="text-xs text-muted-foreground">threads</span>
            </div>
          </div>
          <input
            type="range"
            min={0}
            max={32}
            step={1}
            value={threshold}
            onChange={(e) => updateParam("branchThreshold", Number(e.target.value))}
            className="h-2 w-full cursor-pointer appearance-none rounded-full bg-muted accent-primary"
            aria-label="Branch Threshold slider"
          />
          <div className="flex justify-between text-xs text-muted-foreground">
            <span>0 (none taken)</span>
            <span>32 (all taken)</span>
          </div>
          {errorMap.has("branchThreshold") && (
            <p
              id="branch-threshold-error"
              className="text-xs text-destructive"
              role="alert"
            >
              {errorMap.get("branchThreshold")}
            </p>
          )}
          <p className="text-xs text-muted-foreground font-mono">
            Condition: threadId &lt; {threshold}
          </p>
        </div>
      </div>

      {/* Additional Parameter Controls (gridSize, blockSize) */}
      <div className="flex flex-col gap-3">
        <h3 className="text-sm font-semibold text-foreground">Launch Configuration</h3>
        <div className="grid grid-cols-2 gap-4">
          <div className="flex flex-col gap-1">
            <label htmlFor="grid-size" className="text-xs font-medium text-foreground">
              Grid Size
            </label>
            <input
              id="grid-size"
              type="number"
              min={1}
              max={64}
              step={1}
              value={gridSize}
              onChange={(e) => updateParam("gridSize", Number(e.target.value))}
              className="h-7 rounded border border-border bg-background px-2 text-sm tabular-nums focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/50"
            />
            <span className="text-[10px] text-muted-foreground">blocks</span>
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="block-size" className="text-xs font-medium text-foreground">
              Block Size
            </label>
            <input
              id="block-size"
              type="number"
              min={32}
              max={1024}
              step={32}
              value={blockSize}
              onChange={(e) => updateParam("blockSize", Number(e.target.value))}
              className="h-7 rounded border border-border bg-background px-2 text-sm tabular-nums focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/50"
            />
            <span className="text-[10px] text-muted-foreground">threads</span>
          </div>
        </div>
      </div>

      {/* Divergence Results */}
      <div className="flex flex-col gap-4 rounded-md border border-border p-4">
        <h3 className="text-sm font-semibold text-foreground">Divergence Analysis</h3>

        {/* Divergence Status */}
        <div
          data-testid="divergence-status"
          className={`rounded-md p-3 text-sm font-medium ${
            divergenceResult.isDiverged
              ? "bg-red-50 text-red-700 border border-red-200"
              : "bg-green-50 text-green-700 border border-green-200"
          }`}
          role="status"
          aria-live="polite"
        >
          {divergenceResult.isDiverged
            ? `Divergence detected — warp splits into ${divergenceResult.activeMasks.length} execution paths`
            : "No divergence — all threads follow the same path"}
        </div>

        {/* Metrics Grid */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="flex flex-col items-center gap-1 rounded-md bg-muted/50 p-2">
            <span className="text-xs text-muted-foreground">Diverged</span>
            <span
              data-testid="is-diverged"
              className="text-sm font-bold text-foreground"
            >
              {divergenceResult.isDiverged ? "Yes" : "No"}
            </span>
          </div>
          <div className="flex flex-col items-center gap-1 rounded-md bg-muted/50 p-2">
            <span className="text-xs text-muted-foreground">Paths</span>
            <span
              data-testid="path-count"
              className="text-sm font-bold text-foreground"
            >
              {divergenceResult.activeMasks.length}
            </span>
          </div>
          <div className="flex flex-col items-center gap-1 rounded-md bg-muted/50 p-2">
            <span className="text-xs text-muted-foreground">Wasted Slots</span>
            <span
              data-testid="wasted-slots"
              className="text-sm font-bold text-red-600"
            >
              {divergenceResult.wastedSlots}
            </span>
          </div>
          <div className="flex flex-col items-center gap-1 rounded-md bg-muted/50 p-2">
            <span className="text-xs text-muted-foreground">Reconvergence</span>
            <span
              data-testid="reconvergence-point"
              className="text-sm font-bold text-foreground"
            >
              #{divergenceResult.reconvergencePoint}
            </span>
          </div>
        </div>

        {/* Active Masks */}
        {divergenceResult.isDiverged && (
          <div className="flex flex-col gap-3">
            <h4 className="text-xs font-semibold text-foreground uppercase tracking-wide">
              Active Masks
            </h4>
            <MaskDisplay
              label="Taken Path"
              mask={divergenceResult.activeMasks[0]?.[0] ?? 0}
              colorClass="bg-blue-500"
            />
            <MaskDisplay
              label="Not-Taken Path"
              mask={divergenceResult.activeMasks[1]?.[0] ?? 0}
              colorClass="bg-amber-500"
            />
          </div>
        )}

        {/* Thread Grid Visualization */}
        <div className="flex flex-col gap-2">
          <h4 className="text-xs font-semibold text-foreground uppercase tracking-wide">
            Thread Grid (4×8)
          </h4>
          <div className="flex items-center gap-4 text-xs text-muted-foreground">
            {threshold > 0 && threshold < 32 && (
              <>
                <span className="flex items-center gap-1">
                  <span className="inline-block h-3 w-3 rounded-sm bg-blue-500" />
                  Taken ({threshold})
                </span>
                <span className="flex items-center gap-1">
                  <span className="inline-block h-3 w-3 rounded-sm bg-amber-500" />
                  Not-taken ({32 - threshold})
                </span>
              </>
            )}
            {(threshold === 0 || threshold >= 32) && (
              <span className="flex items-center gap-1">
                <span className="inline-block h-3 w-3 rounded-sm bg-green-500" />
                All threads (uniform path)
              </span>
            )}
          </div>
          <ThreadGrid threshold={threshold} />
        </div>

        {/* Grid-level divergence split count */}
        <div className="flex flex-col gap-2 border-t border-border pt-3">
          <h4 className="text-xs font-semibold text-foreground uppercase tracking-wide">
            Grid Divergence Summary
          </h4>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-0.5">
              <span className="text-xs text-muted-foreground">Total Warps</span>
              <span
                data-testid="total-warps"
                className="text-sm font-bold text-foreground"
              >
                {gridDivergence.totalWarps}
              </span>
            </div>
            <div className="flex flex-col gap-0.5">
              <span className="text-xs text-muted-foreground">Divergence Split Count</span>
              <span
                data-testid="split-count"
                className="text-sm font-bold text-foreground"
              >
                {gridDivergence.splitCount}
              </span>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            {gridDivergence.splitCount === 0
              ? "No warps diverged. All warps execute without branch splits."
              : `${gridDivergence.splitCount} of ${gridDivergence.totalWarps} warps diverged (${Math.round(
                  (gridDivergence.splitCount / gridDivergence.totalWarps) * 100
                )}%).`}
          </p>
        </div>
      </div>

      {/* Simulation Status */}
      {isSimulating && (
        <div
          className="flex items-center gap-2 text-xs text-muted-foreground"
        >
          <LoadingIndicator size="sm" label="Running simulation..." />
        </div>
      )}
    </div>
  );
}
