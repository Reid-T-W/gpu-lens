/**
 * LearningPathView Component
 * Displays a 20-lesson learning path with sequential progression,
 * completion tracking, prerequisite enforcement, and simulation links.
 *
 * Requirements: 17.1, 17.2, 17.3, 17.4, 17.5
 */

"use client";

import { useState, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { LESSONS, type Lesson } from "@/lib/learning/lessons";
import type { SimConfig } from "@/lib/sim/types";

// --- Types ---

export interface LearningPathViewProps {
  /** Callback when a simulation link is clicked. Receives experiment ID and pre-configured params. */
  readonly onLoadSimulation?: (experimentId: string, params: Partial<SimConfig>) => void;
}

// --- Sub-Components ---

interface LessonCardProps {
  readonly lesson: Lesson;
  readonly isCompleted: boolean;
  readonly isUnlocked: boolean;
  readonly prerequisiteTitle: string | null;
  readonly onComplete: (lessonId: number) => void;
  readonly onNavigateToPrerequisite: (lessonId: number) => void;
  readonly onLoadSimulation?: (experimentId: string, params: Partial<SimConfig>) => void;
}

function LessonCard({
  lesson,
  isCompleted,
  isUnlocked,
  prerequisiteTitle,
  onComplete,
  onNavigateToPrerequisite,
  onLoadSimulation,
}: LessonCardProps) {
  const [expanded, setExpanded] = useState(false);

  const handleToggle = useCallback(() => {
    if (isUnlocked) {
      setExpanded((prev) => !prev);
    }
  }, [isUnlocked]);

  const handleComplete = useCallback(() => {
    onComplete(lesson.id);
  }, [lesson.id, onComplete]);

  const handleSimulationClick = useCallback(() => {
    onLoadSimulation?.(lesson.linkedSimulation, lesson.preConfiguredParams);
  }, [lesson.linkedSimulation, lesson.preConfiguredParams, onLoadSimulation]);

  const handlePrerequisiteClick = useCallback(() => {
    if (lesson.prerequisiteId !== null) {
      onNavigateToPrerequisite(lesson.prerequisiteId);
    }
  }, [lesson.prerequisiteId, onNavigateToPrerequisite]);

  return (
    <article
      data-testid={`lesson-card-${lesson.id}`}
      className={`rounded-lg border transition-colors ${
        isCompleted
          ? "border-green-500/50 bg-green-50/30 dark:bg-green-950/20"
          : isUnlocked
            ? "border-border bg-background hover:border-primary/50"
            : "border-border/50 bg-muted/30 opacity-75"
      }`}
      aria-label={`Lesson ${lesson.id}: ${lesson.title}`}
    >
      {/* Lesson Header */}
      <button
        type="button"
        onClick={handleToggle}
        disabled={!isUnlocked}
        className="flex w-full items-start gap-3 p-4 text-left"
        aria-expanded={expanded}
        aria-controls={`lesson-content-${lesson.id}`}
      >
        {/* Lesson Number / Status Indicator */}
        <div
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${
            isCompleted
              ? "bg-green-500 text-white"
              : isUnlocked
                ? "bg-primary text-primary-foreground"
                : "bg-muted text-muted-foreground"
          }`}
          aria-hidden="true"
        >
          {isCompleted ? (
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 20 20"
              fill="currentColor"
              className="h-4 w-4"
              aria-label="Completed"
            >
              <path
                fillRule="evenodd"
                d="M16.704 4.153a.75.75 0 01.143 1.052l-8 10.5a.75.75 0 01-1.127.075l-4.5-4.5a.75.75 0 011.06-1.06l3.894 3.893 7.48-9.817a.75.75 0 011.05-.143z"
                clipRule="evenodd"
              />
            </svg>
          ) : (
            lesson.id
          )}
        </div>

        {/* Lesson Title and Status */}
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h3 className="text-base font-semibold leading-tight text-foreground">
            {lesson.title}
          </h3>
          <p className="text-sm text-muted-foreground">
            {isCompleted
              ? "Completed"
              : isUnlocked
                ? "Click to expand"
                : "Locked"}
          </p>
        </div>

        {/* Expand Indicator */}
        {isUnlocked && (
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 20 20"
            fill="currentColor"
            className={`h-5 w-5 shrink-0 text-muted-foreground transition-transform ${
              expanded ? "rotate-180" : ""
            }`}
            aria-hidden="true"
          >
            <path
              fillRule="evenodd"
              d="M5.22 8.22a.75.75 0 011.06 0L10 11.94l3.72-3.72a.75.75 0 111.06 1.06l-4.25 4.25a.75.75 0 01-1.06 0L5.22 9.28a.75.75 0 010-1.06z"
              clipRule="evenodd"
            />
          </svg>
        )}
      </button>

      {/* Locked Prerequisite Message */}
      {!isUnlocked && prerequisiteTitle && (
        <div
          className="border-t border-border/50 px-4 pb-4 pt-3"
          data-testid={`prerequisite-message-${lesson.id}`}
        >
          <p className="text-sm text-muted-foreground">
            Complete{" "}
            <button
              type="button"
              onClick={handlePrerequisiteClick}
              className="font-medium text-primary underline underline-offset-2 hover:text-primary/80"
              aria-label={`Navigate to prerequisite: ${prerequisiteTitle}`}
            >
              {prerequisiteTitle}
            </button>{" "}
            first to unlock this lesson.
          </p>
        </div>
      )}

      {/* Expanded Content */}
      {expanded && isUnlocked && (
        <div
          id={`lesson-content-${lesson.id}`}
          className="border-t border-border/50 px-4 pb-4 pt-3"
        >
          {/* Key Terms */}
          <div className="mb-3">
            <h4 className="mb-1.5 text-sm font-medium text-foreground">
              Key Terms
            </h4>
            <div className="flex flex-wrap gap-1.5">
              {lesson.keyTerms.map((term) => (
                <span
                  key={term}
                  className="inline-block rounded-md bg-muted px-2 py-0.5 text-sm text-muted-foreground"
                >
                  {term}
                </span>
              ))}
            </div>
          </div>

          {/* Concept Explanation (first paragraph only for brevity) */}
          <div className="mb-4">
            <h4 className="mb-1.5 text-sm font-medium text-foreground">
              Concept
            </h4>
            <p className="text-sm leading-relaxed text-muted-foreground">
              {lesson.conceptExplanation.split("\n\n")[0]}
            </p>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-2">
            {!isCompleted && (
              <Button
                variant="default"
                size="sm"
                onClick={handleComplete}
                data-testid={`complete-lesson-${lesson.id}`}
                aria-label={`Complete Lesson ${lesson.id}: ${lesson.title}`}
              >
                Complete Lesson
              </Button>
            )}

            <Button
              variant="outline"
              size="sm"
              onClick={handleSimulationClick}
              data-testid={`simulation-link-${lesson.id}`}
              aria-label={`Open simulation: ${lesson.linkedSimulation}`}
            >
              Open Simulation
            </Button>
          </div>
        </div>
      )}
    </article>
  );
}

// --- Main Component ---

/**
 * LearningPathView: Displays 20 lessons in sequential order with
 * responsive layout, completion tracking, and simulation links.
 */
export function LearningPathView({ onLoadSimulation }: LearningPathViewProps) {
  const [completedLessons, setCompletedLessons] = useState<Set<number>>(
    new Set()
  );

  /**
   * Mark a lesson as completed and unlock the next.
   * Completes within 1 second (synchronous state update).
   */
  const handleCompleteLesson = useCallback((lessonId: number) => {
    setCompletedLessons((prev) => {
      const next = new Set(prev);
      next.add(lessonId);
      return next;
    });
  }, []);

  /**
   * Scroll to the prerequisite lesson card.
   */
  const handleNavigateToPrerequisite = useCallback((lessonId: number) => {
    const element = document.querySelector(
      `[data-testid="lesson-card-${lessonId}"]`
    );
    if (element) {
      element.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, []);

  /**
   * Check if a lesson is unlocked.
   * A lesson is unlocked if it has no prerequisite or its prerequisite is completed.
   */
  const isLessonUnlocked = useCallback(
    (lesson: Lesson): boolean => {
      if (lesson.prerequisiteId === null) return true;
      return completedLessons.has(lesson.prerequisiteId);
    },
    [completedLessons]
  );

  /**
   * Get prerequisite lesson title for display in locked message.
   */
  const getPrerequisiteTitle = useCallback((lesson: Lesson): string | null => {
    if (lesson.prerequisiteId === null) return null;
    const prereq = LESSONS.find((l) => l.id === lesson.prerequisiteId);
    return prereq ? prereq.title : null;
  }, []);

  // Completion stats
  const completedCount = completedLessons.size;
  const totalCount = LESSONS.length;

  return (
    <div
      className="flex h-full flex-col overflow-hidden"
      data-testid="learning-path-view"
    >
      {/* Header with Progress */}
      <header className="shrink-0 border-b border-border px-4 py-3 sm:px-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-foreground sm:text-xl">
              Learning Path
            </h2>
            <p className="text-sm text-muted-foreground">
              {completedCount} of {totalCount} lessons completed
            </p>
          </div>

          {/* Progress Bar */}
          <div className="hidden w-32 sm:block" aria-hidden="true">
            <div className="h-2 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-primary transition-all duration-300"
                style={{
                  width: `${totalCount > 0 ? (completedCount / totalCount) * 100 : 0}%`,
                }}
              />
            </div>
          </div>
        </div>
      </header>

      {/* Lessons List */}
      <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-6">
        <ol
          className="mx-auto flex max-w-3xl flex-col gap-3"
          aria-label="Lessons"
        >
          {LESSONS.map((lesson) => (
            <li key={lesson.id} className="list-none">
              <LessonCard
                lesson={lesson}
                isCompleted={completedLessons.has(lesson.id)}
                isUnlocked={isLessonUnlocked(lesson)}
                prerequisiteTitle={getPrerequisiteTitle(lesson)}
                onComplete={handleCompleteLesson}
                onNavigateToPrerequisite={handleNavigateToPrerequisite}
                onLoadSimulation={onLoadSimulation}
              />
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
