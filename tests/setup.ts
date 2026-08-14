/**
 * Vitest global setup file.
 * Provides Web Worker mocking and DOM matchers for the jsdom test environment.
 */

import "@testing-library/jest-dom/vitest";

/**
 * Mock Worker class that simulates the Web Worker API.
 * Supports postMessage/onmessage patterns and allows tests
 * to simulate worker responses.
 */
class MockWorker {
  url: string | URL;
  options?: WorkerOptions;
  onmessage: ((ev: MessageEvent) => void) | null = null;
  onmessageerror: ((ev: MessageEvent) => void) | null = null;
  onerror: ((ev: ErrorEvent) => void) | null = null;

  private messageListeners: Array<(ev: MessageEvent) => void> = [];
  private errorListeners: Array<(ev: ErrorEvent) => void> = [];

  constructor(url: string | URL, options?: WorkerOptions) {
    this.url = url;
    this.options = options;
  }

  postMessage(message: unknown, transferOrOptions?: Transferable[] | StructuredSerializeOptions): void {
    // Store the last posted message so tests can inspect it
    (this as unknown as { _lastMessage: unknown })._lastMessage = message;
  }

  addEventListener(type: string, listener: EventListener): void {
    if (type === "message") {
      this.messageListeners.push(listener as (ev: MessageEvent) => void);
    } else if (type === "error") {
      this.errorListeners.push(listener as (ev: ErrorEvent) => void);
    }
  }

  removeEventListener(type: string, listener: EventListener): void {
    if (type === "message") {
      this.messageListeners = this.messageListeners.filter((l) => l !== listener);
    } else if (type === "error") {
      this.errorListeners = this.errorListeners.filter((l) => l !== listener);
    }
  }

  terminate(): void {
    this.onmessage = null;
    this.onerror = null;
    this.messageListeners = [];
    this.errorListeners = [];
  }

  dispatchEvent(event: Event): boolean {
    if (event.type === "message") {
      const msgEvent = event as MessageEvent;
      if (this.onmessage) {
        this.onmessage(msgEvent);
      }
      this.messageListeners.forEach((listener) => listener(msgEvent));
    } else if (event.type === "error") {
      const errEvent = event as ErrorEvent;
      if (this.onerror) {
        this.onerror(errEvent);
      }
      this.errorListeners.forEach((listener) => listener(errEvent));
    }
    return true;
  }

  /**
   * Test helper: simulate a message from the worker to the main thread.
   */
  simulateMessage(data: unknown): void {
    const event = new MessageEvent("message", { data });
    this.dispatchEvent(event);
  }

  /**
   * Test helper: simulate an error from the worker.
   */
  simulateError(message: string): void {
    const event = new ErrorEvent("error", { message });
    this.dispatchEvent(event);
  }
}

// Assign to global so code that uses `new Worker(...)` works in tests
Object.defineProperty(globalThis, "Worker", {
  value: MockWorker,
  writable: true,
  configurable: true,
});

/**
 * Mock window.matchMedia for tests.
 * Required by hooks that use matchMedia (e.g., useMediaQuery).
 * Default behavior: returns false for all queries (no match).
 */
Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  }),
});
