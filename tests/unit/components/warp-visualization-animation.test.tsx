import { render, screen } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  WarpVisualization,
  type ThreadVisualState,
} from "@/components/visualization/WarpVisualization";

/**
 * Unit tests for WarpVisualization animation behavior.
 * Requirements: 8.3, 18.3
 *
 * Validates:
 * - Active threads animate (pulse) during execution when isExecuting=true
 * - Animations respect playback speed
 * - Animations are disabled when prefers-reduced-motion is active
 * - Non-active threads do not animate
 * - State transition data attributes are present
 */

describe("WarpVisualization - Animation", () => {
  describe("Execution animation (pulse)", () => {
    it("active threads have pulse animation when isExecuting is true", () => {
      render(
        <WarpVisualization
          warpId={0}
          activeMask={0xffffffff}
          isExecuting={true}
          reducedMotion={false}
        />
      );

      // Active thread should have the animate element for pulse
      const thread0 = screen.getByTestId("thread-0");
      expect(thread0).toHaveAttribute("data-animating", "true");

      // Should have pulse and glow elements
      expect(screen.getByTestId("thread-pulse-0")).toBeInTheDocument();
      expect(screen.getByTestId("thread-glow-0")).toBeInTheDocument();
    });

    it("active threads do NOT animate when isExecuting is false", () => {
      render(
        <WarpVisualization
          warpId={0}
          activeMask={0xffffffff}
          isExecuting={false}
          reducedMotion={false}
        />
      );

      const thread0 = screen.getByTestId("thread-0");
      expect(thread0).not.toHaveAttribute("data-animating");
      expect(screen.queryByTestId("thread-pulse-0")).not.toBeInTheDocument();
      expect(screen.queryByTestId("thread-glow-0")).not.toBeInTheDocument();
    });

    it("inactive threads do not animate even when isExecuting is true", () => {
      render(
        <WarpVisualization
          warpId={0}
          activeMask={0x00000000}
          isExecuting={true}
          reducedMotion={false}
        />
      );

      const thread0 = screen.getByTestId("thread-0");
      expect(thread0).not.toHaveAttribute("data-animating");
      expect(screen.queryByTestId("thread-pulse-0")).not.toBeInTheDocument();
    });

    it("only active threads pulse in a mixed mask", () => {
      // Thread 0 active, thread 1 inactive
      render(
        <WarpVisualization
          warpId={0}
          activeMask={0x00000001}
          isExecuting={true}
          reducedMotion={false}
        />
      );

      // Thread 0 should animate
      expect(screen.getByTestId("thread-0")).toHaveAttribute("data-animating", "true");
      expect(screen.getByTestId("thread-pulse-0")).toBeInTheDocument();

      // Thread 1 should not
      expect(screen.getByTestId("thread-1")).not.toHaveAttribute("data-animating");
      expect(screen.queryByTestId("thread-pulse-1")).not.toBeInTheDocument();
    });

    it("diverged, masked, and completed threads do not pulse even during execution", () => {
      const threadStates: ThreadVisualState[] = [
        "diverged", "masked", "completed",
        ...Array(29).fill("active"),
      ];

      render(
        <WarpVisualization
          warpId={0}
          activeMask={0xffffffff}
          threadStates={threadStates}
          isExecuting={true}
          reducedMotion={false}
        />
      );

      // These states should not have pulse
      expect(screen.queryByTestId("thread-pulse-0")).not.toBeInTheDocument();
      expect(screen.queryByTestId("thread-pulse-1")).not.toBeInTheDocument();
      expect(screen.queryByTestId("thread-pulse-2")).not.toBeInTheDocument();

      // But active threads should pulse
      expect(screen.getByTestId("thread-pulse-3")).toBeInTheDocument();
    });

    it("SVG container has data-executing attribute when executing", () => {
      render(
        <WarpVisualization
          warpId={0}
          activeMask={0xffffffff}
          isExecuting={true}
          reducedMotion={false}
        />
      );

      const svg = screen.getByTestId("warp-visualization-0");
      expect(svg).toHaveAttribute("data-executing", "true");
    });

    it("SVG container does not have data-executing attribute when not executing", () => {
      render(
        <WarpVisualization
          warpId={0}
          activeMask={0xffffffff}
          isExecuting={false}
          reducedMotion={false}
        />
      );

      const svg = screen.getByTestId("warp-visualization-0");
      expect(svg).not.toHaveAttribute("data-executing");
    });
  });

  describe("Playback speed affects animation duration", () => {
    it("pulse duration at 1x speed is 1 second", () => {
      render(
        <WarpVisualization
          warpId={0}
          activeMask={0x00000001}
          isExecuting={true}
          playbackSpeed={1}
          reducedMotion={false}
        />
      );

      const pulse = screen.getByTestId("thread-pulse-0");
      // At 1x speed, base duration = 1000ms / 1 = 1000ms = 1.00s
      expect(pulse).toHaveAttribute("dur", "1.00s");
    });

    it("pulse duration at 2x speed is 0.5 seconds", () => {
      render(
        <WarpVisualization
          warpId={0}
          activeMask={0x00000001}
          isExecuting={true}
          playbackSpeed={2}
          reducedMotion={false}
        />
      );

      const pulse = screen.getByTestId("thread-pulse-0");
      // At 2x speed, base duration = 1000ms / 2 = 500ms = 0.50s
      expect(pulse).toHaveAttribute("dur", "0.50s");
    });

    it("pulse duration at 4x speed is 0.25 seconds (minimum)", () => {
      render(
        <WarpVisualization
          warpId={0}
          activeMask={0x00000001}
          isExecuting={true}
          playbackSpeed={4}
          reducedMotion={false}
        />
      );

      const pulse = screen.getByTestId("thread-pulse-0");
      // At 4x speed, base duration = 1000ms / 4 = 250ms = 0.25s (MIN)
      expect(pulse).toHaveAttribute("dur", "0.25s");
    });

    it("pulse duration at 0.25x speed is 4 seconds (maximum)", () => {
      render(
        <WarpVisualization
          warpId={0}
          activeMask={0x00000001}
          isExecuting={true}
          playbackSpeed={0.25}
          reducedMotion={false}
        />
      );

      const pulse = screen.getByTestId("thread-pulse-0");
      // At 0.25x speed, base duration = 1000ms / 0.25 = 4000ms = 4.00s (MAX)
      expect(pulse).toHaveAttribute("dur", "4.00s");
    });

    it("pulse duration at 0.5x speed is 2 seconds", () => {
      render(
        <WarpVisualization
          warpId={0}
          activeMask={0x00000001}
          isExecuting={true}
          playbackSpeed={0.5}
          reducedMotion={false}
        />
      );

      const pulse = screen.getByTestId("thread-pulse-0");
      // At 0.5x speed, base duration = 1000ms / 0.5 = 2000ms = 2.00s
      expect(pulse).toHaveAttribute("dur", "2.00s");
    });
  });

  describe("Reduced motion support", () => {
    it("no animations when reducedMotion prop is true", () => {
      render(
        <WarpVisualization
          warpId={0}
          activeMask={0xffffffff}
          isExecuting={true}
          reducedMotion={true}
        />
      );

      // No pulse animation should be present
      expect(screen.queryByTestId("thread-pulse-0")).not.toBeInTheDocument();
      expect(screen.queryByTestId("thread-glow-0")).not.toBeInTheDocument();

      // Thread should not have data-animating
      const thread0 = screen.getByTestId("thread-0");
      expect(thread0).not.toHaveAttribute("data-animating");
    });

    it("SVG container has data-reduced-motion attribute when reduced motion is active", () => {
      render(
        <WarpVisualization
          warpId={0}
          activeMask={0xffffffff}
          isExecuting={true}
          reducedMotion={true}
        />
      );

      const svg = screen.getByTestId("warp-visualization-0");
      expect(svg).toHaveAttribute("data-reduced-motion", "true");
    });

    it("SVG container does not have data-reduced-motion when reduced motion is inactive", () => {
      render(
        <WarpVisualization
          warpId={0}
          activeMask={0xffffffff}
          isExecuting={true}
          reducedMotion={false}
        />
      );

      const svg = screen.getByTestId("warp-visualization-0");
      expect(svg).not.toHaveAttribute("data-reduced-motion");
    });

    it("uses system preference when reducedMotion prop is not provided", () => {
      // matchMedia mock returns false by default (no reduced motion)
      render(
        <WarpVisualization
          warpId={0}
          activeMask={0x00000001}
          isExecuting={true}
        />
      );

      // With system default (false), animation should be present
      expect(screen.getByTestId("thread-pulse-0")).toBeInTheDocument();
    });

    it("thread states remain correct with reduced motion active", () => {
      render(
        <WarpVisualization
          warpId={0}
          activeMask={0xffffffff}
          isExecuting={true}
          reducedMotion={true}
        />
      );

      // Threads still show correct state even without animation
      const thread0 = screen.getByTestId("thread-0");
      expect(thread0).toHaveAttribute("data-state", "active");
      expect(thread0).toHaveAttribute("role", "img");
      expect(thread0).toHaveAttribute("aria-label", "Thread 0: active");
    });
  });

  describe("Glow animation elements", () => {
    it("glow circle has correct stroke color", () => {
      render(
        <WarpVisualization
          warpId={0}
          activeMask={0x00000001}
          isExecuting={true}
          reducedMotion={false}
        />
      );

      const glow = screen.getByTestId("thread-glow-0");
      // Glow should use the activeGlow color (#93c5fd)
      expect(glow).toHaveAttribute("stroke", "#93c5fd");
    });

    it("glow element has opacity animate starting from 0", () => {
      render(
        <WarpVisualization
          warpId={0}
          activeMask={0x00000001}
          isExecuting={true}
          reducedMotion={false}
        />
      );

      const glow = screen.getByTestId("thread-glow-0");
      expect(glow).toHaveAttribute("opacity", "0");
    });
  });
});
