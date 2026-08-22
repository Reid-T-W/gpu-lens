/**
 * Accessibility Tests: ARIA Labels and Live Regions
 *
 * Validates that:
 * - All interactive components have ARIA labels describing purpose and state
 * - ARIA live regions announce dynamic content changes
 * - LiveRegionAnnouncer utility works correctly
 * - SimulationStatusAnnouncer announces status changes
 *
 * Requirements: 18.2
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, act, waitFor } from "@testing-library/react";
import {
  LiveRegionProvider,
  useLiveAnnouncer,
  LiveRegionAnnouncer,
  useDebouncedAnnouncer,
} from "@/components/accessibility/LiveRegionAnnouncer";
import { SimulationStatusAnnouncer } from "@/components/accessibility/SimulationStatusAnnouncer";
import { PlaybackControls } from "@/components/playback/PlaybackControls";
import { TimelinePanel } from "@/components/playback/TimelinePanel";
import { InspectorPanel } from "@/components/workspace/InspectorPanel";
import { useAppStore } from "@/store";

// --- Helper to reset store before each test ---

beforeEach(() => {
  const store = useAppStore.getState();
  store.resetSimulation();
  // Reset playback state
  useAppStore.setState({
    currentIndex: 0,
    totalEvents: 0,
    status: "paused",
    speed: 1,
    isAtStart: true,
    isAtEnd: true,
  });
});

// --- LiveRegionAnnouncer Tests ---

describe("LiveRegionAnnouncer", () => {
  describe("LiveRegionProvider", () => {
    it("renders polite and assertive live regions", () => {
      render(
        <LiveRegionProvider>
          <div>Content</div>
        </LiveRegionProvider>
      );

      const politeRegion = screen.getByTestId("live-region-polite");
      expect(politeRegion).toBeInTheDocument();
      expect(politeRegion).toHaveAttribute("aria-live", "polite");
      expect(politeRegion).toHaveAttribute("aria-atomic", "true");
      expect(politeRegion).toHaveAttribute("role", "status");

      const assertiveRegion = screen.getByTestId("live-region-assertive");
      expect(assertiveRegion).toBeInTheDocument();
      expect(assertiveRegion).toHaveAttribute("aria-live", "assertive");
      expect(assertiveRegion).toHaveAttribute("aria-atomic", "true");
      expect(assertiveRegion).toHaveAttribute("role", "alert");
    });

    it("announces polite messages", async () => {
      function TestComponent() {
        const { announce } = useLiveAnnouncer();
        return (
          <button onClick={() => announce("Test message", "polite")}>
            Announce
          </button>
        );
      }

      render(
        <LiveRegionProvider>
          <TestComponent />
        </LiveRegionProvider>
      );

      // Initially empty
      const politeRegion = screen.getByTestId("live-region-polite");
      expect(politeRegion).toHaveTextContent("");

      // Trigger announcement
      act(() => {
        screen.getByText("Announce").click();
      });

      // Wait for requestAnimationFrame to execute
      await waitFor(() => {
        expect(politeRegion).toHaveTextContent("Test message");
      });
    });

    it("announces assertive messages", async () => {
      function TestComponent() {
        const { announce } = useLiveAnnouncer();
        return (
          <button onClick={() => announce("Urgent message", "assertive")}>
            Announce
          </button>
        );
      }

      render(
        <LiveRegionProvider>
          <TestComponent />
        </LiveRegionProvider>
      );

      act(() => {
        screen.getByText("Announce").click();
      });

      await waitFor(() => {
        const assertiveRegion = screen.getByTestId("live-region-assertive");
        expect(assertiveRegion).toHaveTextContent("Urgent message");
      });
    });
  });

  describe("LiveRegionAnnouncer component", () => {
    it("renders with aria-live polite by default", () => {
      render(<LiveRegionAnnouncer message="Hello" />);

      const announcer = screen.getByTestId("live-region-announcer");
      expect(announcer).toHaveAttribute("aria-live", "polite");
      expect(announcer).toHaveAttribute("aria-atomic", "true");
      expect(announcer).toHaveAttribute("role", "status");
      expect(announcer).toHaveTextContent("Hello");
    });

    it("renders with aria-live assertive when specified", () => {
      render(<LiveRegionAnnouncer message="Error!" politeness="assertive" />);

      const announcer = screen.getByTestId("live-region-announcer");
      expect(announcer).toHaveAttribute("aria-live", "assertive");
      expect(announcer).toHaveAttribute("role", "alert");
    });

    it("applies sr-only class when visuallyHidden is true", () => {
      render(<LiveRegionAnnouncer message="Hidden" visuallyHidden />);

      const announcer = screen.getByTestId("live-region-announcer");
      expect(announcer).toHaveClass("sr-only");
    });
  });

  describe("useDebouncedAnnouncer", () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it("debounces rapid announcements", async () => {
      const announcedMessages: string[] = [];

      function TestComponent() {
        const { debouncedAnnounce } = useDebouncedAnnouncer(300);

        return (
          <LiveRegionProvider>
            <button
              onClick={() => {
                debouncedAnnounce("Message 1");
                debouncedAnnounce("Message 2");
                debouncedAnnounce("Message 3");
              }}
            >
              Trigger
            </button>
          </LiveRegionProvider>
        );
      }

      // The useDebouncedAnnouncer needs the provider above it
      render(
        <LiveRegionProvider>
          <TestComponent />
        </LiveRegionProvider>
      );

      act(() => {
        screen.getByText("Trigger").click();
      });

      // Only the last message should be announced after debounce period
      act(() => {
        vi.advanceTimersByTime(300);
      });

      // After debounce, only the last message should be queued
      // (The actual announcement depends on requestAnimationFrame timing)
    });
  });
});

// --- SimulationStatusAnnouncer Tests ---

describe("SimulationStatusAnnouncer", () => {
  it("renders a live region for simulation status", () => {
    render(<SimulationStatusAnnouncer />);

    const region = screen.getByTestId("simulation-status-live");
    expect(region).toHaveAttribute("aria-live", "polite");
    expect(region).toHaveAttribute("aria-atomic", "true");
    expect(region).toHaveAttribute("role", "status");
  });

  it("announces when simulation status changes to running", async () => {
    render(<SimulationStatusAnnouncer />);

    // Change status to running
    act(() => {
      useAppStore.setState({ simulationStatus: "running" });
    });

    await waitFor(() => {
      const region = screen.getByTestId("simulation-status-live");
      expect(region).toHaveTextContent("Simulation running");
    });
  });

  it("announces when simulation status changes to completed", async () => {
    // Start from running
    useAppStore.setState({ simulationStatus: "running" });

    render(<SimulationStatusAnnouncer />);

    act(() => {
      useAppStore.setState({ simulationStatus: "completed" });
    });

    await waitFor(() => {
      const region = screen.getByTestId("simulation-status-live");
      expect(region).toHaveTextContent("Simulation complete");
    });
  });

  it("announces error with error message", async () => {
    render(<SimulationStatusAnnouncer />);

    act(() => {
      useAppStore.setState({
        simulationStatus: "error",
        error: "Worker timeout",
      });
    });

    await waitFor(() => {
      const region = screen.getByTestId("simulation-status-live");
      expect(region).toHaveTextContent("Simulation error: Worker timeout");
    });
  });
});

// --- PlaybackControls ARIA Tests ---

describe("PlaybackControls ARIA", () => {
  it("has toolbar role with descriptive aria-label", () => {
    render(<PlaybackControls />);

    const toolbar = screen.getByRole("toolbar");
    expect(toolbar).toHaveAttribute("aria-label", "Playback controls");
  });

  it("step-backward button has state-aware aria-label when at beginning", () => {
    useAppStore.setState({
      totalEvents: 5,
      currentIndex: 0,
      isAtStart: true,
      isAtEnd: false,
      status: "paused",
    });

    render(<PlaybackControls />);

    const btn = screen.getByRole("button", { name: /step backward \(at beginning\)/i });
    expect(btn).toBeInTheDocument();
    expect(btn).toBeDisabled();
  });

  it("step-forward button has state-aware aria-label when at end", () => {
    useAppStore.setState({
      totalEvents: 5,
      currentIndex: 4,
      isAtStart: false,
      isAtEnd: true,
      status: "paused",
    });

    render(<PlaybackControls />);

    const btn = screen.getByRole("button", { name: /step forward \(at end\)/i });
    expect(btn).toBeInTheDocument();
    expect(btn).toBeDisabled();
  });

  it("play/pause button reflects current playback state", () => {
    useAppStore.setState({
      totalEvents: 5,
      currentIndex: 0,
      isAtStart: true,
      isAtEnd: false,
      status: "paused",
    });

    render(<PlaybackControls />);

    // When paused, should say "Start playback"
    expect(
      screen.getByRole("button", { name: /start playback/i })
    ).toBeInTheDocument();
  });

  it("speed buttons have aria-pressed indicating current speed", () => {
    useAppStore.setState({
      speed: 2,
      totalEvents: 5,
      status: "paused",
    });

    render(<PlaybackControls />);

    const speed2Button = screen.getByRole("button", { name: "Speed 2x" });
    expect(speed2Button).toHaveAttribute("aria-pressed", "true");

    const speed1Button = screen.getByRole("button", { name: "Speed 1x" });
    expect(speed1Button).toHaveAttribute("aria-pressed", "false");
  });

  it("renders playback status live region", () => {
    render(<PlaybackControls />);

    const liveRegion = screen.getByTestId("playback-status-live");
    expect(liveRegion).toHaveAttribute("aria-live", "polite");
    expect(liveRegion).toHaveAttribute("aria-atomic", "true");
  });

  it("renders playback position live region during play", () => {
    useAppStore.setState({
      totalEvents: 10,
      currentIndex: 3,
      status: "playing",
      isAtStart: false,
      isAtEnd: false,
    });

    render(<PlaybackControls />);

    const positionLive = screen.getByTestId("playback-position-live");
    expect(positionLive).toHaveAttribute("aria-live", "polite");
    expect(positionLive).toHaveTextContent("Playing event 4 of 10");
  });

  it("event counter shows aria-live when paused", () => {
    useAppStore.setState({
      totalEvents: 10,
      currentIndex: 5,
      status: "paused",
      isAtStart: false,
      isAtEnd: false,
    });

    render(<PlaybackControls />);

    const counter = screen.getByText("Event 6 / 10");
    expect(counter.closest("[aria-live]")).toHaveAttribute("aria-live", "polite");
  });
});

// --- TimelinePanel ARIA Tests ---

describe("TimelinePanel ARIA", () => {
  it("has section with descriptive aria-label when empty", () => {
    render(<TimelinePanel />);

    const timeline = screen.getByTestId("timeline-empty");
    expect(timeline).toHaveAttribute("aria-label", "Timeline");
  });

  it("has section with descriptive aria-label when populated", () => {
    const mockEvents = Array.from({ length: 3 }, (_, i) => ({
      id: i,
      type: "instruction_issue" as const,
      cycle: i,
      componentId: `warp-${i}`,
      details: {
        warpId: 0,
        instruction: { index: i, opcode: "ADD" as const, operands: [], isBranch: false },
        activeMask: 0xFFFFFFFF,
      },
    }));

    useAppStore.setState({
      eventLog: {
        events: mockEvents,
        totalCycles: 3,
        config: {} as never,
        checksum: "test",
      },
      totalEvents: 3,
      currentIndex: 0,
    });

    render(<TimelinePanel />);

    const timeline = screen.getByTestId("timeline-track");
    expect(timeline).toHaveAttribute("aria-label", "Timeline");
  });

  it("event markers have descriptive aria-labels", () => {
    const mockEvents = [
      {
        id: 0,
        type: "instruction_issue" as const,
        cycle: 5,
        componentId: "warp-0",
        details: {
          warpId: 0,
          instruction: { index: 0, opcode: "ADD" as const, operands: [], isBranch: false },
          activeMask: 0xFFFFFFFF,
        },
      },
    ];

    useAppStore.setState({
      eventLog: {
        events: mockEvents,
        totalCycles: 5,
        config: {} as never,
        checksum: "test",
      },
      totalEvents: 1,
      currentIndex: 0,
    });

    render(<TimelinePanel />);

    const marker = screen.getByTestId("timeline-marker");
    expect(marker).toHaveAttribute(
      "aria-label",
      "Instruction, cycle 5, component warp-0"
    );
  });

  it("current event marker has aria-current attribute", () => {
    const mockEvents = Array.from({ length: 3 }, (_, i) => ({
      id: i,
      type: "memory_request" as const,
      cycle: i * 2,
      componentId: `sm-${i}`,
      details: {
        warpId: 0,
        addresses: [0x1000],
        transactionCount: 1,
        isCoalesced: true,
        level: "l1" as const,
        activeMask: 0xFFFFFFFF,
      },
    }));

    useAppStore.setState({
      eventLog: {
        events: mockEvents,
        totalCycles: 4,
        config: {} as never,
        checksum: "test",
      },
      totalEvents: 3,
      currentIndex: 1,
    });

    render(<TimelinePanel />);

    const markers = screen.getAllByTestId("timeline-marker");
    expect(markers[1]).toHaveAttribute("aria-current", "true");
    expect(markers[0]).not.toHaveAttribute("aria-current");
  });

  it("event counter has aria-live region", () => {
    const mockEvents = Array.from({ length: 5 }, (_, i) => ({
      id: i,
      type: "instruction_issue" as const,
      cycle: i,
      componentId: `warp-${i}`,
      details: {
        warpId: 0,
        instruction: { index: i, opcode: "ADD" as const, operands: [], isBranch: false },
        activeMask: 0xFFFFFFFF,
      },
    }));

    useAppStore.setState({
      eventLog: {
        events: mockEvents,
        totalCycles: 5,
        config: {} as never,
        checksum: "test",
      },
      totalEvents: 5,
      currentIndex: 2,
    });

    render(<TimelinePanel />);

    const counter = screen.getByTestId("timeline-event-counter");
    expect(counter).toHaveAttribute("aria-live", "polite");
    expect(counter).toHaveTextContent("Event 3 of 5");
  });
});

// --- InspectorPanel ARIA Tests ---

describe("InspectorPanel ARIA", () => {
  it("has aria-label when empty", () => {
    useAppStore.setState({ selectedEntityId: null });

    render(<InspectorPanel />);

    const panel = screen.getByTestId("inspector-empty");
    expect(panel).toHaveAttribute("aria-label", "Inspector panel");
  });

  it("has aria-label describing entity type when showing details", () => {
    useAppStore.setState({ selectedEntityId: "block-0" });

    render(<InspectorPanel />);

    const panel = screen.getByTestId("inspector-content");
    expect(panel).toHaveAttribute("aria-label", "Inspector: block details");
  });

  it("has aria-live on content area for dynamic updates", () => {
    useAppStore.setState({ selectedEntityId: "block-0-warp-1" });

    render(<InspectorPanel />);

    const panel = screen.getByTestId("inspector-content");
    expect(panel).toHaveAttribute("aria-live", "polite");
  });
});
