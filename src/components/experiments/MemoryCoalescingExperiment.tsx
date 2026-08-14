/**
 * MemoryCoalescingExperiment Component
 *
 * A specialized experiment view for exploring memory coalescing behavior.
 * Provides controls to switch between sequential, strided, and random access patterns,
 * integrates with the CoalescingAnalyzer for real-time analysis, and displays
 * transaction efficiency metrics.
 *
 * Requirements: 7.6, 14.5
 */

"use client";

import { useState, useMemo, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { LoadingIndicator } from "@/components/ui/LoadingIndicator";
import { useExperiment } from "@/lib/experiments/use-experiment";
import { CoalescingAnalyzer } from "@/lib/analyzers/coalescing-analyzer";
import {
  type AccessPattern,
  generateAddresses,
} from "@/lib/experiments/coalescing-patterns";
import type { CoalescingResult } from "@/lib/analyzers/coalescing-analyzer";

// --- Constants ---

const BASE_ADDRESS = 0x1000; // Base address for generated patterns (4096, 128-byte aligned)
const RANDOM_SEED = 42;

// --- Pattern Selector Sub-Component ---

interface PatternSelectorProps {
  readonly activePattern: AccessPattern;
  readonly onSelect: (pattern: AccessPattern) => void;
}

const PATTERN_OPTIONS: { value: AccessPattern; label: string; description: string }[] = [
  {
    value: "sequential",
    label: "Sequential",
    description: "Each thread accesses consecutive elements (stride=1). Fully coalesced.",
  },
  {
    value: "strided",
    label: "Strided",
    description: "Threads access elements separated by a configurable stride.",
  },
  {
    value: "random",
    label: "Random",
    description: "Pseudo-random access pattern. Typically worst-case for coalescing.",
  },
];

function PatternSelector({ activePattern, onSelect }: PatternSelectorProps) {
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-sm font-semibold text-foreground">Access Pattern</h3>
      <div className="grid grid-cols-3 gap-2">
        {PATTERN_OPTIONS.map((option) => (
          <button
            key={option.value}
            type="button"
            onClick={() => onSelect(option.value)}
            className={`rounded-md border px-3 py-2 text-left text-xs transition-colors ${
              activePattern === option.value
                ? "border-primary bg-primary/10 text-primary"
                : "border-border bg-background text-foreground hover:bg-muted"
            }`}
            aria-pressed={activePattern === option.value}
            title={option.description}
          >
            <span className="font-medium">{option.label}</span>
          </button>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        {PATTERN_OPTIONS.find((o) => o.value === activePattern)?.description}
      </p>
    </div>
  );
}

// --- Efficiency Metrics Sub-Component ---

interface EfficiencyMetricsProps {
  readonly result: CoalescingResult;
}

function EfficiencyMetrics({ result }: EfficiencyMetricsProps) {
  const { transactionCount, minTransactions, efficiency } = result;
  const isEfficient = efficiency === 100;

  return (
    <div className="flex flex-col gap-2 rounded-md border border-border bg-muted/30 p-3" aria-live="polite" aria-atomic="true" role="region" aria-label="Transaction efficiency results">
      <h3 className="text-sm font-semibold text-foreground">
        Transaction Efficiency
      </h3>
      <div className="grid grid-cols-3 gap-3">
        <div className="flex flex-col items-center gap-1">
          <span className="text-xs text-muted-foreground">Transactions</span>
          <span
            className={`text-lg font-bold ${
              isEfficient ? "text-green-500" : "text-red-400"
            }`}
            data-testid="metric-transaction-count"
          >
            {transactionCount}
          </span>
        </div>
        <div className="flex flex-col items-center gap-1">
          <span className="text-xs text-muted-foreground">Minimum</span>
          <span
            className="text-lg font-bold text-foreground"
            data-testid="metric-min-transactions"
          >
            {minTransactions}
          </span>
        </div>
        <div className="flex flex-col items-center gap-1">
          <span className="text-xs text-muted-foreground">Efficiency</span>
          <span
            className={`text-lg font-bold ${
              efficiency >= 75
                ? "text-green-500"
                : efficiency >= 50
                  ? "text-yellow-400"
                  : "text-red-400"
            }`}
            data-testid="metric-efficiency"
          >
            {efficiency.toFixed(1)}%
          </span>
        </div>
      </div>
      {/* Efficiency bar */}
      <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
        <div
          className={`h-full rounded-full transition-all duration-300 ${
            efficiency >= 75
              ? "bg-green-500"
              : efficiency >= 50
                ? "bg-yellow-400"
                : "bg-red-400"
          }`}
          style={{ width: `${efficiency}%` }}
          role="progressbar"
          aria-valuenow={efficiency}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={`Coalescing efficiency: ${efficiency.toFixed(1)}%`}
        />
      </div>
    </div>
  );
}

// --- Access Pattern Visualization Sub-Component ---

interface PatternVisualizationProps {
  readonly result: CoalescingResult;
  readonly pattern: AccessPattern;
}

function PatternVisualization({ result, pattern }: PatternVisualizationProps) {
  const { transactions } = result;
  const isEfficient = result.transactionCount === 1;

  return (
    <div className="flex flex-col gap-2 rounded-md border border-border p-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-foreground">
          Thread → Segment Mapping
        </h3>
        <span
          className={`rounded-full px-2 py-0.5 text-xs font-medium ${
            isEfficient
              ? "bg-green-500/10 text-green-500"
              : "bg-red-400/10 text-red-400"
          }`}
        >
          {isEfficient ? "Coalesced" : "Non-coalesced"}
        </span>
      </div>

      {/* Compact segment table */}
      <div className="max-h-48 overflow-y-auto">
        <table className="w-full text-xs" aria-label="Memory transactions detail">
          <thead>
            <tr className="border-b border-border text-muted-foreground">
              <th className="py-1 text-left font-medium">Segment</th>
              <th className="py-1 text-left font-medium">Threads</th>
              <th className="py-1 text-right font-medium">Threads/Txn</th>
            </tr>
          </thead>
          <tbody>
            {transactions.map((tx, idx) => (
              <tr
                key={tx.segmentStart}
                className="border-b border-border/50"
                data-testid={`transaction-row-${idx}`}
              >
                <td className="py-1 font-mono text-foreground">
                  0x{tx.segmentStart.toString(16).toUpperCase().padStart(4, "0")}
                </td>
                <td className="py-1 text-muted-foreground">
                  {tx.threadIndices.length <= 8
                    ? tx.threadIndices.join(", ")
                    : `${tx.threadIndices.slice(0, 6).join(", ")}... (+${tx.threadIndices.length - 6})`}
                </td>
                <td className="py-1 text-right font-medium text-foreground">
                  {tx.threadIndices.length}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Pattern explanation */}
      <p className="text-xs text-muted-foreground italic">
        {pattern === "sequential" &&
          "All 32 threads access consecutive 4-byte elements within a single 128-byte segment."}
        {pattern === "strided" &&
          "Threads access elements separated by the stride value, potentially spanning multiple segments."}
        {pattern === "random" &&
          "Pseudo-random access pattern scatters threads across many segments."}
      </p>
    </div>
  );
}

// --- Main Component ---

/**
 * MemoryCoalescingExperiment: Specialized experiment view for memory coalescing.
 *
 * Wraps the useExperiment hook to manage the memory-coalescing experiment lifecycle
 * and adds access pattern controls with real-time CoalescingAnalyzer integration.
 */
export function MemoryCoalescingExperiment() {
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

  // Local state for access pattern selection
  const [accessPattern, setAccessPattern] = useState<AccessPattern>("sequential");

  // Get stride from experiment params (default 1)
  const stride = params.stride ?? 1;

  // Generate addresses based on current pattern and stride
  const addresses = useMemo(
    () => generateAddresses(accessPattern, BASE_ADDRESS, stride, RANDOM_SEED),
    [accessPattern, stride]
  );

  // Analyze the generated addresses
  const analysisResult = useMemo(
    () => CoalescingAnalyzer.analyze(addresses),
    [addresses]
  );

  // Load the memory-coalescing experiment on mount
  const handleLoad = useCallback(() => {
    loadExperiment("memory-coalescing");
  }, [loadExperiment]);

  // Handle pattern change
  const handlePatternChange = useCallback(
    (pattern: AccessPattern) => {
      setAccessPattern(pattern);
      // When switching to sequential, set stride to 1
      if (pattern === "sequential") {
        updateParam("stride", 1);
      }
    },
    [updateParam]
  );

  // Handle stride change from slider/input
  const handleStrideChange = useCallback(
    (name: string, value: number) => {
      updateParam(name, value);
      // If stride changes to > 1, switch to strided pattern
      if (name === "stride" && value > 1 && accessPattern === "sequential") {
        setAccessPattern("strided");
      } else if (name === "stride" && value === 1 && accessPattern === "strided") {
        setAccessPattern("sequential");
      }
    },
    [updateParam, accessPattern]
  );

  // Build error map for validation
  const errorMap = new Map(validationErrors.map((e) => [e.field, e.message]));

  return (
    <div className="flex h-full flex-col gap-4 overflow-y-auto p-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold text-foreground">
          Memory Coalescing Experiment
        </h2>
        {!experiment ? (
          <Button variant="default" size="sm" onClick={handleLoad}>
            Start Experiment
          </Button>
        ) : (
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
        )}
      </div>

      {/* Loading State */}
      {isLoading && (
        <div
          className="flex items-center gap-2 text-sm text-muted-foreground"
        >
          <LoadingIndicator size="md" label="Loading experiment..." />
        </div>
      )}

      {/* Error State */}
      {error && (
        <div
          className="rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive"
          role="alert"
        >
          {error}
        </div>
      )}

      {/* Experiment Content */}
      {experiment && !isLoading && (
        <>
          {/* Learning Objective */}
          <div className="rounded-md bg-muted/50 p-3">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Learning Objective
            </p>
            <p className="mt-1 text-sm text-foreground">
              {experiment.learningObjective}
            </p>
          </div>

          {/* Instructional Annotations */}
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

          {/* Pattern Selector */}
          <PatternSelector
            activePattern={accessPattern}
            onSelect={handlePatternChange}
          />

          {/* Stride Control (prominent when strided pattern is active) */}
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
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    if (!Number.isNaN(val)) {
                      handleStrideChange("stride", val);
                    }
                  }}
                  className="h-7 w-20 rounded border border-border bg-background px-2 text-right text-sm tabular-nums focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/50"
                  aria-describedby={errorMap.has("stride") ? "stride-error" : undefined}
                  aria-invalid={errorMap.has("stride")}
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
              onChange={(e) => handleStrideChange("stride", Number(e.target.value))}
              className="h-2 w-full cursor-pointer appearance-none rounded-full bg-muted accent-primary"
              aria-label="Access stride slider"
            />
            <div className="flex justify-between text-xs text-muted-foreground">
              <span>1 element (coalesced)</span>
              <span>32 elements (worst case)</span>
            </div>
            {errorMap.has("stride") && (
              <p id="stride-error" className="text-xs text-destructive" role="alert">
                {errorMap.get("stride")}
              </p>
            )}
          </div>

          {/* Efficiency Metrics */}
          <EfficiencyMetrics result={analysisResult} />

          {/* Access Pattern Visualization */}
          <PatternVisualization result={analysisResult} pattern={accessPattern} />

          {/* Simulation Status */}
          {isSimulating && (
            <div
              className="flex items-center gap-2 text-xs text-muted-foreground"
            >
              <LoadingIndicator size="sm" label="Running simulation..." />
            </div>
          )}
        </>
      )}

      {/* Empty State */}
      {!experiment && !isLoading && !error && (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
          <p className="text-sm text-muted-foreground">
            Explore how memory access patterns affect transaction efficiency.
          </p>
          <p className="text-xs text-muted-foreground">
            Click &quot;Start Experiment&quot; to load the Memory Coalescing guided experiment.
          </p>
        </div>
      )}
    </div>
  );
}
