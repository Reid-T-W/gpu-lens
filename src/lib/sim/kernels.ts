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
    } satisfies Instruction,
  ],
};

/**
 * Returns all available kernel definitions for the simulation.
 * MVP scope: only Vector Addition is available.
 */
export function getAvailableKernels(): KernelDefinition[] {
  return [VECTOR_ADDITION_KERNEL];
}
