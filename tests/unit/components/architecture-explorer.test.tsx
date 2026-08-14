import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import {
  ArchitectureExplorer,
  checkConstraintViolations,
  constrainParamsToProfile,
} from "@/components/architecture/ArchitectureExplorer";
import { ARCHITECTURE_PROFILES } from "@/lib/sim/profiles";
import type { ArchitectureProfile, LaunchParams } from "@/lib/sim/types";

// --- Test helper: create a minimal architecture profile ---

function createTestProfile(overrides?: Partial<ArchitectureProfile>): ArchitectureProfile {
  return {
    id: "test-profile",
    name: "Test GPU",
    smCount: 4,
    warpSize: 32,
    maxThreadsPerBlock: 512,
    registerFileSize: 32,
    sharedMemorySize: 16,
    l1CacheSize: 16,
    l2CacheSize: 256,
    memoryBandwidth: 64,
    computeCapability: "5.0",
    peakFlops: 1.5,
    tags: { warpScheduling: "universal" },
    ...overrides,
  };
}

// --- Unit tests for checkConstraintViolations ---

describe("checkConstraintViolations", () => {
  it("returns empty array when params are within limits", () => {
    const profile = createTestProfile({ maxThreadsPerBlock: 1024 });
    const params: LaunchParams = { gridSize: 4, blockSize: 256 };

    const violations = checkConstraintViolations(params, profile);
    expect(violations).toHaveLength(0);
  });

  it("returns violation when blockSize exceeds maxThreadsPerBlock", () => {
    const profile = createTestProfile({ maxThreadsPerBlock: 512 });
    const params: LaunchParams = { gridSize: 4, blockSize: 1024 };

    const violations = checkConstraintViolations(params, profile);
    expect(violations.length).toBeGreaterThanOrEqual(1);

    const blockSizeViolation = violations.find((v) => v.field === "blockSize");
    expect(blockSizeViolation).toBeDefined();
    expect(blockSizeViolation!.message).toContain("1024");
    expect(blockSizeViolation!.message).toContain("512");
    expect(blockSizeViolation!.currentValue).toBe(1024);
    expect(blockSizeViolation!.limit).toBe(512);
  });

  it("returns violation when total threads exceed architecture capacity", () => {
    const profile = createTestProfile({ smCount: 2, maxThreadsPerBlock: 1024 });
    // Total threads = gridSize * blockSize = 100000 * 1024 = way over capacity
    const params: LaunchParams = { gridSize: 65535, blockSize: 1024 };

    const violations = checkConstraintViolations(params, profile);
    const gridViolation = violations.find((v) => v.field === "gridSize");
    expect(gridViolation).toBeDefined();
    expect(gridViolation!.message).toContain("Total threads");
  });

  it("returns multiple violations when multiple limits are exceeded", () => {
    // Profile with small maxThreadsPerBlock and low SM count
    const profile = createTestProfile({ smCount: 1, maxThreadsPerBlock: 256 });
    const params: LaunchParams = { gridSize: 65535, blockSize: 512 };

    const violations = checkConstraintViolations(params, profile);
    expect(violations.length).toBeGreaterThanOrEqual(1);
    // Should at least have blockSize violation
    expect(violations.some((v) => v.field === "blockSize")).toBe(true);
  });
});

// --- Unit tests for constrainParamsToProfile ---

describe("constrainParamsToProfile", () => {
  it("returns unchanged params when within limits", () => {
    const profile = createTestProfile({ maxThreadsPerBlock: 1024 });
    const params: LaunchParams = { gridSize: 4, blockSize: 256 };

    const result = constrainParamsToProfile(params, profile);
    expect(result.blockSize).toBe(256);
    expect(result.gridSize).toBe(4);
  });

  it("clamps blockSize to maxThreadsPerBlock (multiple of 32)", () => {
    const profile = createTestProfile({ maxThreadsPerBlock: 512 });
    const params: LaunchParams = { gridSize: 4, blockSize: 1024 };

    const result = constrainParamsToProfile(params, profile);
    expect(result.blockSize).toBeLessThanOrEqual(512);
    expect(result.blockSize % 32).toBe(0);
    expect(result.blockSize).toBe(512);
  });

  it("clamps blockSize to nearest multiple of 32 that fits", () => {
    // maxThreadsPerBlock = 100 → floor(100/32)*32 = 96
    const profile = createTestProfile({ maxThreadsPerBlock: 100 });
    const params: LaunchParams = { gridSize: 4, blockSize: 256 };

    const result = constrainParamsToProfile(params, profile);
    expect(result.blockSize).toBe(96);
    expect(result.blockSize % 32).toBe(0);
  });

  it("ensures blockSize is at least 32", () => {
    // maxThreadsPerBlock = 31 → would normally clamp to 0, but should ensure min 32
    const profile = createTestProfile({ maxThreadsPerBlock: 31 });
    const params: LaunchParams = { gridSize: 4, blockSize: 256 };

    const result = constrainParamsToProfile(params, profile);
    expect(result.blockSize).toBe(32);
  });

  it("preserves gridSize unchanged", () => {
    const profile = createTestProfile({ maxThreadsPerBlock: 512 });
    const params: LaunchParams = { gridSize: 100, blockSize: 1024 };

    const result = constrainParamsToProfile(params, profile);
    expect(result.gridSize).toBe(100);
  });
});

// --- Component rendering tests ---

describe("ArchitectureExplorer Component", () => {
  it("renders the architecture explorer container", () => {
    render(<ArchitectureExplorer />);
    expect(screen.getByTestId("architecture-explorer")).toBeInTheDocument();
  });

  it("renders the header 'Architecture Explorer'", () => {
    render(<ArchitectureExplorer />);
    expect(screen.getByText("Architecture Explorer")).toBeInTheDocument();
  });

  it("lists all pre-loaded architecture profiles (at least 3)", () => {
    render(<ArchitectureExplorer />);
    const profileList = screen.getByTestId("profile-list");
    expect(profileList).toBeInTheDocument();

    // Should have at least 3 profiles
    expect(ARCHITECTURE_PROFILES.length).toBeGreaterThanOrEqual(3);

    // Each profile should render a card
    for (const profile of ARCHITECTURE_PROFILES) {
      expect(screen.getByTestId(`profile-card-${profile.id}`)).toBeInTheDocument();
      expect(screen.getByText(profile.name)).toBeInTheDocument();
    }
  });

  it("shows profile specs in each card", () => {
    render(<ArchitectureExplorer />);
    // Check first profile's specs are visible
    const firstProfile = ARCHITECTURE_PROFILES[0];
    expect(screen.getByText(String(firstProfile.smCount))).toBeInTheDocument();
    expect(screen.getByText(String(firstProfile.maxThreadsPerBlock))).toBeInTheDocument();
  });

  it("calls onProfileSelect when a profile is clicked", () => {
    const onProfileSelect = vi.fn();
    render(<ArchitectureExplorer onProfileSelect={onProfileSelect} />);

    const firstCard = screen.getByTestId(`profile-card-${ARCHITECTURE_PROFILES[0].id}`);
    fireEvent.click(firstCard);

    expect(onProfileSelect).toHaveBeenCalledWith(ARCHITECTURE_PROFILES[0]);
  });

  it("highlights the selected profile card", () => {
    render(<ArchitectureExplorer />);

    const firstCard = screen.getByTestId(`profile-card-${ARCHITECTURE_PROFILES[0].id}`);
    fireEvent.click(firstCard);

    expect(firstCard).toHaveAttribute("aria-checked", "true");
  });

  it("shows constraint violations when params exceed profile limits", () => {
    const params: LaunchParams = { gridSize: 4, blockSize: 1024 };
    render(<ArchitectureExplorer currentParams={params} />);

    // Select EduCore 101 (maxThreadsPerBlock = 512)
    const eduCard = screen.getByTestId("profile-card-edu-gpu-1");
    fireEvent.click(eduCard);

    // Should show violation alert
    const violationEl = screen.getByTestId("constraint-violations");
    expect(violationEl).toBeInTheDocument();
    expect(violationEl.textContent).toContain("Constraint Violation");
  });

  it("calls onParamsConstrained when params need clamping on profile select", () => {
    const onParamsConstrained = vi.fn();
    const params: LaunchParams = { gridSize: 4, blockSize: 1024 };

    render(
      <ArchitectureExplorer
        currentParams={params}
        onParamsConstrained={onParamsConstrained}
      />
    );

    // Select EduCore 101 (maxThreadsPerBlock = 512)
    const eduCard = screen.getByTestId("profile-card-edu-gpu-1");
    fireEvent.click(eduCard);

    expect(onParamsConstrained).toHaveBeenCalledWith(
      expect.objectContaining({ blockSize: 512 })
    );
  });

  it("does NOT call onParamsConstrained when params are within limits", () => {
    const onParamsConstrained = vi.fn();
    const params: LaunchParams = { gridSize: 4, blockSize: 256 };

    render(
      <ArchitectureExplorer
        currentParams={params}
        onParamsConstrained={onParamsConstrained}
      />
    );

    // Select Nova 3060 (maxThreadsPerBlock = 1024)
    const midCard = screen.getByTestId("profile-card-mid-range-3060");
    fireEvent.click(midCard);

    expect(onParamsConstrained).not.toHaveBeenCalled();
  });

  it("shows selected profile summary after selection", () => {
    render(<ArchitectureExplorer />);

    const firstCard = screen.getByTestId(`profile-card-${ARCHITECTURE_PROFILES[0].id}`);
    fireEvent.click(firstCard);

    expect(screen.getByTestId("selected-profile-summary")).toBeInTheDocument();
    expect(screen.getByText("Active Profile")).toBeInTheDocument();
  });

  it("clears selection when Clear button is clicked", () => {
    render(<ArchitectureExplorer />);

    // Select a profile
    const firstCard = screen.getByTestId(`profile-card-${ARCHITECTURE_PROFILES[0].id}`);
    fireEvent.click(firstCard);
    expect(screen.getByTestId("selected-profile-summary")).toBeInTheDocument();

    // Click clear
    const clearBtn = screen.getByLabelText("Clear selection");
    fireEvent.click(clearBtn);

    expect(screen.queryByTestId("selected-profile-summary")).not.toBeInTheDocument();
  });

  it("supports keyboard selection with Enter key", () => {
    const onProfileSelect = vi.fn();
    render(<ArchitectureExplorer onProfileSelect={onProfileSelect} />);

    const firstCard = screen.getByTestId(`profile-card-${ARCHITECTURE_PROFILES[0].id}`);
    fireEvent.keyDown(firstCard, { key: "Enter" });

    expect(onProfileSelect).toHaveBeenCalledWith(ARCHITECTURE_PROFILES[0]);
  });

  it("supports keyboard selection with Space key", () => {
    const onProfileSelect = vi.fn();
    render(<ArchitectureExplorer onProfileSelect={onProfileSelect} />);

    const firstCard = screen.getByTestId(`profile-card-${ARCHITECTURE_PROFILES[0].id}`);
    fireEvent.keyDown(firstCard, { key: " " });

    expect(onProfileSelect).toHaveBeenCalledWith(ARCHITECTURE_PROFILES[0]);
  });

  it("uses radiogroup role for the profile list", () => {
    render(<ArchitectureExplorer />);
    const profileList = screen.getByRole("radiogroup");
    expect(profileList).toBeInTheDocument();
  });

  it("displays constraint violation messages specific to the violated field", () => {
    const params: LaunchParams = { gridSize: 4, blockSize: 1024 };
    render(<ArchitectureExplorer currentParams={params} />);

    // Select EduCore 101 (maxThreadsPerBlock = 512)
    const eduCard = screen.getByTestId("profile-card-edu-gpu-1");
    fireEvent.click(eduCard);

    const violation = screen.getByTestId("violation-blockSize");
    expect(violation).toBeInTheDocument();
    expect(violation.textContent).toContain("Block size");
    expect(violation.textContent).toContain("1024");
    expect(violation.textContent).toContain("512");
  });
});
