"use client";

import { useState, useCallback } from "react";
import { useAppStore } from "@/store";
import { extractAppState, extractSelectedArea } from "@/lib/ai/context-extractor";

type UserLevel = "beginner" | "mid" | "expert";

const LEVEL_OPTIONS: { value: UserLevel; label: string }[] = [
  { value: "beginner", label: "Beginner" },
  { value: "mid", label: "Mid-level" },
  { value: "expert", label: "Expert" },
];

interface AIAssistantPanelProps {
  isMaximized?: boolean;
  onToggleMaximize?: () => void;
}

export function AIAssistantPanel({ isMaximized = false, onToggleMaximize }: AIAssistantPanelProps) {
  const [level, setLevel] = useState<UserLevel>("beginner");
  const [question, setQuestion] = useState("");
  const [response, setResponse] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const selectedEntityId = useAppStore((s) => s.selectedEntityId);
  const currentIndex = useAppStore((s) => s.currentIndex);
  const eventLog = useAppStore((s) => s.eventLog);
  const currentEvent = eventLog?.events?.[currentIndex] ?? null;

  // The "selected area" label shown to the user
  const selectedLabel = selectedEntityId
    ?? currentEvent?.componentId
    ?? "No area selected";

  const handleExplain = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    setResponse(null);

    const appState = extractAppState();
    const selectedArea = extractSelectedArea();

    if (!selectedArea) {
      setError("Please select a component in the visualization first, or step to an event.");
      setIsLoading(false);
      return;
    }

    try {
      const res = await fetch("/api/ai/explain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: question.trim() || "Explain this.",
          level,
          appState,
          selectedArea,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "An unexpected error occurred.");
      } else {
        setResponse(data.explanation);
      }
    } catch {
      setError("Network error. Please check your connection.");
    } finally {
      setIsLoading(false);
    }
  }, [question, level]);

  return (
    <div className={`rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)] overflow-hidden flex flex-col ${isMaximized ? "flex-1" : "min-h-[220px]"}`}>
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[var(--border-color)] px-3 py-2">
        <span className="font-mono text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
          ✨ AI Assistant
        </span>
        <button
          type="button"
          onClick={onToggleMaximize}
          className="text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors text-[11px]"
          title={isMaximized ? "Minimize" : "Maximize"}
          aria-label={isMaximized ? "Minimize AI panel" : "Maximize AI panel"}
        >
          {isMaximized ? "⊟" : "⊞"}
        </button>
      </div>

      <div className={`p-3 flex flex-col gap-3 ${isMaximized ? "flex-1 overflow-y-auto" : ""}`}>
        {/* Selected area indicator */}
        <div className="flex items-center gap-2">
          <span className="font-mono text-[9px] text-[var(--text-muted)]">Selected:</span>
          <span className="font-mono text-[10px] text-[var(--accent-cyan)] truncate">
            {selectedLabel}
          </span>
        </div>

        {/* Knowledge level selector */}
        <div className="flex items-center gap-1">
          {LEVEL_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setLevel(opt.value)}
              className={`rounded px-2 py-1 font-mono text-[10px] transition-colors ${
                level === opt.value
                  ? "bg-[var(--accent-blue)]/20 text-[var(--accent-blue)]"
                  : "text-[var(--text-muted)] hover:text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]/50"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {/* Question input */}
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !isLoading) handleExplain();
          }}
          placeholder="Ask about this..."
          className="w-full rounded border border-[var(--border-color)] bg-[var(--bg-primary)] px-2 py-1.5 font-mono text-[11px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-blue)] focus:outline-none"
        />

        {/* Explain button */}
        <button
          type="button"
          onClick={handleExplain}
          disabled={isLoading}
          className="w-full rounded bg-[var(--accent-blue)]/20 border border-[var(--accent-blue)]/30 px-3 py-1.5 font-mono text-[11px] text-[var(--accent-blue)] transition-colors hover:bg-[var(--accent-blue)]/30 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isLoading ? "Thinking..." : "✨ Explain this"}
        </button>

        {/* Loading state */}
        {isLoading && (
          <div className="flex items-center gap-2 font-mono text-[10px] text-[var(--text-muted)]">
            <div className="h-3 w-3 rounded-full border border-[var(--accent-blue)] border-t-transparent animate-spin" />
            Analyzing...
          </div>
        )}

        {/* Error state */}
        {error && (
          <div className="rounded border border-[var(--accent-red)]/30 bg-[var(--accent-red)]/10 p-2 font-mono text-[10px] text-[var(--accent-red)]">
            {error}
          </div>
        )}

        {/* Response */}
        {response && (
          <div className={`rounded border border-[var(--border-color)] bg-[var(--bg-primary)] p-3 font-mono text-[11px] text-[var(--text-secondary)] leading-relaxed overflow-y-auto whitespace-pre-wrap ${isMaximized ? "flex-1 max-h-none" : "max-h-[200px]"}`}>
            {response}
          </div>
        )}
      </div>
    </div>
  );
}
