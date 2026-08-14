/**
 * GuidedExperimentView Component
 * Renders the experiment UI with parameter controls, instructional annotations,
 * learning objectives, "Reset to Defaults" button, and validation error messages.
 *
 * Requirements: 14.1, 14.2, 14.3, 14.4, 14.6
 */

"use client";

import { useCallback } from "react";
import { Button } from "@/components/ui/button";
import { LoadingIndicator } from "@/components/ui/LoadingIndicator";
import { useExperiment } from "@/lib/experiments/use-experiment";
import { experimentRegistry } from "@/lib/experiments/framework";
import type { ParameterRange } from "@/lib/experiments/framework";

// --- Sub-Components ---

interface ParameterControlProps {
  readonly range: ParameterRange;
  readonly value: number;
  readonly error?: string;
  readonly onChange: (name: string, value: number) => void;
}

/**
 * Individual parameter control with slider, numeric input, and validation error display.
 */
function ParameterControl({ range, value, error, onChange }: ParameterControlProps) {
  const handleSliderChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      onChange(range.name, Number(e.target.value));
    },
    [range.name, onChange]
  );

  const handleInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const parsed = Number(e.target.value);
      if (!Number.isNaN(parsed)) {
        onChange(range.name, parsed);
      }
    },
    [range.name, onChange]
  );

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between">
        <label
          htmlFor={`param-${range.name}`}
          className="text-sm font-medium text-foreground"
        >
          {range.label}
        </label>
        <div className="flex items-center gap-1.5">
          <input
            id={`param-${range.name}`}
            type="number"
            min={range.min}
            max={range.max}
            step={range.step}
            value={value ?? range.min}
            onChange={handleInputChange}
            className="h-7 w-20 rounded border border-border bg-background px-2 text-right text-sm tabular-nums focus:border-ring focus:outline-none focus:ring-2 focus:ring-ring/50"
            aria-describedby={error ? `param-error-${range.name}` : undefined}
            aria-invalid={!!error}
          />
          {range.unit && (
            <span className="text-xs text-muted-foreground">{range.unit}</span>
          )}
        </div>
      </div>
      <input
        type="range"
        min={range.min}
        max={range.max}
        step={range.step}
        value={value ?? range.min}
        onChange={handleSliderChange}
        className="h-2 w-full cursor-pointer appearance-none rounded-full bg-muted accent-primary"
        aria-label={`${range.label} slider`}
      />
      <div className="flex justify-between text-xs text-muted-foreground">
        <span>{range.min}{range.unit ? ` ${range.unit}` : ""}</span>
        <span>{range.max}{range.unit ? ` ${range.unit}` : ""}</span>
      </div>
      {error && (
        <p
          id={`param-error-${range.name}`}
          className="text-xs text-destructive"
          role="alert"
        >
          {error}
        </p>
      )}
    </div>
  );
}

// --- Experiment Selector ---

interface ExperimentSelectorProps {
  readonly onSelect: (id: string) => void;
  readonly activeId: string | null;
}

function ExperimentSelector({ onSelect, activeId }: ExperimentSelectorProps) {
  const experiments = experimentRegistry.getAll();

  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-sm font-semibold text-foreground">
        Guided Experiments
      </h3>
      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
        {experiments.map((exp) => (
          <button
            key={exp.id}
            type="button"
            onClick={() => onSelect(exp.id)}
            className={`rounded-md border px-3 py-2 text-left text-sm transition-colors ${
              activeId === exp.id
                ? "border-primary bg-primary/10 text-primary"
                : "border-border bg-background text-foreground hover:bg-muted"
            }`}
            aria-pressed={activeId === exp.id}
          >
            {exp.name}
          </button>
        ))}
      </div>
    </div>
  );
}

// --- Main Component ---

/**
 * GuidedExperimentView: Displays the full experiment UI.
 * Includes experiment selection, learning objective, parameter controls,
 * annotations, validation errors, and reset functionality.
 */
export function GuidedExperimentView() {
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

  // Build a map of field -> error message for quick lookup
  const errorMap = new Map(
    validationErrors.map((e) => [e.field, e.message])
  );

  return (
    <div className="flex h-full flex-col gap-4 overflow-y-auto p-4">
      {/* Experiment Selector */}
      <ExperimentSelector
        onSelect={loadExperiment}
        activeId={experiment?.id ?? null}
      />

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

      {/* Active Experiment Content */}
      {experiment && !isLoading && (
        <>
          {/* Header and Learning Objective */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-foreground">
                {experiment.name}
              </h2>
              <Button
                variant="ghost"
                size="sm"
                onClick={unloadExperiment}
                aria-label="Close experiment"
              >
                Close
              </Button>
            </div>
            <p className="text-sm text-muted-foreground">
              {experiment.description}
            </p>
            <div className="rounded-md bg-muted/50 p-3">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Learning Objective
              </p>
              <p className="mt-1 text-sm text-foreground">
                {experiment.learningObjective}
              </p>
            </div>
          </div>

          {/* Instructional Annotations */}
          {activeAnnotations.length > 0 && (
            <div className="flex flex-col gap-2" aria-label="Instructional annotations">
              {activeAnnotations.map((annotation, index) => (
                <div
                  key={`${annotation.trigger}-${annotation.position}-${index}`}
                  className={`rounded-md border border-primary/30 bg-primary/5 p-3 text-sm text-foreground ${
                    annotation.position === "overlay"
                      ? "shadow-md"
                      : ""
                  }`}
                  role="note"
                >
                  {annotation.text}
                </div>
              ))}
            </div>
          )}

          {/* Parameter Controls */}
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-foreground">
                Parameters
              </h3>
              <Button
                variant="outline"
                size="sm"
                onClick={handleResetToDefaults}
                aria-label="Reset to Defaults"
              >
                Reset to Defaults
              </Button>
            </div>

            {experiment.parameterRanges.map((range) => (
              <ParameterControl
                key={range.name}
                range={range}
                value={params[range.name] ?? range.min}
                error={errorMap.get(range.name)}
                onChange={updateParam}
              />
            ))}
          </div>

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

      {/* Empty State (no experiment selected) */}
      {!experiment && !isLoading && !error && (
        <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
          Select an experiment above to begin exploring GPU behavior.
        </div>
      )}
    </div>
  );
}
