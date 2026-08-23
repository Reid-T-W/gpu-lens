"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useStreamingAI } from "@/hooks/useStreamingAI";
import { MarkdownRenderer } from "@/components/ui/MarkdownRenderer";

type UserLevel = "beginner" | "mid" | "expert";

const LEVEL_OPTIONS: { value: UserLevel; label: string; icon: string }[] = [
  { value: "beginner", label: "Beginner", icon: "🌱" },
  { value: "mid", label: "Mid", icon: "⚡" },
  { value: "expert", label: "Expert", icon: "🔬" },
];

interface ThreadDetailAIProps {
  /** Description of the current stage (from ThreadStage.description) */
  stageDescription: string;
  /** Label of the current stage (e.g. "LOAD A[5]") */
  stageLabel: string;
  /** The operation type (e.g. "LOAD", "ADD", "STORE") */
  operation: string;
  /** Thread ID */
  threadId: number;
  /** Warp ID */
  warpId: number;
  /** SM ID */
  smId: number;
  /** The kernel source code */
  kernelSource: string;
  /** Current kernel line number */
  kernelLine: number;
  /** Register state */
  registers: { name: string; value: string }[];
  /** Memory access details if any */
  memoryAccess?: {
    address: string;
    data: string;
    l1Status: string;
    l2Status: string;
    direction: string;
  };
  /** ALU operation details if any */
  aluOperation?: {
    op: string;
    src1: string;
    src2: string;
    dst: string;
    result: string;
  };
}

export function ThreadDetailAI({
  stageDescription,
  stageLabel,
  operation,
  threadId,
  warpId,
  smId,
  kernelSource,
  kernelLine,
  registers,
  memoryAccess,
  aluOperation,
}: ThreadDetailAIProps) {
  const [level, setLevel] = useState<UserLevel>("beginner");
  const [question, setQuestion] = useState("");
  const { response, isLoading, error, explain, abort } = useStreamingAI();
  const responseRef = useRef<HTMLDivElement>(null);

  // Auto-scroll response as it streams in
  useEffect(() => {
    if (responseRef.current) {
      responseRef.current.scrollTop = responseRef.current.scrollHeight;
    }
  }, [response]);

  const buildContext = useCallback(() => {
    const selectedArea = {
      type: "thread_execution_stage",
      id: `thread-${threadId}-warp-${warpId}-sm-${smId}`,
      details: {
        stageLabel,
        stageDescription,
        operation,
        threadId,
        warpId,
        smId,
        kernelLine,
        registers,
        ...(memoryAccess ? { memoryAccess } : {}),
        ...(aluOperation ? { aluOperation } : {}),
      },
    };

    const appState = {
      context: "thread_detail_modal",
      currentStage: stageLabel,
      operation,
      threadId,
      warpId,
      smId,
    };

    return { selectedArea, appState };
  }, [stageDescription, stageLabel, operation, threadId, warpId, smId, kernelLine, registers, memoryAccess, aluOperation]);

  const handleExplain = useCallback(() => {
    const { selectedArea, appState } = buildContext();

    explain({
      question: question.trim() || `Explain what is happening at this step: ${stageLabel}`,
      level,
      appState,
      selectedArea,
      kernelSource,
    });
  }, [question, level, explain, buildContext, kernelSource, stageLabel]);

  // Cleanup on unmount
  useEffect(() => {
    return () => abort();
  }, [abort]);

  return (
    <div className="flex flex-col gap-2 h-full">
      {/* Header */}
      <div className="flex items-center justify-between">
        <span className="font-mono text-[10px] uppercase tracking-wider text-[#64748b]">
          ✨ AI Explain
        </span>
      </div>

      {/* Level selector */}
      <div className="flex items-center gap-1">
        {LEVEL_OPTIONS.map((opt) => (
          <button
            key={opt.value}
            type="button"
            onClick={() => setLevel(opt.value)}
            className={`rounded px-2 py-0.5 font-mono text-[9px] transition-colors ${
              level === opt.value
                ? "bg-[#60a5fa]/20 text-[#60a5fa] border border-[#60a5fa]/30"
                : "text-[#64748b] hover:text-[#94a3b8] hover:bg-[#334155]/50 border border-transparent"
            }`}
          >
            {opt.icon} {opt.label}
          </button>
        ))}
      </div>

      {/* Question input */}
      <div className="flex gap-1">
        <textarea
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !isLoading) {
              e.preventDefault();
              handleExplain();
            }
          }}
          placeholder="Ask about this step..."
          rows={2}
          className="flex-1 resize-none rounded border border-[#475569] bg-[#0f172a] px-2 py-1 font-mono text-[10px] text-[#f1f5f9] placeholder:text-[#64748b] focus:border-[#60a5fa] focus:outline-none"
        />
        <button
          type="button"
          onClick={isLoading ? abort : handleExplain}
          className={`shrink-0 self-end rounded px-2 py-1 font-mono text-[9px] transition-colors ${
            isLoading
              ? "bg-[#f87171]/20 text-[#f87171] border border-[#f87171]/30 hover:bg-[#f87171]/30"
              : "bg-[#60a5fa]/20 text-[#60a5fa] border border-[#60a5fa]/30 hover:bg-[#60a5fa]/30"
          }`}
        >
          {isLoading ? "⏹" : "✨"}
        </button>
      </div>

      {/* Error */}
      {error && (
        <div className="rounded border border-[#f87171]/30 bg-[#f87171]/10 px-2 py-1 font-mono text-[9px] text-[#f87171]">
          {error}
        </div>
      )}

      {/* Response */}
      {(response || isLoading) && (
        <div
          ref={responseRef}
          className="flex-1 overflow-y-auto rounded border border-[#475569] bg-[#0f172a] p-2 font-mono text-[10px] text-[#94a3b8] leading-relaxed min-h-[60px]"
        >
          <MarkdownRenderer content={response} />
          {isLoading && <span className="inline-block w-1.5 h-2.5 bg-[#60a5fa] animate-pulse ml-0.5" />}
        </div>
      )}

      {/* Empty state */}
      {!response && !isLoading && !error && (
        <div className="flex-1 flex items-center justify-center">
          <p className="font-mono text-[9px] text-[#475569] italic text-center">
            Click ✨ or ask a question to get an AI explanation of this execution step
          </p>
        </div>
      )}
    </div>
  );
}
