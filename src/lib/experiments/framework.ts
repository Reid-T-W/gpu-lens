/**
 * Guided Experiment Framework for GPU Explorer.
 * Provides the core interfaces, validation, and experiment registry
 * for structured educational experiments.
 *
 * Requirements: 14.1, 14.2, 14.3, 14.4, 14.6
 */

import type { KernelDefinition, LaunchParams, ArchitectureProfile } from "@/lib/sim/types";

// --- Interfaces ---

/**
 * Defines a range for an adjustable experiment parameter.
 */
export interface ParameterRange {
  /** Internal name used as object key */
  name: string;
  /** Human-readable label for UI display */
  label: string;
  /** Minimum allowed value (inclusive) */
  min: number;
  /** Maximum allowed value (inclusive) */
  max: number;
  /** Step increment for the parameter control */
  step: number;
  /** Optional unit label (e.g., "bytes", "threads") */
  unit?: string;
}

/**
 * An instructional annotation displayed during the experiment.
 */
export interface Annotation {
  /** Annotation text (plain language explanation) */
  text: string;
  /** Condition that triggers showing this annotation (e.g., "onStart", "paramChange:stride", "result:highConflict") */
  trigger: string;
  /** Position hint for where to display the annotation in the UI */
  position: "top" | "bottom" | "inline" | "overlay";
}

/**
 * Experiment parameters: a record of parameter name to numeric value.
 */
export type ExperimentParams = Record<string, number>;

/**
 * A single validation error for an experiment parameter.
 */
export interface ExperimentValidationError {
  /** Parameter name */
  field: string;
  /** Human-readable error message including the allowed range */
  message: string;
}

/**
 * Defines a complete guided experiment with all configuration needed
 * to run, visualize, and explain it to the learner.
 */
export interface GuidedExperiment {
  /** Unique experiment identifier */
  id: string;
  /** Display name */
  name: string;
  /** What the learner will understand after completing this experiment */
  learningObjective: string;
  /** Explanatory description of the experiment */
  description: string;
  /** The kernel to simulate */
  kernel: KernelDefinition;
  /** Default parameter values for the experiment */
  defaultParams: ExperimentParams;
  /** The default launch params for the simulation */
  defaultLaunchParams: LaunchParams;
  /** Architecture profile to use */
  architectureProfile: ArchitectureProfile;
  /** Adjustable parameter ranges with constraints */
  parameterRanges: ParameterRange[];
  /** Instructional annotations to display */
  annotations: Annotation[];
}

// --- Validation ---

/**
 * Validates experiment parameters against defined ranges.
 * Returns an array of validation errors. Empty array means all params are valid.
 *
 * Requirement 14.4: Reject values outside the defined valid range and display
 * a message indicating the allowed range.
 */
export function validateExperimentParams(
  params: ExperimentParams,
  ranges: ParameterRange[]
): ExperimentValidationError[] {
  const errors: ExperimentValidationError[] = [];

  for (const range of ranges) {
    const value = params[range.name];

    // Check if the parameter is missing
    if (value === undefined || value === null) {
      errors.push({
        field: range.name,
        message: `${range.label} is required. Allowed range: ${range.min}–${range.max}${range.unit ? ` ${range.unit}` : ""}.`,
      });
      continue;
    }

    // Check if value is a valid number
    if (typeof value !== "number" || !Number.isFinite(value)) {
      errors.push({
        field: range.name,
        message: `${range.label} must be a valid number. Allowed range: ${range.min}–${range.max}${range.unit ? ` ${range.unit}` : ""}.`,
      });
      continue;
    }

    // Check minimum
    if (value < range.min) {
      errors.push({
        field: range.name,
        message: `${range.label} must be at least ${range.min}${range.unit ? ` ${range.unit}` : ""}. Allowed range: ${range.min}–${range.max}${range.unit ? ` ${range.unit}` : ""}.`,
      });
      continue;
    }

    // Check maximum
    if (value > range.max) {
      errors.push({
        field: range.name,
        message: `${range.label} must be at most ${range.max}${range.unit ? ` ${range.unit}` : ""}. Allowed range: ${range.min}–${range.max}${range.unit ? ` ${range.unit}` : ""}.`,
      });
      continue;
    }

    // Check step alignment (only if step > 0 and not a decimal step)
    if (range.step >= 1) {
      const offset = value - range.min;
      if (offset % range.step !== 0) {
        errors.push({
          field: range.name,
          message: `${range.label} must be a multiple of ${range.step} from ${range.min}. Allowed range: ${range.min}–${range.max} (step ${range.step})${range.unit ? ` ${range.unit}` : ""}.`,
        });
      }
    }
  }

  return errors;
}

/**
 * Returns the default parameters for a given experiment.
 *
 * Requirement 14.6: "Reset to Defaults" control restores all parameters
 * to their initial predefined values.
 */
export function resetToDefaults(experiment: GuidedExperiment): ExperimentParams {
  return { ...experiment.defaultParams };
}

// --- Experiment Registry ---

/**
 * Registry for managing guided experiments.
 * Provides lookup, registration, and enumeration of experiments.
 */
class ExperimentRegistry {
  private experiments = new Map<string, GuidedExperiment>();

  /**
   * Register a new experiment. Overwrites if ID already exists.
   */
  register(experiment: GuidedExperiment): void {
    this.experiments.set(experiment.id, experiment);
  }

  /**
   * Get an experiment by its unique ID.
   * Returns undefined if not found.
   */
  getById(id: string): GuidedExperiment | undefined {
    return this.experiments.get(id);
  }

  /**
   * Get all registered experiments.
   */
  getAll(): GuidedExperiment[] {
    return Array.from(this.experiments.values());
  }

  /**
   * Check if an experiment is registered.
   */
  has(id: string): boolean {
    return this.experiments.has(id);
  }

  /**
   * Get the number of registered experiments.
   */
  get size(): number {
    return this.experiments.size;
  }
}

// --- Singleton Registry Instance ---

export const experimentRegistry = new ExperimentRegistry();

// --- Pre-defined Experiment Definitions (placeholders for the 4 MVP experiments) ---

import { VECTOR_ADDITION_KERNEL } from "@/lib/sim/kernels";
import { ARCHITECTURE_PROFILES } from "@/lib/sim/profiles";

const educationalProfile = ARCHITECTURE_PROFILES[0]; // EduCore 101

/**
 * Memory Coalescing Experiment
 * Requirement 7.6, 14.5: Controls to switch between sequential, strided, and random access patterns
 */
const memoryCoalescingExperiment: GuidedExperiment = {
  id: "memory-coalescing",
  name: "Memory Coalescing",
  learningObjective:
    "Understand how thread access patterns affect memory transaction efficiency and learn to write coalesced memory access code.",
  description:
    "Explore how different memory access patterns (sequential, strided, random) affect the number of memory transactions required. A coalesced access pattern minimizes transactions, while non-coalesced patterns waste bandwidth.",
  kernel: VECTOR_ADDITION_KERNEL,
  defaultParams: {
    stride: 1,
    blockSize: 32,
    gridSize: 1,
  },
  defaultLaunchParams: {
    gridSize: 1,
    blockSize: 32,
  },
  architectureProfile: educationalProfile,
  parameterRanges: [
    {
      name: "stride",
      label: "Access Stride",
      min: 1,
      max: 32,
      step: 1,
      unit: "elements",
    },
    {
      name: "blockSize",
      label: "Block Size",
      min: 32,
      max: 1024,
      step: 32,
      unit: "threads",
    },
    {
      name: "gridSize",
      label: "Grid Size",
      min: 1,
      max: 64,
      step: 1,
      unit: "blocks",
    },
  ],
  annotations: [
    {
      text: "With stride=1, all 32 threads in a warp access consecutive addresses. This is fully coalesced and requires only 1 memory transaction.",
      trigger: "onStart",
      position: "top",
    },
    {
      text: "Increasing the stride means threads access non-consecutive addresses. Each unique 128-byte segment requires a separate transaction.",
      trigger: "paramChange:stride",
      position: "inline",
    },
    {
      text: "Notice how the number of transactions increases with stride. At stride=4, you may need up to 4 transactions for what could be served by 1.",
      trigger: "result:highTransactions",
      position: "bottom",
    },
  ],
};

/**
 * Warp Divergence Experiment
 * Requirement 9.5, 14.5: Controls to modify branch conditions and observe divergence
 */
const warpDivergenceExperiment: GuidedExperiment = {
  id: "warp-divergence",
  name: "Warp Divergence",
  learningObjective:
    "Understand how branch conditions cause warp divergence and learn to minimize divergent execution.",
  description:
    "Explore how different branch conditions split a warp into divergent execution paths. When threads within a warp take different branches, execution is serialized, wasting instruction slots.",
  kernel: VECTOR_ADDITION_KERNEL,
  defaultParams: {
    branchThreshold: 16,
    blockSize: 32,
    gridSize: 1,
  },
  defaultLaunchParams: {
    gridSize: 1,
    blockSize: 32,
  },
  architectureProfile: educationalProfile,
  parameterRanges: [
    {
      name: "branchThreshold",
      label: "Branch Threshold",
      min: 0,
      max: 32,
      step: 1,
      unit: "threads",
    },
    {
      name: "blockSize",
      label: "Block Size",
      min: 32,
      max: 1024,
      step: 32,
      unit: "threads",
    },
    {
      name: "gridSize",
      label: "Grid Size",
      min: 1,
      max: 64,
      step: 1,
      unit: "blocks",
    },
  ],
  annotations: [
    {
      text: "Set the branch threshold to control how many threads in a warp take the 'true' path. At 0 or 32, all threads follow the same path (no divergence).",
      trigger: "onStart",
      position: "top",
    },
    {
      text: "When the threshold is between 1 and 31, the warp diverges. The GPU must execute both paths sequentially, masking inactive threads.",
      trigger: "paramChange:branchThreshold",
      position: "inline",
    },
    {
      text: "Wasted slots represent thread-lanes that are idle during diverged execution. Minimizing divergence improves GPU utilization.",
      trigger: "result:diverged",
      position: "bottom",
    },
  ],
};

/**
 * Shared Memory Bank Conflicts Experiment
 * Requirement 11.6, 14.5: Stride control to modify access patterns
 */
const bankConflictsExperiment: GuidedExperiment = {
  id: "bank-conflicts",
  name: "Shared Memory Bank Conflicts",
  learningObjective:
    "Understand how shared memory bank conflicts arise and learn to select access patterns that avoid serialization.",
  description:
    "Explore how thread access patterns to shared memory cause bank conflicts. Shared memory is organized into 32 banks, and concurrent accesses to the same bank are serialized.",
  kernel: VECTOR_ADDITION_KERNEL,
  defaultParams: {
    stride: 1,
    blockSize: 32,
    gridSize: 1,
  },
  defaultLaunchParams: {
    gridSize: 1,
    blockSize: 32,
  },
  architectureProfile: educationalProfile,
  parameterRanges: [
    {
      name: "stride",
      label: "Access Stride",
      min: 1,
      max: 32,
      step: 1,
      unit: "elements",
    },
    {
      name: "blockSize",
      label: "Block Size",
      min: 32,
      max: 1024,
      step: 32,
      unit: "threads",
    },
    {
      name: "gridSize",
      label: "Grid Size",
      min: 1,
      max: 64,
      step: 1,
      unit: "blocks",
    },
  ],
  annotations: [
    {
      text: "With stride=1, each thread accesses a different bank (thread i accesses bank i%32). This is conflict-free and optimal.",
      trigger: "onStart",
      position: "top",
    },
    {
      text: "Certain strides cause multiple threads to access the same bank simultaneously, creating conflicts that serialize the access.",
      trigger: "paramChange:stride",
      position: "inline",
    },
    {
      text: "A stride of 32 causes all threads to access bank 0, creating a 32-way conflict. If all addresses are identical, the hardware broadcasts instead.",
      trigger: "result:highConflict",
      position: "bottom",
    },
  ],
};

/**
 * Occupancy Experiment
 * Requirement 12.5, 14.5: Sliders for registers, shared memory, block size
 */
const occupancyExperiment: GuidedExperiment = {
  id: "occupancy",
  name: "Occupancy",
  learningObjective:
    "Understand how register usage, shared memory allocation, and block size affect GPU occupancy and parallelism.",
  description:
    "Explore how different resource configurations limit the number of active warps on a Streaming Multiprocessor. Higher occupancy generally means better latency hiding and GPU utilization.",
  kernel: VECTOR_ADDITION_KERNEL,
  defaultParams: {
    registersPerThread: 16,
    sharedMemoryPerBlock: 4096,
    blockSize: 128,
  },
  defaultLaunchParams: {
    gridSize: 4,
    blockSize: 128,
  },
  architectureProfile: educationalProfile,
  parameterRanges: [
    {
      name: "registersPerThread",
      label: "Registers per Thread",
      min: 1,
      max: 255,
      step: 1,
      unit: "registers",
    },
    {
      name: "sharedMemoryPerBlock",
      label: "Shared Memory per Block",
      min: 0,
      max: 16384,
      step: 256,
      unit: "bytes",
    },
    {
      name: "blockSize",
      label: "Block Size",
      min: 32,
      max: 512,
      step: 32,
      unit: "threads",
    },
  ],
  annotations: [
    {
      text: "Occupancy = active warps / maximum warps per SM. Higher occupancy helps hide memory latency through warp scheduling.",
      trigger: "onStart",
      position: "top",
    },
    {
      text: "Each resource (registers, shared memory, block size) independently limits how many warps can be active. The most constraining resource determines the final occupancy.",
      trigger: "paramChange:registersPerThread",
      position: "inline",
    },
    {
      text: "The limiting factor is highlighted. Try reducing the limiting resource to improve occupancy.",
      trigger: "result:lowOccupancy",
      position: "bottom",
    },
  ],
};

/**
 * Arithmetic Intensity Experiment
 * Requirement 23.4: Allow user to adjust operation count and data transfer size
 * independently, observe resulting shift on roofline chart.
 */
const arithmeticIntensityExperiment: GuidedExperiment = {
  id: "arithmetic-intensity",
  name: "Arithmetic Intensity",
  learningObjective:
    "Understand how the ratio of compute operations to data movement determines whether a kernel is compute-bound or memory-bound, and how this maps onto the roofline model.",
  description:
    "Explore arithmetic intensity by independently adjusting the number of floating-point operations (FLOPS) and the amount of data transferred (bytes). The resulting intensity (operations/bytes) determines the kernel's position on the roofline chart and whether it is limited by compute or memory bandwidth.",
  kernel: VECTOR_ADDITION_KERNEL,
  defaultParams: {
    operationCount: 1024,
    dataTransferSize: 256,
  },
  defaultLaunchParams: {
    gridSize: 1,
    blockSize: 32,
  },
  architectureProfile: educationalProfile,
  parameterRanges: [
    {
      name: "operationCount",
      label: "Operation Count (FLOPS)",
      min: 1,
      max: 100000,
      step: 1,
      unit: "FLOPS",
    },
    {
      name: "dataTransferSize",
      label: "Data Transfer Size",
      min: 1,
      max: 100000,
      step: 1,
      unit: "bytes",
    },
  ],
  annotations: [
    {
      text: "Arithmetic Intensity = Operation Count / Data Transfer Size. This ratio determines whether your kernel is limited by compute throughput or memory bandwidth.",
      trigger: "onStart",
      position: "top",
    },
    {
      text: "Increasing operation count while keeping data transfer fixed raises arithmetic intensity, pushing the kernel toward the compute-bound region.",
      trigger: "paramChange:operationCount",
      position: "inline",
    },
    {
      text: "Increasing data transfer size while keeping operations fixed lowers arithmetic intensity, pushing the kernel toward the memory-bound region.",
      trigger: "paramChange:dataTransferSize",
      position: "inline",
    },
  ],
};

// --- Register all MVP experiments ---

experimentRegistry.register(memoryCoalescingExperiment);
experimentRegistry.register(warpDivergenceExperiment);
experimentRegistry.register(bankConflictsExperiment);
experimentRegistry.register(occupancyExperiment);
experimentRegistry.register(arithmeticIntensityExperiment);
