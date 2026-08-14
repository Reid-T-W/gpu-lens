"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useAppStore } from "@/store";
import type { PlaybackSpeed } from "@/store/playback-slice";

const SPEED_OPTIONS: PlaybackSpeed[] = [0.25, 0.5, 1, 2, 4];

/**
 * PlaybackControls component provides play, pause, step-forward, step-backward
 * buttons with keyboard shortcuts, a speed selector, and an event counter.
 *
 * Requirements: 4.1, 4.4, 4.5, 4.6, 4.7
 */
export function PlaybackControls() {
  const currentIndex = useAppStore((s) => s.currentIndex);
  const totalEvents = useAppStore((s) => s.totalEvents);
  const speed = useAppStore((s) => s.speed);
  const status = useAppStore((s) => s.status);
  const isAtStart = useAppStore((s) => s.isAtStart);
  const isAtEnd = useAppStore((s) => s.isAtEnd);

  const play = useAppStore((s) => s.play);
  const pause = useAppStore((s) => s.pause);
  const stepForward = useAppStore((s) => s.stepForward);
  const stepBackward = useAppStore((s) => s.stepBackward);
  const setSpeed = useAppStore((s) => s.setSpeed);

  const isPlaying = status === "playing";

  // Track previous playback status for live region announcements
  const prevStatusRef = useRef(status);
  const [statusAnnouncement, setStatusAnnouncement] = useState("");

  // Announce playback status changes
  useEffect(() => {
    if (prevStatusRef.current !== status) {
      if (status === "playing") {
        setStatusAnnouncement("Playback started");
      } else if (prevStatusRef.current === "playing" && status === "paused") {
        setStatusAnnouncement(`Playback paused at event ${currentIndex + 1} of ${totalEvents}`);
      }
      prevStatusRef.current = status;
    }
  }, [status, currentIndex, totalEvents]);

  const handlePlayPause = useCallback(() => {
    if (isPlaying) {
      pause();
    } else {
      play();
    }
  }, [isPlaying, play, pause]);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Don't capture shortcuts when user is typing in an input/textarea
      const target = e.target as HTMLElement;
      if (
        target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.isContentEditable
      ) {
        return;
      }

      switch (e.key) {
        case " ":
          e.preventDefault();
          handlePlayPause();
          break;
        case "ArrowLeft":
          e.preventDefault();
          stepBackward();
          break;
        case "ArrowRight":
          e.preventDefault();
          stepForward();
          break;
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handlePlayPause, stepBackward, stepForward]);

  return (
    <div
      className="flex items-center gap-3 px-3 py-2"
      role="toolbar"
      aria-label="Playback controls"
    >
      {/* Navigation buttons */}
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={stepBackward}
          disabled={isAtStart}
          aria-label={isAtStart ? "Step backward (at beginning)" : "Step backward"}
          aria-disabled={isAtStart}
          className="rounded px-2 py-1 text-sm font-medium text-zinc-200 hover:bg-zinc-700 disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-800"
        >
          ⏪
        </button>

        <button
          type="button"
          onClick={handlePlayPause}
          aria-label={isPlaying ? "Pause playback" : "Start playback"}
          className="rounded px-2 py-1 text-sm font-medium text-zinc-200 hover:bg-zinc-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-800"
        >
          {isPlaying ? "⏸" : "▶"}
        </button>

        <button
          type="button"
          onClick={stepForward}
          disabled={isAtEnd}
          aria-label={isAtEnd ? "Step forward (at end)" : "Step forward"}
          aria-disabled={isAtEnd}
          className="rounded px-2 py-1 text-sm font-medium text-zinc-200 hover:bg-zinc-700 disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-800"
        >
          ⏩
        </button>
      </div>

      {/* Speed control */}
      <fieldset className="flex items-center gap-1 border-0 p-0 m-0" aria-label="Playback speed">
        <legend className="sr-only">Playback speed</legend>
        {SPEED_OPTIONS.map((s) => (
          <button
            type="button"
            key={s}
            onClick={() => setSpeed(s)}
            aria-label={`Speed ${s}x`}
            aria-pressed={speed === s}
            className={`rounded px-2 py-1 text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-800 ${
              speed === s
                ? "bg-zinc-600 text-zinc-100"
                : "text-zinc-400 hover:bg-zinc-700 hover:text-zinc-200"
            }`}
          >
            {s}x
          </button>
        ))}
      </fieldset>

      {/* Event counter - visible when paused or stopped */}
      {status !== "playing" && (
        <div className="ml-2 text-xs text-zinc-400" aria-live="polite">
          {totalEvents === 0
            ? "No events"
            : `Event ${currentIndex + 1} / ${totalEvents}`}
        </div>
      )}

      {/* Playback position announcer during auto-play (screen reader only) */}
      {status === "playing" && (
        <div className="sr-only" aria-live="polite" aria-atomic="true" data-testid="playback-position-live">
          {`Playing event ${currentIndex + 1} of ${totalEvents}`}
        </div>
      )}

      {/* Status change live region (screen reader only) */}
      <div className="sr-only" aria-live="polite" aria-atomic="true" data-testid="playback-status-live">
        {statusAnnouncement}
      </div>
    </div>
  );
}
