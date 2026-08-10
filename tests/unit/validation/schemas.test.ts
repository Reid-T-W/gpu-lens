import { describe, it, expect } from "vitest";
import {
  LaunchParamsSchema,
  ArchitectureProfileSchema,
  KernelDefinitionSchema,
  SimConfigSchema,
  SerializedStateSchema,
  InstructionSchema,
  OperandSchema,
  validateSimConfig,
  validateLaunchParams,
} from "@/lib/sim/schemas";

// --- Test Helpers ---

function validOperand() {
  return { type: "register" as const, index: 0 };
}

function validInstruction(index = 0) {
  return {
    index,
    opcode: "ADD" as const,
    operands: [validOperand(), validOperand()],
    isBranch: false,
  };
}

function validKernel() {
  return {
    id: "vec-add",
    name: "Vector Addition",
    source: "C[i] = A[i] + B[i]",
    instructions: [validInstruction(0), validInstruction(1)],
  };
}

function validLaunchParams() {
  return { gridSize: 128, blockSize: 256 };
}

function validArchProfile() {
  return {
    id: "test-arch",
    name: "Test Architecture",
    smCount: 28,
    warpSize: 32,
    maxThreadsPerBlock: 1024,
    registerFileSize: 256,
    sharedMemorySize: 48,
    l1CacheSize: 128,
    l2CacheSize: 4096,
    memoryBandwidth: 900,
    computeCapability: "8.0",
    peakFlops: 19.5,
    tags: { smCount: "universal" as const, warpSize: "universal" as const },
  };
}

function validSimConfig() {
  return {
    kernel: validKernel(),
    launchParams: validLaunchParams(),
    architectureProfile: validArchProfile(),
  };
}

// --- Operand Schema Tests ---

describe("OperandSchema", () => {
  it("accepts a valid register operand", () => {
    const result = OperandSchema.safeParse({ type: "register", index: 5 });
    expect(result.success).toBe(true);
  });

  it("accepts a valid immediate operand", () => {
    const result = OperandSchema.safeParse({ type: "immediate", value: 42 });
    expect(result.success).toBe(true);
  });

  it("accepts a valid memory operand", () => {
    const result = OperandSchema.safeParse({
      type: "memory",
      baseRegister: 3,
      offset: -8,
    });
    expect(result.success).toBe(true);
  });

  it("rejects an operand with invalid type", () => {
    const result = OperandSchema.safeParse({ type: "unknown", value: 1 });
    expect(result.success).toBe(false);
  });

  it("rejects a register operand with negative index", () => {
    const result = OperandSchema.safeParse({ type: "register", index: -1 });
    expect(result.success).toBe(false);
  });
});

// --- Instruction Schema Tests ---

describe("InstructionSchema", () => {
  it("accepts a valid instruction", () => {
    const result = InstructionSchema.safeParse(validInstruction());
    expect(result.success).toBe(true);
  });

  it("accepts a branch instruction with condition", () => {
    const result = InstructionSchema.safeParse({
      index: 3,
      opcode: "BRANCH",
      operands: [],
      isBranch: true,
      branchCondition: "threadIdx.x < 16",
    });
    expect(result.success).toBe(true);
  });

  it("rejects an instruction with invalid opcode", () => {
    const result = InstructionSchema.safeParse({
      ...validInstruction(),
      opcode: "INVALID",
    });
    expect(result.success).toBe(false);
  });

  it("rejects an instruction with negative index", () => {
    const result = InstructionSchema.safeParse({
      ...validInstruction(),
      index: -1,
    });
    expect(result.success).toBe(false);
  });
});

// --- LaunchParams Schema Tests ---

describe("LaunchParamsSchema", () => {
  it("accepts valid params (gridSize=1, blockSize=32)", () => {
    const result = LaunchParamsSchema.safeParse({ gridSize: 1, blockSize: 32 });
    expect(result.success).toBe(true);
  });

  it("accepts valid params (gridSize=65535, blockSize=1024)", () => {
    const result = LaunchParamsSchema.safeParse({
      gridSize: 65535,
      blockSize: 1024,
    });
    expect(result.success).toBe(true);
  });

  it("rejects gridSize of 0", () => {
    const result = LaunchParamsSchema.safeParse({ gridSize: 0, blockSize: 64 });
    expect(result.success).toBe(false);
  });

  it("rejects gridSize exceeding 65535", () => {
    const result = LaunchParamsSchema.safeParse({
      gridSize: 65536,
      blockSize: 64,
    });
    expect(result.success).toBe(false);
  });

  it("rejects blockSize below 32", () => {
    const result = LaunchParamsSchema.safeParse({
      gridSize: 1,
      blockSize: 16,
    });
    expect(result.success).toBe(false);
  });

  it("rejects blockSize exceeding 1024", () => {
    const result = LaunchParamsSchema.safeParse({
      gridSize: 1,
      blockSize: 1056,
    });
    expect(result.success).toBe(false);
  });

  it("rejects blockSize that is not a multiple of 32", () => {
    const result = LaunchParamsSchema.safeParse({
      gridSize: 1,
      blockSize: 33,
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      const messages = result.error.issues.map((i) => i.message);
      expect(messages).toContain("Block size must be a multiple of 32");
    }
  });

  it("rejects non-integer gridSize", () => {
    const result = LaunchParamsSchema.safeParse({
      gridSize: 1.5,
      blockSize: 64,
    });
    expect(result.success).toBe(false);
  });

  it("rejects non-numeric values", () => {
    const result = LaunchParamsSchema.safeParse({
      gridSize: "abc",
      blockSize: 64,
    });
    expect(result.success).toBe(false);
  });

  it("rejects empty/undefined values", () => {
    const result = LaunchParamsSchema.safeParse({});
    expect(result.success).toBe(false);
  });
});

// --- ArchitectureProfile Schema Tests ---

describe("ArchitectureProfileSchema", () => {
  it("accepts a valid architecture profile", () => {
    const result = ArchitectureProfileSchema.safeParse(validArchProfile());
    expect(result.success).toBe(true);
  });

  it("rejects empty id", () => {
    const result = ArchitectureProfileSchema.safeParse({
      ...validArchProfile(),
      id: "",
    });
    expect(result.success).toBe(false);
  });

  it("rejects empty name", () => {
    const result = ArchitectureProfileSchema.safeParse({
      ...validArchProfile(),
      name: "",
    });
    expect(result.success).toBe(false);
  });

  it("rejects non-positive smCount", () => {
    const result = ArchitectureProfileSchema.safeParse({
      ...validArchProfile(),
      smCount: 0,
    });
    expect(result.success).toBe(false);
  });

  it("rejects negative sharedMemorySize", () => {
    const result = ArchitectureProfileSchema.safeParse({
      ...validArchProfile(),
      sharedMemorySize: -1,
    });
    expect(result.success).toBe(false);
  });

  it("accepts zero sharedMemorySize", () => {
    const result = ArchitectureProfileSchema.safeParse({
      ...validArchProfile(),
      sharedMemorySize: 0,
    });
    expect(result.success).toBe(true);
  });

  it("rejects non-positive memoryBandwidth", () => {
    const result = ArchitectureProfileSchema.safeParse({
      ...validArchProfile(),
      memoryBandwidth: 0,
    });
    expect(result.success).toBe(false);
  });
});

// --- KernelDefinition Schema Tests ---

describe("KernelDefinitionSchema", () => {
  it("accepts a valid kernel definition", () => {
    const result = KernelDefinitionSchema.safeParse(validKernel());
    expect(result.success).toBe(true);
  });

  it("rejects empty id", () => {
    const result = KernelDefinitionSchema.safeParse({
      ...validKernel(),
      id: "",
    });
    expect(result.success).toBe(false);
  });

  it("rejects empty instructions array", () => {
    const result = KernelDefinitionSchema.safeParse({
      ...validKernel(),
      instructions: [],
    });
    expect(result.success).toBe(false);
  });
});

// --- SimConfig Schema Tests ---

describe("SimConfigSchema", () => {
  it("accepts a valid sim config", () => {
    const result = SimConfigSchema.safeParse(validSimConfig());
    expect(result.success).toBe(true);
  });

  it("rejects missing kernel", () => {
    const config = validSimConfig();
    const { kernel: _, ...rest } = config;
    const result = SimConfigSchema.safeParse(rest);
    expect(result.success).toBe(false);
  });

  it("rejects missing launchParams", () => {
    const config = validSimConfig();
    const { launchParams: _, ...rest } = config;
    const result = SimConfigSchema.safeParse(rest);
    expect(result.success).toBe(false);
  });

  it("rejects missing architectureProfile", () => {
    const config = validSimConfig();
    const { architectureProfile: _, ...rest } = config;
    const result = SimConfigSchema.safeParse(rest);
    expect(result.success).toBe(false);
  });
});

// --- SerializedState Schema Tests ---

describe("SerializedStateSchema", () => {
  it("accepts a valid serialized state with just config", () => {
    const result = SerializedStateSchema.safeParse({
      version: 1,
      config: validSimConfig(),
    });
    expect(result.success).toBe(true);
  });

  it("accepts a valid serialized state with optional fields", () => {
    const result = SerializedStateSchema.safeParse({
      version: 1,
      config: validSimConfig(),
      playbackPosition: 42,
    });
    expect(result.success).toBe(true);
  });

  it("rejects invalid version number", () => {
    const result = SerializedStateSchema.safeParse({
      version: 2,
      config: validSimConfig(),
    });
    expect(result.success).toBe(false);
  });

  it("rejects negative playbackPosition", () => {
    const result = SerializedStateSchema.safeParse({
      version: 1,
      config: validSimConfig(),
      playbackPosition: -1,
    });
    expect(result.success).toBe(false);
  });
});

// --- validateSimConfig Utility Tests ---

describe("validateSimConfig", () => {
  it("returns ok:true for valid config", () => {
    const result = validateSimConfig(validSimConfig());
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.kernel.id).toBe("vec-add");
    }
  });

  it("returns ok:false with errors for invalid config", () => {
    const result = validateSimConfig({});
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.length).toBeGreaterThan(0);
      expect(result.errors[0]).toHaveProperty("field");
      expect(result.errors[0]).toHaveProperty("message");
      expect(result.errors[0]).toHaveProperty("code");
    }
  });

  it("provides field path in errors", () => {
    const config = {
      ...validSimConfig(),
      launchParams: { gridSize: 0, blockSize: 64 },
    };
    const result = validateSimConfig(config);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      const fieldPaths = result.errors.map((e) => e.field);
      expect(fieldPaths.some((f) => f.includes("launchParams"))).toBe(true);
    }
  });

  it("identifies constraint type for too-small values", () => {
    const config = {
      ...validSimConfig(),
      launchParams: { gridSize: 0, blockSize: 64 },
    };
    const result = validateSimConfig(config);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      const gridError = result.errors.find((e) =>
        e.field.includes("gridSize")
      );
      expect(gridError?.constraint?.type).toBe("min");
    }
  });

  it("identifies constraint type for non-numeric inputs", () => {
    const result = validateSimConfig({
      kernel: "not-an-object",
      launchParams: validLaunchParams(),
      architectureProfile: validArchProfile(),
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      const kernelError = result.errors.find((e) => e.field === "kernel");
      expect(kernelError?.constraint?.type).toBe("type");
    }
  });
});

// --- validateLaunchParams Utility Tests ---

describe("validateLaunchParams", () => {
  it("returns ok:true for valid params without architecture check", () => {
    const result = validateLaunchParams({ gridSize: 128, blockSize: 256 });
    expect(result.ok).toBe(true);
  });

  it("returns ok:false when blockSize exceeds architecture maxThreadsPerBlock", () => {
    const result = validateLaunchParams(
      { gridSize: 128, blockSize: 1024 },
      { maxThreadsPerBlock: 512 }
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors[0].field).toBe("blockSize");
      expect(result.errors[0].code).toBe("architecture_limit_exceeded");
      expect(result.errors[0].constraint?.type).toBe("max");
      expect(result.errors[0].constraint?.value).toBe(512);
    }
  });

  it("returns ok:true when blockSize is within architecture limits", () => {
    const result = validateLaunchParams(
      { gridSize: 128, blockSize: 256 },
      { maxThreadsPerBlock: 1024 }
    );
    expect(result.ok).toBe(true);
  });

  it("returns validation errors for invalid params before architecture check", () => {
    const result = validateLaunchParams(
      { gridSize: -1, blockSize: 33 },
      { maxThreadsPerBlock: 1024 }
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.length).toBeGreaterThan(0);
    }
  });
});
