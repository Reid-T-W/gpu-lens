"use client";

import { useState, useCallback, useRef } from "react";

type UserLevel = "beginner" | "mid" | "expert";

interface StreamingAIOptions {
  question: string;
  level: UserLevel;
  appState: Record<string, unknown>;
  selectedArea: Record<string, unknown>;
  kernelSource?: string;
}

interface UseStreamingAIReturn {
  response: string;
  isLoading: boolean;
  error: string | null;
  explain: (options: StreamingAIOptions) => void;
  abort: () => void;
}

export function useStreamingAI(): UseStreamingAIReturn {
  const [response, setResponse] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const abort = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsLoading(false);
  }, []);

  const explain = useCallback((options: StreamingAIOptions) => {
    // Abort any existing request
    abortRef.current?.abort();

    const controller = new AbortController();
    abortRef.current = controller;

    setResponse("");
    setError(null);
    setIsLoading(true);

    (async () => {
      try {
        const res = await fetch("/api/ai/explain/stream", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(options),
          signal: controller.signal,
        });

        if (!res.ok || !res.body) {
          // Try to read error from body
          const text = await res.text();
          try {
            const lines = text.split("\n");
            for (const line of lines) {
              if (line.startsWith("data: ")) {
                const parsed = JSON.parse(line.slice(6));
                if (parsed.error) {
                  setError(parsed.error);
                  setIsLoading(false);
                  return;
                }
              }
            }
          } catch {
            // fallthrough
          }
          setError("AI service unavailable.");
          setIsLoading(false);
          return;
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";

          for (const line of lines) {
            if (line.startsWith("data: ")) {
              const data = line.slice(6).trim();
              if (data === "[DONE]") {
                setIsLoading(false);
                return;
              }
              try {
                const parsed = JSON.parse(data);
                if (parsed.error) {
                  setError(parsed.error);
                  setIsLoading(false);
                  return;
                }
                if (parsed.text) {
                  setResponse((prev) => prev + parsed.text);
                }
              } catch {
                // Skip malformed
              }
            }
          }
        }

        setIsLoading(false);
      } catch (err: unknown) {
        if (err instanceof Error && err.name === "AbortError") {
          // User cancelled, do nothing
          return;
        }
        setError("Network error. Please check your connection.");
        setIsLoading(false);
      }
    })();
  }, []);

  return { response, isLoading, error, explain, abort };
}
