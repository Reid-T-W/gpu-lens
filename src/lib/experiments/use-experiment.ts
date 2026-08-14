/**
 * React hook for managing the active guided experiment lifecycle.
 * Handles experiment loading, parameter changes with re-simulation,
 * validation, and reset to defaults.
 *
 * Requirements: 14.2, 14.3, 14.4, 14.6
 */

"use client";

import { useState, useCallback, useRef, useEffect } from "react";
import { useAppStore } from "@/store";
import type { SimConfig } from "@/lib/sim/types";
import {
  type GuidedExperiment,
  type ExperimentParams,
  type ExperimentValidationError,
  type Annotation,
  experimentRegistry,
  validateExperimentParams,
  resetToDefaults,
} from "./framework";

// --- Hook State ---

export interface UseExperimentState {
  /** The currently active experiment, or null */
  experiment: GuidedExperiment | null;
  /** Current parameter values */
  params: ExperimentParams;
  /** Validation errors for the current parameters */
  validationErrors: ExperimentValidationError[];
  /** Whether the experiment is loading/initializing */
  isLoading: boolean;
  /** Whether the simulation is running */
  isSimulating: boolean;
  /** Active annotations to display based on current state */
  activeAnnotations: Annotation[];
  /** Error message if experiment loading failed */
  error: string | null;
}

export interface UseExperimentActions {
  /** Load and start an experiment by ID */
  loadExperiment: (experimentId: string) => Promise<void>;
  /** Update a single parameter and trigger re-simulation if valid */
  updateParam: (name: string, value: number) => void;
  /** Update multiple parameters at once */
  updateParams: (params: Partial<ExperimentParams>) => void;
  /** Reset all parameters to the experiment's defaults */
  handleResetToDefaults: () => void;
  /** Stop and unload the current experiment */
  unloadExperiment: () => void;
}

export type UseExperimentReturn = UseExperimentState & UseExperimentActions;

/**
 * Hook that manages the full lifecycle of a guided experiment.
 *
 * - Loads experiment by ID from the registry
 * - Initializes simulation with predefined config within 2s (Req 14.2)
 * - Re-runs simulation within 500ms on parameter change (Req 14.3)
 * - Validates parameters and rejects with range messages (Req 14.4)
 * - Provides reset to defaults control (Req 14.6)
 */
export function useExperiment(): UseExperimentReturn {
  const [experiment, setExperiment] = useState<GuidedExperiment | null>(null);
  const [params, setParams] = useState<ExperimentParams>({});
  const [validationErrors, setValidationErrors] = useState<ExperimentValidationError[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isSimulating, setIsSimulating] = useState(false);
  const [activeAnnotations, setActiveAnnotations] = useState<Annotation[]>([]);
  const [error, setError] = useState<string | null>(null);

  // Debounce timer for parameter changes (Req 14.3: update within 500ms)
  const simulationTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Store actions
  const initSimulation = useAppStore((state) => state.initSimulation);
  const runSimulation = useAppStore((state) => state.runSimulation);
  const setActiveExperiment = useAppStore((state) => state.setActiveExperiment);

  // Clean up timer on unmount
  useEffect(() => {
    return () => {
      if (simulationTimerRef.current) {
        clearTimeout(simulationTimerRef.current);
      }
    };
  }, []);

  /**
   * Build a SimConfig from the current experiment and parameters.
   */
  const buildSimConfig = useCallback(
    (exp: GuidedExperiment, currentParams: ExperimentParams): SimConfig => {
      // Derive launch params from experiment params or use defaults
      const blockSize = currentParams.blockSize ?? exp.defaultLaunchParams.blockSize;
      const gridSize = currentParams.gridSize ?? exp.defaultLaunchParams.gridSize;

      return {
        kernel: exp.kernel,
        launchParams: {
          gridSize,
          blockSize,
        },
        architectureProfile: exp.architectureProfile,
      };
    },
    []
  );

  /**
   * Run the simulation with the given experiment and params.
   * Requirement 14.3: re-run and update within 500ms.
   */
  const triggerSimulation = useCallback(
    async (exp: GuidedExperiment, currentParams: ExperimentParams) => {
      setIsSimulating(true);
      try {
        const config = buildSimConfig(exp, currentParams);
        initSimulation(config);
        await runSimulation();
      } catch (err) {
        const message = err instanceof Error ? err.message : "Simulation failed";
        setError(message);
      } finally {
        setIsSimulating(false);
      }
    },
    [buildSimConfig, initSimulation, runSimulation]
  );

  /**
   * Compute active annotations based on current trigger context.
   */
  const computeAnnotations = useCallback(
    (exp: GuidedExperiment, trigger: string): Annotation[] => {
      return exp.annotations.filter(
        (ann) => ann.trigger === trigger || ann.trigger === "onStart"
      );
    },
    []
  );

  /**
   * Load and start an experiment by ID.
   * Requirement 14.2: Load predefined kernel, set params, display annotations within 2 seconds.
   */
  const loadExperiment = useCallback(
    async (experimentId: string) => {
      setIsLoading(true);
      setError(null);
      setValidationErrors([]);

      const exp = experimentRegistry.getById(experimentId);
      if (!exp) {
        setError(`Experiment "${experimentId}" not found in registry.`);
        setIsLoading(false);
        return;
      }

      // Set experiment state
      setExperiment(exp);
      const defaultParams = resetToDefaults(exp);
      setParams(defaultParams);

      // Set active annotations
      setActiveAnnotations(computeAnnotations(exp, "onStart"));

      // Notify the store of active experiment
      setActiveExperiment(experimentId);

      // Run initial simulation (Req 14.2: within 2 seconds)
      try {
        await triggerSimulation(exp, defaultParams);
      } catch (err) {
        const message = err instanceof Error ? err.message : "Failed to initialize experiment";
        setError(message);
      } finally {
        setIsLoading(false);
      }
    },
    [computeAnnotations, setActiveExperiment, triggerSimulation]
  );

  /**
   * Update a single parameter value and trigger re-simulation if valid.
   * Requirement 14.3: re-run within 500ms on parameter change.
   * Requirement 14.4: reject values outside defined range.
   */
  const updateParam = useCallback(
    (name: string, value: number) => {
      if (!experiment) return;

      const updatedParams = { ...params, [name]: value };
      setParams(updatedParams);

      // Validate
      const errors = validateExperimentParams(updatedParams, experiment.parameterRanges);
      setValidationErrors(errors);

      // Update annotations for parameter change
      setActiveAnnotations(computeAnnotations(experiment, `paramChange:${name}`));

      // Only trigger simulation if valid (Req 14.4: reject invalid)
      if (errors.length === 0) {
        // Debounce simulation to avoid overwhelming during rapid changes
        if (simulationTimerRef.current) {
          clearTimeout(simulationTimerRef.current);
        }
        simulationTimerRef.current = setTimeout(() => {
          triggerSimulation(experiment, updatedParams);
        }, 100); // 100ms debounce keeps us well within the 500ms requirement
      }
    },
    [experiment, params, computeAnnotations, triggerSimulation]
  );

  /**
   * Update multiple parameters at once.
   */
  const updateParams = useCallback(
    (newParams: Partial<ExperimentParams>) => {
      if (!experiment) return;

      // Filter out undefined values to maintain ExperimentParams type safety
      const definedNewParams: ExperimentParams = Object.entries(newParams).reduce<ExperimentParams>(
        (acc, [key, value]) => {
          if (value !== undefined) {
            acc[key] = value;
          }
          return acc;
        },
        {}
      );

      const updatedParams: ExperimentParams = { ...params, ...definedNewParams };
      setParams(updatedParams);

      // Validate
      const errors = validateExperimentParams(updatedParams, experiment.parameterRanges);
      setValidationErrors(errors);

      // Only trigger simulation if valid
      if (errors.length === 0) {
        if (simulationTimerRef.current) {
          clearTimeout(simulationTimerRef.current);
        }
        simulationTimerRef.current = setTimeout(() => {
          triggerSimulation(experiment, updatedParams);
        }, 100);
      }
    },
    [experiment, params, triggerSimulation]
  );

  /**
   * Reset all parameters to their experiment defaults.
   * Requirement 14.6: "Reset to Defaults" control.
   */
  const handleResetToDefaults = useCallback(() => {
    if (!experiment) return;

    const defaultParams = resetToDefaults(experiment);
    setParams(defaultParams);
    setValidationErrors([]);
    setActiveAnnotations(computeAnnotations(experiment, "onStart"));

    // Trigger simulation with defaults
    triggerSimulation(experiment, defaultParams);
  }, [experiment, computeAnnotations, triggerSimulation]);

  /**
   * Stop and unload the current experiment.
   */
  const unloadExperiment = useCallback(() => {
    if (simulationTimerRef.current) {
      clearTimeout(simulationTimerRef.current);
    }
    setExperiment(null);
    setParams({});
    setValidationErrors([]);
    setActiveAnnotations([]);
    setError(null);
    setIsLoading(false);
    setIsSimulating(false);
    setActiveExperiment(null);
  }, [setActiveExperiment]);

  return {
    // State
    experiment,
    params,
    validationErrors,
    isLoading,
    isSimulating,
    activeAnnotations,
    error,
    // Actions
    loadExperiment,
    updateParam,
    updateParams,
    handleResetToDefaults,
    unloadExperiment,
  };
}
