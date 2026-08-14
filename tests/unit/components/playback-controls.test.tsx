import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, beforeEach } from "vitest";
import { PlaybackControls } from "@/components/playback/PlaybackControls";
import { useAppStore } from "@/store";

/**
 * Unit tests for PlaybackControls component.
 * Requirements: 4.1, 4.4, 4.5, 4.6, 4.7
 */

function resetStore(overrides: Record<string, unknown> = {}) {
  useAppStore.setState({
    currentIndex: 0,
    totalEvents: 10,
    speed: 1,
    status: "paused",
    isAtStart: true,
    isAtEnd: false,
    ...overrides,
  });
}

describe("PlaybackControls", () => {
  beforeEach(() => {
    resetStore();
  });

  describe("Rendering", () => {
    it("renders play/pause, step-forward, and step-backward buttons", () => {
      render(<PlaybackControls />);

      expect(screen.getByLabelText("Start playback")).toBeInTheDocument();
      expect(screen.getByLabelText("Step forward")).toBeInTheDocument();
      expect(screen.getByLabelText(/Step backward/)).toBeInTheDocument();
    });

    it("renders all speed buttons", () => {
      render(<PlaybackControls />);

      expect(screen.getByLabelText("Speed 0.25x")).toBeInTheDocument();
      expect(screen.getByLabelText("Speed 0.5x")).toBeInTheDocument();
      expect(screen.getByLabelText("Speed 1x")).toBeInTheDocument();
      expect(screen.getByLabelText("Speed 2x")).toBeInTheDocument();
      expect(screen.getByLabelText("Speed 4x")).toBeInTheDocument();
    });

    it("displays event counter when paused", () => {
      resetStore({ currentIndex: 5, totalEvents: 100, status: "paused" });
      render(<PlaybackControls />);

      expect(screen.getByText("Event 6 / 100")).toBeInTheDocument();
    });

    it("displays event counter when stopped", () => {
      resetStore({ currentIndex: 0, totalEvents: 50, status: "stopped" });
      render(<PlaybackControls />);

      expect(screen.getByText("Event 1 / 50")).toBeInTheDocument();
    });

    it("hides event counter when playing", () => {
      resetStore({ currentIndex: 3, totalEvents: 10, status: "playing" });
      render(<PlaybackControls />);

      // The visible event counter "Event X / Y" is hidden during playback;
      // only the sr-only live region shows playback info
      expect(screen.queryByText(/^Event \d+ \/ \d+$/)).not.toBeInTheDocument();
    });

    it("displays 'No events' when totalEvents is 0", () => {
      resetStore({ totalEvents: 0, isAtEnd: true });
      render(<PlaybackControls />);

      expect(screen.getByText("No events")).toBeInTheDocument();
    });
  });

  describe("Play/Pause toggle", () => {
    it("shows play icon when paused", () => {
      resetStore({ status: "paused" });
      render(<PlaybackControls />);

      expect(screen.getByLabelText("Start playback")).toBeInTheDocument();
      expect(screen.queryByLabelText("Pause playback")).not.toBeInTheDocument();
    });

    it("shows pause icon when playing", () => {
      resetStore({ status: "playing", isAtEnd: false });
      render(<PlaybackControls />);

      expect(screen.getByLabelText("Pause playback")).toBeInTheDocument();
      expect(screen.queryByLabelText("Start playback")).not.toBeInTheDocument();
    });

    it("calls play when clicked while paused", async () => {
      const user = userEvent.setup();
      resetStore({ status: "paused", currentIndex: 3, isAtEnd: false });
      render(<PlaybackControls />);

      await user.click(screen.getByLabelText("Start playback"));

      expect(useAppStore.getState().status).toBe("playing");
    });

    it("calls pause when clicked while playing", async () => {
      const user = userEvent.setup();
      resetStore({ status: "playing", isAtEnd: false });
      render(<PlaybackControls />);

      await user.click(screen.getByLabelText("Pause playback"));

      expect(useAppStore.getState().status).toBe("paused");
    });
  });

  describe("Step controls", () => {
    it("step backward is disabled at start", () => {
      resetStore({ isAtStart: true, currentIndex: 0 });
      render(<PlaybackControls />);

      const btn = screen.getByLabelText("Step backward (at beginning)");
      expect(btn).toBeDisabled();
      expect(btn).toHaveAttribute("aria-disabled", "true");
    });

    it("step forward is disabled at end", () => {
      resetStore({ isAtEnd: true, currentIndex: 9, totalEvents: 10 });
      render(<PlaybackControls />);

      const btn = screen.getByLabelText("Step forward (at end)");
      expect(btn).toBeDisabled();
      expect(btn).toHaveAttribute("aria-disabled", "true");
    });

    it("step forward advances the index", async () => {
      const user = userEvent.setup();
      resetStore({ currentIndex: 3, isAtStart: false, isAtEnd: false });
      render(<PlaybackControls />);

      await user.click(screen.getByLabelText("Step forward"));

      expect(useAppStore.getState().currentIndex).toBe(4);
    });

    it("step backward decreases the index", async () => {
      const user = userEvent.setup();
      resetStore({ currentIndex: 3, isAtStart: false, isAtEnd: false });
      render(<PlaybackControls />);

      await user.click(screen.getByLabelText("Step backward"));

      expect(useAppStore.getState().currentIndex).toBe(2);
    });
  });

  describe("Speed control", () => {
    it("highlights the currently active speed", () => {
      resetStore({ speed: 2 });
      render(<PlaybackControls />);

      const btn2x = screen.getByLabelText("Speed 2x");
      expect(btn2x).toHaveAttribute("aria-pressed", "true");

      const btn1x = screen.getByLabelText("Speed 1x");
      expect(btn1x).toHaveAttribute("aria-pressed", "false");
    });

    it("clicking a speed button changes the active speed", async () => {
      const user = userEvent.setup();
      resetStore({ speed: 1 });
      render(<PlaybackControls />);

      await user.click(screen.getByLabelText("Speed 4x"));

      expect(useAppStore.getState().speed).toBe(4);
    });
  });

  describe("Keyboard shortcuts", () => {
    it("Space key toggles play/pause", async () => {
      const user = userEvent.setup();
      resetStore({ status: "paused", currentIndex: 3, isAtEnd: false });
      render(<PlaybackControls />);

      await user.keyboard(" ");

      expect(useAppStore.getState().status).toBe("playing");
    });

    it("ArrowRight key steps forward", async () => {
      const user = userEvent.setup();
      resetStore({ currentIndex: 2, isAtStart: false, isAtEnd: false });
      render(<PlaybackControls />);

      await user.keyboard("{ArrowRight}");

      expect(useAppStore.getState().currentIndex).toBe(3);
    });

    it("ArrowLeft key steps backward", async () => {
      const user = userEvent.setup();
      resetStore({ currentIndex: 5, isAtStart: false, isAtEnd: false });
      render(<PlaybackControls />);

      await user.keyboard("{ArrowLeft}");

      expect(useAppStore.getState().currentIndex).toBe(4);
    });
  });

  describe("Accessibility", () => {
    it("has toolbar role with aria-label", () => {
      render(<PlaybackControls />);

      expect(screen.getByRole("toolbar")).toHaveAttribute(
        "aria-label",
        "Playback controls"
      );
    });

    it("speed buttons are grouped with aria-label", () => {
      render(<PlaybackControls />);

      expect(screen.getByRole("group", { name: /Playback speed/i })).toBeInTheDocument();
    });

    it("event counter has aria-live for screen readers", () => {
      resetStore({ status: "paused", currentIndex: 0, totalEvents: 5 });
      render(<PlaybackControls />);

      const counter = screen.getByText("Event 1 / 5");
      expect(counter).toHaveAttribute("aria-live", "polite");
    });
  });
});
