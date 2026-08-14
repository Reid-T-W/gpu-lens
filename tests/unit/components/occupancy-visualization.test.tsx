import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { OccupancyVisualization } from "@/components/visualization/OccupancyVisualization";
import type { OccupancyResult } from "@/lib/analyzers/occupancy-calculator";

// --- Helpers to create OccupancyResult fixtures ---

function makeHighOccupancyResult(): OccupancyResult {
  return {
    achievedOccupancy: 0.875, // 87.5% → green
    activeWarps: 56,
    maxWarps: 64,
    limitingFactor: "registers",
    warpLimitByRegisters: 56,
    warpLimitBySharedMemory: 64,
    warpLimitByBlockSize: 64,
  };
}

function makeMediumOccupancyResult(): OccupancyResult {
  return {
    achievedOccupancy: 0.5, // 50% → amber
    activeWarps: 32,
    maxWarps: 64,
    limitingFactor: "shared_memory",
    warpLimitByRegisters: 64,
    warpLimitBySharedMemory: 32,
    warpLimitByBlockSize: 64,
  };
}

function makeLowOccupancyResult(): OccupancyResult {
  return {
    achievedOccupancy: 0.125, // 12.5% → red
    activeWarps: 8,
    maxWarps: 64,
    limitingFactor: "block_size",
    warpLimitByRegisters: 64,
    warpLimitBySharedMemory: 64,
    warpLimitByBlockSize: 8,
  };
}

function makeZeroOccupancyResult(): OccupancyResult {
  return {
    achievedOccupancy: 0,
    activeWarps: 0,
    maxWarps: 64,
    limitingFactor: "registers",
    warpLimitByRegisters: 0,
    warpLimitBySharedMemory: 64,
    warpLimitByBlockSize: 64,
    error:
      "Zero occupancy: registers constraint allows 0 warps. Each warp requires 8160 registers but only 8192 are available per SM.",
  };
}

describe("OccupancyVisualization", () => {
  it("shows occupancy percentage", () => {
    render(<OccupancyVisualization result={makeHighOccupancyResult()} />);

    const label = screen.getByTestId("occupancy-percentage");
    expect(label).toBeInTheDocument();
    expect(label.textContent).toContain("Occupancy: 88%");
  });

  it("shows active warps and max warps", () => {
    render(<OccupancyVisualization result={makeHighOccupancyResult()} />);

    const warpCounts = screen.getByTestId("warp-counts");
    expect(warpCounts).toBeInTheDocument();
    expect(warpCounts.textContent).toContain("Active Warps: 56");
    expect(warpCounts.textContent).toContain("Max Warps: 64");
  });

  it("shows resource limits for each resource", () => {
    render(<OccupancyVisualization result={makeHighOccupancyResult()} />);

    const registers = screen.getByTestId("limit-registers");
    expect(registers).toBeInTheDocument();

    const sharedMemory = screen.getByTestId("limit-shared-memory");
    expect(sharedMemory).toBeInTheDocument();

    const blockSize = screen.getByTestId("limit-block-size");
    expect(blockSize).toBeInTheDocument();
  });

  it("highlights limiting factor with data-limiting=\"true\" for registers", () => {
    render(<OccupancyVisualization result={makeHighOccupancyResult()} />);

    const registers = screen.getByTestId("limit-registers");
    expect(registers).toHaveAttribute("data-limiting", "true");

    const sharedMemory = screen.getByTestId("limit-shared-memory");
    expect(sharedMemory).not.toHaveAttribute("data-limiting");

    const blockSize = screen.getByTestId("limit-block-size");
    expect(blockSize).not.toHaveAttribute("data-limiting");
  });

  it("highlights limiting factor with data-limiting=\"true\" for shared_memory", () => {
    render(<OccupancyVisualization result={makeMediumOccupancyResult()} />);

    const registers = screen.getByTestId("limit-registers");
    expect(registers).not.toHaveAttribute("data-limiting");

    const sharedMemory = screen.getByTestId("limit-shared-memory");
    expect(sharedMemory).toHaveAttribute("data-limiting", "true");

    const blockSize = screen.getByTestId("limit-block-size");
    expect(blockSize).not.toHaveAttribute("data-limiting");
  });

  it("highlights limiting factor with data-limiting=\"true\" for block_size", () => {
    render(<OccupancyVisualization result={makeLowOccupancyResult()} />);

    const registers = screen.getByTestId("limit-registers");
    expect(registers).not.toHaveAttribute("data-limiting");

    const sharedMemory = screen.getByTestId("limit-shared-memory");
    expect(sharedMemory).not.toHaveAttribute("data-limiting");

    const blockSize = screen.getByTestId("limit-block-size");
    expect(blockSize).toHaveAttribute("data-limiting", "true");
  });

  it("shows limiting factor label", () => {
    render(<OccupancyVisualization result={makeMediumOccupancyResult()} />);

    const label = screen.getByTestId("limiting-factor");
    expect(label).toBeInTheDocument();
    expect(label.textContent).toContain("Limiting Factor: shared_memory");
  });

  it("shows error message when zero occupancy", () => {
    render(<OccupancyVisualization result={makeZeroOccupancyResult()} />);

    const errorEl = screen.getByTestId("occupancy-error");
    expect(errorEl).toBeInTheDocument();
    expect(errorEl.textContent).toContain("Zero occupancy");
    expect(errorEl.textContent).toContain("registers constraint");
  });

  it("does not show error when occupancy is non-zero", () => {
    render(<OccupancyVisualization result={makeHighOccupancyResult()} />);

    expect(screen.queryByTestId("occupancy-error")).not.toBeInTheDocument();
  });

  it("bar width is proportional to achievedOccupancy", () => {
    render(<OccupancyVisualization result={makeMediumOccupancyResult()} />);

    const bar = screen.getByTestId("occupancy-bar");
    // Bar total width is 420, 50% occupancy → 210px width
    expect(bar).toHaveAttribute("width", "210");
  });

  it("bar color is green when occupancy > 75%", () => {
    render(<OccupancyVisualization result={makeHighOccupancyResult()} />);

    const bar = screen.getByTestId("occupancy-bar");
    expect(bar).toHaveAttribute("data-color", "#22c55e");
  });

  it("bar color is amber when occupancy is between 25% and 75%", () => {
    render(<OccupancyVisualization result={makeMediumOccupancyResult()} />);

    const bar = screen.getByTestId("occupancy-bar");
    expect(bar).toHaveAttribute("data-color", "#f59e0b");
  });

  it("bar color is red when occupancy < 25%", () => {
    render(<OccupancyVisualization result={makeLowOccupancyResult()} />);

    const bar = screen.getByTestId("occupancy-bar");
    expect(bar).toHaveAttribute("data-color", "#ef4444");
  });
});
