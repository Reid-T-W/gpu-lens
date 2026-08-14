/**
 * Unit tests for learning progress persistence module.
 * Tests saveLearningProgress, loadLearningProgress, clearLearningProgress,
 * and useLearningProgress hook behavior.
 */

import { describe, it, expect, beforeEach, vi } from "vitest";
import { renderHook, act } from "@testing-library/react";
import {
  saveLearningProgress,
  loadLearningProgress,
  clearLearningProgress,
  useLearningProgress,
  DEFAULT_PROGRESS,
  type LearningProgress,
} from "@/lib/learning/progress";

describe("Learning Progress Persistence", () => {
  beforeEach(() => {
    // Clear localStorage before each test
    window.localStorage.clear();
  });

  describe("saveLearningProgress", () => {
    it("saves progress to localStorage", () => {
      const progress: LearningProgress = {
        completedLessons: [1, 2, 3],
        currentLesson: 4,
        lastAccessedAt: "2024-01-15T10:30:00.000Z",
      };

      saveLearningProgress(progress);

      const stored = window.localStorage.getItem("gpu-explorer-learning-progress");
      expect(stored).not.toBeNull();
      expect(JSON.parse(stored!)).toEqual(progress);
    });

    it("overwrites previously saved progress", () => {
      const first: LearningProgress = {
        completedLessons: [1],
        currentLesson: 2,
        lastAccessedAt: "2024-01-01T00:00:00.000Z",
      };
      const second: LearningProgress = {
        completedLessons: [1, 2, 3],
        currentLesson: 4,
        lastAccessedAt: "2024-01-15T10:30:00.000Z",
      };

      saveLearningProgress(first);
      saveLearningProgress(second);

      const stored = window.localStorage.getItem("gpu-explorer-learning-progress");
      expect(JSON.parse(stored!)).toEqual(second);
    });

    it("handles localStorage errors gracefully", () => {
      const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
        throw new Error("QuotaExceededError");
      });

      const progress: LearningProgress = {
        completedLessons: [1],
        currentLesson: 2,
        lastAccessedAt: "2024-01-15T10:30:00.000Z",
      };

      // Should not throw
      expect(() => saveLearningProgress(progress)).not.toThrow();

      spy.mockRestore();
    });
  });

  describe("loadLearningProgress", () => {
    it("returns null when no data is stored", () => {
      expect(loadLearningProgress()).toBeNull();
    });

    it("loads valid progress from localStorage", () => {
      const progress: LearningProgress = {
        completedLessons: [1, 2, 3],
        currentLesson: 4,
        lastAccessedAt: "2024-01-15T10:30:00.000Z",
      };

      window.localStorage.setItem(
        "gpu-explorer-learning-progress",
        JSON.stringify(progress)
      );

      const loaded = loadLearningProgress();
      expect(loaded).toEqual(progress);
    });

    it("returns null for malformed JSON", () => {
      window.localStorage.setItem(
        "gpu-explorer-learning-progress",
        "not valid json{{{}"
      );

      expect(loadLearningProgress()).toBeNull();
    });

    it("returns null when completedLessons is not an array", () => {
      window.localStorage.setItem(
        "gpu-explorer-learning-progress",
        JSON.stringify({
          completedLessons: "not-an-array",
          currentLesson: 1,
          lastAccessedAt: "2024-01-15T10:30:00.000Z",
        })
      );

      expect(loadLearningProgress()).toBeNull();
    });

    it("returns null when completedLessons contains invalid IDs", () => {
      window.localStorage.setItem(
        "gpu-explorer-learning-progress",
        JSON.stringify({
          completedLessons: [0, 1, 21],
          currentLesson: 1,
          lastAccessedAt: "2024-01-15T10:30:00.000Z",
        })
      );

      expect(loadLearningProgress()).toBeNull();
    });

    it("returns null when completedLessons contains non-integer values", () => {
      window.localStorage.setItem(
        "gpu-explorer-learning-progress",
        JSON.stringify({
          completedLessons: [1.5, 2],
          currentLesson: 1,
          lastAccessedAt: "2024-01-15T10:30:00.000Z",
        })
      );

      expect(loadLearningProgress()).toBeNull();
    });

    it("returns null when completedLessons contains duplicates", () => {
      window.localStorage.setItem(
        "gpu-explorer-learning-progress",
        JSON.stringify({
          completedLessons: [1, 1, 2],
          currentLesson: 3,
          lastAccessedAt: "2024-01-15T10:30:00.000Z",
        })
      );

      expect(loadLearningProgress()).toBeNull();
    });

    it("returns null when currentLesson is out of range", () => {
      window.localStorage.setItem(
        "gpu-explorer-learning-progress",
        JSON.stringify({
          completedLessons: [1],
          currentLesson: 0,
          lastAccessedAt: "2024-01-15T10:30:00.000Z",
        })
      );

      expect(loadLearningProgress()).toBeNull();
    });

    it("returns null when currentLesson exceeds 20", () => {
      window.localStorage.setItem(
        "gpu-explorer-learning-progress",
        JSON.stringify({
          completedLessons: [1],
          currentLesson: 21,
          lastAccessedAt: "2024-01-15T10:30:00.000Z",
        })
      );

      expect(loadLearningProgress()).toBeNull();
    });

    it("returns null when lastAccessedAt is not a valid date", () => {
      window.localStorage.setItem(
        "gpu-explorer-learning-progress",
        JSON.stringify({
          completedLessons: [1],
          currentLesson: 2,
          lastAccessedAt: "not-a-date",
        })
      );

      expect(loadLearningProgress()).toBeNull();
    });

    it("returns null when lastAccessedAt is missing", () => {
      window.localStorage.setItem(
        "gpu-explorer-learning-progress",
        JSON.stringify({
          completedLessons: [1],
          currentLesson: 2,
        })
      );

      expect(loadLearningProgress()).toBeNull();
    });

    it("returns null for null stored value (explicitly null)", () => {
      window.localStorage.setItem(
        "gpu-explorer-learning-progress",
        "null"
      );

      expect(loadLearningProgress()).toBeNull();
    });

    it("accepts progress with empty completedLessons", () => {
      const progress: LearningProgress = {
        completedLessons: [],
        currentLesson: 1,
        lastAccessedAt: "2024-01-15T10:30:00.000Z",
      };

      window.localStorage.setItem(
        "gpu-explorer-learning-progress",
        JSON.stringify(progress)
      );

      expect(loadLearningProgress()).toEqual(progress);
    });

    it("accepts progress with all lessons completed", () => {
      const progress: LearningProgress = {
        completedLessons: Array.from({ length: 20 }, (_, i) => i + 1),
        currentLesson: 20,
        lastAccessedAt: "2024-12-31T23:59:59.999Z",
      };

      window.localStorage.setItem(
        "gpu-explorer-learning-progress",
        JSON.stringify(progress)
      );

      expect(loadLearningProgress()).toEqual(progress);
    });
  });

  describe("clearLearningProgress", () => {
    it("removes progress from localStorage", () => {
      const progress: LearningProgress = {
        completedLessons: [1, 2],
        currentLesson: 3,
        lastAccessedAt: "2024-01-15T10:30:00.000Z",
      };

      saveLearningProgress(progress);
      expect(window.localStorage.getItem("gpu-explorer-learning-progress")).not.toBeNull();

      clearLearningProgress();
      expect(window.localStorage.getItem("gpu-explorer-learning-progress")).toBeNull();
    });

    it("does not throw when no data exists", () => {
      expect(() => clearLearningProgress()).not.toThrow();
    });
  });

  describe("DEFAULT_PROGRESS", () => {
    it("has empty completedLessons", () => {
      expect(DEFAULT_PROGRESS.completedLessons).toEqual([]);
    });

    it("starts at lesson 1", () => {
      expect(DEFAULT_PROGRESS.currentLesson).toBe(1);
    });

    it("has a valid ISO date string", () => {
      expect(Date.parse(DEFAULT_PROGRESS.lastAccessedAt)).not.toBeNaN();
    });
  });

  describe("useLearningProgress hook", () => {
    it("returns default progress when no saved data exists", () => {
      const { result } = renderHook(() => useLearningProgress());

      expect(result.current.progress.completedLessons).toEqual([]);
      expect(result.current.progress.currentLesson).toBe(1);
      expect(result.current.isLoaded).toBe(true);
    });

    it("restores saved progress on mount", () => {
      const saved: LearningProgress = {
        completedLessons: [1, 2, 3],
        currentLesson: 4,
        lastAccessedAt: "2024-01-15T10:30:00.000Z",
      };
      window.localStorage.setItem(
        "gpu-explorer-learning-progress",
        JSON.stringify(saved)
      );

      const { result } = renderHook(() => useLearningProgress());

      expect(result.current.progress.completedLessons).toEqual([1, 2, 3]);
      expect(result.current.progress.currentLesson).toBe(4);
    });

    it("completeLesson adds lesson and advances currentLesson", () => {
      const { result } = renderHook(() => useLearningProgress());

      act(() => {
        result.current.completeLesson(1);
      });

      expect(result.current.progress.completedLessons).toContain(1);
      expect(result.current.progress.currentLesson).toBe(2);

      // Verify it was persisted
      const stored = loadLearningProgress();
      expect(stored).not.toBeNull();
      expect(stored!.completedLessons).toContain(1);
    });

    it("completeLesson does not duplicate already-completed lessons", () => {
      const { result } = renderHook(() => useLearningProgress());

      act(() => {
        result.current.completeLesson(1);
      });
      act(() => {
        result.current.completeLesson(1);
      });

      expect(
        result.current.progress.completedLessons.filter((id) => id === 1).length
      ).toBe(1);
    });

    it("goToLesson navigates to specified lesson", () => {
      const { result } = renderHook(() => useLearningProgress());

      act(() => {
        result.current.goToLesson(10);
      });

      expect(result.current.progress.currentLesson).toBe(10);
    });

    it("goToLesson ignores invalid lesson IDs", () => {
      const { result } = renderHook(() => useLearningProgress());

      act(() => {
        result.current.goToLesson(0);
      });
      expect(result.current.progress.currentLesson).toBe(1);

      act(() => {
        result.current.goToLesson(21);
      });
      expect(result.current.progress.currentLesson).toBe(1);
    });

    it("resetProgress clears saved data and resets to default", () => {
      const { result } = renderHook(() => useLearningProgress());

      act(() => {
        result.current.completeLesson(1);
        result.current.completeLesson(2);
      });

      act(() => {
        result.current.resetProgress();
      });

      expect(result.current.progress.completedLessons).toEqual([]);
      expect(result.current.progress.currentLesson).toBe(1);
      expect(window.localStorage.getItem("gpu-explorer-learning-progress")).toBeNull();
    });

    it("updates lastAccessedAt on every state change", () => {
      const { result } = renderHook(() => useLearningProgress());

      const before = new Date().getTime();

      act(() => {
        result.current.completeLesson(1);
      });

      const after = new Date().getTime();
      const lastAccessed = Date.parse(result.current.progress.lastAccessedAt);

      expect(lastAccessed).toBeGreaterThanOrEqual(before);
      expect(lastAccessed).toBeLessThanOrEqual(after);
    });

    it("persists progress that survives page reload (simulated)", () => {
      // First render: complete some lessons
      const { result: firstRender, unmount } = renderHook(() => useLearningProgress());

      act(() => {
        firstRender.current.completeLesson(1);
        firstRender.current.completeLesson(2);
      });

      unmount();

      // Second render: should restore progress
      const { result: secondRender } = renderHook(() => useLearningProgress());

      expect(secondRender.current.progress.completedLessons).toContain(1);
      expect(secondRender.current.progress.completedLessons).toContain(2);
      expect(secondRender.current.progress.currentLesson).toBe(3);
    });
  });
});
