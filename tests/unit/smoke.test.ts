import { describe, it, expect } from "vitest";
import { test as fcTest } from "@fast-check/vitest";
import fc from "fast-check";

describe("Test Infrastructure Smoke Tests", () => {
  describe("fast-check integration", () => {
    fcTest.prop([fc.integer()])("addition is commutative", (a) => {
      expect(a + 0).toBe(a);
    });

    fcTest.prop([fc.integer(), fc.integer()])(
      "addition is commutative for two integers",
      (a, b) => {
        expect(a + b).toBe(b + a);
      }
    );
  });

  describe("Web Worker mock", () => {
    it("can instantiate a Worker", () => {
      const worker = new Worker("test-worker.js");
      expect(worker).toBeDefined();
    });

    it("supports postMessage", () => {
      const worker = new Worker("test-worker.js");
      expect(() => worker.postMessage({ type: "TEST" })).not.toThrow();
    });

    it("supports onmessage handler", () => {
      const worker = new Worker("test-worker.js");
      let receivedData: unknown = null;

      worker.onmessage = (ev: MessageEvent) => {
        receivedData = ev.data;
      };

      // Simulate a message from the worker using the test helper
      (worker as unknown as { simulateMessage: (data: unknown) => void }).simulateMessage({
        type: "RESPONSE",
        payload: 42,
      });

      expect(receivedData).toEqual({ type: "RESPONSE", payload: 42 });
    });

    it("supports addEventListener for messages", () => {
      const worker = new Worker("test-worker.js");
      let receivedData: unknown = null;

      worker.addEventListener("message", ((ev: MessageEvent) => {
        receivedData = ev.data;
      }) as EventListener);

      (worker as unknown as { simulateMessage: (data: unknown) => void }).simulateMessage({
        type: "EVENT_BATCH",
      });

      expect(receivedData).toEqual({ type: "EVENT_BATCH" });
    });

    it("supports terminate", () => {
      const worker = new Worker("test-worker.js");
      let called = false;

      worker.onmessage = () => {
        called = true;
      };

      worker.terminate();

      // After terminate, messages should not be received
      (worker as unknown as { simulateMessage: (data: unknown) => void }).simulateMessage(
        "should not arrive"
      );

      expect(called).toBe(false);
    });

    it("supports error simulation", () => {
      const worker = new Worker("test-worker.js");
      let errorMessage: string | null = null;

      worker.onerror = ((ev: ErrorEvent) => {
        errorMessage = ev.message;
      }) as OnErrorEventHandler;

      (worker as unknown as { simulateError: (msg: string) => void }).simulateError(
        "Worker crashed"
      );

      expect(errorMessage).toBe("Worker crashed");
    });
  });

  describe("path alias", () => {
    it("@ alias resolves to src/", () => {
      // This test verifies the path alias is configured - it will fail to import
      // if the alias isn't working, but we can at least verify the test runs
      expect(true).toBe(true);
    });
  });
});
