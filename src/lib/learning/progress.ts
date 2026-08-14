/**
 * Learning progress persistence module.
 * Handles saving, loading, and clearing learning progress from localStorage.
 * Validates data integrity on load to gracefully handle corruption.
 */

import { useState, useEffect, useCallback } from "react";

/**
 * Represents a learner's progress through the 20-lesson curriculum.
 */
export interface LearningProgress {
  /** IDs of completed lessons (subset of 1..20). */
  completedLessons: number[];
  /** ID of the current active lesson (1..20). */
  currentLesson: number;
  /** ISO 8601 date string of last access. */
  lastAccessedAt: string;
}

/** localStorage key for persisting learning progress. */
const STORAGE_KEY = "gpu-explorer-learning-progress";

/** Valid lesson IDs (1-20). */
const MIN_LESSON_ID = 1;
const MAX_LESSON_ID = 20;

/** Default progress state for new users. */
export const DEFAULT_PROGRESS: LearningProgress = {
  completedLessons: [],
  currentLesson: 1,
  lastAccessedAt: new Date().toISOString(),
};

/**
 * Validates that a parsed object is a valid LearningProgress.
 * Returns true if the data passes all validation checks.
 */
function isValidLearningProgress(data: unknown): data is LearningProgress {
  if (data === null || typeof data !== "object") {
    return false;
  }

  const obj = data as Record<string, unknown>;

  // Validate completedLessons
  if (!Array.isArray(obj.completedLessons)) {
    return false;
  }

  for (const lessonId of obj.completedLessons) {
    if (
      typeof lessonId !== "number" ||
      !Number.isInteger(lessonId) ||
      lessonId < MIN_LESSON_ID ||
      lessonId > MAX_LESSON_ID
    ) {
      return false;
    }
  }

  // Check for duplicate lesson IDs
  const uniqueIds = new Set(obj.completedLessons);
  if (uniqueIds.size !== obj.completedLessons.length) {
    return false;
  }

  // Validate currentLesson
  if (
    typeof obj.currentLesson !== "number" ||
    !Number.isInteger(obj.currentLesson) ||
    obj.currentLesson < MIN_LESSON_ID ||
    obj.currentLesson > MAX_LESSON_ID
  ) {
    return false;
  }

  // Validate lastAccessedAt (ISO date string)
  if (typeof obj.lastAccessedAt !== "string") {
    return false;
  }

  const parsedDate = Date.parse(obj.lastAccessedAt);
  if (isNaN(parsedDate)) {
    return false;
  }

  return true;
}

/**
 * Saves learning progress to localStorage.
 * No-op during server-side rendering.
 */
export function saveLearningProgress(progress: LearningProgress): void {
  if (typeof window === "undefined") {
    return;
  }

  try {
    const serialized = JSON.stringify(progress);
    window.localStorage.setItem(STORAGE_KEY, serialized);
  } catch {
    // Silently fail if localStorage is unavailable (e.g., quota exceeded, private browsing)
  }
}

/**
 * Loads learning progress from localStorage.
 * Returns null if not found, corrupted, or during server-side rendering.
 * Validates loaded data to handle corrupted entries gracefully.
 */
export function loadLearningProgress(): LearningProgress | null {
  if (typeof window === "undefined") {
    return null;
  }

  try {
    const serialized = window.localStorage.getItem(STORAGE_KEY);
    if (serialized === null) {
      return null;
    }

    const parsed: unknown = JSON.parse(serialized);

    if (!isValidLearningProgress(parsed)) {
      return null;
    }

    return parsed;
  } catch {
    // JSON.parse failed or localStorage threw — treat as corrupted
    return null;
  }
}

/**
 * Removes learning progress from localStorage.
 * No-op during server-side rendering.
 */
export function clearLearningProgress(): void {
  if (typeof window === "undefined") {
    return;
  }

  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Silently fail if localStorage is unavailable
  }
}

/**
 * Custom hook providing reactive learning progress state.
 * Automatically loads persisted progress on mount and saves on changes.
 */
export function useLearningProgress() {
  const [progress, setProgressState] = useState<LearningProgress>(DEFAULT_PROGRESS);
  const [isLoaded, setIsLoaded] = useState(false);

  // Load progress from localStorage on mount
  useEffect(() => {
    const stored = loadLearningProgress();
    if (stored) {
      setProgressState(stored);
    }
    setIsLoaded(true);
  }, []);

  // Update progress and persist to localStorage
  const setProgress = useCallback((updater: LearningProgress | ((prev: LearningProgress) => LearningProgress)) => {
    setProgressState((prev) => {
      const next = typeof updater === "function" ? updater(prev) : updater;
      const withTimestamp: LearningProgress = {
        ...next,
        lastAccessedAt: new Date().toISOString(),
      };
      saveLearningProgress(withTimestamp);
      return withTimestamp;
    });
  }, []);

  // Mark a lesson as completed and advance to the next
  const completeLesson = useCallback((lessonId: number) => {
    setProgress((prev) => {
      if (prev.completedLessons.includes(lessonId)) {
        return prev;
      }

      const completedLessons = [...prev.completedLessons, lessonId];
      const nextLesson = Math.min(lessonId + 1, MAX_LESSON_ID);
      const currentLesson = nextLesson > prev.currentLesson ? nextLesson : prev.currentLesson;

      return {
        ...prev,
        completedLessons,
        currentLesson,
      };
    });
  }, [setProgress]);

  // Navigate to a specific lesson
  const goToLesson = useCallback((lessonId: number) => {
    if (lessonId < MIN_LESSON_ID || lessonId > MAX_LESSON_ID) {
      return;
    }
    setProgress((prev) => ({
      ...prev,
      currentLesson: lessonId,
    }));
  }, [setProgress]);

  // Reset all progress
  const resetProgress = useCallback(() => {
    clearLearningProgress();
    setProgressState({
      ...DEFAULT_PROGRESS,
      lastAccessedAt: new Date().toISOString(),
    });
  }, []);

  return {
    progress,
    isLoaded,
    setProgress,
    completeLesson,
    goToLesson,
    resetProgress,
  };
}
