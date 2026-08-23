// Kernel definitions for GPU Explorer simulation
// MVP: Vector Addition kernel (C[i] = A[i] + B[i])

import type { KernelDefinition, Instruction, Operand } from "./types";

/**
 * Vector Addition kernel: C[i] = A[i] + B[i]
 *
 * Each thread loads one element from vectors A and B,
 * adds them, and stores the result in vector C.
 *
 * Register usage:
 *   R0 = A[tid] (loaded from global memory)
 *   R1 = B[tid] (loaded from global memory)
 *   R2 = R0 + R1 (result of addition)
 *
 * Memory layout (base registers represent array base pointers):
 *   Base register 0 = pointer to vector A
 *   Base register 1 = pointer to vector B
 *   Base register 2 = pointer to vector C
 *   Offset = tid * sizeof(float) (thread-specific offset)
 */
export const VECTOR_ADDITION_KERNEL: KernelDefinition = {
  id: "vector-addition",
  name: "Vector Addition",
  source: [
    "// Vector Addition: C[i] = A[i] + B[i]",
    "__global__ void vectorAdd(float* A, float* B, float* C, int N) {",
    "    int tid = blockIdx.x * blockDim.x + threadIdx.x;",
    "    if (tid < N) {",
    "        float a = A[tid];   // LOAD from global memory",
    "        float b = B[tid];   // LOAD from global memory",
    "        float c = a + b;    // ADD",
    "        C[tid] = c;         // STORE to global memory",
    "    }",
    "}",
  ].join("\n"),
  instructions: [
    // Instruction 0: LOAD A[tid] → R0
    {
      index: 0,
      opcode: "LOAD",
      operands: [
        { type: "register", index: 0 } as Operand,       // destination: R0
        { type: "memory", baseRegister: 0, offset: 0 } as Operand, // source: A[tid]
      ],
      isBranch: false,
      sourceLine: 4, // "float a = A[tid];   // LOAD from global memory"
    } satisfies Instruction,

    // Instruction 1: LOAD B[tid] → R1
    {
      index: 1,
      opcode: "LOAD",
      operands: [
        { type: "register", index: 1 } as Operand,       // destination: R1
        { type: "memory", baseRegister: 1, offset: 0 } as Operand, // source: B[tid]
      ],
      isBranch: false,
      sourceLine: 5, // "float b = B[tid];   // LOAD from global memory"
    } satisfies Instruction,

    // Instruction 2: ADD R0, R1 → R2
    {
      index: 2,
      opcode: "ADD",
      operands: [
        { type: "register", index: 2 } as Operand,       // destination: R2
        { type: "register", index: 0 } as Operand,       // source: R0
        { type: "register", index: 1 } as Operand,       // source: R1
      ],
      isBranch: false,
      sourceLine: 6, // "float c = a + b;    // ADD"
    } satisfies Instruction,

    // Instruction 3: STORE R2 → C[tid]
    {
      index: 3,
      opcode: "STORE",
      operands: [
        { type: "memory", baseRegister: 2, offset: 0 } as Operand, // destination: C[tid]
        { type: "register", index: 2 } as Operand,       // source: R2
      ],
      isBranch: false,
      sourceLine: 7, // "C[tid] = c;         // STORE to global memory"
    } satisfies Instruction,
  ],
};

/**
 * Divergent kernel: demonstrates warp divergence
 *
 * if (tid < 16) {
 *   C[tid] = A[tid] * 2.0f;  // Path A
 * } else {
 *   C[tid] = B[tid] + 1.0f;  // Path B
 * }
 * __syncthreads();
 */
export const DIVERGENT_KERNEL: KernelDefinition = {
  id: "divergent-kernel",
  name: "Divergent Kernel",
  source: [
    "__global__ void divergentKernel(float* A, float* B, float* C) {",
    "    int tid = threadIdx.x;",
    "    if (tid < 16) {",
    "        C[tid] = A[tid] * 2.0f;",
    "    } else {",
    "        C[tid] = B[tid] + 1.0f;",
    "    }",
    "    __syncthreads();",
    "}",
  ].join("\n"),
  instructions: [
    // Instruction 0: BRANCH (divergent conditional)
    // The predicate reads `tid` (source line 1) and the branch itself is line 2.
    {
      index: 0,
      opcode: "BRANCH" as const,
      operands: [],
      isBranch: true,
      branchCondition: "threadId < 16",
      sourceLine: 2, // "if (tid < 16) {"
      pathBStartIndex: 4, // instruction index where Path B (FALSE path) begins
    } satisfies Instruction,

    // Instruction 1: LOAD A[tid] → R0 (Path A - only lanes 0-15)
    {
      index: 1,
      opcode: "LOAD" as const,
      operands: [
        { type: "register", index: 0 } as Operand,
        { type: "memory", baseRegister: 0, offset: 0 } as Operand,
      ],
      isBranch: false,
      sourceLine: 3, // "C[tid] = A[tid] * 2.0f;"
    } satisfies Instruction,

    // Instruction 2: MUL R0 * 2.0 → R2 (Path A - only lanes 0-15)
    {
      index: 2,
      opcode: "MUL" as const,
      operands: [
        { type: "register", index: 2 } as Operand,
        { type: "register", index: 0 } as Operand,
        { type: "immediate", value: 2.0 } as Operand,
      ],
      isBranch: false,
      sourceLine: 3, // "C[tid] = A[tid] * 2.0f;"
    } satisfies Instruction,

    // Instruction 3: STORE R2 → C[tid] (Path A store)
    {
      index: 3,
      opcode: "STORE" as const,
      operands: [
        { type: "memory", baseRegister: 2, offset: 0 } as Operand,
        { type: "register", index: 2 } as Operand,
      ],
      isBranch: false,
      sourceLine: 3, // "C[tid] = A[tid] * 2.0f;"
    } satisfies Instruction,

    // Instruction 4: LOAD B[tid] → R1 (Path B - only lanes 16-31)
    {
      index: 4,
      opcode: "LOAD" as const,
      operands: [
        { type: "register", index: 1 } as Operand,
        { type: "memory", baseRegister: 1, offset: 0 } as Operand,
      ],
      isBranch: false,
      sourceLine: 5, // "C[tid] = B[tid] + 1.0f;"
    } satisfies Instruction,

    // Instruction 5: ADD R1 + 1.0 → R2 (Path B)
    {
      index: 5,
      opcode: "ADD" as const,
      operands: [
        { type: "register", index: 2 } as Operand,
        { type: "register", index: 1 } as Operand,
        { type: "immediate", value: 1.0 } as Operand,
      ],
      isBranch: false,
      sourceLine: 5, // "C[tid] = B[tid] + 1.0f;"
    } satisfies Instruction,

    // Instruction 6: STORE R2 → C[tid] (Path B store)
    {
      index: 6,
      opcode: "STORE" as const,
      operands: [
        { type: "memory", baseRegister: 2, offset: 0 } as Operand,
        { type: "register", index: 2 } as Operand,
      ],
      isBranch: false,
      sourceLine: 5, // "C[tid] = B[tid] + 1.0f;"
    } satisfies Instruction,

    // Instruction 7: SYNC barrier
    {
      index: 7,
      opcode: "SYNC" as const,
      operands: [],
      isBranch: false,
      sourceLine: 7, // "__syncthreads();"
    } satisfies Instruction,
  ],
};

/**
 * Returns all available kernel definitions for the simulation.
 */
export function getAvailableKernels(): KernelDefinition[] {
  return [VECTOR_ADDITION_KERNEL, DIVERGENT_KERNEL];
}
