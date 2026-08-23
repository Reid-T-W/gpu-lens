/**
 * Zod validation schemas for GPU Explorer simulation configuration.
 * Provides complete validation chain from operands through full SimConfig,
 * plus a validateSimConfig utility returning structured errors.
 */

import { z } from "zod";

// --- Result Type ---

export type Result<T, E> =
  | { ok: true; data: T }
  | { ok: false; errors: E };

// --- Validation Error Interface ---

export interface ValidationError {
  field: string;
  message: string;
  code: string;
  constraint?: {
    type: "min" | "max" | "multiple" | "required" | "type";
    value: number | string;
  };
}

// --- Operand Schemas ---

export const RegisterOperandSchema = z.object({
  type: z.literal("register"),
  index: z.number().int().nonnegative(),
});

export const ImmediateOperandSchema = z.object({
  type: z.literal("immediate"),
  value: z.number(),
});

export const MemoryOperandSchema = z.object({
  type: z.literal("memory"),
  baseRegister: z.number().int().nonnegative(),
  offset: z.number().int(),
});

export const OperandSchema = z.discriminatedUnion("type", [
  RegisterOperandSchema,
  ImmediateOperandSchema,
  MemoryOperandSchema,
]);

// --- OpCode Schema ---

export const OpCodeSchema = z.enum([
  "LOAD",
  "STORE",
  "ADD",
  "MUL",
  "BRANCH",
  "SYNC",
  "NOP",
]);

// --- Instruction Schema ---

export const InstructionSchema = z.object({
  index: z.number().int().nonnegative(),
  opcode: OpCodeSchema,
  operands: z.array(OperandSchema),
  isBranch: z.boolean(),
  branchCondition: z.string().optional(),
});

// --- Kernel Definition Schema ---

export const KernelDefinitionSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  source: z.string().min(1),
  instructions: z.array(InstructionSchema).min(1),
});

// --- Launch Params Schema ---

export const LaunchParamsSchema = z.object({
  gridSize: z.number().int().min(1).max(65535),
  blockSize: z
    .number()
    .int()
    .min(32)
    .max(1024)
    .refine((v) => v % 32 === 0, {
      message: "Block size must be a multiple of 32",
    }),
});

// --- Architecture Profile Schema ---

export const ArchitectureProfileSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  smCount: z.number().int().positive(),
  warpSize: z.number().int().positive(),
  maxThreadsPerBlock: z.number().int().positive(),
  registerFileSize: z.number().positive(),
  sharedMemorySize: z.number().nonnegative(),
  l1CacheSize: z.number().positive(),
  l2CacheSize: z.number().positive(),
  memoryBandwidth: z.number().positive(),
  computeCapability: z.string().min(1),
  peakFlops: z.number().positive(),
  tags: z.record(z.enum(["universal", "vendor-specific"])),
});

// --- SimConfig Schema ---

export const SimConfigSchema = z.object({
  kernel: KernelDefinitionSchema,
  launchParams: LaunchParamsSchema,
  architectureProfile: ArchitectureProfileSchema,
});

// --- Event-related schemas for SerializedState ---

const SimEventTypeSchema = z.enum([
  "instruction_issue",
  "memory_request",
  "cache_hit",
  "cache_miss",
  "cache_eviction",
  "warp_stall",
  "warp_resume",
  "warp_diverge",
  "warp_converge",
  "sync_barrier",
  "bank_conflict",
  "data_movement",
  "register_write",
  "register_read",
  "alu_execute",
]);

const EventDetailsSchema = z.object({}).passthrough();

const SimEventSchema = z.object({
  id: z.number().int().nonnegative(),
  type: SimEventTypeSchema,
  cycle: z.number().int().nonnegative(),
  componentId: z.string(),
  details: EventDetailsSchema,
});

const EventLogSchema = z.object({
  events: z.array(SimEventSchema),
  totalCycles: z.number().int().nonnegative(),
  config: SimConfigSchema,
  checksum: z.string(),
});

// --- Serialized State Schema ---

export const SerializedStateSchema = z.object({
  version: z.literal(1),
  config: SimConfigSchema,
  eventLog: EventLogSchema.optional(),
  playbackPosition: z.number().int().nonnegative().optional(),
});

// --- Inferred Types ---

export type LaunchParamsInput = z.infer<typeof LaunchParamsSchema>;
export type ArchitectureProfileInput = z.infer<typeof ArchitectureProfileSchema>;
export type KernelDefinitionInput = z.infer<typeof KernelDefinitionSchema>;
export type SimConfigInput = z.infer<typeof SimConfigSchema>;
export type SerializedStateInput = z.infer<typeof SerializedStateSchema>;
export type InstructionInput = z.infer<typeof InstructionSchema>;
export type OperandInput = z.infer<typeof OperandSchema>;
export type OpCodeInput = z.infer<typeof OpCodeSchema>;

// --- Validate SimConfig Utility ---

/**
 * Validates an unknown input against the SimConfig schema.
 * Returns a Result type with either the validated config or structured ValidationErrors.
 */
export function validateSimConfig(
  input: unknown
): Result<SimConfigInput, ValidationError[]> {
  const result = SimConfigSchema.safeParse(input);

  if (result.success) {
    return { ok: true, data: result.data };
  }

  const errors: ValidationError[] = result.error.issues.map((issue) => {
    const field = issue.path.join(".");
    const error: ValidationError = {
      field,
      message: issue.message,
      code: issue.code,
    };

    // Add constraint details when applicable
    if (issue.code === "too_small") {
      error.constraint = {
        type: "min",
        value: issue.minimum as number,
      };
    } else if (issue.code === "too_big") {
      error.constraint = {
        type: "max",
        value: issue.maximum as number,
      };
    } else if (issue.code === "custom") {
      // Refinement failures (e.g., multiple of 32)
      error.constraint = {
        type: "multiple",
        value: 32,
      };
    } else if (issue.code === "invalid_type") {
      if (issue.received === "undefined") {
        error.constraint = {
          type: "required",
          value: issue.expected,
        };
      } else {
        error.constraint = {
          type: "type",
          value: issue.expected,
        };
      }
    }

    return error;
  });

  return { ok: false, errors };
}

/**
 * Validates launch parameters, optionally checking against architecture limits.
 * Returns a Result type with either validated params or structured ValidationErrors.
 */
export function validateLaunchParams(
  input: unknown,
  architectureProfile?: { maxThreadsPerBlock: number }
): Result<LaunchParamsInput, ValidationError[]> {
  const result = LaunchParamsSchema.safeParse(input);

  if (!result.success) {
    const errors: ValidationError[] = result.error.issues.map((issue) => {
      const field = issue.path.join(".");
      const error: ValidationError = {
        field,
        message: issue.message,
        code: issue.code,
      };

      if (issue.code === "too_small") {
        error.constraint = { type: "min", value: issue.minimum as number };
      } else if (issue.code === "too_big") {
        error.constraint = { type: "max", value: issue.maximum as number };
      } else if (issue.code === "custom") {
        error.constraint = { type: "multiple", value: 32 };
      } else if (issue.code === "invalid_type") {
        if (issue.received === "undefined") {
          error.constraint = { type: "required", value: issue.expected };
        } else {
          error.constraint = { type: "type", value: issue.expected };
        }
      }

      return error;
    });
    return { ok: false, errors };
  }

  // Check against architecture limits if provided
  if (architectureProfile) {
    const errors: ValidationError[] = [];
    if (result.data.blockSize > architectureProfile.maxThreadsPerBlock) {
      errors.push({
        field: "blockSize",
        message: `Block size ${result.data.blockSize} exceeds architecture limit of ${architectureProfile.maxThreadsPerBlock} max threads per block`,
        code: "architecture_limit_exceeded",
        constraint: {
          type: "max",
          value: architectureProfile.maxThreadsPerBlock,
        },
      });
    }
    if (errors.length > 0) {
      return { ok: false, errors };
    }
  }

  return { ok: true, data: result.data };
}
