/**
 * OccupancyExperiment Component
 * Specialized experiment component for occupancy exploration.
 * Provides three sliders (registers, shared memory, block size) with
 * real-time occupancy updates within 100ms.
 *
 * Requirements: 12.5, 14.5
 */

"use client";

import { useMemo, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { LoadingIndicator } from "@/components/ui/LoadingIndicator";
import { useExperiment } from "@/lib/experiments/use-experiment";
import { computeOccupancyFromExperimentParams } from "@/lib/experiments/occupancy-scenarios";
import type { OccupancyResult } from "@/lib/analyzers/occupancy-calculator";

// --- Color utilities ---

function getOccupancyBarColor(occupancy: number): string {
  if (occupancy > 0.75) return "bg-green-500";
  if (occupancy >= 0.25) return "bg-amber-500";
  return "bg-red-500";
}

function getLimitingFactorLabel(factor: "registers" | "shared_memory" | "block_size"): string {
  switch (factor) {
    case "registers":
      return "Registers";
    case "shared_memory":
      return "Shared Memory";
    case "block_size":
      return "Block Size";
  }
}

function isLimitingFactor(
  factor: "registers" | "shared_memory" | "block_size",
  current: string
): boolean {
  return factor === current;
}

// --- Slider component ---

interface OccupancySliderProps {
  readonly label: string;
  readonly name: string;
  readonly value: number;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly unit: string;
  readonly onChange: (name: string, value: number) => void;
  readonly error?: string;
}

function OccupancySlider({
  label,
  name,
  value,
  min,
  max,
  step,
  unit,
  onChange,
  error,
}: OccupancySliderProps) {
  const handleSliderChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      onChange(name, Number(e.target.value));
    },
    [name, onChange]
  );

  const handleInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const parsed = Number(e.target.value);
      if (!Number.isNaN(parsed)) {
        onChange(name, parsed);
      }
    },
    [name, onChange]
  );

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between">
        <label
          htmlFor={`occupancy-param-${name}`}
          className="text-sm font-medium text-foreground"
        >
          {label}
        </label>
        <div className="flex items-center gap-1.5">
          <input
            id={`occupancy-param-${name}`}
            type="number"
            min={min}
            max={max}
            step={step}
            value={value}
            onChange={handleInputChange}
            className="h-7 w-24 rounded border border-border bg-background px-2 text-right text-sm tabular-nums focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/50"
            aria-describedby={error ? `occupancy-error-${name}` : undefined}
            aria-invalid={!!error}
          />
          <span className="text-xs text-muted-foreground">{unit}</span>
        </div>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={handleSliderChange}
        className="h-2 w-full cursor-pointer appearance-none rounded-full bg-muted accent-primary"
        aria-label={`${label} slider`}
      />
      <div className="flex justify-between text-xs text-muted-foreground">
        <span>
          {min} {unit}
        </span>
        <span>
          {max} {unit}
        </span>
      </div>
      {error && (
        <p
          id={`occupancy-error-${name}`}
          className="text-xs text-destructive"
          role="alert"
        >
          {error}
        </p>
      )}
    </div>
  );
}

// --- Resource Limit Row ---

interface ResourceLimitRowProps {
  readonly label: string;
  readonly warps: number;
  readonly maxWarps: number;
  readonly isLimiting: boolean;
  readonly testId: string;
}

function ResourceLimitRow({
  label,
  warps,
  maxWarps,
  isLimiting,
  testId,
}: ResourceLimitRowProps) {
  const percentage = maxWarps > 0 ? (warps / maxWarps) * 100 : 0;
  const cappedPercentage = Math.min(percentage, 100);

  return (
    <div
      className={`flex flex-col gap-1 rounded-md p-2 ${
        isLimiting
          ? "border border-amber-300 bg-amber-50 dark:border-amber-700 dark:bg-amber-950"
          : "bg-muted/30"
      }`}
      data-testid={testId}
      data-limiting={isLimiting ? "true" : undefined}
    >
      <div className="flex items-center justify-between text-sm">
        <span
          className={`font-medium ${
            isLimiting ? "text-amber-800 dark:text-amber-200" : "text-foreground"
          }`}
        >
          {label}
          {isLimiting && (
            <span className="ml-1.5 text-xs font-bold text-red-600 dark:text-red-400">
              (Limiting)
            </span>
          )}
        </span>
        <span className="tabular-nums text-muted-foreground">
          {warps} warps
        </span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
        <div
          className={`h-full rounded-full transition-all duration-100 ${
            isLimiting ? "bg-amber-500" : "bg-primary/60"
          }`}
          style={{ width: `${cappedPercentage}%` }}
        />
      </div>
    </div>
  );
}

// --- Main Component ---

/**
 * OccupancyExperiment: Specialized experiment component for occupancy.
 * Three sliders controlling registers/thread, shared memory/block, block size.
 * Real-time occupancy display updating within 100ms on parameter change.
 */
export function OccupancyExperiment() {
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

  // Auto-load the occupancy experiment on first render
  const isOccupancyLoaded = experiment?.id === "occupancy";

  // Build error map for quick lookup
  const errorMap = useMemo(
    () => new Map(validationErrors.map((e) => [e.field, e.message])),
    [validationErrors]
  );

  // Compute occupancy result in real time from current params
  const occupancyResult: OccupancyResult | null = useMemo(() => {
    if (!experiment || validationErrors.length > 0) return null;
    try {
      return computeOccupancyFromExperimentParams(params, experiment.architectureProfile);
    } catch {
      return null;
    }
  }, [experiment, params, validationErrors]);

  // Load occupancy experiment handler
  const handleLoadOccupancy = useCallback(() => {
    loadExperiment("occupancy");
  }, [loadExperiment]);

  // If not loaded, show a button to load
  if (!isOccupancyLoaded && !isLoading) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 p-6">
        <h2 className="text-lg font-semibold text-foreground">
          Occupancy Experiment
        </h2>
        <p className="text-center text-sm text-muted-foreground">
          Explore how register usage, shared memory allocation, and block size
          affect GPU occupancy and parallelism.
        </p>
        <Button onClick={handleLoadOccupancy}>Start Experiment</Button>
        {error && (
          <p className="text-sm text-destructive" role="alert">
            {error}
          </p>
        )}
      </div>
    );
  }

  if (isLoading) {
    return (
      <div
        className="flex items-center justify-center gap-2 p-6 text-sm text-muted-foreground"
      >
        <LoadingIndicator size="md" label="Loading occupancy experiment..." />
      </div>
    );
  }

  const percentage = occupancyResult
    ? Math.round(occupancyResult.achievedOccupancy * 100)
    : 0;

  return (
    <div className="flex flex-col gap-5 overflow-y-auto p-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold text-foreground">
          Occupancy Experiment
        </h2>
        <Button
          variant="outline"
          size="sm"
          onClick={handleResetToDefaults}
          aria-label="Reset to Defaults"
        >
          Reset to Defaults
        </Button>
      </div>

      {/* Learning Objective */}
      {experiment && (
        <div className="rounded-md bg-muted/50 p-3">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Learning Objective
          </p>
          <p className="mt-1 text-sm text-foreground">
            {experiment.learningObjective}
          </p>
        </div>
      )}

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

      {/* Occupancy Meter */}
      {occupancyResult && (
        <div className="flex flex-col gap-3" data-testid="occupancy-metrics" aria-live="polite" aria-atomic="true" role="region" aria-label="Occupancy analysis results">
          {/* Percentage Display */}
          <div className="flex items-baseline justify-between">
            <span className="text-2xl font-bold tabular-nums text-foreground" data-testid="occupancy-percentage">
              {percentage}%
            </span>
            <span className="text-sm text-muted-foreground" data-testid="warp-counts">
              {occupancyResult.activeWarps} / {occupancyResult.maxWarps} warps
            </span>
          </div>

          {/* Bar */}
          <div className="h-4 w-full overflow-hidden rounded-full bg-muted" role="meter" aria-valuenow={percentage} aria-valuemin={0} aria-valuemax={100} aria-label="Occupancy meter">
            <div
              className={`h-full rounded-full transition-all duration-100 ${getOccupancyBarColor(
                occupancyResult.achievedOccupancy
              )}`}
              style={{ width: `${percentage}%` }}
              data-testid="occupancy-bar"
            />
          </div>

          {/* Resource Breakdown */}
          <div className="flex flex-col gap-2">
            <h3 className="text-sm font-semibold text-foreground">
              Resource Limits
            </h3>
            <ResourceLimitRow
              label="Registers"
              warps={occupancyResult.warpLimitByRegisters}
              maxWarps={occupancyResult.maxWarps}
              isLimiting={isLimitingFactor("registers", occupancyResult.limitingFactor)}
              testId="limit-registers"
            />
            <ResourceLimitRow
              label="Shared Memory"
              warps={occupancyResult.warpLimitBySharedMemory}
              maxWarps={occupancyResult.maxWarps}
              isLimiting={isLimitingFactor("shared_memory", occupancyResult.limitingFactor)}
              testId="limit-shared-memory"
            />
            <ResourceLimitRow
              label="Block Size"
              warps={occupancyResult.warpLimitByBlockSize}
              maxWarps={occupancyResult.maxWarps}
              isLimiting={isLimitingFactor("block_size", occupancyResult.limitingFactor)}
              testId="limit-block-size"
            />
          </div>

          {/* Limiting Factor */}
          <div className="rounded-md border border-red-200 bg-red-50 p-2 text-center dark:border-red-800 dark:bg-red-950" data-testid="limiting-factor">
            <span className="text-sm font-medium text-red-700 dark:text-red-300">
              Limiting Factor: {getLimitingFactorLabel(occupancyResult.limitingFactor)}
            </span>
          </div>

          {/* Error Message */}
          {occupancyResult.error && (
            <div
              className="rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive"
              role="alert"
              data-testid="occupancy-error"
            >
              {occupancyResult.error}
            </div>
          )}
        </div>
      )}

      {/* Parameter Sliders */}
      <div className="flex flex-col gap-4">
        <h3 className="text-sm font-semibold text-foreground">Parameters</h3>

        <OccupancySlider
          label="Registers per Thread"
          name="registersPerThread"
          value={params.registersPerThread ?? 16}
          min={1}
          max={255}
          step={1}
          unit="registers"
          onChange={updateParam}
          error={errorMap.get("registersPerThread")}
        />

        <OccupancySlider
          label="Shared Memory per Block"
          name="sharedMemoryPerBlock"
          value={params.sharedMemoryPerBlock ?? 4096}
          min={0}
          max={16384}
          step={256}
          unit="bytes"
          onChange={updateParam}
          error={errorMap.get("sharedMemoryPerBlock")}
        />

        <OccupancySlider
          label="Block Size"
          name="blockSize"
          value={params.blockSize ?? 128}
          min={32}
          max={512}
          step={32}
          unit="threads"
          onChange={updateParam}
          error={errorMap.get("blockSize")}
        />
      </div>

      {/* Error state */}
      {error && (
        <div
          className="rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive"
          role="alert"
        >
          {error}
        </div>
      )}
    </div>
  );
}
