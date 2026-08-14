"use client";

import React, { useCallback, useMemo } from "react";
import { useAppStore } from "@/store";
import type { ZoomLevel } from "@/store/ui-slice";
import { cn } from "@/lib/utils";

/**
 * Ordered zoom levels from highest abstraction to most detailed.
 * Requirements: 6.1, 6.2, 6.3, 6.4, 6.6
 */
const ZOOM_LEVELS: ZoomLevel[] = ["conceptual", "execution", "sm", "memory"];

/**
 * Human-readable labels for each zoom level.
 */
const ZOOM_LEVEL_LABELS: Record<ZoomLevel, string> = {
  conceptual: "Grid",
  execution: "Block",
  sm: "SM",
  memory: "Memory",
};

/**
 * Descriptions of what each zoom level reveals.
 */
const ZOOM_LEVEL_DESCRIPTIONS: Record<ZoomLevel, string> = {
  conceptual: "Kernel → Grid → Blocks → Threads",
  execution: "Warps → Threads with warp boundaries",
  sm: "Warp Scheduler, Register File, Shared Memory, L1 Cache, Execution Units",
  memory: "Register → L1 → L2 → Memory Controller → VRAM",
};

export interface SemanticZoomControllerProps {
  className?: string;
}

/**
 * SemanticZoomController provides navigation between discrete semantic zoom levels
 * with progressive disclosure. It renders breadcrumb navigation showing the current
 * zoom path, zoom in/out buttons, and a level selector.
 *
 * - Zoom in reveals more detail at the next level
 * - Zoom out collapses detail back (with CSS transition animation within 500ms)
 * - Only immediate children are shown at each level (no deeper internals exposed)
 *
 * Requirements: 6.1, 6.2, 6.3, 6.4, 6.6
 */
export function SemanticZoomController({ className }: SemanticZoomControllerProps) {
  const zoomLevel = useAppStore((state) => state.zoomLevel);
  const zoomTarget = useAppStore((state) => state.zoomTarget);
  const setZoomLevel = useAppStore((state) => state.setZoomLevel);
  const setZoomTarget = useAppStore((state) => state.setZoomTarget);
  const selectedEntityId = useAppStore((state) => state.selectedEntityId);

  const currentIndex = useMemo(
    () => ZOOM_LEVELS.indexOf(zoomLevel),
    [zoomLevel]
  );

  const canZoomOut = currentIndex > 0;
  const canZoomIn = currentIndex < ZOOM_LEVELS.length - 1;

  const handleZoomOut = useCallback(() => {
    if (!canZoomOut) return;
    const previousLevel = ZOOM_LEVELS[currentIndex - 1];
    setZoomLevel(previousLevel);
    // Clear zoom target when zooming out
    if (currentIndex - 1 === 0) {
      setZoomTarget(null);
    }
  }, [canZoomOut, currentIndex, setZoomLevel, setZoomTarget]);

  const handleZoomIn = useCallback(() => {
    if (!canZoomIn) return;
    const nextLevel = ZOOM_LEVELS[currentIndex + 1];
    setZoomLevel(nextLevel);
    // Set zoom target to selected entity if available
    if (selectedEntityId) {
      setZoomTarget(selectedEntityId);
    }
  }, [canZoomIn, currentIndex, setZoomLevel, setZoomTarget, selectedEntityId]);

  const handleBreadcrumbClick = useCallback(
    (level: ZoomLevel) => {
      setZoomLevel(level);
      const targetIndex = ZOOM_LEVELS.indexOf(level);
      if (targetIndex === 0) {
        setZoomTarget(null);
      }
    },
    [setZoomLevel, setZoomTarget]
  );

  // Build breadcrumb trail up to current level
  const breadcrumbLevels = useMemo(
    () => ZOOM_LEVELS.slice(0, currentIndex + 1),
    [currentIndex]
  );

  return (
    <div
      className={cn(
        "flex items-center gap-2 rounded-md border border-border bg-background px-3 py-2",
        className
      )}
      role="navigation"
      aria-label="Semantic zoom navigation"
    >
      {/* Zoom out button */}
      <button
        type="button"
        onClick={handleZoomOut}
        disabled={!canZoomOut}
        className={cn(
          "flex h-7 w-7 items-center justify-center rounded border border-border text-sm font-medium",
          "transition-colors duration-150",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          canZoomOut
            ? "hover:bg-muted text-foreground cursor-pointer"
            : "text-muted-foreground opacity-50 cursor-not-allowed"
        )}
        aria-label="Zoom out"
        data-testid="zoom-out-button"
      >
        −
      </button>

      {/* Breadcrumb navigation */}
      <nav
        className="flex items-center gap-1 flex-1 min-w-0"
        aria-label="Zoom level breadcrumb"
      >
        <ol className="flex items-center gap-1 list-none p-0 m-0">
          {breadcrumbLevels.map((level, index) => (
            <li key={level} className="flex items-center gap-1">
              {index > 0 && (
                <span className="text-muted-foreground text-xs" aria-hidden="true">
                  &gt;
                </span>
              )}
              <button
                type="button"
                onClick={() => handleBreadcrumbClick(level)}
                className={cn(
                  "rounded px-2 py-0.5 text-sm transition-colors duration-150",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  level === zoomLevel
                    ? "bg-primary/10 text-primary font-medium"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
                )}
                aria-current={level === zoomLevel ? "page" : undefined}
                aria-label={`Zoom to ${ZOOM_LEVEL_LABELS[level]} level: ${ZOOM_LEVEL_DESCRIPTIONS[level]}`}
                data-testid={`breadcrumb-${level}`}
              >
                {ZOOM_LEVEL_LABELS[level]}
                {level === zoomLevel && zoomTarget && (
                  <span className="ml-1 text-xs text-muted-foreground">
                    ({zoomTarget})
                  </span>
                )}
              </button>
            </li>
          ))}
        </ol>
      </nav>

      {/* Zoom in button */}
      <button
        type="button"
        onClick={handleZoomIn}
        disabled={!canZoomIn}
        className={cn(
          "flex h-7 w-7 items-center justify-center rounded border border-border text-sm font-medium",
          "transition-colors duration-150",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          canZoomIn
            ? "hover:bg-muted text-foreground cursor-pointer"
            : "text-muted-foreground opacity-50 cursor-not-allowed"
        )}
        aria-label="Zoom in"
        data-testid="zoom-in-button"
      >
        +
      </button>
    </div>
  );
}

/**
 * CSS class names for transition animations when changing zoom levels.
 * Applied to the visualization container to animate transitions within 500ms.
 * Requirement 6.6: transition animation completing within 500ms.
 */
export const ZOOM_TRANSITION_CLASSES = {
  /** Applied during zoom transitions. Duration 500ms as per requirement 6.6. */
  transitioning: "zoom-transitioning",
  /** Applied when zooming in (scale up, fade in). */
  zoomIn: "zoom-in",
  /** Applied when zooming out (scale down, fade out). */
  zoomOut: "zoom-out",
} as const;

/**
 * Hook for managing zoom transition state.
 * Returns transition class names to apply to the visualization container.
 */
export function useZoomTransition() {
  const [isTransitioning, setIsTransitioning] = React.useState(false);
  const [direction, setDirection] = React.useState<"in" | "out" | null>(null);
  const zoomLevel = useAppStore((state) => state.zoomLevel);
  const prevLevelRef = React.useRef(zoomLevel);

  React.useEffect(() => {
    if (prevLevelRef.current !== zoomLevel) {
      const prevIndex = ZOOM_LEVELS.indexOf(prevLevelRef.current);
      const currIndex = ZOOM_LEVELS.indexOf(zoomLevel);
      setDirection(currIndex > prevIndex ? "in" : "out");
      setIsTransitioning(true);

      const timer = setTimeout(() => {
        setIsTransitioning(false);
        setDirection(null);
      }, 500);

      prevLevelRef.current = zoomLevel;
      return () => clearTimeout(timer);
    }
  }, [zoomLevel]);

  const transitionClasses = useMemo(() => {
    if (!isTransitioning) return "";
    const classes: string[] = [ZOOM_TRANSITION_CLASSES.transitioning];
    if (direction === "in") classes.push(ZOOM_TRANSITION_CLASSES.zoomIn);
    if (direction === "out") classes.push(ZOOM_TRANSITION_CLASSES.zoomOut);
    return classes.join(" ");
  }, [isTransitioning, direction]);

  return { isTransitioning, direction, transitionClasses };
}

export { ZOOM_LEVELS, ZOOM_LEVEL_LABELS, ZOOM_LEVEL_DESCRIPTIONS };
