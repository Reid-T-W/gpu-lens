/**
 * Unit tests for TimelinePanel component.
 * Verifies empty state, marker rendering, current event highlight,
 * click-to-jump, and event type visual indicators.
 *
 * Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6
 */

import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TimelinePanel } from "@/components/playback/TimelinePanel";
import { useAppStore } from "@/store";
import type { SimEvent, EventLog } from "@/lib/sim/events";
import type { SimEventType } from "@/lib/sim/events";

// --- Helpers ---

function createMockEvent(
  id: number,
  type: SimEventType,
  cycle: number,
  componentId: string = "sm-0"
): SimEvent {
  return {
    id,
    type,
    cycle,
    componentId,
    details: {
      warpId: 0,
      instruction: { index: 0, opcode: "ADD", operands: [], isBranch: false },
      activeMask: 0xffffffff,
    },
  };
}

function createMockEventLog(events: SimEvent[]): EventLog {
  return {
    events,
    totalCycles: events.length > 0 ? events[events.length - 1].cycle + 1 : 0,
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

function setStoreState(overrides: {
  eventLog?: EventLog | null;
  currentIndex?: number;
  totalEvents?: number;
  status?: "stopped" | "playing" | "paused";
}) {
  const store = useAppStore.getState();

  // Set eventLog via direct setState
  useAppStore.setState({
    eventLog: overrides.eventLog ?? null,
    currentIndex: overrides.currentIndex ?? 0,
    totalEvents: overrides.totalEvents ?? 0,
    status: overrides.status ?? "stopped",
  });
}

describe("TimelinePanel", () => {
  beforeEach(() => {
    // Reset store to initial state
    useAppStore.setState({
      eventLog: null,
      currentIndex: 0,
      totalEvents: 0,
      status: "stopped",
      isAtStart: true,
      isAtEnd: true,
    });
  });

  describe("Empty state (Requirement 5.6)", () => {
    it("shows empty message when no eventLog exists", () => {
      render(<TimelinePanel />);

      expect(screen.getByTestId("timeline-empty")).toBeInTheDocument();
      expect(
        screen.getByText("No events to display. Run a simulation to populate the timeline.")
      ).toBeInTheDocument();
    });

    it("shows empty message when eventLog has 0 events", () => {
      setStoreState({ eventLog: createMockEventLog([]) });
      render(<TimelinePanel />);

      expect(screen.getByTestId("timeline-empty")).toBeInTheDocument();
    });
  });

  describe("Rendering event markers (Requirement 5.1)", () => {
    it("renders markers when eventLog has events", () => {
      const events = [
        createMockEvent(0, "instruction_issue", 0),
        createMockEvent(1, "memory_request", 1),
        createMockEvent(2, "warp_stall", 2),
      ];
      setStoreState({
        eventLog: createMockEventLog(events),
        totalEvents: events.length,
      });

      render(<TimelinePanel />);

      expect(screen.getByTestId("timeline-track")).toBeInTheDocument();
      const markers = screen.getAllByTestId("timeline-marker");
      expect(markers).toHaveLength(3);
    });

    it("renders markers in a scrollable container", () => {
      const events = [
        createMockEvent(0, "instruction_issue", 0),
        createMockEvent(1, "memory_request", 1),
      ];
      setStoreState({
        eventLog: createMockEventLog(events),
        totalEvents: events.length,
      });

      render(<TimelinePanel />);

      const scrollContainer = screen.getByTestId("timeline-scroll-container");
      expect(scrollContainer).toBeInTheDocument();
    });
  });

  describe("Current event highlight (Requirement 5.5)", () => {
    it("marks the current event with data-current attribute", () => {
      const events = [
        createMockEvent(0, "instruction_issue", 0),
        createMockEvent(1, "memory_request", 1),
        createMockEvent(2, "warp_stall", 2),
      ];
      setStoreState({
        eventLog: createMockEventLog(events),
        totalEvents: events.length,
        currentIndex: 1,
      });

      render(<TimelinePanel />);

      const markers = screen.getAllByTestId("timeline-marker");
      expect(markers[0]).not.toHaveAttribute("data-current");
      expect(markers[1]).toHaveAttribute("data-current", "true");
      expect(markers[2]).not.toHaveAttribute("data-current");
    });

    it("sets aria-current on the current event marker", () => {
      const events = [
        createMockEvent(0, "instruction_issue", 0),
        createMockEvent(1, "memory_request", 1),
      ];
      setStoreState({
        eventLog: createMockEventLog(events),
        totalEvents: events.length,
        currentIndex: 0,
      });

      render(<TimelinePanel />);

      const markers = screen.getAllByTestId("timeline-marker");
      expect(markers[0]).toHaveAttribute("aria-current", "true");
      expect(markers[1]).not.toHaveAttribute("aria-current");
    });
  });

  describe("Click marker to jump (Requirement 5.2)", () => {
    it("calls jumpTo with the event index when a marker is clicked", async () => {
      const user = userEvent.setup();
      const events = [
        createMockEvent(0, "instruction_issue", 0),
        createMockEvent(1, "memory_request", 1),
        createMockEvent(2, "warp_stall", 2),
      ];
      setStoreState({
        eventLog: createMockEventLog(events),
        totalEvents: events.length,
        currentIndex: 0,
      });

      // Spy on jumpTo
      const jumpToSpy = vi.fn();
      useAppStore.setState({ jumpTo: jumpToSpy });

      render(<TimelinePanel />);

      const markers = screen.getAllByTestId("timeline-marker");
      await user.click(markers[2]);

      expect(jumpToSpy).toHaveBeenCalledWith(2);
    });

    it("calls jumpTo with index 0 when first marker is clicked", async () => {
      const user = userEvent.setup();
      const events = [
        createMockEvent(0, "instruction_issue", 0),
        createMockEvent(1, "memory_request", 1),
      ];
      setStoreState({
        eventLog: createMockEventLog(events),
        totalEvents: events.length,
        currentIndex: 1,
      });

      const jumpToSpy = vi.fn();
      useAppStore.setState({ jumpTo: jumpToSpy });

      render(<TimelinePanel />);

      const markers = screen.getAllByTestId("timeline-marker");
      await user.click(markers[0]);

      expect(jumpToSpy).toHaveBeenCalledWith(0);
    });
  });

  describe("Event type visual indicators (Requirement 5.1)", () => {
    it("assigns correct data-event-type attributes to each marker", () => {
      const events = [
        createMockEvent(0, "instruction_issue", 0),
        createMockEvent(1, "memory_request", 1),
        createMockEvent(2, "cache_hit", 2),
        createMockEvent(3, "warp_stall", 3),
        createMockEvent(4, "sync_barrier", 4),
        createMockEvent(5, "bank_conflict", 5),
        createMockEvent(6, "data_movement", 6),
      ];
      setStoreState({
        eventLog: createMockEventLog(events),
        totalEvents: events.length,
      });

      render(<TimelinePanel />);

      const markers = screen.getAllByTestId("timeline-marker");
      expect(markers[0]).toHaveAttribute("data-event-type", "instruction_issue");
      expect(markers[1]).toHaveAttribute("data-event-type", "memory_request");
      expect(markers[2]).toHaveAttribute("data-event-type", "cache_hit");
      expect(markers[3]).toHaveAttribute("data-event-type", "warp_stall");
      expect(markers[4]).toHaveAttribute("data-event-type", "sync_barrier");
      expect(markers[5]).toHaveAttribute("data-event-type", "bank_conflict");
      expect(markers[6]).toHaveAttribute("data-event-type", "data_movement");
    });

    it("assigns correct data-event-category for distinguishing event types", () => {
      const events = [
        createMockEvent(0, "instruction_issue", 0),
        createMockEvent(1, "memory_request", 1),
        createMockEvent(2, "warp_stall", 2),
        createMockEvent(3, "sync_barrier", 3),
      ];
      setStoreState({
        eventLog: createMockEventLog(events),
        totalEvents: events.length,
      });

      render(<TimelinePanel />);

      const markers = screen.getAllByTestId("timeline-marker");
      expect(markers[0]).toHaveAttribute("data-event-category", "instruction");
      expect(markers[1]).toHaveAttribute("data-event-category", "memory");
      expect(markers[2]).toHaveAttribute("data-event-category", "warp");
      expect(markers[3]).toHaveAttribute("data-event-category", "sync");
    });
  });

  describe("Tooltip on hover (Requirement 5.4)", () => {
    it("includes event type, cycle, and component in the title attribute", () => {
      const events = [
        createMockEvent(0, "instruction_issue", 5, "sm-2"),
      ];
      setStoreState({
        eventLog: createMockEventLog(events),
        totalEvents: events.length,
      });

      render(<TimelinePanel />);

      const markers = screen.getAllByTestId("timeline-marker");
      const title = markers[0].getAttribute("title");
      expect(title).toContain("Instruction");
      expect(title).toContain("5");
      expect(title).toContain("sm-2");
    });
  });

  describe("Event counter display", () => {
    it("shows current event position out of total", () => {
      const events = [
        createMockEvent(0, "instruction_issue", 0),
        createMockEvent(1, "memory_request", 1),
        createMockEvent(2, "warp_stall", 2),
      ];
      setStoreState({
        eventLog: createMockEventLog(events),
        totalEvents: 3,
        currentIndex: 1,
      });

      render(<TimelinePanel />);

      expect(screen.getByText("Event 2 of 3")).toBeInTheDocument();
    });
  });

  describe("Accessibility", () => {
    it("has proper ARIA role and label", () => {
      const events = [createMockEvent(0, "instruction_issue", 0)];
      setStoreState({
        eventLog: createMockEventLog(events),
        totalEvents: events.length,
      });

      render(<TimelinePanel />);

      const region = screen.getByRole("region", { name: "Timeline" });
      expect(region).toBeInTheDocument();
    });

    it("markers have aria-label with event details", () => {
      const events = [createMockEvent(0, "cache_miss", 12, "l1-cache")];
      setStoreState({
        eventLog: createMockEventLog(events),
        totalEvents: events.length,
      });

      render(<TimelinePanel />);

      const marker = screen.getByTestId("timeline-marker");
      expect(marker).toHaveAttribute(
        "aria-label",
        "Cache Miss, cycle 12, component l1-cache"
      );
    });

    it("empty state has region role", () => {
      render(<TimelinePanel />);

      const region = screen.getByRole("region", { name: "Timeline" });
      expect(region).toBeInTheDocument();
    });
  });
});
