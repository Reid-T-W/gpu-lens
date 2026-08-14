/**
 * useKeyboardNavigation — React hook for global keyboard shortcuts.
 *
 * Installs global keyboard listeners for:
 * - Alt+1/2/3/4: Focus panels (Explorer, Central, Inspector, Timeline)
 * - Escape: Close overlay panels on narrow viewports
 *
 * Requirements: 18.1
 */

"use client";

import { useEffect } from "react";
import { useAppStore } from "@/store";
import { focusPanel } from "@/lib/accessibility/keyboard-navigation";

export function useKeyboardNavigation(): void {
  const togglePanel = useAppStore((s) => s.togglePanel);
  const panels = useAppStore((s) => s.panels);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      // Don't capture when typing in inputs
      const target = e.target as HTMLElement;
      if (
        target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.isContentEditable
      ) {
        return;
      }

      // Alt+number panel switching
      if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
        switch (e.key) {
          case "1":
            e.preventDefault();
            focusPanel("explorer-panel");
            return;
          case "2":
            e.preventDefault();
            focusPanel("central-panel");
            return;
          case "3":
            e.preventDefault();
            focusPanel("inspector-panel");
            return;
          case "4":
            e.preventDefault();
            focusPanel("timeline-panel");
            return;
        }
      }

      // Escape to close overlay panels (no keyboard traps)
      if (e.key === "Escape") {
        // Check if we're in narrow viewport (responsive overlay mode)
        const isNarrow = window.matchMedia("(max-width: 1023px)").matches;
        if (isNarrow) {
          if (panels.explorer.visible) {
            e.preventDefault();
            togglePanel("explorer");
            return;
          }
          if (panels.inspector.visible) {
            e.preventDefault();
            togglePanel("inspector");
            return;
          }
        }
      }
    };

    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [togglePanel, panels.explorer.visible, panels.inspector.visible]);
}
