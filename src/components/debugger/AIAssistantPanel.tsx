"use client";

import { useState, useCallback, useEffect } from "react";
import { useAppStore } from "@/store";
import { extractAppState, extractSelectedArea } from "@/lib/ai/context-extractor";
import { useStreamingAI } from "@/hooks/useStreamingAI";
import { MarkdownRenderer } from "@/components/ui/MarkdownRenderer";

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
  const { response, isLoading, error, explain, abort } = useStreamingAI();

  const selectedEntityId = useAppStore((s) => s.selectedEntityId);
  const currentIndex = useAppStore((s) => s.currentIndex);
  const eventLog = useAppStore((s) => s.eventLog);
  const config = useAppStore((s) => s.config);
  const currentEvent = eventLog?.events?.[currentIndex] ?? null;

  const selectedLabel = selectedEntityId
    ?? currentEvent?.componentId
    ?? "No area selected";

  const handleExplain = useCallback(() => {
    const appState = extractAppState();
    const selectedArea = extractSelectedArea();

    if (!selectedArea) {
      return;
    }

    explain({
      question: question.trim() || "Explain this.",
      level,
      appState: appState as unknown as Record<string, unknown>,
      selectedArea: selectedArea as unknown as Record<string, unknown>,
      kernelSource: config?.kernel?.source,
    });
  }, [question, level, explain, config]);

  // Cleanup on unmount
  useEffect(() => {
    return () => abort();
  }, [abort]);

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
        <textarea
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !isLoading) {
              e.preventDefault();
              handleExplain();
            }
          }}
          placeholder="Ask about this..."
          rows={2}
          className="w-full resize-none rounded border border-[var(--border-color)] bg-[var(--bg-primary)] px-2 py-1.5 font-mono text-[11px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-blue)] focus:outline-none"
        />

        {/* Explain / Stop button */}
        <button
          type="button"
          onClick={isLoading ? abort : handleExplain}
          className={`w-full rounded border px-3 py-1.5 font-mono text-[11px] transition-colors ${
            isLoading
              ? "bg-[var(--accent-red)]/20 border-[var(--accent-red)]/30 text-[var(--accent-red)] hover:bg-[var(--accent-red)]/30"
              : "bg-[var(--accent-blue)]/20 border-[var(--accent-blue)]/30 text-[var(--accent-blue)] hover:bg-[var(--accent-blue)]/30"
          }`}
        >
          {isLoading ? "⏹ Stop" : "✨ Explain this"}
        </button>

        {/* Error state */}
        {error && (
          <div className="rounded border border-[var(--accent-red)]/30 bg-[var(--accent-red)]/10 p-2 font-mono text-[10px] text-[var(--accent-red)]">
            {error}
          </div>
        )}

        {/* Streaming response */}
        {(response || isLoading) && (
          <div className={`rounded border border-[var(--border-color)] bg-[var(--bg-primary)] p-3 font-mono text-[11px] text-[var(--text-secondary)] leading-relaxed overflow-y-auto ${isMaximized ? "flex-1 max-h-none" : "max-h-[200px]"}`}>
            <MarkdownRenderer content={response} />
            {isLoading && <span className="inline-block w-1.5 h-3 bg-[var(--accent-blue)] animate-pulse ml-0.5" />}
          </div>
        )}
      </div>
    </div>
  );
}
