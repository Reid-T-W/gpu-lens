/**
 * LiveRegionAnnouncer — A utility component that announces messages to screen readers
 * using ARIA live regions.
 *
 * Provides both a React component and imperative API for announcing dynamic content
 * changes within 1 second of the change occurring.
 *
 * Requirements: 18.2
 */

"use client";

import {
  createContext,
  useCallback,
  useContext,
  useRef,
  useState,
  useEffect,
  type ReactNode,
} from "react";

// --- Types ---

export type AriaLivePoliteness = "polite" | "assertive";

export interface Announcement {
  /** The message to announce to screen readers */
  message: string;
  /** Priority level: "polite" waits for idle, "assertive" interrupts */
  politeness: AriaLivePoliteness;
  /** Unique ID for deduplication */
  id: string;
}

// --- Context ---

interface LiveRegionContextValue {
  /** Announce a message to screen readers */
  announce: (message: string, politeness?: AriaLivePoliteness) => void;
}

const LiveRegionContext = createContext<LiveRegionContextValue | null>(null);

// --- Hook ---

/**
 * Hook to access the live region announcer.
 * Must be used within a LiveRegionProvider.
 */
export function useLiveAnnouncer(): LiveRegionContextValue {
  const context = useContext(LiveRegionContext);
  if (!context) {
    // Return a no-op if not within provider (graceful fallback)
    return {
      announce: () => {},
    };
  }
  return context;
}

// --- Provider Component ---

export interface LiveRegionProviderProps {
  children: ReactNode;
}

/**
 * LiveRegionProvider wraps the application and provides the announce function.
 * Renders visually hidden ARIA live regions that screen readers monitor.
 */
export function LiveRegionProvider({ children }: LiveRegionProviderProps) {
  const [politeMessage, setPoliteMessage] = useState("");
  const [assertiveMessage, setAssertiveMessage] = useState("");
  const idCounter = useRef(0);

  const announce = useCallback(
    (message: string, politeness: AriaLivePoliteness = "polite") => {
      // Increment counter to ensure the message is re-announced even if identical
      idCounter.current += 1;
      const uniqueMessage = message;

      if (politeness === "assertive") {
        setAssertiveMessage("");
        // Use requestAnimationFrame to ensure DOM updates trigger announcement
        requestAnimationFrame(() => {
          setAssertiveMessage(uniqueMessage);
        });
      } else {
        setPoliteMessage("");
        requestAnimationFrame(() => {
          setPoliteMessage(uniqueMessage);
        });
      }
    },
    []
  );

  const contextValue: LiveRegionContextValue = { announce };

  return (
    <LiveRegionContext.Provider value={contextValue}>
      {children}
      {/* Visually hidden live regions - always rendered in DOM */}
      <div
        aria-live="polite"
        aria-atomic="true"
        role="status"
        className="sr-only"
        data-testid="live-region-polite"
      >
        {politeMessage}
      </div>
      <div
        aria-live="assertive"
        aria-atomic="true"
        role="alert"
        className="sr-only"
        data-testid="live-region-assertive"
      >
        {assertiveMessage}
      </div>
    </LiveRegionContext.Provider>
  );
}

// --- Standalone Announcer Component ---

export interface LiveRegionAnnouncerProps {
  /** Message to display and announce */
  message: string;
  /** Politeness level for the live region */
  politeness?: AriaLivePoliteness;
  /** Whether to visually hide the message (screen reader only) */
  visuallyHidden?: boolean;
  /** Additional CSS classes */
  className?: string;
}

/**
 * LiveRegionAnnouncer — Inline component that renders an ARIA live region.
 * Use this for specific areas of the UI that need to announce changes.
 *
 * For global announcements, use the useLiveAnnouncer hook instead.
 */
export function LiveRegionAnnouncer({
  message,
  politeness = "polite",
  visuallyHidden = false,
  className = "",
}: LiveRegionAnnouncerProps) {
  return (
    <div
      aria-live={politeness}
      aria-atomic="true"
      role={politeness === "assertive" ? "alert" : "status"}
      className={visuallyHidden ? "sr-only" : className}
      data-testid="live-region-announcer"
    >
      {message}
    </div>
  );
}

// --- Debounced Announcer Hook ---

/**
 * Hook for announcing messages with debouncing to avoid rapid-fire announcements.
 * Useful for continuous updates like playback position changes.
 */
export function useDebouncedAnnouncer(delayMs: number = 500) {
  const { announce } = useLiveAnnouncer();
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const debouncedAnnounce = useCallback(
    (message: string, politeness: AriaLivePoliteness = "polite") => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
      timeoutRef.current = setTimeout(() => {
        announce(message, politeness);
      }, delayMs);
    },
    [announce, delayMs]
  );

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, []);

  return { debouncedAnnounce };
}
