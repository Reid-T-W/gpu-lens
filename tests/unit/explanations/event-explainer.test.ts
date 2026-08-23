/**
 * Unit tests for event-explainer.ts
 * Validates that SimEvents are converted into plain-language sentences
 * using Glossary-defined terms.
 *
 * Requirements: 15.1, 15.3
 */

import { describe, it, expect } from "vitest";
import {
  explainEvent,
  getEventTypeLabel,
  getEventTypeColor,
} from "@/lib/explanations/event-explainer";
import type { SimEvent } from "@/lib/sim/events";

describe("explainEvent", () => {
  it("explains an instruction_issue event", () => {
    const event: SimEvent = {
      id: 1,
      type: "instruction_issue",
      cycle: 5,
      componentId: "sm-0-warp-2",
      details: {
        warpId: 2,
        instruction: {
          index: 0,
          opcode: "LOAD",
          operands: [],
          isBranch: false,
        },
        activeMask: 0xffffffff, // all 32 threads active
      },
    };

    const result = explainEvent(event);
    expect(result).toBe(
      "Warp 2 issued a LOAD instruction with 32 active threads at cycle 5."
    );
  });

  it("explains a memory_request event with coalesced access", () => {
    const event: SimEvent = {
      id: 2,
      type: "memory_request",
      cycle: 10,
      componentId: "sm-0-warp-1",
      details: {
        warpId: 1,
        addresses: [0x1000],
        transactionCount: 1,
        isCoalesced: true,
        level: "l1",
        activeMask: 0xFFFFFFFF,
      },
    };

    const result = explainEvent(event);
    expect(result).toBe(
      "Warp 1 made a coalesced memory request to L1 Cache (32 active lanes, 1 transaction) at cycle 10."
    );
  });

  it("explains a memory_request event with non-coalesced access", () => {
    const event: SimEvent = {
      id: 3,
      type: "memory_request",
      cycle: 12,
      componentId: "sm-0-warp-0",
      details: {
        warpId: 0,
        addresses: [0x1000, 0x2000, 0x3000],
        transactionCount: 4,
        isCoalesced: false,
        level: "vram",
        activeMask: 0xFFFFFFFF,
      },
    };

    const result = explainEvent(event);
    expect(result).toBe(
      "Warp 0 made a non-coalesced memory request to VRAM (32 active lanes, 4 transactions) at cycle 12."
    );
  });

  it("explains a cache_hit event", () => {
    const event: SimEvent = {
      id: 4,
      type: "cache_hit",
      cycle: 15,
      componentId: "l1-cache",
      details: {
        level: "l1",
        lineIndex: 7,
        isHit: true,
        evictionPolicy: "LRU",
        activeMask: 0xFFFFFFFF,
      },
    };

    const result = explainEvent(event);
    expect(result).toBe("L1 Cache hit on line 7 at cycle 15.");
  });

  it("explains a cache_miss event", () => {
    const event: SimEvent = {
      id: 5,
      type: "cache_miss",
      cycle: 16,
      componentId: "l2-cache",
      details: {
        level: "l2",
        lineIndex: 12,
        isHit: false,
        evictionPolicy: "LRU",
        activeMask: 0xFFFFFFFF,
      },
    };

    const result = explainEvent(event);
    expect(result).toBe(
      "L2 Cache miss on line 12, fetching data from the next Memory Hierarchy level at cycle 16."
    );
  });

  it("explains a cache_eviction event", () => {
    const event: SimEvent = {
      id: 6,
      type: "cache_eviction",
      cycle: 20,
      componentId: "l1-cache",
      details: {
        level: "l1",
        lineIndex: 3,
        isHit: false,
        evictedLine: 5,
        evictionPolicy: "LRU",
        activeMask: 0xFFFFFFFF,
      },
    };

    const result = explainEvent(event);
    expect(result).toBe(
      "L1 Cache evicted line 5 using LRU policy at cycle 20."
    );
  });

  it("explains a warp_stall event", () => {
    const event: SimEvent = {
      id: 7,
      type: "warp_stall",
      cycle: 25,
      componentId: "sm-0-warp-3",
      details: {
        warpId: 3,
        previousState: "executing",
        newState: "stalled",
        activeMask: 0xffffffff,
      },
    };

    const result = explainEvent(event);
    expect(result).toBe(
      "Warp 3 stalled, transitioning from executing to stalled at cycle 25."
    );
  });

  it("explains a warp_resume event", () => {
    const event: SimEvent = {
      id: 8,
      type: "warp_resume",
      cycle: 30,
      componentId: "sm-0-warp-3",
      details: {
        warpId: 3,
        previousState: "stalled",
        newState: "executing",
        activeMask: 0xffffffff,
      },
    };

    const result = explainEvent(event);
    expect(result).toBe(
      "Warp 3 resumed execution, transitioning from stalled to executing at cycle 30."
    );
  });

  it("explains a warp_diverge event with wasted slots", () => {
    const event: SimEvent = {
      id: 9,
      type: "warp_diverge",
      cycle: 35,
      componentId: "sm-0-warp-0",
      details: {
        warpId: 0,
        previousState: "executing",
        newState: "diverged",
        activeMask: 0x0000ffff, // 16 threads active
        wastedSlots: 16,
      },
    };

    const result = explainEvent(event);
    expect(result).toBe(
      "Warp 0 diverged: 0 threads take TRUE path, 16 take FALSE path \u2192 50% SIMD efficiency (cycle 35)."
    );
  });

  it("explains a warp_converge event", () => {
    const event: SimEvent = {
      id: 10,
      type: "warp_converge",
      cycle: 40,
      componentId: "sm-0-warp-0",
      details: {
        warpId: 0,
        previousState: "diverged",
        newState: "executing",
        activeMask: 0xffffffff, // all 32 threads active
      },
    };

    const result = explainEvent(event);
    expect(result).toBe(
      "Warp 0 converged with 32 threads rejoining execution at cycle 40."
    );
  });

  it("explains a sync_barrier event", () => {
    const event: SimEvent = {
      id: 11,
      type: "sync_barrier",
      cycle: 45,
      componentId: "block-0",
      details: {
        warpId: 0,
        previousState: "executing",
        newState: "stalled",
        activeMask: 0xffffffff,
      },
    };

    const result = explainEvent(event);
    expect(result).toBe(
      "Synchronization barrier reached at block-0 at cycle 45."
    );
  });

  it("explains a bank_conflict event", () => {
    const event: SimEvent = {
      id: 12,
      type: "bank_conflict",
      cycle: 50,
      componentId: "sm-0-shared-memory",
      details: {
        bankId: 4,
        conflictDegree: 4,
        accessingThreads: [0, 4, 8, 12],
        isBroadcast: false,
        activeMask: 0xFFFFFFFF,
      },
    };

    const result = explainEvent(event);
    expect(result).toBe(
      "Shared Memory bank 4 experienced a 4-way conflict with 4 threads at cycle 50."
    );
  });

  it("explains a bank_conflict broadcast event", () => {
    const event: SimEvent = {
      id: 13,
      type: "bank_conflict",
      cycle: 55,
      componentId: "sm-0-shared-memory",
      details: {
        bankId: 0,
        conflictDegree: 0,
        accessingThreads: Array.from({ length: 32 }, (_, i) => i),
        isBroadcast: true,
        activeMask: 0xFFFFFFFF,
      },
    };

    const result = explainEvent(event);
    expect(result).toBe(
      "Shared Memory bank 0 broadcast to 32 threads at cycle 55."
    );
  });

  it("explains a data_movement read event", () => {
    const event: SimEvent = {
      id: 14,
      type: "data_movement",
      cycle: 60,
      componentId: "memory-hierarchy",
      details: {
        source: "vram",
        destination: "l2",
        bytes: 128,
        direction: "read",
        activeMask: 0xFFFFFFFF,
      },
    };

    const result = explainEvent(event);
    expect(result).toBe(
      "Data read of 128 bytes moved from VRAM to L2 Cache at cycle 60."
    );
  });

  it("explains a data_movement write event", () => {
    const event: SimEvent = {
      id: 15,
      type: "data_movement",
      cycle: 65,
      componentId: "memory-hierarchy",
      details: {
        source: "register",
        destination: "l1",
        bytes: 4,
        direction: "write",
        activeMask: 0xFFFFFFFF,
      },
    };

    const result = explainEvent(event);
    expect(result).toBe(
      "Data write of 4 bytes moved from Register File to L1 Cache at cycle 65."
    );
  });
});

describe("getEventTypeLabel", () => {
  it("returns correct labels for all event types", () => {
    expect(getEventTypeLabel("instruction_issue")).toBe("Instruction");
    expect(getEventTypeLabel("memory_request")).toBe("Memory");
    expect(getEventTypeLabel("cache_hit")).toBe("Cache Hit");
    expect(getEventTypeLabel("cache_miss")).toBe("Cache Miss");
    expect(getEventTypeLabel("cache_eviction")).toBe("Eviction");
    expect(getEventTypeLabel("warp_stall")).toBe("Stall");
    expect(getEventTypeLabel("warp_resume")).toBe("Resume");
    expect(getEventTypeLabel("warp_diverge")).toBe("Diverge");
    expect(getEventTypeLabel("warp_converge")).toBe("Converge");
    expect(getEventTypeLabel("sync_barrier")).toBe("Sync");
    expect(getEventTypeLabel("bank_conflict")).toBe("Conflict");
    expect(getEventTypeLabel("data_movement")).toBe("Data Move");
    expect(getEventTypeLabel("register_write")).toBe("Reg Write");
    expect(getEventTypeLabel("register_read")).toBe("Reg Read");
    expect(getEventTypeLabel("alu_execute")).toBe("ALU");
  });
});

describe("getEventTypeColor", () => {
  it("returns a non-empty class string for all event types", () => {
    const types = [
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
    ] as const;

    for (const type of types) {
      const color = getEventTypeColor(type);
      expect(color).toBeTruthy();
      expect(color.length).toBeGreaterThan(0);
    }
  });
});
