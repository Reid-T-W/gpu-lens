import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { BankConflictViz } from "@/components/visualization/BankConflictViz";
import type { BankConflictResult } from "@/lib/analyzers/bank-conflict-analyzer";

// --- Helpers to create BankConflictResult fixtures ---

function makeConflictFreeResult(): BankConflictResult {
  // Each thread maps to a distinct bank
  const bankAccessMap = new Map<number, number[]>();
  for (let i = 0; i < 32; i++) {
    bankAccessMap.set(i, [i]);
  }
  return {
    conflictDegree: 1,
    isBroadcast: false,
    isConflictFree: true,
    bankAccessMap,
  };
}

function makeBroadcastResult(): BankConflictResult {
  // All threads access the same address → all map to bank 10
  const bankAccessMap = new Map<number, number[]>();
  for (let i = 0; i < 32; i++) {
    bankAccessMap.set(i, []);
  }
  bankAccessMap.set(10, Array.from({ length: 32 }, (_, i) => i));
  return {
    conflictDegree: 32,
    isBroadcast: true,
    isConflictFree: false,
    bankAccessMap,
  };
}

function makeConflictResult(): BankConflictResult {
  // 4-way conflict: 4 threads map to each of 8 banks
  const bankAccessMap = new Map<number, number[]>();
  for (let i = 0; i < 32; i++) {
    bankAccessMap.set(i, []);
  }
  // Threads 0-3 → bank 0, threads 4-7 → bank 4, etc.
  for (let i = 0; i < 32; i++) {
    const bank = (i * 4) % 32;
    bankAccessMap.get(bank)!.push(i);
  }
  return {
    conflictDegree: 4,
    isBroadcast: false,
    isConflictFree: false,
    bankAccessMap,
  };
}

describe("BankConflictViz", () => {
  it("renders 32 thread indicators", () => {
    const result = makeConflictFreeResult();
    render(<BankConflictViz result={result} />);

    for (let i = 0; i < 32; i++) {
      expect(screen.getByTestId(`thread-indicator-${i}`)).toBeInTheDocument();
    }
  });

  it("renders 32 bank slots", () => {
    const result = makeConflictFreeResult();
    render(<BankConflictViz result={result} />);

    for (let i = 0; i < 32; i++) {
      expect(screen.getByTestId(`bank-slot-${i}`)).toBeInTheDocument();
    }
  });

  it("shows conflict degree metric", () => {
    const result = makeConflictResult();
    render(<BankConflictViz result={result} />);

    const metrics = screen.getByTestId("conflict-metrics");
    expect(metrics).toBeInTheDocument();
    expect(metrics.textContent).toContain("Conflict Degree: 4");
  });

  it('shows "Conflict-Free" badge when isConflictFree is true', () => {
    const result = makeConflictFreeResult();
    render(<BankConflictViz result={result} />);

    expect(screen.getByTestId("conflict-free-badge")).toBeInTheDocument();
    expect(screen.getByText("Conflict-Free")).toBeInTheDocument();
  });

  it('shows "Broadcast" badge when isBroadcast is true', () => {
    const result = makeBroadcastResult();
    render(<BankConflictViz result={result} />);

    expect(screen.getByTestId("broadcast-badge")).toBeInTheDocument();
    expect(screen.getByText("Broadcast")).toBeInTheDocument();
  });

  it('does not show "Conflict-Free" badge when conflicts exist', () => {
    const result = makeConflictResult();
    render(<BankConflictViz result={result} />);

    expect(screen.queryByTestId("conflict-free-badge")).not.toBeInTheDocument();
  });

  it('does not show "Broadcast" badge when not broadcast', () => {
    const result = makeConflictFreeResult();
    render(<BankConflictViz result={result} />);

    expect(screen.queryByTestId("broadcast-badge")).not.toBeInTheDocument();
  });

  it('banks with conflicts have distinct styling (data-conflict="true")', () => {
    const result = makeConflictResult();
    render(<BankConflictViz result={result} />);

    // In a 4-way conflict with stride 4, banks 0, 4, 8, 12, 16, 20, 24, 28 have conflicts
    const conflictBanks = [0, 4, 8, 12, 16, 20, 24, 28];
    for (const bankIdx of conflictBanks) {
      const bankSlot = screen.getByTestId(`bank-slot-${bankIdx}`);
      expect(bankSlot).toHaveAttribute("data-conflict", "true");
    }

    // Non-conflict banks should NOT have data-conflict attribute
    const nonConflictBanks = [1, 2, 3, 5, 6, 7, 9, 10];
    for (const bankIdx of nonConflictBanks) {
      const bankSlot = screen.getByTestId(`bank-slot-${bankIdx}`);
      expect(bankSlot).not.toHaveAttribute("data-conflict");
    }
  });

  describe("Animation support", () => {
    it("renders animated connection lines by default", () => {
      const result = makeConflictFreeResult();
      render(<BankConflictViz result={result} />);

      // Thread 0 connects to bank 0
      const line = screen.getByTestId("connection-line-0");
      expect(line).toBeInTheDocument();
      expect(line).toHaveAttribute("stroke-dasharray");
    });

    it("renders animation elements on connection lines when animating", () => {
      const result = makeConflictFreeResult();
      render(<BankConflictViz result={result} isAnimating={true} reducedMotion={false} />);

      const animation = screen.getByTestId("connection-animation-0");
      expect(animation).toBeInTheDocument();
      expect(animation).toHaveAttribute("attributeName", "stroke-dashoffset");
      expect(animation).toHaveAttribute("repeatCount", "indefinite");
    });

    it("does not render animation elements when isAnimating is false", () => {
      const result = makeConflictFreeResult();
      render(<BankConflictViz result={result} isAnimating={false} />);

      expect(screen.queryByTestId("connection-animation-0")).not.toBeInTheDocument();
      // Lines should still exist but without dash animation
      const line = screen.getByTestId("connection-line-0");
      expect(line).not.toHaveAttribute("stroke-dasharray");
    });

    it("sets data-animating attribute on SVG when animating", () => {
      const result = makeConflictFreeResult();
      const { container } = render(
        <BankConflictViz result={result} isAnimating={true} reducedMotion={false} />
      );

      const svg = container.querySelector("svg");
      expect(svg).toHaveAttribute("data-animating", "true");
    });
  });

  describe("Reduced motion support", () => {
    it("disables animations when reducedMotion prop is true", () => {
      const result = makeConflictFreeResult();
      const { container } = render(
        <BankConflictViz result={result} isAnimating={true} reducedMotion={true} />
      );

      // No animation elements rendered
      expect(screen.queryByTestId("connection-animation-0")).not.toBeInTheDocument();
      // data-reduced-motion set on SVG
      const svg = container.querySelector("svg");
      expect(svg).toHaveAttribute("data-reduced-motion", "true");
      expect(svg).not.toHaveAttribute("data-animating");
    });

    it("connection lines render without dash-animation when reduced motion is on", () => {
      const result = makeConflictFreeResult();
      render(<BankConflictViz result={result} reducedMotion={true} />);

      const line = screen.getByTestId("connection-line-0");
      expect(line).not.toHaveAttribute("stroke-dasharray");
      expect(line).not.toHaveAttribute("stroke-dashoffset");
    });
  });

  describe("Accessibility (color + pattern/shape)", () => {
    it("uses diamond shape for thread indicators involved in conflicts", () => {
      const result = makeConflictResult();
      render(<BankConflictViz result={result} />);

      // Thread 0 is involved in a conflict (maps to bank 0 which has 4 threads)
      const thread0 = screen.getByTestId("thread-indicator-0");
      expect(thread0).toHaveAttribute("data-shape", "diamond");
      expect(thread0.tagName.toLowerCase()).toBe("polygon");
    });

    it("uses circle shape for thread indicators in conflict-free scenario", () => {
      const result = makeConflictFreeResult();
      render(<BankConflictViz result={result} />);

      const thread0 = screen.getByTestId("thread-indicator-0");
      expect(thread0).toHaveAttribute("data-shape", "circle");
      expect(thread0.tagName.toLowerCase()).toBe("circle");
    });

    it("renders hatched pattern definition for conflict banks", () => {
      const result = makeConflictResult();
      const { container } = render(<BankConflictViz result={result} />);

      const pattern = container.querySelector("#conflict-hatch");
      expect(pattern).toBeInTheDocument();
    });

    it("has proper ARIA labels for accessibility", () => {
      const result = makeConflictFreeResult();
      const { container } = render(<BankConflictViz result={result} />);

      const wrapper = screen.getByTestId("bank-conflict-viz");
      expect(wrapper).toHaveAttribute("aria-label", "Shared memory bank conflict visualization");

      const svg = container.querySelector("svg");
      expect(svg).toHaveAttribute("role", "img");
      expect(svg).toHaveAttribute("aria-label", "Bank conflict diagram showing thread-to-bank mappings");
    });
  });
});
