/**
 * Unit tests for CacheVisualization.
 *
 * Tests:
 * - Renders cache lines grid
 * - Shows correct title for L1 vs L2
 * - Shows stats (hits, misses, hit rate)
 * - Shows eviction policy "LRU"
 * - Renders different visual states for different CacheLine.state values
 * - Highlights the specified line
 */

import { render, screen } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import { CacheVisualization } from "@/components/visualization/CacheVisualization";
import type { CacheState, CacheLine } from "@/lib/sim/types";

// --- Test helpers ---

function createMockCacheLine(
  state: CacheLine["state"] = "empty",
  tag: number = 0
): CacheLine {
  return {
    tag,
    state,
    data: new ArrayBuffer(128),
    lastAccess: 0,
  };
}

function createMockCacheState(overrides?: Partial<CacheState>): CacheState {
  const lines = Array.from({ length: 16 }, (_, i) => createMockCacheLine("empty", i));
  return {
    lines,
    hits: 0,
    misses: 0,
    hitRate: 0,
    ...overrides,
  };
}

describe("CacheVisualization", () => {
  it("renders cache lines grid", () => {
    const cacheState = createMockCacheState();
    render(<CacheVisualization cacheState={cacheState} level="l1" />);

    expect(screen.getByTestId("cache-lines-grid")).toBeInTheDocument();
    // Should render 16 cache lines
    for (let i = 0; i < 16; i++) {
      expect(screen.getByTestId(`cache-line-${i}`)).toBeInTheDocument();
    }
  });

  it("renders up to 64 cache lines maximum", () => {
    const lines = Array.from({ length: 80 }, (_, i) => createMockCacheLine("empty", i));
    const cacheState = createMockCacheState({ lines });
    render(<CacheVisualization cacheState={cacheState} level="l1" />);

    // Should render exactly 64 (max)
    expect(screen.getByTestId("cache-line-63")).toBeInTheDocument();
    expect(screen.queryByTestId("cache-line-64")).not.toBeInTheDocument();
  });

  it("shows correct title for L1 cache", () => {
    const cacheState = createMockCacheState();
    render(<CacheVisualization cacheState={cacheState} level="l1" />);

    expect(screen.getByTestId("cache-title")).toHaveTextContent("L1 Cache");
  });

  it("shows correct title for L2 cache", () => {
    const cacheState = createMockCacheState();
    render(<CacheVisualization cacheState={cacheState} level="l2" />);

    expect(screen.getByTestId("cache-title")).toHaveTextContent("L2 Cache");
  });

  it("shows stats with hits, misses, and hit rate", () => {
    const cacheState = createMockCacheState({
      hits: 42,
      misses: 8,
      hitRate: 0.84,
    });
    render(<CacheVisualization cacheState={cacheState} level="l1" />);

    const stats = screen.getByTestId("cache-stats");
    expect(stats).toHaveTextContent("Hits: 42");
    expect(stats).toHaveTextContent("Misses: 8");
    expect(stats).toHaveTextContent("Hit Rate: 84%");
  });

  it("shows 0% hit rate when no accesses", () => {
    const cacheState = createMockCacheState({
      hits: 0,
      misses: 0,
      hitRate: 0,
    });
    render(<CacheVisualization cacheState={cacheState} level="l1" />);

    const stats = screen.getByTestId("cache-stats");
    expect(stats).toHaveTextContent("Hit Rate: 0%");
  });

  it("shows eviction policy as LRU", () => {
    const cacheState = createMockCacheState();
    render(<CacheVisualization cacheState={cacheState} level="l1" />);

    const policy = screen.getByTestId("eviction-policy");
    expect(policy).toHaveTextContent("Policy: LRU");
  });

  it("renders empty state with dotted border", () => {
    const cacheState = createMockCacheState({
      lines: [createMockCacheLine("empty")],
    });
    render(<CacheVisualization cacheState={cacheState} level="l1" />);

    const cell = screen.getByTestId("cache-line-0");
    expect(cell).toHaveAttribute("data-state", "empty");
  });

  it("renders valid state with solid fill", () => {
    const cacheState = createMockCacheState({
      lines: [createMockCacheLine("valid")],
    });
    render(<CacheVisualization cacheState={cacheState} level="l1" />);

    const cell = screen.getByTestId("cache-line-0");
    expect(cell).toHaveAttribute("data-state", "valid");
  });

  it("renders hit state with glow effect", () => {
    const cacheState = createMockCacheState({
      lines: [createMockCacheLine("hit")],
    });
    render(<CacheVisualization cacheState={cacheState} level="l1" />);

    const cell = screen.getByTestId("cache-line-0");
    expect(cell).toHaveAttribute("data-state", "hit");
  });

  it("renders miss state with amber fill", () => {
    const cacheState = createMockCacheState({
      lines: [createMockCacheLine("miss")],
    });
    render(<CacheVisualization cacheState={cacheState} level="l1" />);

    const cell = screen.getByTestId("cache-line-0");
    expect(cell).toHaveAttribute("data-state", "miss");
  });

  it("renders evicted state with strikethrough pattern", () => {
    const cacheState = createMockCacheState({
      lines: [createMockCacheLine("evicted")],
    });
    render(<CacheVisualization cacheState={cacheState} level="l1" />);

    const cell = screen.getByTestId("cache-line-0");
    expect(cell).toHaveAttribute("data-state", "evicted");
  });

  it("renders different visual states for mixed cache lines", () => {
    const cacheState = createMockCacheState({
      lines: [
        createMockCacheLine("empty"),
        createMockCacheLine("valid"),
        createMockCacheLine("hit"),
        createMockCacheLine("miss"),
        createMockCacheLine("evicted"),
      ],
    });
    render(<CacheVisualization cacheState={cacheState} level="l1" />);

    expect(screen.getByTestId("cache-line-0")).toHaveAttribute("data-state", "empty");
    expect(screen.getByTestId("cache-line-1")).toHaveAttribute("data-state", "valid");
    expect(screen.getByTestId("cache-line-2")).toHaveAttribute("data-state", "hit");
    expect(screen.getByTestId("cache-line-3")).toHaveAttribute("data-state", "miss");
    expect(screen.getByTestId("cache-line-4")).toHaveAttribute("data-state", "evicted");
  });

  it("highlights the specified cache line with ring", () => {
    const cacheState = createMockCacheState({
      lines: [
        createMockCacheLine("valid"),
        createMockCacheLine("valid"),
        createMockCacheLine("hit"),
      ],
    });
    render(
      <CacheVisualization cacheState={cacheState} level="l1" highlightedLine={2} />
    );

    expect(screen.getByTestId("cache-line-highlight-2")).toBeInTheDocument();
    // Other lines should NOT have a highlight ring
    expect(screen.queryByTestId("cache-line-highlight-0")).not.toBeInTheDocument();
    expect(screen.queryByTestId("cache-line-highlight-1")).not.toBeInTheDocument();
  });

  it("does not highlight any line when highlightedLine is undefined", () => {
    const cacheState = createMockCacheState({
      lines: [createMockCacheLine("valid"), createMockCacheLine("hit")],
    });
    render(<CacheVisualization cacheState={cacheState} level="l1" />);

    expect(screen.queryByTestId("cache-line-highlight-0")).not.toBeInTheDocument();
    expect(screen.queryByTestId("cache-line-highlight-1")).not.toBeInTheDocument();
  });

  it("provides appropriate ARIA label for L1", () => {
    const cacheState = createMockCacheState();
    render(<CacheVisualization cacheState={cacheState} level="l1" />);

    const svg = screen.getByTestId("cache-visualization-l1");
    expect(svg).toHaveAttribute(
      "aria-label",
      "L1 Cache visualization with 16 cache lines"
    );
  });

  it("provides appropriate ARIA label for L2", () => {
    const lines = Array.from({ length: 64 }, (_, i) => createMockCacheLine("empty", i));
    const cacheState = createMockCacheState({ lines });
    render(<CacheVisualization cacheState={cacheState} level="l2" />);

    const svg = screen.getByTestId("cache-visualization-l2");
    expect(svg).toHaveAttribute(
      "aria-label",
      "L2 Cache visualization with 64 cache lines"
    );
  });

  it("renders SVG element with correct test ID", () => {
    const cacheState = createMockCacheState();
    render(<CacheVisualization cacheState={cacheState} level="l1" />);

    const svg = screen.getByTestId("cache-visualization-l1");
    expect(svg.tagName.toLowerCase()).toBe("svg");
  });
});


describe("CacheVisualization - Animation", () => {
  it("shows hit pulse animation when isAnimating is true", () => {
    const cacheState = createMockCacheState({
      lines: [createMockCacheLine("hit")],
    });
    render(
      <CacheVisualization
        cacheState={cacheState}
        level="l1"
        isAnimating={true}
        reducedMotion={false}
      />
    );

    expect(screen.getByTestId("cache-hit-animation-0")).toBeInTheDocument();
  });

  it("does NOT show hit animation when reducedMotion is true", () => {
    const cacheState = createMockCacheState({
      lines: [createMockCacheLine("hit")],
    });
    render(
      <CacheVisualization
        cacheState={cacheState}
        level="l1"
        isAnimating={true}
        reducedMotion={true}
      />
    );

    expect(screen.queryByTestId("cache-hit-animation-0")).not.toBeInTheDocument();
  });

  it("does NOT show hit animation when isAnimating is false", () => {
    const cacheState = createMockCacheState({
      lines: [createMockCacheLine("hit")],
    });
    render(
      <CacheVisualization
        cacheState={cacheState}
        level="l1"
        isAnimating={false}
        reducedMotion={false}
      />
    );

    expect(screen.queryByTestId("cache-hit-animation-0")).not.toBeInTheDocument();
  });

  it("shows data movement animation on cache miss", () => {
    const cacheState = createMockCacheState({
      lines: [createMockCacheLine("miss")],
    });
    render(
      <CacheVisualization
        cacheState={cacheState}
        level="l1"
        isAnimating={true}
        reducedMotion={false}
      />
    );

    expect(screen.getByTestId("data-movement-animation")).toBeInTheDocument();
    expect(screen.getByTestId("data-movement-line-animation")).toBeInTheDocument();
  });

  it("shows eviction animation on evicted cache line", () => {
    const cacheState = createMockCacheState({
      lines: [createMockCacheLine("evicted")],
    });
    render(
      <CacheVisualization
        cacheState={cacheState}
        level="l1"
        isAnimating={true}
        reducedMotion={false}
      />
    );

    expect(screen.getByTestId("eviction-animation")).toBeInTheDocument();
    expect(screen.getByTestId("eviction-line-animation")).toBeInTheDocument();
  });

  it("does NOT show data movement or eviction animations when reducedMotion is true", () => {
    const cacheState = createMockCacheState({
      lines: [createMockCacheLine("miss"), createMockCacheLine("evicted")],
    });
    render(
      <CacheVisualization
        cacheState={cacheState}
        level="l1"
        isAnimating={true}
        reducedMotion={true}
      />
    );

    expect(screen.queryByTestId("data-movement-animation")).not.toBeInTheDocument();
    expect(screen.queryByTestId("eviction-animation")).not.toBeInTheDocument();
  });

  it("sets data-animating attribute when animations are active", () => {
    const cacheState = createMockCacheState();
    render(
      <CacheVisualization
        cacheState={cacheState}
        level="l1"
        isAnimating={true}
        reducedMotion={false}
      />
    );

    const svg = screen.getByTestId("cache-visualization-l1");
    expect(svg).toHaveAttribute("data-animating", "true");
  });

  it("sets data-reduced-motion attribute when reduced motion is active", () => {
    const cacheState = createMockCacheState();
    render(
      <CacheVisualization
        cacheState={cacheState}
        level="l1"
        isAnimating={true}
        reducedMotion={true}
      />
    );

    const svg = screen.getByTestId("cache-visualization-l1");
    expect(svg).toHaveAttribute("data-reduced-motion", "true");
  });

  it("scales animation duration based on playbackSpeed", () => {
    const cacheState = createMockCacheState({
      lines: [createMockCacheLine("hit")],
    });

    // At speed 4x, duration should be 500ms (min)
    const { container: container4x } = render(
      <CacheVisualization
        cacheState={cacheState}
        level="l1"
        isAnimating={true}
        playbackSpeed={4}
        reducedMotion={false}
      />
    );
    const anim4x = container4x.querySelector("[data-testid='cache-hit-animation-0']");
    expect(anim4x).toHaveAttribute("dur", "0.50s");

    // At speed 0.25x, duration should be 2000ms (max)
    const { container: container025x } = render(
      <CacheVisualization
        cacheState={cacheState}
        level="l2"
        isAnimating={true}
        playbackSpeed={0.25}
        reducedMotion={false}
      />
    );
    const anim025x = container025x.querySelector("[data-testid='cache-hit-animation-0']");
    expect(anim025x).toHaveAttribute("dur", "2.00s");
  });

  it("shows L2 as source label for L1 cache miss animation", () => {
    const cacheState = createMockCacheState({
      lines: [createMockCacheLine("miss")],
    });
    const { container } = render(
      <CacheVisualization
        cacheState={cacheState}
        level="l1"
        isAnimating={true}
        reducedMotion={false}
      />
    );

    const animGroup = screen.getByTestId("data-movement-animation");
    const text = animGroup.querySelector("text");
    expect(text).toHaveTextContent("L2");
  });

  it("shows VRAM as source label for L2 cache miss animation", () => {
    const cacheState = createMockCacheState({
      lines: [createMockCacheLine("miss")],
    });
    render(
      <CacheVisualization
        cacheState={cacheState}
        level="l2"
        isAnimating={true}
        reducedMotion={false}
      />
    );

    const animGroup = screen.getByTestId("data-movement-animation");
    const text = animGroup.querySelector("text");
    expect(text).toHaveTextContent("VRAM");
  });

  it("shows miss fill animation when animating", () => {
    const cacheState = createMockCacheState({
      lines: [createMockCacheLine("miss")],
    });
    render(
      <CacheVisualization
        cacheState={cacheState}
        level="l1"
        isAnimating={true}
        reducedMotion={false}
      />
    );

    expect(screen.getByTestId("cache-miss-animation-0")).toBeInTheDocument();
  });

  it("shows eviction cell animation when animating", () => {
    const cacheState = createMockCacheState({
      lines: [createMockCacheLine("evicted")],
    });
    render(
      <CacheVisualization
        cacheState={cacheState}
        level="l1"
        isAnimating={true}
        reducedMotion={false}
      />
    );

    expect(screen.getByTestId("cache-eviction-animation-0")).toBeInTheDocument();
  });
});
