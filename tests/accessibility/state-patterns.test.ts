/**
 * Tests for color-independent state encoding.
 *
 * Verifies that all state information is encoded using shape or pattern
 * in addition to color, and that contrast ratios meet WCAG requirements.
 *
 * Requirements: 18.4, 18.5
 */

import { describe, it, expect } from "vitest";
import {
  THREAD_STATE_ENCODINGS,
  CACHE_STATE_ENCODINGS,
  EFFICIENCY_ENCODINGS,
  BANK_STATE_ENCODINGS,
  getEfficiencyLevel,
  getEfficiencyEncoding,
  getThreadStateEncoding,
  getCacheStateEncoding,
  getBankStateEncoding,
  hasNonColorEncoding,
  relativeLuminance,
  contrastRatio,
  meetsTextContrast,
  meetsBoundaryContrast,
  type ThreadVisualState,
  type CacheLineState,
  type EfficiencyLevel,
  type BankState,
} from "@/lib/accessibility/state-patterns";

describe("State Patterns - Color-Independent Encoding", () => {
  describe("Thread State Encodings", () => {
    const allStates: ThreadVisualState[] = ["active", "inactive", "masked", "diverged", "completed"];

    it("should have non-color encoding for every thread state", () => {
      for (const state of allStates) {
        const encoding = THREAD_STATE_ENCODINGS[state];
        expect(hasNonColorEncoding(encoding)).toBe(true);
        expect(encoding.shape).toBeTruthy();
        expect(encoding.pattern).toBeTruthy();
        expect(encoding.symbol).toBeTruthy();
        expect(encoding.label).toBeTruthy();
        expect(encoding.ariaLabel).toBeTruthy();
      }
    });

    it("should have unique shapes for each thread state", () => {
      const shapes = allStates.map((s) => THREAD_STATE_ENCODINGS[s].shape);
      expect(new Set(shapes).size).toBe(allStates.length);
    });

    it("should have unique patterns for each thread state", () => {
      const patterns = allStates.map((s) => THREAD_STATE_ENCODINGS[s].pattern);
      expect(new Set(patterns).size).toBe(allStates.length);
    });

    it("active state should encode as filled circle with solid fill", () => {
      const encoding = getThreadStateEncoding("active");
      expect(encoding.shape).toBe("filled-circle");
      expect(encoding.pattern).toBe("solid-fill");
    });

    it("inactive state should encode as hollow circle with dotted outline", () => {
      const encoding = getThreadStateEncoding("inactive");
      expect(encoding.shape).toBe("hollow-circle");
      expect(encoding.pattern).toBe("dotted-outline");
    });

    it("masked state should encode as striped circle with diagonal stripes", () => {
      const encoding = getThreadStateEncoding("masked");
      expect(encoding.shape).toBe("striped-circle");
      expect(encoding.pattern).toBe("diagonal-stripes");
    });

    it("diverged state should encode as cross-diamond with cross pattern", () => {
      const encoding = getThreadStateEncoding("diverged");
      expect(encoding.shape).toBe("cross-diamond");
      expect(encoding.pattern).toBe("cross-pattern");
    });

    it("completed state should encode as checkmark-circle with checkmark overlay", () => {
      const encoding = getThreadStateEncoding("completed");
      expect(encoding.shape).toBe("checkmark-circle");
      expect(encoding.pattern).toBe("checkmark-overlay");
    });
  });

  describe("Cache Line State Encodings", () => {
    const allStates: CacheLineState[] = ["empty", "valid", "hit", "miss", "evicted"];

    it("should have non-color encoding for every cache line state", () => {
      for (const state of allStates) {
        const encoding = CACHE_STATE_ENCODINGS[state];
        expect(hasNonColorEncoding(encoding)).toBe(true);
        expect(encoding.pattern).toBeTruthy();
        expect(encoding.symbol).toBeTruthy();
        expect(encoding.label).toBeTruthy();
        expect(encoding.ariaLabel).toBeTruthy();
      }
    });

    it("empty state should use dotted outline", () => {
      const encoding = getCacheStateEncoding("empty");
      expect(encoding.borderStyle).toBe("dotted");
      expect(encoding.pattern).toBe("dotted-outline");
    });

    it("valid state should use solid fill", () => {
      const encoding = getCacheStateEncoding("valid");
      expect(encoding.borderStyle).toBe("solid");
      expect(encoding.pattern).toBe("solid-fill");
    });

    it("hit state should use checkmark icon", () => {
      const encoding = getCacheStateEncoding("hit");
      expect(encoding.pattern).toBe("checkmark-icon");
      expect(encoding.symbol).toBe("✓");
    });

    it("miss state should use X icon", () => {
      const encoding = getCacheStateEncoding("miss");
      expect(encoding.pattern).toBe("x-icon");
      expect(encoding.symbol).toBe("✗");
    });

    it("evicted state should use arrow icon", () => {
      const encoding = getCacheStateEncoding("evicted");
      expect(encoding.pattern).toBe("arrow-icon");
      expect(encoding.symbol).toBe("↗");
    });
  });

  describe("Efficiency Level Encodings", () => {
    const allLevels: EfficiencyLevel[] = ["high", "medium", "low"];

    it("should have text labels (badges) for all efficiency levels", () => {
      for (const level of allLevels) {
        const encoding = EFFICIENCY_ENCODINGS[level];
        expect(encoding.badge).toBeTruthy();
        expect(encoding.label).toBeTruthy();
        expect(encoding.symbol).toBeTruthy();
        expect(encoding.ariaLabel).toBeTruthy();
      }
    });

    it("high efficiency should show checkmark Efficient badge", () => {
      expect(EFFICIENCY_ENCODINGS.high.badge).toBe("✓ Efficient");
    });

    it("medium efficiency should show warning Partial badge", () => {
      expect(EFFICIENCY_ENCODINGS.medium.badge).toBe("⚠ Partial");
    });

    it("low efficiency should show X Inefficient badge", () => {
      expect(EFFICIENCY_ENCODINGS.low.badge).toBe("✗ Inefficient");
    });

    it("getEfficiencyLevel should classify correctly", () => {
      expect(getEfficiencyLevel(100)).toBe("high");
      expect(getEfficiencyLevel(80)).toBe("high");
      expect(getEfficiencyLevel(79)).toBe("medium");
      expect(getEfficiencyLevel(50)).toBe("medium");
      expect(getEfficiencyLevel(40)).toBe("medium");
      expect(getEfficiencyLevel(39)).toBe("low");
      expect(getEfficiencyLevel(0)).toBe("low");
    });

    it("getEfficiencyEncoding should return the correct encoding", () => {
      expect(getEfficiencyEncoding(100).badge).toBe("✓ Efficient");
      expect(getEfficiencyEncoding(50).badge).toBe("⚠ Partial");
      expect(getEfficiencyEncoding(10).badge).toBe("✗ Inefficient");
    });
  });

  describe("Bank State Encodings", () => {
    const allStates: BankState[] = ["conflict", "safe", "no-access", "broadcast"];

    it("should have non-color encoding for every bank state", () => {
      for (const state of allStates) {
        const encoding = BANK_STATE_ENCODINGS[state];
        expect(hasNonColorEncoding(encoding)).toBe(true);
        expect(encoding.shape).toBeTruthy();
        expect(encoding.pattern).toBeTruthy();
        expect(encoding.symbol).toBeTruthy();
        expect(encoding.label).toBeTruthy();
        expect(encoding.ariaLabel).toBeTruthy();
      }
    });

    it("conflict state should use hatched rounded shape", () => {
      const encoding = getBankStateEncoding("conflict");
      expect(encoding.shape).toBe("hatched-rounded");
      expect(encoding.pattern).toBe("diagonal-hatch");
    });

    it("safe state should use solid square", () => {
      const encoding = getBankStateEncoding("safe");
      expect(encoding.shape).toBe("solid-square");
      expect(encoding.pattern).toBe("solid-fill");
    });
  });
});

describe("Contrast Ratio Compliance", () => {
  describe("relativeLuminance", () => {
    it("should return 0 for black", () => {
      expect(relativeLuminance("#000000")).toBeCloseTo(0, 4);
    });

    it("should return 1 for white", () => {
      expect(relativeLuminance("#ffffff")).toBeCloseTo(1, 4);
    });

    it("should return approximately 0.2126 for pure red", () => {
      expect(relativeLuminance("#ff0000")).toBeCloseTo(0.2126, 3);
    });
  });

  describe("contrastRatio", () => {
    it("should return 21:1 for black on white", () => {
      expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 0);
    });

    it("should return 1:1 for same color", () => {
      expect(contrastRatio("#3b82f6", "#3b82f6")).toBeCloseTo(1, 1);
    });

    it("should be commutative", () => {
      const ratio1 = contrastRatio("#2563eb", "#ffffff");
      const ratio2 = contrastRatio("#ffffff", "#2563eb");
      expect(ratio1).toBeCloseTo(ratio2, 4);
    });
  });

  describe("Thread state text contrast (4.5:1 on white background)", () => {
    const whiteBg = "#ffffff";

    it("active state color should meet 4.5:1 contrast on white", () => {
      const encoding = THREAD_STATE_ENCODINGS.active;
      const ratio = contrastRatio(encoding.color, whiteBg);
      expect(ratio).toBeGreaterThanOrEqual(4.5);
    });

    it("inactive state color should meet 4.5:1 contrast on white", () => {
      const encoding = THREAD_STATE_ENCODINGS.inactive;
      const ratio = contrastRatio(encoding.color, whiteBg);
      expect(ratio).toBeGreaterThanOrEqual(4.5);
    });

    it("diverged state color should meet 4.5:1 contrast on white", () => {
      const encoding = THREAD_STATE_ENCODINGS.diverged;
      const ratio = contrastRatio(encoding.color, whiteBg);
      expect(ratio).toBeGreaterThanOrEqual(4.5);
    });
  });

  describe("Thread state boundary contrast (3:1)", () => {
    const whiteBg = "#ffffff";

    it("all thread state border colors should meet 3:1 boundary contrast on white", () => {
      for (const state of Object.keys(THREAD_STATE_ENCODINGS) as ThreadVisualState[]) {
        const encoding = THREAD_STATE_ENCODINGS[state];
        expect(meetsBoundaryContrast(encoding.borderColor, whiteBg)).toBe(true);
      }
    });
  });

  describe("Cache state boundary contrast (3:1)", () => {
    const whiteBg = "#ffffff";

    it("all cache state border colors should meet 3:1 boundary contrast on white", () => {
      for (const state of Object.keys(CACHE_STATE_ENCODINGS) as CacheLineState[]) {
        const encoding = CACHE_STATE_ENCODINGS[state];
        expect(meetsBoundaryContrast(encoding.borderColor, whiteBg)).toBe(true);
      }
    });
  });

  describe("Efficiency badge text contrast (4.5:1 on badge background)", () => {
    it("high efficiency text should meet 4.5:1 on its background", () => {
      const enc = EFFICIENCY_ENCODINGS.high;
      expect(meetsTextContrast(enc.textColor, enc.backgroundColor)).toBe(true);
    });

    it("medium efficiency text should meet 4.5:1 on its background", () => {
      const enc = EFFICIENCY_ENCODINGS.medium;
      expect(meetsTextContrast(enc.textColor, enc.backgroundColor)).toBe(true);
    });

    it("low efficiency text should meet 4.5:1 on its background", () => {
      const enc = EFFICIENCY_ENCODINGS.low;
      expect(meetsTextContrast(enc.textColor, enc.backgroundColor)).toBe(true);
    });
  });
});

describe("hasNonColorEncoding utility", () => {
  it("should return true when shape is present", () => {
    expect(hasNonColorEncoding({ shape: "circle" })).toBe(true);
  });

  it("should return true when pattern is present", () => {
    expect(hasNonColorEncoding({ pattern: "stripes" })).toBe(true);
  });

  it("should return true when symbol is present", () => {
    expect(hasNonColorEncoding({ symbol: "✓" })).toBe(true);
  });

  it("should return true when label is present", () => {
    expect(hasNonColorEncoding({ label: "Active" })).toBe(true);
  });

  it("should return false when no non-color encoding is present", () => {
    expect(hasNonColorEncoding({})).toBe(false);
  });
});
