// Learning Path: 20 progressive lessons linking GPU concepts to interactive simulations
// Each lesson provides conceptual explanation, key terms, and a linked simulation/experiment.

import type { SimConfig } from "../sim/types";

/**
 * A single lesson in the Learning Path curriculum.
 */
export interface Lesson {
  /** Unique lesson identifier (1-20). */
  id: number;
  /** Lesson title displayed in the learning path UI. */
  title: string;
  /** Conceptual explanation in markdown (2-4 paragraphs). */
  conceptExplanation: string;
  /** 3-10 key terms from the Glossary relevant to this lesson. */
  keyTerms: string[];
  /** ID of the linked simulation or guided experiment. */
  linkedSimulation: string;
  /** Pre-configured simulation parameters appropriate for this lesson. */
  preConfiguredParams: Partial<SimConfig>;
  /** ID of the prerequisite lesson, or null if this is the first lesson. */
  prerequisiteId: number | null;
}

/**
 * The complete 20-lesson curriculum for GPU Explorer.
 * Lessons progress from basic GPU concepts through memory hierarchy,
 * execution patterns, performance analysis, and optimization.
 */
export const LESSONS: Lesson[] = [
  // --- PART 1: GPU Fundamentals (Lessons 1-5) ---
  {
    id: 1,
    title: "What is a GPU Thread?",
    conceptExplanation: `A GPU thread is the smallest unit of execution on a graphics processing unit. Unlike CPU threads, GPU threads are extremely lightweight — a single GPU can manage thousands of threads simultaneously with minimal overhead.

Each thread has its own set of registers and a program counter that tracks which instruction it is currently executing. Threads perform the actual computation: loading data from memory, executing arithmetic operations, and storing results.

In GPU programming, you write a kernel function that defines what each thread does. When the kernel launches, the GPU creates thousands of threads, each running the same code but operating on different data. This is the essence of data parallelism.`,
    keyTerms: ["Thread", "Kernel", "Grid"],
    linkedSimulation: "memory-coalescing",
    preConfiguredParams: {
      launchParams: { gridSize: 1, blockSize: 32 },
    },
    prerequisiteId: null,
  },
  {
    id: 2,
    title: "Warps: Groups of 32 Threads",
    conceptExplanation: `A warp is a group of 32 threads that execute together in lockstep on the GPU hardware. The warp is the fundamental scheduling unit — the GPU's warp scheduler picks entire warps for execution, not individual threads.

All 32 threads in a warp execute the same instruction at the same time. This is called SIMT (Single Instruction, Multiple Threads) execution. When you launch a kernel with 256 threads, the GPU organizes them into 8 warps of 32 threads each.

Understanding warps is crucial because many performance characteristics — memory coalescing, divergence costs, and bank conflicts — operate at the warp level. Thinking in terms of warps rather than individual threads is key to writing efficient GPU code.`,
    keyTerms: ["Warp", "Thread", "Warp_Scheduler"],
    linkedSimulation: "warp-divergence",
    preConfiguredParams: {
      launchParams: { gridSize: 1, blockSize: 32 },
    },
    prerequisiteId: 1,
  },
  {
    id: 3,
    title: "Thread Blocks: Cooperative Thread Groups",
    conceptExplanation: `A thread block (or simply "block") is a group of threads that can cooperate with each other through shared memory and synchronization barriers. Blocks are assigned to a single Streaming Multiprocessor (SM) for execution.

Blocks can contain from 32 to 1024 threads (in multiples of 32). All threads within a block have access to the same shared memory space and can synchronize using barrier instructions. However, threads in different blocks cannot directly communicate.

When you configure a kernel launch, you choose the block size based on the work decomposition. Larger blocks allow more threads to share data, but consume more resources per SM, potentially limiting how many blocks can run concurrently.`,
    keyTerms: ["Block", "Thread", "SM (Streaming Multiprocessor)", "Warp"],
    linkedSimulation: "occupancy",
    preConfiguredParams: {
      launchParams: { gridSize: 2, blockSize: 128 },
    },
    prerequisiteId: 2,
  },
  {
    id: 4,
    title: "The Grid: All Blocks Together",
    conceptExplanation: `The grid is the top-level execution domain that encompasses all thread blocks launched by a kernel. When you launch a kernel, you specify both the grid size (number of blocks) and the block size (threads per block). Together, these determine the total number of threads.

For example, launching a grid of 256 blocks with 128 threads per block creates 32,768 threads total. The GPU distributes these blocks across available SMs for execution. Blocks within a grid are independent and can execute in any order.

This independence is what allows GPUs to scale: a GPU with more SMs can execute more blocks simultaneously, completing the grid faster without any changes to the code. The programmer specifies the total work; the hardware decides how to partition it across available resources.`,
    keyTerms: ["Grid", "Block", "Kernel", "SM (Streaming Multiprocessor)"],
    linkedSimulation: "memory-coalescing",
    preConfiguredParams: {
      launchParams: { gridSize: 8, blockSize: 128 },
    },
    prerequisiteId: 3,
  },
  {
    id: 5,
    title: "The Streaming Multiprocessor (SM)",
    conceptExplanation: `The Streaming Multiprocessor (SM) is the GPU's processing unit. Each SM contains warp schedulers, execution units, a register file, shared memory, and L1 cache. Multiple warps from one or more blocks reside on an SM simultaneously.

The SM's warp scheduler selects eligible warps for execution each clock cycle. When one warp is stalled waiting for data from memory, the scheduler can instantly switch to another ready warp — this is called latency hiding and is central to GPU performance.

The number of SMs determines the GPU's raw parallel capacity. A GPU with 4 SMs can execute fewer blocks simultaneously than one with 128 SMs. However, each SM has finite resources (registers, shared memory), so the number of warps that can be active on an SM depends on resource usage per thread and block.`,
    keyTerms: ["SM (Streaming Multiprocessor)", "Warp_Scheduler", "Memory_Hierarchy", "Block", "Warp"],
    linkedSimulation: "occupancy",
    preConfiguredParams: {
      launchParams: { gridSize: 4, blockSize: 256 },
    },
    prerequisiteId: 4,
  },

  // --- PART 2: Memory Hierarchy (Lessons 6-10) ---
  {
    id: 6,
    title: "GPU Memory Hierarchy Overview",
    conceptExplanation: `GPU memory is organized in a hierarchy from fast-but-small to slow-but-large. At the top are registers (fastest, private to each thread), followed by L1 cache and shared memory (fast, shared within a block), L2 cache (medium speed, shared across all SMs), and finally VRAM/global memory (slowest, accessible by all threads).

Each level of the hierarchy trades off capacity for speed. Registers can be accessed in a single clock cycle, while a global memory access may take hundreds of cycles. The performance of your kernel often depends more on memory access patterns than on computation.

Understanding the memory hierarchy is essential because GPU threads spend most of their time waiting for data. Efficient programs minimize slow global memory accesses by using caches and shared memory effectively, and by ensuring that when global memory is accessed, it's done in patterns the hardware can optimize.`,
    keyTerms: ["Memory_Hierarchy", "SM (Streaming Multiprocessor)", "Thread", "Block"],
    linkedSimulation: "memory-coalescing",
    preConfiguredParams: {
      launchParams: { gridSize: 4, blockSize: 128 },
    },
    prerequisiteId: 5,
  },
  {
    id: 7,
    title: "Global Memory and VRAM",
    conceptExplanation: `Global memory (VRAM) is the largest memory space on the GPU, typically ranging from several to tens of gigabytes. It's accessible by all threads across all blocks, making it the primary means of passing data to and from the GPU.

However, global memory is also the slowest level in the hierarchy. A single access can take 400-600 clock cycles to complete. During this time, the warp is stalled and cannot execute further instructions until the data arrives (unless the scheduler switches to another warp).

The key to efficient global memory usage is access pattern optimization. When threads in a warp access consecutive memory addresses, the hardware can combine (coalesce) multiple thread requests into a single memory transaction, dramatically reducing the effective latency per thread.`,
    keyTerms: ["Memory_Hierarchy", "Coalescing_Analyzer", "Warp", "Thread"],
    linkedSimulation: "memory-coalescing",
    preConfiguredParams: {
      launchParams: { gridSize: 4, blockSize: 128 },
    },
    prerequisiteId: 6,
  },
  {
    id: 8,
    title: "Memory Coalescing: Efficient Access Patterns",
    conceptExplanation: `Memory coalescing is the hardware mechanism that combines multiple thread memory requests into fewer memory transactions. When 32 threads in a warp access consecutive 4-byte addresses, the hardware can satisfy all 32 requests with a single 128-byte transaction.

A fully coalesced access achieves maximum memory bandwidth utilization — one transaction serves all threads. In contrast, a completely scattered access pattern might require up to 32 separate transactions, reducing effective bandwidth by 32x.

The coalescing analyzer computes efficiency as the ratio of minimum possible transactions to actual transactions. Sequential access (stride-1) achieves 100% efficiency. Strided access reduces efficiency proportionally — stride-2 yields ~50% efficiency, and random access typically yields very low efficiency.`,
    keyTerms: ["Coalescing_Analyzer", "Warp", "Thread", "Memory_Hierarchy"],
    linkedSimulation: "memory-coalescing",
    preConfiguredParams: {
      launchParams: { gridSize: 4, blockSize: 128 },
    },
    prerequisiteId: 7,
  },
  {
    id: 9,
    title: "L1 and L2 Cache Behavior",
    conceptExplanation: `Caches sit between the processor and main memory, automatically storing recently accessed data for fast reuse. The L1 cache is private to each SM and very fast (a few cycles latency). The L2 cache is shared across all SMs and slightly slower.

When a memory access hits in the cache (the data is already there), it returns almost immediately. When it misses, the request must travel to the next level of the hierarchy — L1 misses go to L2, and L2 misses go to global memory. Each miss adds significant latency.

Cache behavior depends on spatial and temporal locality. Spatial locality means accessing addresses near recently accessed ones (good for sequential access). Temporal locality means re-accessing the same data soon after the first access. Kernels with good locality patterns enjoy high cache hit rates and much better performance.`,
    keyTerms: ["Memory_Hierarchy", "SM (Streaming Multiprocessor)", "Coalescing_Analyzer"],
    linkedSimulation: "memory-coalescing",
    preConfiguredParams: {
      launchParams: { gridSize: 2, blockSize: 256 },
    },
    prerequisiteId: 8,
  },
  {
    id: 10,
    title: "Shared Memory Fundamentals",
    conceptExplanation: `Shared memory is a fast, programmer-managed memory space that is shared among all threads within a block. Unlike caches which are automatic, shared memory requires explicit loads and stores by the programmer, giving full control over data placement.

Shared memory is organized into 32 banks, each capable of servicing one request per clock cycle. When threads in a warp access different banks simultaneously, all accesses complete in a single cycle. This makes shared memory ideal for data that is reused by multiple threads within a block.

The typical usage pattern is: load data from slow global memory into shared memory, synchronize to ensure all threads have finished loading, then have threads read from fast shared memory. This is especially beneficial for algorithms like matrix multiplication where the same data elements are used by multiple threads.`,
    keyTerms: ["Bank_Conflict_Analyzer", "Block", "Thread", "Warp", "Memory_Hierarchy"],
    linkedSimulation: "bank-conflicts",
    preConfiguredParams: {
      launchParams: { gridSize: 2, blockSize: 128 },
    },
    prerequisiteId: 9,
  },

  // --- PART 3: Execution Patterns (Lessons 11-15) ---
  {
    id: 11,
    title: "Shared Memory Bank Conflicts",
    conceptExplanation: `A bank conflict occurs when two or more threads in a warp attempt to access different addresses within the same shared memory bank simultaneously. Since each bank can only service one address per cycle, conflicting accesses are serialized, increasing latency.

The conflict degree (N-way) indicates the maximum number of threads accessing the same bank. A 2-way conflict doubles the access time; a 32-way conflict makes it 32 times slower. The ideal pattern is conflict-free: all 32 threads access 32 different banks.

There is one important exception: when all threads access the exact same address (broadcast), the hardware can satisfy all requests in a single cycle with no conflict penalty. Understanding bank mapping (bank = address % 32) is essential for designing conflict-free access patterns.`,
    keyTerms: ["Bank_Conflict_Analyzer", "Warp", "Thread", "SM (Streaming Multiprocessor)"],
    linkedSimulation: "bank-conflicts",
    preConfiguredParams: {
      launchParams: { gridSize: 2, blockSize: 128 },
    },
    prerequisiteId: 10,
  },
  {
    id: 12,
    title: "Warp Divergence: When Threads Disagree",
    conceptExplanation: `Warp divergence occurs when threads within a warp take different paths at a branch instruction. Since all threads in a warp must execute in lockstep, the hardware executes both paths sequentially — first the "taken" path with some threads masked off, then the "not-taken" path with the other threads masked.

The cost of divergence is wasted instruction slots. If a warp diverges into two groups of 16 threads each, every instruction executed by one group wastes 16 thread slots that could have been doing useful work. The divergence detector identifies branches and computes active masks for each path.

Divergence is eliminated when all 32 threads in a warp take the same branch direction. This happens naturally when branch conditions depend on warp-uniform values (same for all threads in the warp). Writing branch-free code or ensuring warp-uniform branching is a key GPU optimization technique.`,
    keyTerms: ["Divergence_Detector", "Warp", "Thread", "Warp_Scheduler"],
    linkedSimulation: "warp-divergence",
    preConfiguredParams: {
      launchParams: { gridSize: 2, blockSize: 128 },
    },
    prerequisiteId: 11,
  },
  {
    id: 13,
    title: "Active Masks and Thread Masking",
    conceptExplanation: `An active mask is a 32-bit value where each bit indicates whether the corresponding thread in a warp is active (executing) or masked (idle). When divergence occurs, the warp executes with partial active masks — some threads participate while others wait.

The active mask determines which thread lanes perform the instruction and which are effectively no-ops. When a branch diverges, the original active mask is split into two complementary masks: one for the "then" path and one for the "else" path. Their bitwise OR equals the original mask — no threads are created or destroyed.

After both divergent paths complete, threads reconverge at a reconvergence point and the full active mask is restored. The total wasted instruction slots equals the sum of (32 - popcount(mask)) across all diverged instruction executions.`,
    keyTerms: ["Divergence_Detector", "Warp", "Thread"],
    linkedSimulation: "warp-divergence",
    preConfiguredParams: {
      launchParams: { gridSize: 1, blockSize: 256 },
    },
    prerequisiteId: 12,
  },
  {
    id: 14,
    title: "Warp Scheduling and Latency Hiding",
    conceptExplanation: `The warp scheduler is responsible for selecting which warp to execute each clock cycle. An SM typically has multiple warp schedulers that can issue instructions from different warps simultaneously. The key insight is that when one warp stalls (waiting for memory), another ready warp can immediately take its place.

This latency hiding mechanism is the GPU's primary strategy for dealing with slow memory access. If enough warps are available on an SM, the scheduler can always find a ready warp to execute, completely hiding the memory latency behind useful computation from other warps.

The effectiveness of latency hiding depends on occupancy — the ratio of active warps to maximum possible warps on an SM. Higher occupancy means more warps available to hide latency. However, too many warps competing for the same resources (registers, shared memory) can reduce performance through increased cache pressure.`,
    keyTerms: ["Warp_Scheduler", "Warp", "SM (Streaming Multiprocessor)", "Occupancy_Calculator"],
    linkedSimulation: "occupancy",
    preConfiguredParams: {
      launchParams: { gridSize: 4, blockSize: 128 },
    },
    prerequisiteId: 13,
  },
  {
    id: 15,
    title: "Synchronization Barriers",
    conceptExplanation: `A synchronization barrier (__syncthreads) forces all threads in a block to wait until every thread reaches the barrier before any can proceed. This is essential when threads need to read data that other threads in the block have written to shared memory.

Without synchronization, a thread might read from shared memory before another thread has finished writing, causing race conditions and incorrect results. The barrier ensures that all writes complete before any subsequent reads begin.

Barriers only synchronize within a block — there is no built-in mechanism to synchronize across blocks. This is why blocks are designed to be independent. Overusing barriers can reduce performance because all warps in the block must reach the barrier before execution continues, creating a serialization point.`,
    keyTerms: ["Block", "Thread", "Warp", "SM (Streaming Multiprocessor)"],
    linkedSimulation: "bank-conflicts",
    preConfiguredParams: {
      launchParams: { gridSize: 2, blockSize: 256 },
    },
    prerequisiteId: 14,
  },

  // --- PART 4: Performance and Optimization (Lessons 16-20) ---
  {
    id: 16,
    title: "Occupancy: Resource Utilization",
    conceptExplanation: `Occupancy measures how well an SM's warp capacity is utilized. It's defined as the ratio of active warps to the maximum number of warps an SM can support. Higher occupancy generally means better latency hiding capability.

Occupancy is limited by three resources: registers per thread, shared memory per block, and block size. Each resource imposes an independent limit on how many warps can be active. The actual occupancy is determined by the most restrictive resource (the limiting factor).

For example, if a kernel uses 64 registers per thread on an SM with 65,536 registers and max 48 warps: each warp needs 64 × 32 = 2048 registers, so the SM can host 65536/2048 = 32 warps. If the block-size limit allows 48 warps, registers become the limiting factor at 32/48 = 67% occupancy.`,
    keyTerms: ["Occupancy_Calculator", "SM (Streaming Multiprocessor)", "Warp", "Block", "Warp_Scheduler"],
    linkedSimulation: "occupancy",
    preConfiguredParams: {
      launchParams: { gridSize: 8, blockSize: 256 },
    },
    prerequisiteId: 15,
  },
  {
    id: 17,
    title: "Register Pressure and Spilling",
    conceptExplanation: `Each thread has a private set of registers for storing intermediate values during computation. The register file is a finite resource shared among all active warps on an SM. When a kernel uses more registers per thread, fewer warps can be simultaneously active.

Register pressure refers to the competition for register file space. High register usage per thread reduces occupancy because the register file can support fewer concurrent warps. This creates a tension between kernel complexity (needing more registers) and parallelism (needing more warps).

When register demand exceeds available registers, the compiler may "spill" registers to local memory (which is actually global memory). Register spilling converts fast register accesses into slow memory accesses, potentially devastating performance. Balancing register usage against occupancy requirements is a key optimization challenge.`,
    keyTerms: ["Occupancy_Calculator", "SM (Streaming Multiprocessor)", "Thread", "Memory_Hierarchy"],
    linkedSimulation: "occupancy",
    preConfiguredParams: {
      launchParams: { gridSize: 4, blockSize: 128 },
    },
    prerequisiteId: 16,
  },
  {
    id: 18,
    title: "Arithmetic Intensity and the Roofline Model",
    conceptExplanation: `Arithmetic intensity is the ratio of computation (floating-point operations) to data movement (bytes transferred from memory). It characterizes how much work a kernel does per byte of data it moves. A kernel with high arithmetic intensity does many operations per byte; a kernel with low intensity moves lots of data but does little computation.

The roofline model plots achievable performance against arithmetic intensity. There are two ceilings: the peak compute rate (horizontal line) and the peak memory bandwidth (sloped line). A kernel's maximum achievable performance is the lower of these two limits at its arithmetic intensity.

The ridge point — where the two ceilings meet — marks the transition from memory-bound to compute-bound behavior. Kernels below the ridge point are memory-bound (limited by how fast data can be fetched). Kernels above it are compute-bound (limited by raw computation speed). Understanding which regime your kernel falls into guides optimization strategy.`,
    keyTerms: ["Memory_Hierarchy", "Architecture_Profile", "Kernel", "SM (Streaming Multiprocessor)"],
    linkedSimulation: "arithmetic-intensity",
    preConfiguredParams: {
      launchParams: { gridSize: 8, blockSize: 256 },
    },
    prerequisiteId: 17,
  },
  {
    id: 19,
    title: "Performance Bottleneck Analysis",
    conceptExplanation: `Performance bottleneck analysis examines simulation event logs to identify what is limiting kernel performance. A bottleneck is any single issue that accounts for more than 15% of total execution time or causes more than 30% throughput deviation from peak performance.

Common GPU bottlenecks include: memory bandwidth saturation (too many global memory accesses), warp divergence (threads taking different paths), bank conflicts (serialized shared memory accesses), low occupancy (insufficient warps to hide latency), and instruction bottlenecks (too many dependent operations in sequence).

The diagnostic process ranks identified issues by severity and provides specific optimization suggestions. For example, if memory coalescing inefficiency accounts for 40% of execution time, the suggestion might be to restructure data layout for sequential access. Understanding bottleneck hierarchy helps prioritize optimization efforts.`,
    keyTerms: ["Simulation_Engine", "Event_Log", "Coalescing_Analyzer", "Divergence_Detector", "Bank_Conflict_Analyzer", "Occupancy_Calculator"],
    linkedSimulation: "memory-coalescing",
    preConfiguredParams: {
      launchParams: { gridSize: 16, blockSize: 256 },
    },
    prerequisiteId: 18,
  },
  {
    id: 20,
    title: "Optimization Strategies: Putting It All Together",
    conceptExplanation: `GPU optimization is the practice of applying all the concepts learned throughout this course to maximize kernel performance. The first step is always to identify the bottleneck — is the kernel memory-bound or compute-bound? The answer determines which optimizations will be most effective.

For memory-bound kernels, focus on: ensuring coalesced access patterns, using shared memory to reduce global memory traffic, maximizing cache utilization through spatial locality, and achieving sufficient occupancy for latency hiding. For compute-bound kernels, focus on: reducing instruction count, increasing instruction-level parallelism, and using specialized hardware (like tensor cores) where available.

The optimization workflow follows a cycle: profile to identify bottlenecks, apply targeted optimizations, measure improvement, and repeat. Architecture comparison helps understand how your kernel will perform across different GPU generations and guides portable optimization decisions.`,
    keyTerms: ["Guided_Experiment", "Architecture_Profile", "Coalescing_Analyzer", "Divergence_Detector", "Bank_Conflict_Analyzer", "Occupancy_Calculator", "Memory_Hierarchy"],
    linkedSimulation: "arithmetic-intensity",
    preConfiguredParams: {
      launchParams: { gridSize: 16, blockSize: 256 },
    },
    prerequisiteId: 19,
  },
];
