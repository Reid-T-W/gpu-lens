/**
 * SimulationStatusAnnouncer — Announces simulation status changes to screen readers.
 *
 * Monitors the simulation status in the Zustand store and announces transitions
 * (idle → running → complete/error) via an ARIA live region within 1 second.
 *
 * Requirements: 18.2
 */

"use client";

import { useEffect, useRef, useState } from "react";
import { useAppStore } from "@/store";

/** Maps simulation status values to human-readable announcement messages */
function getStatusMessage(
  status: string,
  error: string | null
): string {
  switch (status) {
    case "idle":
      return "Simulation idle";
    case "initializing":
      return "Simulation initializing";
    case "running":
      return "Simulation running";
    case "completed":
      return "Simulation complete";
    case "error":
      return error
        ? `Simulation error: ${error}`
        : "Simulation encountered an error";
    default:
      return "";
  }
}

/**
 * SimulationStatusAnnouncer renders a visually-hidden ARIA live region
 * that announces simulation status changes to assistive technology.
 */
export function SimulationStatusAnnouncer() {
  const simulationStatus = useAppStore((s) => s.simulationStatus);
  const error = useAppStore((s) => s.error);
  const prevStatusRef = useRef(simulationStatus);
  const [announcement, setAnnouncement] = useState("");

  useEffect(() => {
    if (prevStatusRef.current !== simulationStatus) {
      const message = getStatusMessage(simulationStatus, error);
      setAnnouncement(message);
      prevStatusRef.current = simulationStatus;
    }
  }, [simulationStatus, error]);

  return (
    <div
      aria-live="polite"
      aria-atomic="true"
      role="status"
      className="sr-only"
      data-testid="simulation-status-live"
    >
      {announcement}
    </div>
  );
}
