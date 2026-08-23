"use client";

import { useState, useCallback, useEffect } from "react";
import type { GPULensConfig, GPULensDerivedState } from "@/lib/gpu-lens/types";
import { buildGPULensContext } from "@/lib/ai/gpu-lens-context";
import { useStreamingAI } from "@/hooks/useStreamingAI";
import { MarkdownRenderer } from "@/components/ui/MarkdownRenderer";

type UserLevel = "beginner" | "mid" | "expert";

const LEVEL_OPTIONS: { value: UserLevel; label: string }[] = [
  { value: "beginner", label: "Beginner" },
  { value: "mid", label: "Mid-level" },
  { value: "expert", label: "Expert" },
];

interface GPULensAIPanelProps {
  config: GPULensConfig;
  derivedState: GPULensDerivedState;
}

/**
 * Lighter AI assistant panel for the GPU Lens view.
 * Always visible, no maximize/minimize — focused on answering
 * questions about GPU thread hierarchy in context of the current config.
 */
export function GPULensAIPanel({ config, derivedState }: GPULensAIPanelProps) {
  const [level, setLevel] = useState<UserLevel>("beginner");
  const [question, setQuestion] = useState("");
  const { response, isLoading, error, explain, abort } = useStreamingAI();

  const handleAsk = useCallback(() => {
    const trimmed = question.trim();
    if (!trimmed && !isLoading) return;

    const context = buildGPULensContext(config, derivedState);

    explain({
      question: trimmed || "Explain the current GPU configuration.",
      level,
      appState: context.currentConfig,
      selectedArea: {
        type: "gpu-lens-overview",
        id: "gpu-lens-panel",
        details: { description: context.panelDescription },
      },
      kernelSource: undefined,
    });
  }, [question, level, config, derivedState, explain, isLoading]);

  // Cleanup on unmount
  useEffect(() => {
    return () => abort();
  }, [abort]);

  return (
    <div className="flex flex-col rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)] overflow-hidden h-full">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[var(--border-color)] px-3 py-2">
        <span className="font-mono text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
          AI Assistant
        </span>
        <span className="font-mono text-[9px] text-[var(--accent-cyan)]">
          GPU Structure
        </span>
      </div>

      <div className="flex flex-1 flex-col gap-3 p-3 overflow-hidden">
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
            placeholder="Ask about warps, blocks, threads..."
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

        {/* Error state */}
        {error && (
          <div className="rounded border border-[var(--accent-red)]/30 bg-[var(--accent-red)]/10 p-2 font-mono text-[10px] text-[var(--accent-red)]">
            {error}
          </div>
        )}

        {/* Response area */}
        <div className="flex-1 overflow-y-auto rounded border border-[var(--border-color)] bg-[var(--bg-secondary)] p-3">
          {response ? (
            <div className="font-mono text-[11px] text-[var(--text-secondary)] leading-relaxed">
              <MarkdownRenderer content={response} />
              {isLoading && <span className="inline-block w-1.5 h-3 bg-[var(--accent-blue)] animate-pulse ml-0.5" />}
            </div>
          ) : (
            <div className="flex h-full items-center justify-center">
              <p className="font-mono text-[10px] text-[var(--text-muted)] text-center leading-relaxed">
                Ask me anything about GPU architecture.<br />
                I can see your current configuration<br />
                and will explain based on it.
              </p>
            </div>
          )}
        </div>

        {/* Quick questions */}
        <div className="flex flex-wrap gap-1.5">
          {["What is a warp?", "Why 32 threads?", "What does an SM do?"].map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => {
                setQuestion(q);
                // Auto-ask
                const context = buildGPULensContext(config, derivedState);
                explain({
                  question: q,
                  level,
                  appState: context.currentConfig,
                  selectedArea: {
                    type: "gpu-lens-overview",
                    id: "gpu-lens-panel",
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
