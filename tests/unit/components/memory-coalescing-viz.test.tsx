/**
 * Unit tests for MemoryCoalescingViz component.
 *
 * Tests:
 * - Renders 32 thread indicators
 * - Renders correct number of segments (transactionCount)
 * - Shows efficiency metrics text
 * - Uses efficient styling for single transaction
 * - Uses inefficient styling for multiple transactions
 * - Shows "Fully Coalesced" badge when efficiency is 100%
 */

import { render, screen } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import {
  MemoryCoalescingViz,
  type MemoryCoalescingVizProps,
} from "@/components/visualization/MemoryCoalescingViz";
import type { CoalescingResult } from "@/lib/analyzers/coalescing-analyzer";

// --- Test helpers ---

function createCoalescedResult(): CoalescingResult {
  return {
    transactionCount: 1,
    minTransactions: 1,
    efficiency: 100,
    transactions: [
      {
        segmentStart: 0,
        threadIndices: Array.from({ length: 32 }, (_, i) => i),
      },
    ],
  };
}

function createNonCoalescedResult(transactionCount: number): CoalescingResult {
  const threadsPerSegment = Math.ceil(32 / transactionCount);
  const transactions = Array.from({ length: transactionCount }, (_, txIdx) => {
    const startThread = txIdx * threadsPerSegment;
    const endThread = Math.min(startThread + threadsPerSegment, 32);
    return {
      segmentStart: txIdx * 128,
      threadIndices: Array.from(
        { length: endThread - startThread },
        (_, i) => startThread + i
      ),
    };
  });

  return {
    transactionCount,
    minTransactions: 1,
    efficiency: (1 / transactionCount) * 100,
    transactions,
  };
}

describe("MemoryCoalescingViz", () => {
  it("renders 32 thread indicators", () => {
    const result = createCoalescedResult();
    render(<MemoryCoalescingViz result={result} />);

    for (let i = 0; i < 32; i++) {
      expect(screen.getByTestId(`thread-lane-${i}`)).toBeInTheDocument();
    }
  });

  it("renders correct number of segments for single transaction", () => {
    const result = createCoalescedResult();
    render(<MemoryCoalescingViz result={result} />);

    expect(screen.getByTestId("memory-segment-0")).toBeInTheDocument();
    expect(screen.queryByTestId("memory-segment-1")).not.toBeInTheDocument();
  });

  it("renders correct number of segments for multiple transactions", () => {
    const result = createNonCoalescedResult(4);
    render(<MemoryCoalescingViz result={result} />);

    expect(screen.getByTestId("memory-segment-0")).toBeInTheDocument();
    expect(screen.getByTestId("memory-segment-1")).toBeInTheDocument();
    expect(screen.getByTestId("memory-segment-2")).toBeInTheDocument();
    expect(screen.getByTestId("memory-segment-3")).toBeInTheDocument();
    expect(screen.queryByTestId("memory-segment-4")).not.toBeInTheDocument();
  });

  it("shows efficiency metrics text", () => {
    const result = createCoalescedResult();
    render(<MemoryCoalescingViz result={result} />);

    const metricsEl = screen.getByTestId("efficiency-metrics");
    expect(metricsEl).toBeInTheDocument();
    expect(metricsEl.textContent).toContain("Transactions: 1");
    expect(metricsEl.textContent).toContain("Min: 1");
    expect(metricsEl.textContent).toContain("Efficiency: 100.0%");
  });

  it("shows correct efficiency metrics for non-coalesced access", () => {
    const result = createNonCoalescedResult(4);
    render(<MemoryCoalescingViz result={result} />);

    const metricsEl = screen.getByTestId("efficiency-metrics");
    expect(metricsEl.textContent).toContain("Transactions: 4");
    expect(metricsEl.textContent).toContain("Min: 1");
    expect(metricsEl.textContent).toContain("Efficiency: 25.0%");
  });

  it("uses efficient styling for single transaction", () => {
    const result = createCoalescedResult();
    render(<MemoryCoalescingViz result={result} />);

    const indicator = screen.getByTestId("efficiency-indicator");
    expect(indicator.getAttribute("data-efficient")).toBe("true");
  });

  it("uses inefficient styling for multiple transactions", () => {
    const result = createNonCoalescedResult(3);
    render(<MemoryCoalescingViz result={result} />);

    const indicator = screen.getByTestId("efficiency-indicator");
    expect(indicator.getAttribute("data-efficient")).toBe("false");
  });

  it("shows 'Fully Coalesced' badge when efficiency is 100%", () => {
    const result = createCoalescedResult();
    render(<MemoryCoalescingViz result={result} />);

    expect(screen.getByTestId("fully-coalesced-badge")).toBeInTheDocument();
    expect(screen.getByText("Fully Coalesced")).toBeInTheDocument();
  });

  it("does not show 'Fully Coalesced' badge when efficiency is below 100%", () => {
    const result = createNonCoalescedResult(2);
    render(<MemoryCoalescingViz result={result} />);

    expect(screen.queryByTestId("fully-coalesced-badge")).not.toBeInTheDocument();
  });

  it("shows transaction count indicator for non-coalesced patterns", () => {
    const result = createNonCoalescedResult(4);
    render(<MemoryCoalescingViz result={result} />);

    const countIndicator = screen.getByTestId("transaction-count-indicator");
    expect(countIndicator).toBeInTheDocument();
    expect(countIndicator.textContent).toContain("4 txns");
  });

  it("does not show transaction count indicator for coalesced patterns", () => {
    const result = createCoalescedResult();
    render(<MemoryCoalescingViz result={result} />);

    expect(
      screen.queryByTestId("transaction-count-indicator")
    ).not.toBeInTheDocument();
  });

  it("renders connection lines for all 32 threads", () => {
    const result = createCoalescedResult();
    render(<MemoryCoalescingViz result={result} />);

    for (let i = 0; i < 32; i++) {
      expect(screen.getByTestId(`connection-line-${i}`)).toBeInTheDocument();
    }
  });

  it("renders the SVG root element with proper accessibility attributes", () => {
    const result = createCoalescedResult();
    render(<MemoryCoalescingViz result={result} />);

    const svg = screen.getByTestId("memory-coalescing-viz");
    expect(svg.tagName.toLowerCase()).toBe("svg");
    expect(svg.getAttribute("role")).toBe("img");
    expect(svg.getAttribute("aria-label")).toContain("Memory coalescing");
  });
});
