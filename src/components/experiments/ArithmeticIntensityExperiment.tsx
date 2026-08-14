/**
 * ArithmeticIntensityExperiment Component
 * Specialized experiment component for exploring arithmetic intensity
 * and the roofline model.
 *
 * Allows user to adjust operation count (FLOPS) and data transfer size (bytes)
 * independently, computes arithmetic intensity, and shows the resulting
 * classification (compute-bound or memory-bound) on the roofline chart.
 *
 * Requirements: 23.4
 */

"use client";

import { useMemo, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { LoadingIndicator } from "@/components/ui/LoadingIndicator";
import { useExperiment } from "@/lib/experiments/use-experiment";
import { computeRooflinePoint, computeRidgePoint } from "@/lib/analyzers/roofline-calculator";
import type { RooflinePoint } from "@/lib/analyzers/roofline-calculator";

// --- Slider component ---

interface IntensitySliderProps {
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

function IntensitySlider({
  label,
  name,
  value,
  min,
  max,
  step,
  unit,
  onChange,
  error,
}: IntensitySliderProps) {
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
          htmlFor={`intensity-param-${name}`}
          className="text-sm font-medium text-foreground"
        >
          {label}
        </label>
        <div className="flex items-center gap-1.5">
          <input
            id={`intensity-param-${name}`}
            type="number"
            min={min}
            max={max}
            step={step}
            value={value}
            onChange={handleInputChange}
            className="h-7 w-28 rounded border border-border bg-background px-2 text-right text-sm tabular-nums focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/50"
            aria-describedby={error ? `intensity-error-${name}` : undefined}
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
          {max.toLocaleString()} {unit}
        </span>
      </div>
      {error && (
        <p
          id={`intensity-error-${name}`}
          className="text-xs text-destructive"
          role="alert"
        >
          {error}
        </p>
      )}
    </div>
  );
}

// --- Classification Badge ---

interface ClassificationBadgeProps {
  readonly classification: "compute-bound" | "memory-bound";
}

function ClassificationBadge({ classification }: ClassificationBadgeProps) {
  const isComputeBound = classification === "compute-bound";

  return (
    <span
      className={`inline-flex items-center rounded-full px-3 py-1 text-sm font-semibold ${
        isComputeBound
          ? "border border-blue-300 bg-blue-100 text-blue-800 dark:border-blue-700 dark:bg-blue-950 dark:text-blue-200"
          : "border border-orange-300 bg-orange-100 text-orange-800 dark:border-orange-700 dark:bg-orange-950 dark:text-orange-200"
      }`}
      data-testid="classification-badge"
    >
      {isComputeBound ? "Compute-bound" : "Memory-bound"}
    </span>
  );
}

// --- Roofline Mini Chart (SVG) ---

interface RooflineMiniChartProps {
  readonly rooflinePoint: RooflinePoint;
}

function RooflineMiniChart({ rooflinePoint }: RooflineMiniChartProps) {
  const {
    arithmeticIntensity,
    peakCompute,
    peakBandwidth,
    ridgePoint,
  } = rooflinePoint;

  // Chart dimensions
  const width = 320;
  const height = 180;
  const padding = { top: 20, right: 20, bottom: 30, left: 50 };
  const plotWidth = width - padding.left - padding.right;
  const plotHeight = height - padding.top - padding.bottom;

  // Log-scale mapping for both axes
  const minIntensity = 0.01;
  const maxIntensity = 1000;
  const minPerf = 0.1;
  const maxPerf = peakCompute * 1.2;

  const logScale = (value: number, min: number, max: number, range: number): number => {
    const logMin = Math.log10(Math.max(min, 0.001));
    const logMax = Math.log10(max);
    const logVal = Math.log10(Math.max(value, min));
    return ((logVal - logMin) / (logMax - logMin)) * range;
  };

  // Ridge point position
  const ridgeX = padding.left + logScale(ridgePoint, minIntensity, maxIntensity, plotWidth);
  const ridgeY = padding.top + plotHeight - logScale(peakCompute, minPerf, maxPerf, plotHeight);

  // Bandwidth slope line (from left to ridge)
  const slopeStartX = padding.left;
  const slopeStartPerf = minIntensity * peakBandwidth;
  const slopeStartY = padding.top + plotHeight - logScale(slopeStartPerf, minPerf, maxPerf, plotHeight);

  // Compute roof line (from ridge to right)
  const roofEndX = padding.left + plotWidth;
  const roofY = ridgeY;

  // Kernel dot position
  const kernelX = padding.left + logScale(arithmeticIntensity, minIntensity, maxIntensity, plotWidth);
  const kernelPerf = Math.min(peakCompute, arithmeticIntensity * peakBandwidth);
  const kernelY = padding.top + plotHeight - logScale(kernelPerf, minPerf, maxPerf, plotHeight);

  // Clamp kernel position within the chart
  const clampedKernelX = Math.max(padding.left, Math.min(kernelX, padding.left + plotWidth));
  const clampedKernelY = Math.max(padding.top, Math.min(kernelY, padding.top + plotHeight));

  return (
    <svg
      width={width}
      height={height}
      className="w-full max-w-[320px]"
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label="Roofline chart showing kernel position relative to compute and memory bandwidth limits"
      data-testid="roofline-mini-chart"
    >
      {/* Memory-bound region (left of ridge) */}
      <rect
        x={padding.left}
        y={padding.top}
        width={Math.max(0, ridgeX - padding.left)}
        height={plotHeight}
        fill="currentColor"
        className="text-orange-100 dark:text-orange-900/30"
        data-testid="memory-bound-region"
      />

      {/* Compute-bound region (right of ridge) */}
      <rect
        x={ridgeX}
        y={padding.top}
        width={Math.max(0, padding.left + plotWidth - ridgeX)}
        height={plotHeight}
        fill="currentColor"
        className="text-blue-100 dark:text-blue-900/30"
        data-testid="compute-bound-region"
      />

      {/* Bandwidth slope line */}
      <line
        x1={slopeStartX}
        y1={Math.min(slopeStartY, padding.top + plotHeight)}
        x2={ridgeX}
        y2={ridgeY}
        stroke="currentColor"
        strokeWidth={2}
        className="text-orange-500 dark:text-orange-400"
      />

      {/* Compute roof line */}
      <line
        x1={ridgeX}
        y1={roofY}
        x2={roofEndX}
        y2={roofY}
        stroke="currentColor"
        strokeWidth={2}
        className="text-blue-500 dark:text-blue-400"
      />

      {/* Ridge point marker */}
      <circle
        cx={ridgeX}
        cy={ridgeY}
        r={4}
        fill="currentColor"
        className="text-foreground"
      />
      <text
        x={ridgeX}
        y={ridgeY - 8}
        textAnchor="middle"
        className="fill-muted-foreground text-[9px]"
      >
        Ridge
      </text>

      {/* Kernel position dot */}
      <circle
        cx={clampedKernelX}
        cy={clampedKernelY}
        r={6}
        fill="currentColor"
        stroke="currentColor"
        strokeWidth={2}
        className={`${
          rooflinePoint.classification === "compute-bound"
            ? "fill-blue-500 stroke-blue-700 dark:fill-blue-400 dark:stroke-blue-300"
            : "fill-orange-500 stroke-orange-700 dark:fill-orange-400 dark:stroke-orange-300"
        }`}
        data-testid="kernel-position-dot"
      />

      {/* Axes labels */}
      <text
        x={padding.left + plotWidth / 2}
        y={height - 5}
        textAnchor="middle"
        className="fill-muted-foreground text-[10px]"
      >
        Arithmetic Intensity (FLOPS/byte)
      </text>
      <text
        x={12}
        y={padding.top + plotHeight / 2}
        textAnchor="middle"
        transform={`rotate(-90, 12, ${padding.top + plotHeight / 2})`}
        className="fill-muted-foreground text-[10px]"
      >
        Performance (GFLOPS)
      </text>

      {/* Plot border */}
      <rect
        x={padding.left}
        y={padding.top}
        width={plotWidth}
        height={plotHeight}
        fill="none"
        stroke="currentColor"
        strokeWidth={0.5}
        className="text-border"
      />
    </svg>
  );
}

// --- Main Component ---

/**
 * ArithmeticIntensityExperiment: Guided experiment allowing the user to
 * adjust operation count and data transfer size to observe how arithmetic
 * intensity affects compute-bound vs memory-bound classification on the
 * roofline chart.
 */
export function ArithmeticIntensityExperiment() {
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

  // Auto-load the arithmetic-intensity experiment
  const isLoaded = experiment?.id === "arithmetic-intensity";

  // Build error map for quick lookup
  const errorMap = useMemo(
    () => new Map(validationErrors.map((e) => [e.field, e.message])),
    [validationErrors]
  );

  // Compute arithmetic intensity and roofline point from current params
  const computedIntensity = useMemo(() => {
    const ops = params.operationCount ?? 1024;
    const bytes = params.dataTransferSize ?? 256;
    if (bytes <= 0) return 0;
    return ops / bytes;
  }, [params]);

  const rooflineResult: RooflinePoint | null = useMemo(() => {
    if (!experiment || validationErrors.length > 0) return null;
    try {
      return computeRooflinePoint(experiment.architectureProfile, computedIntensity);
    } catch {
      return null;
    }
  }, [experiment, computedIntensity, validationErrors]);

  const ridgePoint = useMemo(() => {
    if (!experiment) return null;
    try {
      return computeRidgePoint(experiment.architectureProfile);
    } catch {
      return null;
    }
  }, [experiment]);

  // Load arithmetic-intensity experiment handler
  const handleLoadExperiment = useCallback(() => {
    loadExperiment("arithmetic-intensity");
  }, [loadExperiment]);

  // If not loaded, show a button to load
  if (!isLoaded && !isLoading) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 p-6">
        <h2 className="text-lg font-semibold text-foreground">
          Arithmetic Intensity Experiment
        </h2>
        <p className="text-center text-sm text-muted-foreground">
          Explore how the ratio of compute operations to data movement determines
          whether a kernel is compute-bound or memory-bound on the roofline model.
        </p>
        <Button onClick={handleLoadExperiment}>Start Experiment</Button>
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
        <LoadingIndicator size="md" label="Loading arithmetic intensity experiment..." />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5 overflow-y-auto p-4" data-testid="arithmetic-intensity-experiment">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold text-foreground">
          Arithmetic Intensity Experiment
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

      {/* Computed Intensity Display */}
      <div className="flex flex-col gap-3 rounded-md border border-border p-4" data-testid="intensity-display">
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium text-muted-foreground">
            Computed Arithmetic Intensity
          </span>
          {rooflineResult && (
            <ClassificationBadge classification={rooflineResult.classification} />
          )}
        </div>

        <div className="flex items-baseline gap-2">
          <span
            className="text-3xl font-bold tabular-nums text-foreground"
            data-testid="computed-intensity-value"
          >
            {computedIntensity.toFixed(2)}
          </span>
          <span className="text-sm text-muted-foreground">FLOPS/byte</span>
        </div>

        {ridgePoint !== null && (
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span>Ridge Point: {ridgePoint.toFixed(2)} FLOPS/byte</span>
            <span className="text-border">|</span>
            <span>
              {computedIntensity >= ridgePoint
                ? "Above ridge (compute-limited)"
                : "Below ridge (bandwidth-limited)"}
            </span>
          </div>
        )}
      </div>

      {/* Roofline Mini Chart */}
      {rooflineResult && (
        <div className="flex flex-col items-center gap-2">
          <h3 className="text-sm font-semibold text-foreground">
            Roofline Position
          </h3>
          <RooflineMiniChart rooflinePoint={rooflineResult} />
          <div className="flex gap-4 text-xs text-muted-foreground">
            <span className="flex items-center gap-1">
              <span className="inline-block h-3 w-3 rounded-sm bg-orange-100 border border-orange-300 dark:bg-orange-900/30 dark:border-orange-700" />
              Memory-bound
            </span>
            <span className="flex items-center gap-1">
              <span className="inline-block h-3 w-3 rounded-sm bg-blue-100 border border-blue-300 dark:bg-blue-900/30 dark:border-blue-700" />
              Compute-bound
            </span>
          </div>
        </div>
      )}

      {/* Performance Metrics */}
      {rooflineResult && (
        <div className="grid grid-cols-2 gap-3 text-sm" data-testid="performance-metrics" aria-live="polite" aria-atomic="true" role="region" aria-label="Roofline performance metrics">
          <div className="rounded-md bg-muted/30 p-2">
            <p className="text-xs text-muted-foreground">Achieved Perf</p>
            <p className="font-semibold tabular-nums text-foreground">
              {rooflineResult.achievedPerformance.toFixed(1)} GFLOPS
            </p>
          </div>
          <div className="rounded-md bg-muted/30 p-2">
            <p className="text-xs text-muted-foreground">Peak Compute</p>
            <p className="font-semibold tabular-nums text-foreground">
              {rooflineResult.peakCompute.toFixed(1)} GFLOPS
            </p>
          </div>
          <div className="rounded-md bg-muted/30 p-2">
            <p className="text-xs text-muted-foreground">Peak Bandwidth</p>
            <p className="font-semibold tabular-nums text-foreground">
              {rooflineResult.peakBandwidth.toFixed(1)} GB/s
            </p>
          </div>
          <div className="rounded-md bg-muted/30 p-2">
            <p className="text-xs text-muted-foreground">% of Peak</p>
            <p className="font-semibold tabular-nums text-foreground">
              {((rooflineResult.achievedPerformance / rooflineResult.peakCompute) * 100).toFixed(1)}%
            </p>
          </div>
        </div>
      )}

      {/* Parameter Controls */}
      <div className="flex flex-col gap-4">
        <h3 className="text-sm font-semibold text-foreground">Parameters</h3>

        <IntensitySlider
          label="Operation Count (FLOPS)"
          name="operationCount"
          value={params.operationCount ?? 1024}
          min={1}
          max={100000}
          step={1}
          unit="FLOPS"
          onChange={updateParam}
          error={errorMap.get("operationCount")}
        />

        <IntensitySlider
          label="Data Transfer Size"
          name="dataTransferSize"
          value={params.dataTransferSize ?? 256}
          min={1}
          max={100000}
          step={1}
          unit="bytes"
          onChange={updateParam}
          error={errorMap.get("dataTransferSize")}
        />

        {/* Computed Intensity Formula */}
        <div className="rounded-md border border-dashed border-border bg-muted/20 p-3">
          <p className="text-xs font-medium text-muted-foreground">Formula</p>
          <p className="mt-1 font-mono text-sm text-foreground">
            Intensity = {params.operationCount ?? 1024} / {params.dataTransferSize ?? 256} ={" "}
            <span className="font-bold">{computedIntensity.toFixed(4)}</span> FLOPS/byte
          </p>
        </div>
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
