"use client";

import { useCallback, useRef, useEffect, useState } from "react";
import { useAppStore } from "@/store";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useKeyboardNavigation } from "@/hooks/useKeyboardNavigation";
import type { PanelName } from "@/store/ui-slice";

/**
 * WorkspaceLayout — Four-panel resizable layout for GPU Explorer.
 *
 * Layout (desktop, >= 1024px):
 * ┌──────────────┬───────────────────────────────────┬──────────────┐
 * │   Explorer   │       Central Visualization       │   Inspector  │
 * │   Panel      │                                    │   Panel      │
 * │   (20%)      │         (remaining space)          │   (20%)      │
 * │              │                                    │              │
 * ├──────────────┴───────────────────────────────────┴──────────────┤
 * │                      Timeline Panel (25vh)                        │
 * └──────────────────────────────────────────────────────────────────┘
 *
 * Layout (responsive, < 1024px):
 * ┌──────────────────────────────────────────────────────────────────┐
 * │  [☰ Explorer]  [☰ Inspector]   ← toggle buttons                  │
 * ├──────────────────────────────────────────────────────────────────┤
 * │                   Central Visualization                           │
 * ├──────────────────────────────────────────────────────────────────┤
 * │                      Timeline Panel                               │
 * └──────────────────────────────────────────────────────────────────┘
 * Explorer/Inspector slide in as overlays when toggled.
 *
 * Requirements: 1.1, 1.2, 1.3, 1.4
 */

// --- Constants ---

const PANEL_MIN_SIZES: Record<PanelName, number> = {
  explorer: 200,
  inspector: 200,
  timeline: 150,
};

// --- Types ---

interface WorkspaceLayoutProps {
  explorerContent?: React.ReactNode;
  centralContent?: React.ReactNode;
  inspectorContent?: React.ReactNode;
  timelineContent?: React.ReactNode;
}

// --- Component ---

export function WorkspaceLayout({
  explorerContent,
  centralContent,
  inspectorContent,
  timelineContent,
}: WorkspaceLayoutProps) {
  const panels = useAppStore((s) => s.panels);
  const resizePanel = useAppStore((s) => s.resizePanel);
  const togglePanel = useAppStore((s) => s.togglePanel);

  // Global keyboard navigation (Alt+1-4 panel switching, Escape overlay close)
  useKeyboardNavigation();

  const isNarrow = useMediaQuery("(max-width: 1023px)");

  const containerRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState(0);
  const [containerHeight, setContainerHeight] = useState(0);

  // Track container dimensions
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const updateSize = () => {
      setContainerWidth(container.clientWidth);
      setContainerHeight(container.clientHeight);
    };

    updateSize();

    const observer = new ResizeObserver(updateSize);
    observer.observe(container);

    return () => observer.disconnect();
  }, []);

  // Compute pixel sizes from percentage state
  const explorerWidth = panels.explorer.visible
    ? Math.max((panels.explorer.size / 100) * containerWidth, PANEL_MIN_SIZES.explorer)
    : 0;
  const inspectorWidth = panels.inspector.visible
    ? Math.max((panels.inspector.size / 100) * containerWidth, PANEL_MIN_SIZES.inspector)
    : 0;
  const timelineHeight = panels.timeline.visible
    ? Math.max((panels.timeline.size / 100) * containerHeight, PANEL_MIN_SIZES.timeline)
    : 0;

  // --- Resize handlers ---

  const handleHorizontalResize = useCallback(
    (panel: "explorer" | "inspector", startX: number, startWidth: number) => {
      const onMouseMove = (e: MouseEvent) => {
        const container = containerRef.current;
        if (!container) return;

        const totalWidth = container.clientWidth;
        let delta = e.clientX - startX;

        // Inspector drags from the left edge, so invert delta
        if (panel === "inspector") {
          delta = -delta;
        }

        let newWidth = startWidth + delta;

        // Enforce minimum
        newWidth = Math.max(newWidth, PANEL_MIN_SIZES[panel]);

        // Prevent crossing: panel cannot take more than 40% of viewport
        // (leaves room for central area and other panel)
        const maxWidth = totalWidth * 0.4;
        newWidth = Math.min(newWidth, maxWidth);

        // Convert back to percentage
        const newPercent = (newWidth / totalWidth) * 100;
        resizePanel(panel, newPercent);
      };

      const onMouseUp = () => {
        document.removeEventListener("mousemove", onMouseMove);
        document.removeEventListener("mouseup", onMouseUp);
        document.body.style.cursor = "";
        document.body.style.userSelect = "";
      };

      document.addEventListener("mousemove", onMouseMove);
      document.addEventListener("mouseup", onMouseUp);
      document.body.style.cursor = "col-resize";
      document.body.style.userSelect = "none";
    },
    [resizePanel]
  );

  const handleTimelineResize = useCallback(
    (startY: number, startHeight: number) => {
      const onMouseMove = (e: MouseEvent) => {
        const container = containerRef.current;
        if (!container) return;

        const totalHeight = container.clientHeight;
        // Dragging up increases timeline height
        const delta = startY - e.clientY;
        let newHeight = startHeight + delta;

        // Enforce minimum
        newHeight = Math.max(newHeight, PANEL_MIN_SIZES.timeline);

        // Prevent crossing: timeline cannot exceed 60% of viewport height
        const maxHeight = totalHeight * 0.6;
        newHeight = Math.min(newHeight, maxHeight);

        // Convert to percentage
        const newPercent = (newHeight / totalHeight) * 100;
        resizePanel("timeline", newPercent);
      };

      const onMouseUp = () => {
        document.removeEventListener("mousemove", onMouseMove);
        document.removeEventListener("mouseup", onMouseUp);
        document.body.style.cursor = "";
        document.body.style.userSelect = "";
      };

      document.addEventListener("mousemove", onMouseMove);
      document.addEventListener("mouseup", onMouseUp);
      document.body.style.cursor = "row-resize";
      document.body.style.userSelect = "none";
    },
    [resizePanel]
  );

  // --- Divider mouse-down handlers ---

  const onExplorerDividerDown = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      handleHorizontalResize("explorer", e.clientX, explorerWidth);
    },
    [handleHorizontalResize, explorerWidth]
  );

  const onInspectorDividerDown = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      handleHorizontalResize("inspector", e.clientX, inspectorWidth);
    },
    [handleHorizontalResize, inspectorWidth]
  );

  const onTimelineDividerDown = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      handleTimelineResize(e.clientY, timelineHeight);
    },
    [handleTimelineResize, timelineHeight]
  );

  // --- Responsive mode: panels collapse to overlays ---

  if (isNarrow) {
    return (
      <div
        ref={containerRef}
        className="flex h-screen w-screen flex-col overflow-hidden bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100"
        data-testid="workspace-layout"
      >
        {/* Toggle buttons bar */}
        <div
          className="flex items-center gap-2 border-b border-zinc-200 bg-zinc-100 px-3 py-2 dark:border-zinc-800 dark:bg-zinc-900"
          data-testid="responsive-toggle-bar"
        >
          <button
            type="button"
            data-testid="toggle-explorer"
            className="inline-flex items-center gap-1.5 rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-sm font-medium text-zinc-700 hover:bg-zinc-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700 dark:focus-visible:ring-blue-400 dark:focus-visible:ring-offset-zinc-900"
            aria-label="Toggle Explorer panel"
            aria-expanded={panels.explorer.visible}
            onClick={() => togglePanel("explorer")}
          >
            <span aria-hidden="true">&#9776;</span> Explorer
          </button>
          <button
            type="button"
            data-testid="toggle-inspector"
            className="inline-flex items-center gap-1.5 rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-sm font-medium text-zinc-700 hover:bg-zinc-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700 dark:focus-visible:ring-blue-400 dark:focus-visible:ring-offset-zinc-900"
            aria-label="Toggle Inspector panel"
            aria-expanded={panels.inspector.visible}
            onClick={() => togglePanel("inspector")}
          >
            <span aria-hidden="true">&#9776;</span> Inspector
          </button>
        </div>

        {/* Central Visualization */}
        <main
          data-testid="central-panel"
          className="flex flex-1 flex-col min-w-0 overflow-hidden bg-white dark:bg-zinc-900"
        >
          <div className="flex-1 overflow-auto p-4">
            {centralContent ?? (
              <p className="text-sm text-zinc-400 dark:text-zinc-500">
                Central Visualization
              </p>
            )}
          </div>
        </main>

        {/* Timeline Panel (inline, not collapsed) */}
        {panels.timeline.visible && (
          <>
            <div
              data-testid="divider-timeline"
              className="h-1 cursor-row-resize bg-zinc-200 hover:bg-zinc-300 active:bg-zinc-400 dark:bg-zinc-800 dark:hover:bg-zinc-700 dark:active:bg-zinc-600"
              role="separator"
              aria-orientation="horizontal"
              aria-label="Resize timeline panel"
              onMouseDown={onTimelineDividerDown}
            />

            <section
              data-testid="timeline-panel"
              className="flex flex-col overflow-hidden border-t border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950"
              style={{ height: timelineHeight, minHeight: PANEL_MIN_SIZES.timeline }}
            >
              <div className="flex h-9 items-center border-b border-zinc-200 px-3 dark:border-zinc-800">
                <span className="text-xs font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
                  Timeline
                </span>
              </div>
              <div className="flex-1 overflow-auto p-2">
                {timelineContent ?? (
                  <p className="text-sm text-zinc-400 dark:text-zinc-500">
                    Timeline Panel
                  </p>
                )}
              </div>
            </section>
          </>
        )}

        {/* Explorer overlay */}
        {panels.explorer.visible && (
          <>
            <div
              className="fixed inset-0 z-30 bg-black/30"
              data-testid="overlay-backdrop-explorer"
              onClick={() => togglePanel("explorer")}
              aria-hidden="true"
            />
            <aside
              data-testid="explorer-panel"
              aria-label="Explorer panel"
              className="fixed inset-y-0 left-0 z-40 flex w-72 flex-col border-r border-zinc-200 bg-zinc-50 shadow-lg transition-transform duration-200 dark:border-zinc-800 dark:bg-zinc-950"
            >
              <div className="flex h-9 items-center border-b border-zinc-200 px-3 dark:border-zinc-800">
                <span className="text-xs font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
                  Explorer
                </span>
              </div>
              <div className="flex-1 overflow-auto p-2">
                {explorerContent ?? (
                  <p className="text-sm text-zinc-400 dark:text-zinc-500">
                    Explorer Panel
                  </p>
                )}
              </div>
            </aside>
          </>
        )}

        {/* Inspector overlay */}
        {panels.inspector.visible && (
          <>
            <div
              className="fixed inset-0 z-30 bg-black/30"
              data-testid="overlay-backdrop-inspector"
              onClick={() => togglePanel("inspector")}
              aria-hidden="true"
            />
            <aside
              data-testid="inspector-panel"
              aria-label="Inspector panel"
              className="fixed inset-y-0 right-0 z-40 flex w-72 flex-col border-l border-zinc-200 bg-zinc-50 shadow-lg transition-transform duration-200 dark:border-zinc-800 dark:bg-zinc-950"
            >
              <div className="flex h-9 items-center border-b border-zinc-200 px-3 dark:border-zinc-800">
                <span className="text-xs font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
                  Inspector
                </span>
              </div>
              <div className="flex-1 overflow-auto p-2">
                {inspectorContent ?? (
                  <p className="text-sm text-zinc-400 dark:text-zinc-500">
                    Inspector Panel
                  </p>
                )}
              </div>
            </aside>
          </>
        )}
      </div>
    );
  }

  // --- Desktop mode: standard resizable layout ---

  return (
    <div
      ref={containerRef}
      className="flex h-screen w-screen flex-col overflow-hidden bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100"
      data-testid="workspace-layout"
    >
      {/* Top row: Explorer | Central | Inspector */}
      <div className="flex flex-1 min-h-0">
        {/* Explorer Panel */}
        {panels.explorer.visible && (
          <>
            <aside
              data-testid="explorer-panel"
              className="flex flex-col overflow-hidden border-r border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500 dark:focus-visible:ring-blue-400"
              style={{ width: explorerWidth, minWidth: PANEL_MIN_SIZES.explorer }}
              tabIndex={-1}
              aria-label="Explorer panel"
            >
              <div className="flex h-9 items-center border-b border-zinc-200 px-3 dark:border-zinc-800">
                <span className="text-xs font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
                  Explorer
                </span>
              </div>
              <div className="flex-1 overflow-auto p-2">
                {explorerContent ?? (
                  <p className="text-sm text-zinc-400 dark:text-zinc-500">
                    Explorer Panel
                  </p>
                )}
              </div>
            </aside>

            {/* Explorer resize divider */}
            <div
              data-testid="divider-explorer"
              className="w-1 cursor-col-resize bg-zinc-200 hover:bg-zinc-300 active:bg-zinc-400 dark:bg-zinc-800 dark:hover:bg-zinc-700 dark:active:bg-zinc-600"
              role="separator"
              aria-orientation="vertical"
              aria-label="Resize explorer panel"
              onMouseDown={onExplorerDividerDown}
            />
          </>
        )}

        {/* Central Visualization */}
        <main
          data-testid="central-panel"
          className="flex flex-1 flex-col min-w-0 overflow-hidden bg-white dark:bg-zinc-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500 dark:focus-visible:ring-blue-400"
          tabIndex={-1}
          aria-label="Central visualization"
        >
          <div className="flex-1 overflow-auto p-4">
            {centralContent ?? (
              <p className="text-sm text-zinc-400 dark:text-zinc-500">
                Central Visualization
              </p>
            )}
          </div>
        </main>

        {/* Inspector Panel */}
        {panels.inspector.visible && (
          <>
            {/* Inspector resize divider */}
            <div
              data-testid="divider-inspector"
              className="w-1 cursor-col-resize bg-zinc-200 hover:bg-zinc-300 active:bg-zinc-400 dark:bg-zinc-800 dark:hover:bg-zinc-700 dark:active:bg-zinc-600"
              role="separator"
              aria-orientation="vertical"
              aria-label="Resize inspector panel"
              onMouseDown={onInspectorDividerDown}
            />

            <aside
              data-testid="inspector-panel"
              className="flex flex-col overflow-hidden border-l border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500 dark:focus-visible:ring-blue-400"
              style={{ width: inspectorWidth, minWidth: PANEL_MIN_SIZES.inspector }}
              tabIndex={-1}
              aria-label="Inspector panel"
            >
              <div className="flex h-9 items-center border-b border-zinc-200 px-3 dark:border-zinc-800">
                <span className="text-xs font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
                  Inspector
                </span>
              </div>
              <div className="flex-1 overflow-auto p-2">
                {inspectorContent ?? (
                  <p className="text-sm text-zinc-400 dark:text-zinc-500">
                    Inspector Panel
                  </p>
                )}
              </div>
            </aside>
          </>
        )}
      </div>

      {/* Timeline Panel */}
      {panels.timeline.visible && (
        <>
          {/* Timeline resize divider */}
          <div
            data-testid="divider-timeline"
            className="h-1 cursor-row-resize bg-zinc-200 hover:bg-zinc-300 active:bg-zinc-400 dark:bg-zinc-800 dark:hover:bg-zinc-700 dark:active:bg-zinc-600"
            role="separator"
            aria-orientation="horizontal"
            aria-label="Resize timeline panel"
            onMouseDown={onTimelineDividerDown}
          />

          <section
            data-testid="timeline-panel"
            className="flex flex-col overflow-hidden border-t border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500 dark:focus-visible:ring-blue-400"
            style={{ height: timelineHeight, minHeight: PANEL_MIN_SIZES.timeline }}
            tabIndex={-1}
            aria-label="Timeline panel"
          >
            <div className="flex h-9 items-center border-b border-zinc-200 px-3 dark:border-zinc-800">
              <span className="text-xs font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
                Timeline
              </span>
            </div>
            <div className="flex-1 overflow-auto p-2">
              {timelineContent ?? (
                <p className="text-sm text-zinc-400 dark:text-zinc-500">
                  Timeline Panel
                </p>
              )}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
