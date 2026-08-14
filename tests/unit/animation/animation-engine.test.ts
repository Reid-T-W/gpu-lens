/**
 * Unit tests for AnimationEngine.
 * Tests: enqueue/tick, speed scaling, reduced motion, sequential queue,
 * concurrent animations, duration clamping, clear.
 *
 * Requirements: 22.1, 22.2, 22.3, 22.4, 22.5, 10.6
 */

import { describe, it, expect, beforeEach } from "vitest";
import {
  AnimationEngine,
  resetIdCounter,
  type EnqueueAnimationInput,
} from "@/lib/animation/animation-engine";

// --- Helpers ---

function makeDataMovement(
  overrides?: Partial<EnqueueAnimationInput>
): EnqueueAnimationInput {
  return {
    type: "data-movement",
    direction: "read",
    duration: 1000,
    source: "l2-cache",
    target: "l1-cache",
    eventId: 1,
    ...overrides,
  };
}

function makeStateChange(
  overrides?: Partial<EnqueueAnimationInput>
): EnqueueAnimationInput {
  return {
    type: "state-change",
    duration: 500,
    source: "warp-0",
    target: "warp-0",
    eventId: 2,
    ...overrides,
  };
}

// --- Tests ---

describe("AnimationEngine", () => {
  beforeEach(() => {
    resetIdCounter();
  });

  describe("enqueue and tick advances progress", () => {
    it("should enqueue an animation and advance progress on tick", () => {
      const engine = new AnimationEngine({ speed: 1 });
      engine.enqueue(makeDataMovement({ duration: 1000 }));

      // First tick at t=0 dequeues animation
      const active0 = engine.tick(0);
      expect(active0).toHaveLength(1);
      expect(active0[0].progress).toBe(0);
      expect(active0[0].startTime).toBe(0);

      // Tick at t=500 → progress should be 0.5
      const active500 = engine.tick(500);
      expect(active500).toHaveLength(1);
      expect(active500[0].progress).toBe(0.5);
      expect(active500[0].completed).toBe(false);

      // Tick at t=1000 → progress 1, completed, removed from active
      const active1000 = engine.tick(1000);
      expect(active1000).toHaveLength(0);
    });

    it("should return animation ID on enqueue", () => {
      const engine = new AnimationEngine();
      const id = engine.enqueue(makeDataMovement());
      expect(id).toMatch(/^anim_/);
    });
  });

  describe("speed scaling affects duration", () => {
    it("should halve effective duration at 2x speed", () => {
      const engine = new AnimationEngine({ speed: 2 });
      engine.enqueue(makeDataMovement({ duration: 1000 }));

      // Effective duration = 1000 / 2 = 500ms
      engine.tick(0);
      const at250 = engine.tick(250);
      expect(at250[0].progress).toBeCloseTo(0.5);

      // Completes at 500ms
      const at500 = engine.tick(500);
      expect(at500).toHaveLength(0);
    });

    it("should double effective duration at 0.5x speed", () => {
      const engine = new AnimationEngine({ speed: 0.5 });
      engine.enqueue(makeDataMovement({ duration: 1000 }));

      // Effective duration = 1000 / 0.5 = 2000ms
      engine.tick(0);
      const at1000 = engine.tick(1000);
      expect(at1000[0].progress).toBeCloseTo(0.5);
    });

    it("should update speed dynamically via setSpeed", () => {
      const engine = new AnimationEngine({ speed: 1 });
      expect(engine.getEffectiveDuration(1000)).toBe(1000);

      engine.setSpeed(4);
      expect(engine.getEffectiveDuration(1000)).toBe(250);
    });
  });

  describe("reduced motion makes animations instant", () => {
    it("should complete animation instantly when reducedMotion is true", () => {
      const engine = new AnimationEngine({ reducedMotion: true });
      engine.enqueue(makeDataMovement({ duration: 2000 }));

      // Tick at any time completes the animation immediately
      const active = engine.tick(0);
      expect(active).toHaveLength(0); // completed and removed
    });

    it("should return 0 for getEffectiveDuration when reducedMotion is true", () => {
      const engine = new AnimationEngine({ reducedMotion: true });
      expect(engine.getEffectiveDuration(1000)).toBe(0);
    });

    it("should toggle reducedMotion dynamically via setReducedMotion", () => {
      const engine = new AnimationEngine({ reducedMotion: false });
      expect(engine.getEffectiveDuration(1000)).toBe(1000);

      engine.setReducedMotion(true);
      expect(engine.getEffectiveDuration(1000)).toBe(0);
    });
  });

  describe("queue processes animations sequentially (same type)", () => {
    it("should not start second animation of same type until first completes", () => {
      const engine = new AnimationEngine({ speed: 1 });
      engine.enqueue(makeDataMovement({ duration: 500, eventId: 1 }));
      engine.enqueue(makeDataMovement({ duration: 500, eventId: 2 }));

      // t=0: first dequeued
      const at0 = engine.tick(0);
      expect(at0).toHaveLength(1);
      expect(at0[0].eventId).toBe(1);

      // t=250: still only first active
      const at250 = engine.tick(250);
      expect(at250).toHaveLength(1);
      expect(at250[0].eventId).toBe(1);

      // t=500: first completes, second starts
      const at500 = engine.tick(500);
      expect(at500).toHaveLength(1);
      expect(at500[0].eventId).toBe(2);
      expect(at500[0].startTime).toBe(500);
    });

    it("should process three animations in sequence", () => {
      const engine = new AnimationEngine({ speed: 1 });
      engine.enqueue(makeStateChange({ duration: 200, eventId: 10 }));
      engine.enqueue(makeStateChange({ duration: 200, eventId: 11 }));
      engine.enqueue(makeStateChange({ duration: 200, eventId: 12 }));

      engine.tick(0); // start #10
      const at200 = engine.tick(200); // #10 completes, #11 starts
      expect(at200).toHaveLength(1);
      expect(at200[0].eventId).toBe(11);

      const at400 = engine.tick(400); // #11 completes, #12 starts
      expect(at400).toHaveLength(1);
      expect(at400[0].eventId).toBe(12);

      const at600 = engine.tick(600); // #12 completes
      expect(at600).toHaveLength(0);
    });
  });

  describe("concurrent animations render independently without merging", () => {
    it("should allow data-movement and state-change to run concurrently", () => {
      const engine = new AnimationEngine({ speed: 1 });
      engine.enqueue(makeDataMovement({ duration: 1000, eventId: 1 }));
      engine.enqueue(makeStateChange({ duration: 500, eventId: 2 }));

      // t=0: both should start (different types)
      const at0 = engine.tick(0);
      expect(at0).toHaveLength(2);

      const types = at0.map((a) => a.type).sort();
      expect(types).toEqual(["data-movement", "state-change"]);
    });

    it("should not merge concurrent animations into one", () => {
      const engine = new AnimationEngine({ speed: 1 });
      engine.enqueue(makeDataMovement({ duration: 1000, eventId: 1 }));
      engine.enqueue(makeStateChange({ duration: 1000, eventId: 2 }));

      engine.tick(0);
      const at500 = engine.tick(500);

      // Both should have independent progress
      expect(at500).toHaveLength(2);
      for (const anim of at500) {
        expect(anim.progress).toBeCloseTo(0.5);
      }
    });

    it("should keep state-change running after data-movement completes", () => {
      const engine = new AnimationEngine({ speed: 1 });
      engine.enqueue(makeDataMovement({ duration: 500, eventId: 1 }));
      engine.enqueue(makeStateChange({ duration: 1000, eventId: 2 }));

      engine.tick(0);

      // t=500: data-movement completes, state-change still active
      const at500 = engine.tick(500);
      expect(at500).toHaveLength(1);
      expect(at500[0].type).toBe("state-change");
      expect(at500[0].progress).toBeCloseTo(0.5);
    });
  });

  describe("duration clamping (200-2000ms)", () => {
    it("should clamp duration below 200ms to 200ms", () => {
      const engine = new AnimationEngine({ speed: 1 });
      engine.enqueue(makeDataMovement({ duration: 50 }));

      engine.tick(0);
      const at100 = engine.tick(100);
      // If clamped to 200ms, progress at 100ms should be 0.5
      expect(at100[0].progress).toBeCloseTo(0.5);
    });

    it("should clamp duration above 2000ms to 2000ms", () => {
      const engine = new AnimationEngine({ speed: 1 });
      engine.enqueue(makeDataMovement({ duration: 5000 }));

      engine.tick(0);
      const at1000 = engine.tick(1000);
      // If clamped to 2000ms, progress at 1000ms should be 0.5
      expect(at1000[0].progress).toBeCloseTo(0.5);
    });

    it("should not alter valid duration within range", () => {
      const engine = new AnimationEngine({ speed: 1 });
      engine.enqueue(makeDataMovement({ duration: 800 }));

      engine.tick(0);
      const at400 = engine.tick(400);
      expect(at400[0].progress).toBeCloseTo(0.5);
    });

    it("getEffectiveDuration should also clamp before dividing by speed", () => {
      const engine = new AnimationEngine({ speed: 2 });
      // 100ms is below min, should be clamped to 200ms, then / 2 = 100ms
      expect(engine.getEffectiveDuration(100)).toBe(100);
      // 3000ms is above max, should be clamped to 2000ms, then / 2 = 1000ms
      expect(engine.getEffectiveDuration(3000)).toBe(1000);
    });
  });

  describe("clear removes all animations", () => {
    it("should clear both queued and active animations", () => {
      const engine = new AnimationEngine({ speed: 1 });
      engine.enqueue(makeDataMovement({ duration: 1000, eventId: 1 }));
      engine.enqueue(makeDataMovement({ duration: 1000, eventId: 2 }));

      // Start first animation
      engine.tick(0);
      expect(engine.getActive()).toHaveLength(1);
      expect(engine.getQueued()).toHaveLength(1);

      // Clear
      engine.clear();
      expect(engine.getActive()).toHaveLength(0);
      expect(engine.getQueued()).toHaveLength(0);
    });

    it("should allow new animations after clear", () => {
      const engine = new AnimationEngine({ speed: 1 });
      engine.enqueue(makeDataMovement({ duration: 500 }));
      engine.tick(0);
      engine.clear();

      engine.enqueue(makeStateChange({ duration: 300 }));
      const active = engine.tick(100);
      expect(active).toHaveLength(1);
      expect(active[0].type).toBe("state-change");
    });
  });

  describe("directional encoding", () => {
    it("should preserve direction for data-movement animations", () => {
      const engine = new AnimationEngine({ speed: 1 });
      engine.enqueue(makeDataMovement({ direction: "read" }));
      engine.enqueue(
        makeDataMovement({
          direction: "write",
          source: "l1-cache",
          target: "l2-cache",
          eventId: 3,
        })
      );

      // Start first (read)
      const active = engine.tick(0);
      expect(active[0].direction).toBe("read");
    });

    it("should support write direction (away from processor)", () => {
      const engine = new AnimationEngine({ speed: 1 });
      engine.enqueue(
        makeDataMovement({
          direction: "write",
          source: "register",
          target: "vram",
        })
      );

      const active = engine.tick(0);
      expect(active[0].direction).toBe("write");
      expect(active[0].source).toBe("register");
      expect(active[0].target).toBe("vram");
    });
  });

  describe("progress calculation", () => {
    it("should clamp progress between 0 and 1", () => {
      const engine = new AnimationEngine({ speed: 1 });
      engine.enqueue(makeDataMovement({ duration: 1000 }));

      engine.tick(0);
      // Negative elapsed (shouldn't happen but testing robustness)
      const active = engine.tick(0);
      expect(active[0].progress).toBeGreaterThanOrEqual(0);
      expect(active[0].progress).toBeLessThanOrEqual(1);
    });

    it("should be exactly 0 at start", () => {
      const engine = new AnimationEngine({ speed: 1 });
      engine.enqueue(makeDataMovement({ duration: 1000 }));

      const active = engine.tick(0);
      expect(active[0].progress).toBe(0);
    });

    it("should handle timestamps correctly", () => {
      const engine = new AnimationEngine({ speed: 1 });
      engine.enqueue(makeDataMovement({ duration: 1000 }));

      // Start at t=5000
      engine.tick(5000);
      const at5250 = engine.tick(5250);
      expect(at5250[0].progress).toBeCloseTo(0.25);
    });
  });

  describe("no decorative animations", () => {
    it("every animation must have an eventId linking to simulation state", () => {
      const engine = new AnimationEngine({ speed: 1 });
      const id = engine.enqueue(makeDataMovement({ eventId: 42 }));

      const active = engine.tick(0);
      expect(active[0].eventId).toBe(42);
      expect(active[0].id).toBe(id);
    });
  });
});
