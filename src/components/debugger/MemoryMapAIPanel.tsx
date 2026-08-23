"use client";

import { useState, useCallback, useEffect } from "react";
import { useStreamingAI } from "@/hooks/useStreamingAI";
import { MarkdownRenderer } from "@/components/ui/MarkdownRenderer";
import type { MemoryMapAIContext } from "@/lib/ai/memory-map-context";

type UserLevel = "beginner" | "mid" | "expert";

const LEVEL_OPTIONS: { value: UserLevel; label: string }[] = [
  { value: "beginner", label: "Beginner" },
  { value: "mid", label: "Mid-level" },
  { value: "expert", label: "Expert" },
];

interface MemoryMapAIPanelProps {
  context: MemoryMapAIContext;
}

/**
 * AI assistant panel for the Compute vs Memory Bound view.
 * Receives the current kernel/metrics context for context-aware answers.
 */
export function MemoryMapAIPanel({ context }: MemoryMapAIPanelProps) {
  const [level, setLevel] = useState<UserLevel>("beginner");
  const [question, setQuestion] = useState("");
  const { response, isLoading, error, explain, abort } = useStreamingAI();

  const handleAsk = useCallback(() => {
    const trimmed = question.trim();
    if (!trimmed && !isLoading) return;

    explain({
      question: trimmed || "Explain the current analysis.",
      level,
      appState: context.currentState,
      selectedArea: {
        type: "memory-map-analysis",
        id: "compute-vs-memory-panel",
        details: { description: context.panelDescription },
      },
      kernelSource: undefined,
    });
  }, [question, level, context, explain, isLoading]);

  useEffect(() => {
    return () => abort();
  }, [abort]);

  return (
    <div className="flex flex-col rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)] overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[var(--border-color)] px-3 py-2">
        <span className="font-mono text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
          AI Assistant
        </span>
        <span className="font-mono text-[9px] text-[var(--accent-amber)]">
          Performance Analysis
        </span>
      </div>

      <div className="flex flex-col gap-3 p-3">
        {/* Level selector */}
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
        <div className="flex gap-2">
          <textarea
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !isLoading) {
                e.preventDefault();
                handleAsk();
              }
            }}
            placeholder="Ask about compute/memory bound..."
            rows={2}
            className="flex-1 resize-none rounded border border-[var(--border-color)] bg-[var(--bg-secondary)] px-2 py-1.5 font-mono text-[11px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-blue)] focus:outline-none"
          />
          <button
            type="button"
            onClick={isLoading ? abort : handleAsk}
            className={`shrink-0 self-end rounded border px-3 py-1.5 font-mono text-[11px] transition-colors ${
              isLoading
                ? "bg-[var(--accent-red)]/20 border-[var(--accent-red)]/30 text-[var(--accent-red)] hover:bg-[var(--accent-red)]/30"
                : "bg-[var(--accent-blue)]/20 border-[var(--accent-blue)]/30 text-[var(--accent-blue)] hover:bg-[var(--accent-blue)]/30"
            }`}
          >
            {isLoading ? "Stop" : "Ask"}
          </button>
        </div>

        {/* Error */}
        {error && (
          <div className="rounded border border-[var(--accent-red)]/30 bg-[var(--accent-red)]/10 p-2 font-mono text-[10px] text-[var(--accent-red)]">
            {error}
          </div>
        )}

        {/* Response */}
        {response && (
          <div className="max-h-[300px] overflow-y-auto rounded border border-[var(--border-color)] bg-[var(--bg-secondary)] p-3 font-mono text-[11px] text-[var(--text-secondary)] leading-relaxed">
            <MarkdownRenderer content={response} />
            {isLoading && <span className="inline-block w-1.5 h-3 bg-[var(--accent-blue)] animate-pulse ml-0.5" />}
          </div>
        )}

        {/* Quick questions */}
        <div className="flex flex-wrap gap-1.5">
          {[
            "Is this kernel memory-bound?",
            "What is arithmetic intensity?",
            "How to make it compute-bound?",
          ].map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => {
                setQuestion(q);
                explain({
                  question: q,
                  level,
                  appState: context.currentState,
                  selectedArea: {
                    type: "memory-map-analysis",
                    id: "compute-vs-memory-panel",
                    details: { description: context.panelDescription },
                  },
                });
              }}
              disabled={isLoading}
              className="rounded border border-[var(--border-color)] bg-[var(--bg-elevated)] px-2 py-1 font-mono text-[9px] text-[var(--text-muted)] transition-colors hover:border-[var(--accent-blue)]/50 hover:text-[var(--text-secondary)] disabled:opacity-50"
            >
              {q}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
