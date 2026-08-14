/**
 * Tests for the useReducedMotion hook and prefersReducedMotion utility.
 * Verifies detection of OS-level prefers-reduced-motion preference.
 *
 * Requirements: 18.3
 */

import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useReducedMotion, prefersReducedMotion } from "@/lib/accessibility/reduced-motion";

// --- Mocking matchMedia ---

type MatchMediaMock = {
  matches: boolean;
  media: string;
  addEventListener: ReturnType<typeof vi.fn>;
  removeEventListener: ReturnType<typeof vi.fn>;
  dispatchEvent: ReturnType<typeof vi.fn>;
  onchange: null;
  addListener: ReturnType<typeof vi.fn>;
  removeListener: ReturnType<typeof vi.fn>;
};

function createMatchMediaMock(matches: boolean): MatchMediaMock {
  return {
    matches,
    media: "(prefers-reduced-motion: reduce)",
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
  };
}

describe("useReducedMotion", () => {
  let mockMatchMedia: ReturnType<typeof vi.fn>;
  let currentMock: MatchMediaMock;

  beforeEach(() => {
    currentMock = createMatchMediaMock(false);
    mockMatchMedia = vi.fn().mockReturnValue(currentMock);
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: mockMatchMedia,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("should return false when reduced motion is not preferred", () => {
    currentMock.matches = false;
    mockMatchMedia.mockReturnValue(currentMock);

    const { result } = renderHook(() => useReducedMotion());
    expect(result.current).toBe(false);
  });

  it("should return true when reduced motion is preferred", () => {
    currentMock = createMatchMediaMock(true);
    mockMatchMedia.mockReturnValue(currentMock);

    const { result } = renderHook(() => useReducedMotion());
    expect(result.current).toBe(true);
  });

  it("should query the correct media query string", () => {
    renderHook(() => useReducedMotion());
    expect(mockMatchMedia).toHaveBeenCalledWith(
      "(prefers-reduced-motion: reduce)"
    );
  });

  it("should subscribe to media query changes", () => {
    renderHook(() => useReducedMotion());
    expect(currentMock.addEventListener).toHaveBeenCalledWith(
      "change",
      expect.any(Function)
    );
  });

  it("should unsubscribe from media query changes on unmount", () => {
    const { unmount } = renderHook(() => useReducedMotion());
    unmount();
    expect(currentMock.removeEventListener).toHaveBeenCalledWith(
      "change",
      expect.any(Function)
    );
  });

  it("should update when system preference changes", () => {
    // Start with motion allowed
    currentMock = createMatchMediaMock(false);
    let changeListener: (() => void) | null = null;

    currentMock.addEventListener = vi.fn((event: string, callback: () => void) => {
      if (event === "change") {
        changeListener = callback;
      }
    });

    mockMatchMedia.mockReturnValue(currentMock);

    const { result } = renderHook(() => useReducedMotion());
    expect(result.current).toBe(false);

    // Simulate system preference change
    act(() => {
      currentMock.matches = true;
      if (changeListener) {
        changeListener();
      }
    });

    expect(result.current).toBe(true);
  });
});

describe("prefersReducedMotion (imperative)", () => {
  beforeEach(() => {
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn().mockReturnValue(createMatchMediaMock(false)),
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("should return false when reduced motion is not preferred", () => {
    (window.matchMedia as ReturnType<typeof vi.fn>).mockReturnValue(
      createMatchMediaMock(false)
    );
    expect(prefersReducedMotion()).toBe(false);
  });

  it("should return true when reduced motion is preferred", () => {
    (window.matchMedia as ReturnType<typeof vi.fn>).mockReturnValue(
      createMatchMediaMock(true)
    );
    expect(prefersReducedMotion()).toBe(true);
  });

  it("should return false in non-browser environment", () => {
    // Simulate no window by temporarily making window undefined
    const originalWindow = globalThis.window;
    // @ts-expect-error - deliberately removing window for SSR test
    delete globalThis.window;

    expect(prefersReducedMotion()).toBe(false);

    // Restore
    globalThis.window = originalWindow;
  });
});
