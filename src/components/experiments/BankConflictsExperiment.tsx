/**
 * BankConflictsExperiment Component
 *
 * Specialized experiment component for exploring shared memory bank conflicts.
 * Provides a stride control slider (1-32 elements), displays bank conflict metrics,
 * and renders a visual grid showing 32 banks with thread access mapping.
 *
 * Requirements: 11.6, 14.5
 */

"use client";

import { useMemo, useCallback, useState } from "react";
import { BankConflictAnalyzer } from "@/lib/analyzers/bank-conflict-analyzer";
import type { BankConflictResult } from "@/lib/analyzers/bank-conflict-analyzer";
import { BankConflictViz } from "@/components/visualization/BankConflictViz";
import { LoadingIndicator } from "@/components/ui/LoadingIndicator";
import {
  generateBankConflictAddresses,
  generateBroadcastAddresses,
  generateConflictFreeAddresses,
} from "@/lib/experiments/bank-conflict-patterns";
import { useExperiment } from "@/lib/experiments/use-experiment";

// --- Types ---

type PatternMode = "stride" | "broadcast" | "conflict-free";

// --- Component ---

/**
 * BankConflictsExperiment: Interactive bank conflict exploration.
 *
 * Allows users to modify stride and observe how access patterns
 * affect bank conflicts. Integrates with the guided experiment framework.
 */
export function BankConflictsExperiment() {
  const {
    experiment,
    params,
    validationErrors,
    isLoading,
    activeAnnotations,
    error,
    loadExperiment,
    updateParam,
    handleResetToDefaults,
  } = useExperiment();

  const [patternMode, setPatternMode] = useState<PatternMode>("stride");

  // Load the bank-conflicts experiment if not already active
  const handleLoad = useCallback(() => {
    loadExperiment("bank-conflicts");
  }, [loadExperiment]);

  // Get the current stride value from params (default 1)
  const stride = params.stride ?? 1;

  // Generate addresses based on current pattern mode and stride
  const addresses = useMemo((): Uint32Array => {
    switch (patternMode) {
      case "broadcast":
        return generateBroadcastAddresses(0);
      case "conflict-free":
        return generateConflictFreeAddresses();
      case "stride":
      default:
        return generateBankConflictAddresses(stride);
    }
  }, [patternMode, stride]);

  // Analyze the generated addresses
  const analysisResult: BankConflictResult = useMemo(() => {
    return BankConflictAnalyzer.analyze(addresses);
  }, [addresses]);

  // Handle stride slider change
  const handleStrideChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const value = Number(e.target.value);
      setPatternMode("stride");
      updateParam("stride", value);
    },
    [updateParam]
  );

  // Handle pattern mode switch
  const handlePatternModeChange = useCallback(
    (mode: PatternMode) => {
      setPatternMode(mode);
      if (mode === "conflict-free") {
        updateParam("stride", 1);
      } else if (mode === "broadcast") {
        // Keep stride as-is, we'll use broadcast pattern
      }
    },
    [updateParam]
  );

  // Derive validation error for stride
  const strideError = validationErrors.find((e) => e.field === "stride");

  // If experiment not loaded, show load button
  if (!experiment) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 p-8">
        <h2 className="text-lg font-semibold text-foreground">
          Shared Memory Bank Conflicts
        </h2>
        <p className="max-w-md text-center text-sm text-muted-foreground">
          Explore how thread access patterns to shared memory cause bank conflicts.
          Learn to select access patterns that avoid serialization.
        </p>
        <button
          type="button"
          onClick={handleLoad}
          className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
        >
          Start Experiment
        </button>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center p-8">
        <LoadingIndicator size="lg" label="Loading experiment..." />
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-4 text-sm text-destructive" role="alert">
        {error}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 p-4" data-testid="bank-conflicts-experiment">
      {/* Header */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-foreground">
            Shared Memory Bank Conflicts
          </h2>
          <button
            type="button"
            onClick={handleResetToDefaults}
            className="rounded-md border border-border px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted"
            aria-label="Reset to Defaults"
          >
            Reset to Defaults
          </button>
        </div>
        <p className="text-sm text-muted-foreground">
          {experiment.learningObjective}
        </p>
      </div>

      {/* Annotations */}
      {activeAnnotations.length > 0 && (
        <div className="flex flex-col gap-2" aria-label="Instructional annotations">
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

      {/* Pattern Mode Selector */}
      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold text-foreground">Access Pattern</h3>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => handlePatternModeChange("stride")}
            className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
              patternMode === "stride"
                ? "border-primary bg-primary/10 text-primary"
                : "border-border text-foreground hover:bg-muted"
            }`}
            aria-pressed={patternMode === "stride"}
          >
            Strided
          </button>
          <button
            type="button"
            onClick={() => handlePatternModeChange("conflict-free")}
            className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
              patternMode === "conflict-free"
                ? "border-primary bg-primary/10 text-primary"
                : "border-border text-foreground hover:bg-muted"
            }`}
            aria-pressed={patternMode === "conflict-free"}
          >
            Conflict-Free
          </button>
          <button
            type="button"
            onClick={() => handlePatternModeChange("broadcast")}
            className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
              patternMode === "broadcast"
                ? "border-primary bg-primary/10 text-primary"
                : "border-border text-foreground hover:bg-muted"
            }`}
            aria-pressed={patternMode === "broadcast"}
          >
            Broadcast
          </button>
        </div>
      </div>

      {/* Stride Control */}
      {patternMode === "stride" && (
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <label
              htmlFor="stride-slider"
              className="text-sm font-medium text-foreground"
            >
              Access Stride
            </label>
            <div className="flex items-center gap-1.5">
              <input
                id="stride-input"
                type="number"
                min={1}
                max={32}
                step={1}
                value={stride}
                onChange={handleStrideChange}
                className="h-7 w-16 rounded border border-border bg-background px-2 text-right text-sm tabular-nums focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/50"
                aria-describedby={strideError ? "stride-error" : undefined}
                aria-invalid={!!strideError}
              />
              <span className="text-xs text-muted-foreground">elements</span>
            </div>
          </div>
          <input
            id="stride-slider"
            type="range"
            min={1}
            max={32}
            step={1}
            value={stride}
            onChange={handleStrideChange}
            className="h-2 w-full cursor-pointer appearance-none rounded-full bg-muted accent-primary"
            aria-label="Access Stride slider"
          />
          <div className="flex justify-between text-xs text-muted-foreground">
            <span>1 element</span>
            <span>32 elements</span>
          </div>
          {strideError && (
            <p id="stride-error" className="text-xs text-destructive" role="alert">
              {strideError.message}
            </p>
          )}
        </div>
      )}

      {/* Metrics Panel */}
      <div className="flex flex-col gap-3 rounded-md border border-border p-4" data-testid="bank-conflict-metrics" aria-live="polite" aria-atomic="true" role="region" aria-label="Bank conflict analysis results">
        <h3 className="text-sm font-semibold text-foreground">Bank Conflict Metrics</h3>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {/* Conflict Degree */}
          <div className="flex flex-col gap-0.5">
            <span className="text-xs text-muted-foreground">Conflict Degree</span>
            <span className="text-lg font-bold tabular-nums text-foreground" data-testid="conflict-degree">
              {analysisResult.conflictDegree}-way
            </span>
          </div>

          {/* Status Indicator */}
          <div className="flex flex-col gap-0.5">
            <span className="text-xs text-muted-foreground">Status</span>
            {analysisResult.isBroadcast && (
              <span
                className="inline-flex items-center gap-1 text-sm font-semibold text-violet-600"
                data-testid="broadcast-indicator"
              >
                <span className="inline-block h-2 w-2 rounded-full bg-violet-500" />
                Broadcast
              </span>
            )}
            {analysisResult.isConflictFree && !analysisResult.isBroadcast && (
              <span
                className="inline-flex items-center gap-1 text-sm font-semibold text-green-600"
                data-testid="optimal-indicator"
              >
                <span className="inline-block h-2 w-2 rounded-full bg-green-500" />
                Optimal
              </span>
            )}
            {!analysisResult.isConflictFree && !analysisResult.isBroadcast && (
              <span
                className="inline-flex items-center gap-1 text-sm font-semibold text-rose-600"
                data-testid="conflict-indicator"
              >
                <span className="inline-block h-2 w-2 rounded-full bg-rose-500" />
                Conflicts
              </span>
            )}
          </div>

          {/* Banks Used */}
          <div className="flex flex-col gap-0.5">
            <span className="text-xs text-muted-foreground">Banks Used</span>
            <span className="text-lg font-bold tabular-nums text-foreground" data-testid="banks-used">
              {countUsedBanks(analysisResult)}/32
            </span>
          </div>

          {/* Serialization Cost */}
          <div className="flex flex-col gap-0.5">
            <span className="text-xs text-muted-foreground">Serialization Cost</span>
            <span className="text-lg font-bold tabular-nums text-foreground" data-testid="serialization-cost">
              {analysisResult.isBroadcast ? "0" : analysisResult.conflictDegree}×
            </span>
          </div>
        </div>

        {/* Bank Access Details */}
        <details className="mt-2">
          <summary className="cursor-pointer text-xs font-medium text-muted-foreground hover:text-foreground">
            Bank Access Details
          </summary>
          <div className="mt-2 grid grid-cols-4 gap-1 text-xs sm:grid-cols-8">
            {Array.from({ length: 32 }, (_, bank) => {
              const threads = analysisResult.bankAccessMap.get(bank) ?? [];
              const hasConflict = threads.length > 1;
              const isEmpty = threads.length === 0;
              return (
                <div
                  key={bank}
                  className={`rounded px-1 py-0.5 text-center ${
                    hasConflict
                      ? "bg-rose-100 text-rose-700"
                      : isEmpty
                        ? "bg-zinc-100 text-zinc-400"
                        : "bg-green-100 text-green-700"
                  }`}
                  title={`Bank ${bank}: ${threads.length > 0 ? `threads ${threads.join(", ")}` : "no access"}`}
                >
                  B{bank}: {threads.length}
                </div>
              );
            })}
          </div>
        </details>
      </div>

      {/* Visualization */}
      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-semibold text-foreground">Bank Access Visualization</h3>
        <div className="overflow-x-auto rounded-md border border-border bg-background p-2">
          <BankConflictViz result={analysisResult} />
        </div>
      </div>
    </div>
  );
}

// --- Helper Functions ---

/**
 * Count how many banks are being accessed (have at least one thread).
 */
function countUsedBanks(result: BankConflictResult): number {
  let count = 0;
  for (const [, threads] of result.bankAccessMap) {
    if (threads.length > 0) {
      count++;
    }
  }
  return count;
}
