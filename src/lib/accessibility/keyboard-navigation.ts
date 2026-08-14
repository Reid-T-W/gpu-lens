/**
 * Keyboard navigation utilities for GPU Explorer.
 *
 * Provides:
 * - Panel switching shortcuts (Alt+1/2/3/4)
 * - Focus management utilities
 * - Tree navigation helpers
 * - No-trap escape handling
 *
 * Requirements: 18.1, 18.5
 */

// --- Constants ---

/** Panel IDs mapped to Alt+number shortcuts */
export const PANEL_SHORTCUTS: Record<string, string> = {
  "1": "explorer",
  "2": "central",
  "3": "inspector",
  "4": "timeline",
};

/** Focusable element selector */
export const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"]), [role="treeitem"] button, [role="button"]';

// --- Focus Management ---

/**
 * Get all focusable elements within a container in DOM order.
 */
export function getFocusableElements(container: HTMLElement): HTMLElement[] {
  const elements = container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR);
  return Array.from(elements).filter(
    (el) => !el.hasAttribute("disabled") && el.offsetParent !== null
  );
}

/**
 * Focus the first focusable element inside a panel.
 */
export function focusPanel(panelTestId: string): void {
  const panel = document.querySelector<HTMLElement>(
    `[data-testid="${panelTestId}"]`
  );
  if (!panel) return;

  const focusable = getFocusableElements(panel);
  if (focusable.length > 0) {
    focusable[0].focus();
  } else {
    // If no focusable child, focus the panel itself (it should have tabIndex)
    panel.focus();
  }
}

/**
 * Focus trap escape: ensures pressing Escape on overlays closes them.
 * Returns a cleanup function.
 */
export function setupEscapeHandler(
  onEscape: () => void
): () => void {
  const handler = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      onEscape();
    }
  };

  document.addEventListener("keydown", handler);
  return () => document.removeEventListener("keydown", handler);
}

// --- Tree Navigation ---

/**
 * Get all visible tree items (buttons within role="treeitem" elements).
 */
export function getVisibleTreeItems(
  treeContainer: HTMLElement
): HTMLElement[] {
  const items = treeContainer.querySelectorAll<HTMLElement>(
    '[role="treeitem"] > button'
  );
  return Array.from(items);
}

/**
 * Handle arrow key navigation within a tree widget.
 * - ArrowDown: move focus to next visible item
 * - ArrowUp: move focus to previous visible item
 * - Home: move focus to first item
 * - End: move focus to last item
 */
export function handleTreeKeyDown(
  e: React.KeyboardEvent,
  treeContainer: HTMLElement | null
): void {
  if (!treeContainer) return;

  const items = getVisibleTreeItems(treeContainer);
  if (items.length === 0) return;

  const currentIndex = items.indexOf(e.target as HTMLElement);
  if (currentIndex === -1) return;

  let nextIndex: number | null = null;

  switch (e.key) {
    case "ArrowDown":
      e.preventDefault();
      nextIndex = Math.min(currentIndex + 1, items.length - 1);
      break;
    case "ArrowUp":
      e.preventDefault();
      nextIndex = Math.max(currentIndex - 1, 0);
      break;
    case "Home":
      e.preventDefault();
      nextIndex = 0;
      break;
    case "End":
      e.preventDefault();
      nextIndex = items.length - 1;
      break;
  }

  if (nextIndex !== null && nextIndex !== currentIndex) {
    items[nextIndex].focus();
  }
}

// --- Timeline Navigation ---

/**
 * Handle keyboard navigation within the timeline track.
 * - ArrowRight: move to next event marker
 * - ArrowLeft: move to previous event marker
 * - Home: jump to first event
 * - End: jump to last event
 */
export function handleTimelineKeyDown(
  e: React.KeyboardEvent,
  currentIndex: number,
  totalEvents: number,
  jumpTo: (index: number) => void
): void {
  let nextIndex: number | null = null;

  switch (e.key) {
    case "ArrowRight":
      e.preventDefault();
      nextIndex = Math.min(currentIndex + 1, totalEvents - 1);
      break;
    case "ArrowLeft":
      e.preventDefault();
      nextIndex = Math.max(currentIndex - 1, 0);
      break;
    case "Home":
      e.preventDefault();
      nextIndex = 0;
      break;
    case "End":
      e.preventDefault();
      nextIndex = totalEvents - 1;
      break;
  }

  if (nextIndex !== null && nextIndex !== currentIndex) {
    jumpTo(nextIndex);
    // Focus the new marker after state update
    requestAnimationFrame(() => {
      const marker = document.getElementById(`timeline-event-${nextIndex}`);
      if (marker) marker.focus();
    });
  }
}

// --- Global Keyboard Shortcuts Hook Setup ---

export interface KeyboardShortcutConfig {
  /** Toggle explorer panel */
  toggleExplorer: () => void;
  /** Toggle inspector panel */
  toggleInspector: () => void;
  /** Focus timeline panel */
  focusTimeline: () => void;
  /** Focus central panel */
  focusCentral: () => void;
}

/**
 * Setup global keyboard shortcuts for panel navigation.
 * Alt+1 = Explorer, Alt+2 = Central, Alt+3 = Inspector, Alt+4 = Timeline
 *
 * Returns cleanup function.
 */
export function setupPanelShortcuts(
  config: KeyboardShortcutConfig
): () => void {
  const handler = (e: KeyboardEvent) => {
    // Don't handle if typing in input
    const target = e.target as HTMLElement;
    if (
      target.tagName === "INPUT" ||
      target.tagName === "TEXTAREA" ||
      target.isContentEditable
    ) {
      return;
    }

    // Alt+number for panel switching
    if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
      switch (e.key) {
        case "1":
          e.preventDefault();
          focusPanel("explorer-panel");
          break;
        case "2":
          e.preventDefault();
          focusPanel("central-panel");
          break;
        case "3":
          e.preventDefault();
          focusPanel("inspector-panel");
          break;
        case "4":
          e.preventDefault();
          focusPanel("timeline-panel");
          break;
      }
    }
  };

  document.addEventListener("keydown", handler);
  return () => document.removeEventListener("keydown", handler);
}

// --- Focus Indicator CSS Class ---

/**
 * Standard focus-visible ring classes for consistent styling.
 * These provide at least 3:1 contrast ratio (blue-400 on white/zinc backgrounds).
 */
export const FOCUS_RING_CLASSES =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-blue-400 dark:focus-visible:ring-offset-zinc-950";
