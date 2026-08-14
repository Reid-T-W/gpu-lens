import { describe, it, expect } from "vitest";
import {
  validateExperimentParams,
  resetToDefaults,
  experimentRegistry,
  type GuidedExperiment,
  type ParameterRange,
  type ExperimentParams,
} from "@/lib/experiments/framework";

describe("validateExperimentParams", () => {
  const testRanges: ParameterRange[] = [
    { name: "stride", label: "Access Stride", min: 1, max: 32, step: 1, unit: "elements" },
    { name: "blockSize", label: "Block Size", min: 32, max: 1024, step: 32, unit: "threads" },
  ];

  it("accepts valid parameters within range", () => {
    const params: ExperimentParams = { stride: 4, blockSize: 128 };
    const errors = validateExperimentParams(params, testRanges);
    expect(errors).toHaveLength(0);
  });

  it("accepts minimum boundary values", () => {
    const params: ExperimentParams = { stride: 1, blockSize: 32 };
    const errors = validateExperimentParams(params, testRanges);
    expect(errors).toHaveLength(0);
  });

  it("accepts maximum boundary values", () => {
    const params: ExperimentParams = { stride: 32, blockSize: 1024 };
    const errors = validateExperimentParams(params, testRanges);
    expect(errors).toHaveLength(0);
  });

  it("rejects value below minimum with allowed range message", () => {
    const params: ExperimentParams = { stride: 0, blockSize: 128 };
    const errors = validateExperimentParams(params, testRanges);
    expect(errors).toHaveLength(1);
    expect(errors[0].field).toBe("stride");
    expect(errors[0].message).toContain("at least 1");
    expect(errors[0].message).toContain("Allowed range: 1–32");
  });

  it("rejects value above maximum with allowed range message", () => {
    const params: ExperimentParams = { stride: 64, blockSize: 128 };
    const errors = validateExperimentParams(params, testRanges);
    expect(errors).toHaveLength(1);
    expect(errors[0].field).toBe("stride");
    expect(errors[0].message).toContain("at most 32");
    expect(errors[0].message).toContain("Allowed range: 1–32");
  });

  it("rejects value not aligned to step with allowed range message", () => {
    const params: ExperimentParams = { stride: 1, blockSize: 100 };
    const errors = validateExperimentParams(params, testRanges);
    expect(errors).toHaveLength(1);
    expect(errors[0].field).toBe("blockSize");
    expect(errors[0].message).toContain("multiple of 32");
    expect(errors[0].message).toContain("Allowed range: 32–1024");
  });

  it("rejects missing parameter", () => {
    const params: ExperimentParams = { stride: 4 }; // blockSize missing
    const errors = validateExperimentParams(params, testRanges);
    expect(errors).toHaveLength(1);
    expect(errors[0].field).toBe("blockSize");
    expect(errors[0].message).toContain("required");
  });

  it("rejects NaN value", () => {
    const params: ExperimentParams = { stride: NaN, blockSize: 128 };
    const errors = validateExperimentParams(params, testRanges);
    expect(errors).toHaveLength(1);
    expect(errors[0].field).toBe("stride");
    expect(errors[0].message).toContain("valid number");
  });

  it("rejects Infinity value", () => {
    const params: ExperimentParams = { stride: Infinity, blockSize: 128 };
    const errors = validateExperimentParams(params, testRanges);
    expect(errors).toHaveLength(1);
    expect(errors[0].field).toBe("stride");
    expect(errors[0].message).toContain("valid number");
  });

  it("reports multiple errors for multiple invalid params", () => {
    const params: ExperimentParams = { stride: -5, blockSize: 2048 };
    const errors = validateExperimentParams(params, testRanges);
    expect(errors).toHaveLength(2);
    expect(errors.find((e) => e.field === "stride")).toBeDefined();
    expect(errors.find((e) => e.field === "blockSize")).toBeDefined();
  });

  it("returns empty errors for empty ranges array", () => {
    const params: ExperimentParams = { stride: 999 };
    const errors = validateExperimentParams(params, []);
    expect(errors).toHaveLength(0);
  });
});

describe("resetToDefaults", () => {
  it("returns a copy of the experiment default params", () => {
    const experiment = experimentRegistry.getById("memory-coalescing")!;
    const defaults = resetToDefaults(experiment);
    expect(defaults).toEqual(experiment.defaultParams);
  });

  it("returns a new object (not same reference)", () => {
    const experiment = experimentRegistry.getById("memory-coalescing")!;
    const defaults = resetToDefaults(experiment);
    expect(defaults).not.toBe(experiment.defaultParams);
  });

  it("mutations to returned object do not affect experiment defaults", () => {
    const experiment = experimentRegistry.getById("memory-coalescing")!;
    const defaults = resetToDefaults(experiment);
    defaults.stride = 999;
    expect(experiment.defaultParams.stride).toBe(1);
  });
});

describe("experimentRegistry", () => {
  it("contains 5 registered experiments", () => {
    expect(experimentRegistry.size).toBe(5);
  });

  it("has memory-coalescing experiment", () => {
    const exp = experimentRegistry.getById("memory-coalescing");
    expect(exp).toBeDefined();
    expect(exp!.name).toBe("Memory Coalescing");
    expect(exp!.learningObjective).toBeTruthy();
    expect(exp!.parameterRanges.length).toBeGreaterThan(0);
    expect(exp!.annotations.length).toBeGreaterThan(0);
  });

  it("has warp-divergence experiment", () => {
    const exp = experimentRegistry.getById("warp-divergence");
    expect(exp).toBeDefined();
    expect(exp!.name).toBe("Warp Divergence");
  });

  it("has bank-conflicts experiment", () => {
    const exp = experimentRegistry.getById("bank-conflicts");
    expect(exp).toBeDefined();
    expect(exp!.name).toBe("Shared Memory Bank Conflicts");
  });

  it("has occupancy experiment", () => {
    const exp = experimentRegistry.getById("occupancy");
    expect(exp).toBeDefined();
    expect(exp!.name).toBe("Occupancy");
  });

  it("getAll returns all 5 experiments", () => {
    const all = experimentRegistry.getAll();
    expect(all).toHaveLength(5);
    const ids = all.map((e) => e.id);
    expect(ids).toContain("memory-coalescing");
    expect(ids).toContain("warp-divergence");
    expect(ids).toContain("bank-conflicts");
    expect(ids).toContain("occupancy");
    expect(ids).toContain("arithmetic-intensity");
  });

  it("returns undefined for non-existent experiment", () => {
    expect(experimentRegistry.getById("nonexistent")).toBeUndefined();
  });

  it("has() returns true for registered experiments", () => {
    expect(experimentRegistry.has("memory-coalescing")).toBe(true);
    expect(experimentRegistry.has("nonexistent")).toBe(false);
  });

  it("each experiment has a valid kernel definition", () => {
    for (const exp of experimentRegistry.getAll()) {
      expect(exp.kernel).toBeDefined();
      expect(exp.kernel.id).toBeTruthy();
      expect(exp.kernel.instructions.length).toBeGreaterThan(0);
    }
  });

  it("each experiment has valid default launch params", () => {
    for (const exp of experimentRegistry.getAll()) {
      expect(exp.defaultLaunchParams.gridSize).toBeGreaterThanOrEqual(1);
      expect(exp.defaultLaunchParams.blockSize).toBeGreaterThanOrEqual(32);
      expect(exp.defaultLaunchParams.blockSize % 32).toBe(0);
    }
  });

  it("each experiment has an architecture profile", () => {
    for (const exp of experimentRegistry.getAll()) {
      expect(exp.architectureProfile).toBeDefined();
      expect(exp.architectureProfile.smCount).toBeGreaterThan(0);
    }
  });

  it("each experiment default params pass validation", () => {
    for (const exp of experimentRegistry.getAll()) {
      const errors = validateExperimentParams(exp.defaultParams, exp.parameterRanges);
      expect(errors).toHaveLength(0);
    }
  });
});
