/**
 * Event Explanation Mode ("What Actually Happened?") for GPU Explorer.
 * Displays the Event_Log as an ordered list of plain-language explanations
 * alongside the visualization.
 *
 * Requirements: 15.1, 15.2, 15.3, 15.4
 */

"use client";

import { useCallback, useRef, useEffect } from "react";
import { useAppStore } from "@/store";
import {
  explainEvent,
  getEventTypeLabel,
  getEventTypeColor,
} from "@/lib/explanations/event-explainer";
import { cn } from "@/lib/utils";
import type { SimEvent } from "@/lib/sim/events";

/**
 * EventExplanationMode renders the Event_Log as an ordered list of
 * plain-language explanations. Selecting an event jumps the Timeline
 * and highlights the relevant components.
 */
export function EventExplanationMode() {
  const eventLog = useAppStore((state) => state.eventLog);
  const currentIndex = useAppStore((state) => state.currentIndex);
  const jumpTo = useAppStore((state) => state.jumpTo);
  const selectEntity = useAppStore((state) => state.selectEntity);

  const listRef = useRef<HTMLOListElement>(null);
  const selectedItemRef = useRef<HTMLLIElement>(null);

  // Auto-scroll the selected event into view when currentIndex changes
  useEffect(() => {
    if (selectedItemRef.current) {
      selectedItemRef.current.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
      });
    }
  }, [currentIndex]);

  const handleEventSelect = useCallback(
    (event: SimEvent, index: number) => {
      jumpTo(index);
      selectEntity(event.componentId);
    },
    [jumpTo, selectEntity]
  );

  // Empty state: no events recorded (Requirement 15.4)
  if (!eventLog || eventLog.events.length === 0) {
    return (
      <div
        className="flex h-full items-center justify-center p-6"
        role="status"
        aria-live="polite"
      >
        <div className="text-center">
          <p className="text-muted-foreground text-sm">
            No events recorded. Run a simulation first.
          </p>
        </div>
      </div>
    );
  }

  const events = eventLog.events;

  return (
    <div className="flex h-full flex-col" role="region" aria-label="Event Explanation Mode">
      <div className="border-b px-4 py-2">
        <h2 className="text-sm font-semibold">What Actually Happened?</h2>
        <p className="text-muted-foreground text-xs">
          {events.length} event{events.length !== 1 ? "s" : ""} recorded over{" "}
          {eventLog.totalCycles} cycles
        </p>
      </div>

      <ol
        ref={listRef}
        className="flex-1 overflow-y-auto px-2 py-2"
        aria-label="Simulation event explanations"
      >
        {events.map((event, index) => (
          <EventExplanationItem
            key={event.id}
            event={event}
            index={index}
            isSelected={index === currentIndex}
            onSelect={handleEventSelect}
            ref={index === currentIndex ? selectedItemRef : null}
          />
        ))}
      </ol>
    </div>
  );
}

// --- Event Explanation Item ---

interface EventExplanationItemProps {
  event: SimEvent;
  index: number;
  isSelected: boolean;
  onSelect: (event: SimEvent, index: number) => void;
}

import { forwardRef } from "react";

const EventExplanationItem = forwardRef<HTMLLIElement, EventExplanationItemProps>(
  function EventExplanationItem({ event, index, isSelected, onSelect }, ref) {
    const explanation = explainEvent(event);
    const typeLabel = getEventTypeLabel(event.type);
    const typeColor = getEventTypeColor(event.type);

    const handleClick = () => {
      onSelect(event, index);
    };

    const handleKeyDown = (e: React.KeyboardEvent) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        onSelect(event, index);
      }
    };

    return (
      <li
        ref={ref}
        className={cn(
          "mb-1 cursor-pointer rounded-md border px-3 py-2 transition-colors",
          "hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          isSelected
            ? "border-primary/50 bg-primary/5"
            : "border-transparent"
        )}
        role="button"
        tabIndex={0}
        aria-selected={isSelected}
        aria-label={`Event ${index + 1}: ${explanation}`}
        onClick={handleClick}
        onKeyDown={handleKeyDown}
      >
        <div className="flex items-start gap-2">
          <span className="text-muted-foreground mt-0.5 min-w-[2rem] text-xs font-mono">
            {index + 1}.
          </span>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-0.5">
              <span
                className={cn(
                  "inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-medium",
                  typeColor
                )}
              >
                {typeLabel}
              </span>
              <span className="text-muted-foreground text-[10px]">
                Cycle {event.cycle}
              </span>
            </div>
            <p className="text-sm leading-relaxed">{explanation}</p>
          </div>
        </div>
      </li>
    );
  }
);
