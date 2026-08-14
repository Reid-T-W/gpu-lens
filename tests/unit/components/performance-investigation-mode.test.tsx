/**
 * Unit tests for PerformanceInvestigationMode component.
 * Verifies loading state, no-bottleneck message, diagnostic card rendering,
 * card expansion, and click-to-highlight behavior.
 *
 * Requirements: 16.1, 16.2, 16.3, 16.4
 */

import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, waitFor, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PerformanceInvestigationMode } from "@/components/modes/PerformanceInvestigationMode";
import { useAppStore } from "@/store";
import type { EventLog, SimEvent } from "@/lib/sim/events";
import type { Bottleneck } from "@/lib/analyzers/performance-analyzer";

// --- Mock the performance analyzer ---

const mockAnalyzePerformance = vi.fn<(eventLog: EventLog) => Bottleneck[]>();

vi.mock("@/lib/analyzers/performance-analyzer", () => ({
  analyzePerformance: (eventLog: EventLog) => mockAnalyzePerformance(eventLog),
}));

// --- Helpers ---

function createMockEventLog(eventCount: number = 10): EventLog {
  const events: SimEvent[] = Array.from({ length: eventCount }, (_, i) => ({
    id: i,
    type: "instruction_issue" as const,
    cycle: i,
    componentId: `sm-0`,
    details: {
      warpId: 0,
      instruction: { index: 0, opcode: "ADD" as const, operands: [], isBranch: false },
      activeMask: 0xffffffff,
    },
  }));

  return {
    events,
    totalCycles: eventCount,
    config: {
      kernel: {
        id: "vec-add",
        name: "Vector Addition",
        source: "C[i]=A[i]+B[i]",
        instructions: [],
      },
      launchParams: { gridSize: 1, blockSize: 32 },
      architectureProfile: {
        id: "test",
        name: "Test GPU",
        smCount: 1,
        warpSize: 32,
        maxThreadsPerBlock: 1024,
        registerFileSize: 256,
        sharedMemorySize: 48,
        l1CacheSize: 48,
        l2CacheSize: 512,
        memoryBandwidth: 320,
        computeCapability: "8.0",
        peakFlops: 10,
        tags: {},
      },
    },
    checksum: "test-checksum",
  };
}

function createMockBottlenecks(): Bottleneck[] {
  return [
    {
      id: "memory-stalls",
      severity: 0.8,
      issueDescription: "Excessive memory stalls are causing warps to wait for data.",
      affectedComponents: ["sm-0", "sm-1"],
      quantifiedImpact: "35% of total cycles",
      suggestedOptimization: "Improve data locality by using shared memory.",
      relatedEvents: [2, 5, 8],
    },
    {
      id: "bank-conflicts",
      severity: 0.5,
      issueDescription: "Shared memory bank conflicts are serializing concurrent thread accesses.",
      affectedComponents: ["sm-0"],
      quantifiedImpact: "20% of total cycles",
      suggestedOptimization: "Rearrange access patterns to avoid same-bank conflicts.",
      relatedEvents: [3, 7],
    },
  ];
}

describe("PerformanceInvestigationMode", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAnalyzePerformance.mockReturnValue([]);

    // Reset store
    useAppStore.setState({
      eventLog: null,
      activeMode: "simulation",
      currentIndex: 0,
      totalEvents: 0,
      selectedEntityId: null,
      highlightedEventIds: [],
    });
  });

  describe("Mode activation", () => {
    it("renders nothing when mode is not performance-investigation", () => {
      useAppStore.setState({ activeMode: "simulation" });
      const { container } = render(<PerformanceInvestigationMode />);
      expect(container.innerHTML).toBe("");
    });

    it("shows loading state initially when mode is activated with an event log", async () => {
      const eventLog = createMockEventLog(10);
      useAppStore.setState({
        activeMode: "performance-investigation",
        eventLog,
      });

      render(<PerformanceInvestigationMode />);

      // Should show the loading state briefly
      expect(screen.getByTestId("performance-mode-loading")).toBeInTheDocument();
      expect(screen.getByText("Analyzing event log for bottlenecks...")).toBeInTheDocument();
    });

    it("displays no-bottleneck message when analysis returns empty results", async () => {
      const eventLog = createMockEventLog(10);
      mockAnalyzePerformance.mockReturnValue([]);

      useAppStore.setState({
        activeMode: "performance-investigation",
        eventLog,
      });

      render(<PerformanceInvestigationMode />);

      await waitFor(() => {
        expect(screen.getByTestId("performance-mode-no-bottlenecks")).toBeInTheDocument();
      });

      expect(
        screen.getByText(
          "No significant bottlenecks detected. Execution appears efficient for the current configuration."
        )
      ).toBeInTheDocument();
    });

    it("displays no-bottleneck message when eventLog is null", async () => {
      useAppStore.setState({
        activeMode: "performance-investigation",
        eventLog: null,
      });

      render(<PerformanceInvestigationMode />);

      await waitFor(() => {
        expect(screen.getByTestId("performance-mode-no-bottlenecks")).toBeInTheDocument();
      });
    });
  });

  describe("Diagnostic cards rendering (Requirement 16.2)", () => {
    it("displays bottleneck cards ranked by severity (highest first)", async () => {
      const eventLog = createMockEventLog(10);
      const bottlenecks = createMockBottlenecks();
      mockAnalyzePerformance.mockReturnValue(bottlenecks);

      useAppStore.setState({
        activeMode: "performance-investigation",
        eventLog,
        totalEvents: 10,
      });

      render(<PerformanceInvestigationMode />);

      await waitFor(() => {
        expect(screen.getByTestId("performance-mode-results")).toBeInTheDocument();
      });

      const cards = screen.getAllByTestId("bottleneck-card");
      expect(cards).toHaveLength(2);

      // First card should be highest severity
      expect(cards[0]).toHaveAttribute("data-bottleneck-id", "memory-stalls");
      expect(cards[1]).toHaveAttribute("data-bottleneck-id", "bank-conflicts");
    });

    it("shows issue description and quantified impact on each card", async () => {
      const eventLog = createMockEventLog(10);
      const bottlenecks = createMockBottlenecks();
      mockAnalyzePerformance.mockReturnValue(bottlenecks);

      useAppStore.setState({
        activeMode: "performance-investigation",
        eventLog,
        totalEvents: 10,
      });

      render(<PerformanceInvestigationMode />);

      await waitFor(() => {
        expect(screen.getByTestId("performance-mode-results")).toBeInTheDocument();
      });

      expect(
        screen.getByText("Excessive memory stalls are causing warps to wait for data.")
      ).toBeInTheDocument();
      expect(screen.getByText("Impact: 35% of total cycles")).toBeInTheDocument();

      expect(
        screen.getByText("Shared memory bank conflicts are serializing concurrent thread accesses.")
      ).toBeInTheDocument();
      expect(screen.getByText("Impact: 20% of total cycles")).toBeInTheDocument();
    });

    it("shows bottleneck count in header", async () => {
      const eventLog = createMockEventLog(10);
      const bottlenecks = createMockBottlenecks();
      mockAnalyzePerformance.mockReturnValue(bottlenecks);

      useAppStore.setState({
        activeMode: "performance-investigation",
        eventLog,
        totalEvents: 10,
      });

      render(<PerformanceInvestigationMode />);

      await waitFor(() => {
        expect(screen.getByText("Performance Bottlenecks (2)")).toBeInTheDocument();
      });
    });
  });

  describe("Card expansion (Requirement 16.2)", () => {
    it("expands a card to show details when expand button is clicked", async () => {
      const user = userEvent.setup();
      const eventLog = createMockEventLog(10);
      const bottlenecks = createMockBottlenecks();
      mockAnalyzePerformance.mockReturnValue(bottlenecks);

      useAppStore.setState({
        activeMode: "performance-investigation",
        eventLog,
        totalEvents: 10,
      });

      render(<PerformanceInvestigationMode />);

      await waitFor(() => {
        expect(screen.getByTestId("performance-mode-results")).toBeInTheDocument();
      });

      // Details should not be visible initially
      expect(screen.queryByTestId("bottleneck-card-details")).not.toBeInTheDocument();

      // Click the expand button on first card
      const expandButtons = screen.getAllByLabelText("Expand details");
      await user.click(expandButtons[0]);

      // Details should now be visible
      expect(screen.getByTestId("bottleneck-card-details")).toBeInTheDocument();
      expect(screen.getByText("Affected Components")).toBeInTheDocument();
      expect(screen.getByText("sm-0")).toBeInTheDocument();
      expect(screen.getByText("sm-1")).toBeInTheDocument();
      expect(screen.getByText("Suggested Optimization")).toBeInTheDocument();
      expect(
        screen.getByText("Improve data locality by using shared memory.")
      ).toBeInTheDocument();
    });

    it("collapses an expanded card when expand button is clicked again", async () => {
      const user = userEvent.setup();
      const eventLog = createMockEventLog(10);
      const bottlenecks = createMockBottlenecks();
      mockAnalyzePerformance.mockReturnValue(bottlenecks);

      useAppStore.setState({
        activeMode: "performance-investigation",
        eventLog,
        totalEvents: 10,
      });

      render(<PerformanceInvestigationMode />);

      await waitFor(() => {
        expect(screen.getByTestId("performance-mode-results")).toBeInTheDocument();
      });

      // Expand
      const expandButtons = screen.getAllByLabelText("Expand details");
      await user.click(expandButtons[0]);
      expect(screen.getByTestId("bottleneck-card-details")).toBeInTheDocument();

      // Collapse
      const collapseButton = screen.getByLabelText("Collapse details");
      await user.click(collapseButton);
      expect(screen.queryByTestId("bottleneck-card-details")).not.toBeInTheDocument();
    });
  });

  describe("Card click to highlight (Requirement 16.3)", () => {
    it("highlights affected events in timeline when card is clicked", async () => {
      const user = userEvent.setup();
      const eventLog = createMockEventLog(10);
      const bottlenecks = createMockBottlenecks();
      mockAnalyzePerformance.mockReturnValue(bottlenecks);

      useAppStore.setState({
        activeMode: "performance-investigation",
        eventLog,
        totalEvents: 10,
      });

      render(<PerformanceInvestigationMode />);

      await waitFor(() => {
        expect(screen.getByTestId("performance-mode-results")).toBeInTheDocument();
      });

      // Click the first card
      const cards = screen.getAllByTestId("bottleneck-card");
      await user.click(cards[0]);

      // Check store state was updated
      const state = useAppStore.getState();
      expect(state.highlightedEventIds).toEqual([2, 5, 8]);
      expect(state.selectedEntityId).toBe("sm-0");
    });

    it("jumps to first related event in timeline when card is clicked", async () => {
      const user = userEvent.setup();
      const eventLog = createMockEventLog(10);
      const bottlenecks = createMockBottlenecks();
      mockAnalyzePerformance.mockReturnValue(bottlenecks);

      useAppStore.setState({
        activeMode: "performance-investigation",
        eventLog,
        totalEvents: 10,
      });

      render(<PerformanceInvestigationMode />);

      await waitFor(() => {
        expect(screen.getByTestId("performance-mode-results")).toBeInTheDocument();
      });

      // Click the first card
      const cards = screen.getAllByTestId("bottleneck-card");
      await user.click(cards[0]);

      // Check that jumpTo was called (currentIndex should be updated)
      const state = useAppStore.getState();
      expect(state.currentIndex).toBe(2);
    });

    it("deselects when clicking an already-selected card", async () => {
      const user = userEvent.setup();
      const eventLog = createMockEventLog(10);
      const bottlenecks = createMockBottlenecks();
      mockAnalyzePerformance.mockReturnValue(bottlenecks);

      useAppStore.setState({
        activeMode: "performance-investigation",
        eventLog,
        totalEvents: 10,
      });

      render(<PerformanceInvestigationMode />);

      await waitFor(() => {
        expect(screen.getByTestId("performance-mode-results")).toBeInTheDocument();
      });

      // Click the first card to select
      const cards = screen.getAllByTestId("bottleneck-card");
      await user.click(cards[0]);
      expect(useAppStore.getState().highlightedEventIds).toEqual([2, 5, 8]);

      // Click again to deselect
      await user.click(cards[0]);
      expect(useAppStore.getState().highlightedEventIds).toEqual([]);
      expect(useAppStore.getState().selectedEntityId).toBe(null);
    });

    it("marks selected card with data-selected attribute", async () => {
      const user = userEvent.setup();
      const eventLog = createMockEventLog(10);
      const bottlenecks = createMockBottlenecks();
      mockAnalyzePerformance.mockReturnValue(bottlenecks);

      useAppStore.setState({
        activeMode: "performance-investigation",
        eventLog,
        totalEvents: 10,
      });

      render(<PerformanceInvestigationMode />);

      await waitFor(() => {
        expect(screen.getByTestId("performance-mode-results")).toBeInTheDocument();
      });

      const cards = screen.getAllByTestId("bottleneck-card");
      expect(cards[0]).not.toHaveAttribute("data-selected");

      await user.click(cards[0]);
      expect(cards[0]).toHaveAttribute("data-selected", "true");
    });
  });

  describe("Accessibility", () => {
    it("has proper ARIA labels for the results region", async () => {
      const eventLog = createMockEventLog(10);
      const bottlenecks = createMockBottlenecks();
      mockAnalyzePerformance.mockReturnValue(bottlenecks);

      useAppStore.setState({
        activeMode: "performance-investigation",
        eventLog,
        totalEvents: 10,
      });

      render(<PerformanceInvestigationMode />);

      await waitFor(() => {
        expect(screen.getByTestId("performance-mode-results")).toBeInTheDocument();
      });

      expect(screen.getByRole("region", { name: "Performance bottleneck analysis" })).toBeInTheDocument();
      expect(screen.getByRole("list", { name: "Diagnostic cards" })).toBeInTheDocument();
    });

    it("loading state has aria-busy and role status", () => {
      const eventLog = createMockEventLog(10);
      useAppStore.setState({
        activeMode: "performance-investigation",
        eventLog,
      });

      render(<PerformanceInvestigationMode />);

      const loadingEl = screen.getByTestId("performance-mode-loading");
      expect(loadingEl).toHaveAttribute("aria-busy", "true");
      expect(loadingEl).toHaveAttribute("role", "status");
    });

    it("expand button has aria-expanded state", async () => {
      const user = userEvent.setup();
      const eventLog = createMockEventLog(10);
      const bottlenecks = createMockBottlenecks();
      mockAnalyzePerformance.mockReturnValue(bottlenecks);

      useAppStore.setState({
        activeMode: "performance-investigation",
        eventLog,
        totalEvents: 10,
      });

      render(<PerformanceInvestigationMode />);

      await waitFor(() => {
        expect(screen.getByTestId("performance-mode-results")).toBeInTheDocument();
      });

      const expandButtons = screen.getAllByLabelText("Expand details");
      expect(expandButtons[0]).toHaveAttribute("aria-expanded", "false");

      await user.click(expandButtons[0]);
      expect(screen.getByLabelText("Collapse details")).toHaveAttribute("aria-expanded", "true");
    });
  });
});
