"use client";

/**
 * Performance Investigation Mode ("Why Is This Slow?")
 *
 * Analyzes the Event_Log using the performance analyzer and displays
 * identified bottlenecks as expandable diagnostic cards ranked by severity.
 *
 * Requirements: 16.1, 16.2, 16.3, 16.4
 */

import { useCallback, useEffect, useState } from "react";
import { useAppStore } from "@/store";
import {
  analyzePerformance,
  type Bottleneck,
} from "@/lib/analyzers/performance-analyzer";
import { LoadingIndicator } from "@/components/ui/LoadingIndicator";
import { cn } from "@/lib/utils";

// --- Types ---

type AnalysisState = "idle" | "analyzing" | "complete";

// --- Component ---

export function PerformanceInvestigationMode() {
  const eventLog = useAppStore((s) => s.eventLog);
  const activeMode = useAppStore((s) => s.activeMode);
  const jumpTo = useAppStore((s) => s.jumpTo);
  const setHighlightedEventIds = useAppStore((s) => s.setHighlightedEventIds);
  const selectEntity = useAppStore((s) => s.selectEntity);

  const [analysisState, setAnalysisState] = useState<AnalysisState>("idle");
  const [bottlenecks, setBottlenecks] = useState<Bottleneck[]>([]);
  const [expandedCardId, setExpandedCardId] = useState<string | null>(null);
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);

  // Run analysis when mode becomes active
  useEffect(() => {
    if (activeMode !== "performance-investigation") {
      setAnalysisState("idle");
      setBottlenecks([]);
      setExpandedCardId(null);
      setSelectedCardId(null);
      setHighlightedEventIds([]);
      return;
    }

    if (!eventLog || eventLog.events.length === 0) {
      setAnalysisState("complete");
      setBottlenecks([]);
      return;
    }

    // Analyze event log (must complete within 3 seconds per Req 16.1)
    setAnalysisState("analyzing");

    // Use a microtask to allow the loading state to render
    const timeoutId = setTimeout(() => {
      const results = analyzePerformance(eventLog);
      setBottlenecks(results);
      setAnalysisState("complete");
    }, 0);

    return () => {
      clearTimeout(timeoutId);
    };
  }, [activeMode, eventLog, setHighlightedEventIds]);

  // Handle card click — highlight affected events in Timeline
  const handleCardClick = useCallback(
    (bottleneck: Bottleneck) => {
      const isAlreadySelected = selectedCardId === bottleneck.id;

      if (isAlreadySelected) {
        // Deselect
        setSelectedCardId(null);
        setHighlightedEventIds([]);
        selectEntity(null);
      } else {
        // Select this card and highlight its events
        setSelectedCardId(bottleneck.id);
        setHighlightedEventIds(bottleneck.relatedEvents);

        // Highlight the first affected component
        if (bottleneck.affectedComponents.length > 0) {
          selectEntity(bottleneck.affectedComponents[0]);
        }

        // Jump to the first related event in the timeline
        if (bottleneck.relatedEvents.length > 0) {
          jumpTo(bottleneck.relatedEvents[0]);
        }
      }
    },
    [selectedCardId, setHighlightedEventIds, selectEntity, jumpTo]
  );

  // Handle card expand/collapse
  const handleToggleExpand = useCallback(
    (bottleneckId: string, event: React.MouseEvent) => {
      event.stopPropagation();
      setExpandedCardId((prev) => (prev === bottleneckId ? null : bottleneckId));
    },
    []
  );

  // Don't render if not in performance-investigation mode
  if (activeMode !== "performance-investigation") {
    return null;
  }

  // Loading state
  if (analysisState === "analyzing") {
    return (
      <div
        data-testid="performance-mode-loading"
        className="flex h-full items-center justify-center p-4"
        aria-label="Analyzing performance"
        aria-busy="true"
        role="status"
      >
        <div className="flex flex-col items-center gap-3">
          <LoadingIndicator size="xl" label="Analyzing event log for bottlenecks..." />
        </div>
      </div>
    );
  }

  // No bottlenecks found
  if (analysisState === "complete" && bottlenecks.length === 0) {
    return (
      <div
        data-testid="performance-mode-no-bottlenecks"
        className="flex h-full items-center justify-center p-4"
        aria-label="Performance analysis results"
        role="status"
      >
        <p className="text-sm text-zinc-500 dark:text-zinc-400 text-center max-w-md">
          No significant bottlenecks detected. Execution appears efficient for
          the current configuration.
        </p>
      </div>
    );
  }

  // Results — diagnostic cards
  return (
    <div
      data-testid="performance-mode-results"
      className="flex h-full flex-col overflow-y-auto p-3"
      aria-label="Performance bottleneck analysis"
      role="region"
    >
      <h2 className="mb-3 text-sm font-semibold text-zinc-700 dark:text-zinc-300">
        Performance Bottlenecks ({bottlenecks.length})
      </h2>

      <div className="flex flex-col gap-2" role="list" aria-label="Diagnostic cards">
        {bottlenecks.map((bottleneck) => (
          <BottleneckCard
            key={bottleneck.id}
            bottleneck={bottleneck}
            isExpanded={expandedCardId === bottleneck.id}
            isSelected={selectedCardId === bottleneck.id}
            onToggleExpand={(e) => handleToggleExpand(bottleneck.id, e)}
            onClick={() => handleCardClick(bottleneck)}
          />
        ))}
      </div>
    </div>
  );
}

// --- Bottleneck Card Sub-Component ---

interface BottleneckCardProps {
  bottleneck: Bottleneck;
  isExpanded: boolean;
  isSelected: boolean;
  onToggleExpand: (event: React.MouseEvent) => void;
  onClick: () => void;
}

function BottleneckCard({
  bottleneck,
  isExpanded,
  isSelected,
  onToggleExpand,
  onClick,
}: BottleneckCardProps) {
  const severityColor = getSeverityColor(bottleneck.severity);
  const severityLabel = getSeverityLabel(bottleneck.severity);

  return (
    <div
      data-testid="bottleneck-card"
      data-bottleneck-id={bottleneck.id}
      data-selected={isSelected ? "true" : undefined}
      role="listitem"
      className={cn(
        "rounded-lg border transition-colors cursor-pointer",
        "hover:border-blue-300 dark:hover:border-blue-700",
        isSelected
          ? "border-blue-400 bg-blue-50 dark:border-blue-600 dark:bg-blue-950/30"
          : "border-zinc-200 bg-white dark:border-zinc-700 dark:bg-zinc-900"
      )}
      onClick={onClick}
      aria-label={`${bottleneck.issueDescription}. Impact: ${bottleneck.quantifiedImpact}. Severity: ${severityLabel}.`}
    >
      {/* Card Header */}
      <div className="flex items-start gap-2 p-3">
        {/* Severity indicator */}
        <div
          className={cn(
            "mt-0.5 h-3 w-3 shrink-0 rounded-full",
            severityColor
          )}
          aria-hidden="true"
          title={`Severity: ${severityLabel}`}
        />

        {/* Issue description and impact */}
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
            {bottleneck.issueDescription}
          </p>
          <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
            Impact: {bottleneck.quantifiedImpact}
          </p>
        </div>

        {/* Expand/collapse button */}
        <button
          type="button"
          onClick={onToggleExpand}
          className={cn(
            "shrink-0 rounded p-1 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300",
            "focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
          )}
          aria-expanded={isExpanded}
          aria-label={isExpanded ? "Collapse details" : "Expand details"}
        >
          <svg
            className={cn(
              "h-4 w-4 transition-transform",
              isExpanded && "rotate-180"
            )}
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
          </svg>
        </button>
      </div>

      {/* Expanded Details */}
      {isExpanded && (
        <div
          data-testid="bottleneck-card-details"
          className="border-t border-zinc-100 px-3 pb-3 pt-2 dark:border-zinc-800"
        >
          {/* Affected Components */}
          <div className="mb-2">
            <h4 className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
              Affected Components
            </h4>
            <div className="mt-1 flex flex-wrap gap-1">
              {bottleneck.affectedComponents.map((component) => (
                <span
                  key={component}
                  className="inline-flex items-center rounded-md bg-zinc-100 px-2 py-0.5 text-xs text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
                >
                  {component}
                </span>
              ))}
            </div>
          </div>

          {/* Quantified Impact */}
          <div className="mb-2">
            <h4 className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
              Quantified Impact
            </h4>
            <p className="mt-0.5 text-xs text-zinc-700 dark:text-zinc-300">
              {bottleneck.quantifiedImpact}
            </p>
          </div>

          {/* Suggested Optimization */}
          <div>
            <h4 className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
              Suggested Optimization
            </h4>
            <p className="mt-0.5 text-xs text-zinc-700 dark:text-zinc-300">
              {bottleneck.suggestedOptimization}
            </p>
          </div>

          {/* Related Events count */}
          <div className="mt-2 text-xs text-zinc-400 dark:text-zinc-500">
            {bottleneck.relatedEvents.length} related event
            {bottleneck.relatedEvents.length !== 1 ? "s" : ""}
          </div>
        </div>
      )}
    </div>
  );
}

// --- Helper functions ---

function getSeverityColor(severity: number): string {
  if (severity >= 0.7) return "bg-red-500";
  if (severity >= 0.4) return "bg-orange-500";
  return "bg-yellow-500";
}

function getSeverityLabel(severity: number): string {
  if (severity >= 0.7) return "High";
  if (severity >= 0.4) return "Medium";
  return "Low";
}
