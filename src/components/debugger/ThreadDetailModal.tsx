"use client";

import { useState, useCallback, useEffect, useRef } from "react";

import { useAppStore } from "@/store";
import { ThreadDetailAI } from "./ThreadDetailAI";

/**
 * ThreadDetailModal — Modal showing detailed thread execution visualization.
 *
 * When a user clicks on a thread dot in the GPU chip visualization,
 * this modal opens showing:
 * 1. A visualization of data flowing through the memory hierarchy
 * 2. The ALU operation being performed
 * 3. Playback controls (forward/backward)
 * 4. Kernel code with current line highlighted
 */

// --- Types ---

interface ThreadStage {
  id: number;
  label: string;
  description: string;
  kernelLine: number; // 0-indexed line in kernel source
  operation: string;
  registers: { name: string; value: string; highlight?: boolean }[];
  memoryAccess?: {
    address: string;
    data: string;
    l1Status: "hit" | "miss" | "pending" | "none";
    l2Status: "hit" | "miss" | "pending" | "none";
    direction: "read" | "write";
  };
  aluOperation?: {
    op: string;
    src1: string;
    src2: string;
    dst: string;
    result: string;
  };
  dataFlowHighlight: ("vram" | "l2" | "l1" | "register" | "alu")[];
}

// --- Stage generation ---

function generateVectorAddStages(threadId: number): ThreadStage[] {
  const globalId = threadId;
  const addrA = 0x10000 + globalId * 4;
  const addrB = 0x20000 + globalId * 4;
  const addrC = 0x30000 + globalId * 4;
  const valA = (globalId * 1.0).toFixed(1);
  const valB = (globalId * 2.0).toFixed(1);
  const result = (globalId * 3.0).toFixed(1);

  return [
    {
      id: 0,
      label: "Compute Thread Index",
      description: `int i = blockIdx.x * blockDim.x + threadIdx.x = ${globalId}`,
      kernelLine: 5,
      operation: "INDEX",
      registers: [{ name: "i", value: String(globalId), highlight: true }],
      dataFlowHighlight: ["register"],
    },
    {
      id: 1,
      label: `LOAD A[${globalId}]`,
      description: `Read A[${globalId}] from memory → VRAM → L2 → L1 → Register R0`,
      kernelLine: 8,
      operation: "LOAD",
      registers: [
        { name: "i", value: String(globalId) },
        { name: "R0 (a)", value: valA, highlight: true },
      ],
      memoryAccess: {
        address: `0x${addrA.toString(16)}`,
        data: `A[${globalId}] = ${valA}`,
        l1Status: "miss",
        l2Status: "hit",
        direction: "read",
      },
      dataFlowHighlight: ["vram", "l2", "l1", "register"],
    },
    {
      id: 2,
      label: `LOAD B[${globalId}]`,
      description: `Read B[${globalId}] from memory → L1 hit → Register R1`,
      kernelLine: 9,
      operation: "LOAD",
      registers: [
        { name: "i", value: String(globalId) },
        { name: "R0 (a)", value: valA },
        { name: "R1 (b)", value: valB, highlight: true },
      ],
      memoryAccess: {
        address: `0x${addrB.toString(16)}`,
        data: `B[${globalId}] = ${valB}`,
        l1Status: "hit",
        l2Status: "none",
        direction: "read",
      },
      dataFlowHighlight: ["l1", "register"],
    },
    {
      id: 3,
      label: `ADD: a + b`,
      description: `R0 + R1 → R2: ${valA} + ${valB} = ${result}`,
      kernelLine: 12,
      operation: "ADD",
      registers: [
        { name: "i", value: String(globalId) },
        { name: "R0 (a)", value: valA },
        { name: "R1 (b)", value: valB },
        { name: "R2 (result)", value: result, highlight: true },
      ],
      aluOperation: {
        op: "ADD",
        src1: `R0 (${valA})`,
        src2: `R1 (${valB})`,
        dst: "R2",
        result: result,
      },
      dataFlowHighlight: ["register", "alu"],
    },
    {
      id: 4,
      label: `STORE C[${globalId}]`,
      description: `Write R2 → C[${globalId}] in VRAM`,
      kernelLine: 12,
      operation: "STORE",
      registers: [
        { name: "i", value: String(globalId) },
        { name: "R0 (a)", value: valA },
        { name: "R1 (b)", value: valB },
        { name: "R2 (result)", value: result },
      ],
      memoryAccess: {
        address: `0x${addrC.toString(16)}`,
        data: `C[${globalId}] = ${result}`,
        l1Status: "hit",
        l2Status: "none",
        direction: "write",
      },
      dataFlowHighlight: ["register", "l1", "l2", "vram"],
    },
  ];
}

/**
 * Stages for the divergent kernel (warp divergence demo).
 *
 * Lanes 0-15 take Path A (`C[tid] = A[tid] * 2.0f`), lanes 16-31 take
 * Path B (`C[tid] = B[tid] + 1.0f`). Both paths reconverge at __syncthreads().
 */
function generateDivergentThreadStages(threadId: number): ThreadStage[] {
  const tid = threadId;
  const takesPathA = tid < 16;

  const addrA = 0x10000 + tid * 4;
  const addrB = 0x20000 + tid * 4;
  const addrC = 0x30000 + tid * 4;

  const valA = (tid * 1.0).toFixed(1);
  const valB = (tid * 2.0).toFixed(1);
  const resultA = (tid * 2.0).toFixed(1);
  const resultB = (tid * 2.0 + 1.0).toFixed(1);

  const loadedValue = takesPathA ? valA : valB;
  const result = takesPathA ? resultA : resultB;

  // Which lanes execute vs. which are masked off for this lane's path
  const maskNote = takesPathA
    ? "Active lanes 0-15 · Inactive (masked) lanes 16-31"
    : "Active lanes 16-31 · Inactive (masked) lanes 0-15";

  // Kernel source line for the taken path body
  const pathLine = takesPathA ? 7 : 10;

  return [
    {
      id: 0,
      label: "Compute Thread Index",
      description: `int tid = threadIdx.x = ${tid}`,
      kernelLine: 4,
      operation: "INDEX",
      registers: [{ name: "tid", value: String(tid), highlight: true }],
      dataFlowHighlight: ["register"],
    },
    {
      id: 1,
      label: "BRANCH: if (tid < 16)",
      description: `Predicate tid < 16 → ${takesPathA ? "TRUE" : "FALSE"} for lane ${tid}. Warp is DIVERGENT: TRUE lanes 0-15, FALSE lanes 16-31.`,
      kernelLine: 5,
      operation: "BRANCH",
      registers: [
        { name: "tid", value: String(tid) },
        { name: "predicate", value: takesPathA ? "TRUE" : "FALSE", highlight: true },
      ],
      aluOperation: {
        op: "SETP.LT",
        src1: `tid (${tid})`,
        src2: "16",
        dst: "P0",
        result: takesPathA ? "TRUE" : "FALSE",
      },
      dataFlowHighlight: ["register", "alu"],
    },
    {
      id: 2,
      label: takesPathA ? `LOAD A[${tid}]` : `LOAD B[${tid}]`,
      description: takesPathA
        ? `Path A · Read A[${tid}] from memory → VRAM → L2 → L1 → Register R0. ${maskNote}`
        : `Path B · Read B[${tid}] from memory → VRAM → L2 → L1 → Register R0. ${maskNote}`,
      kernelLine: pathLine,
      operation: "LOAD",
      registers: [
        { name: "tid", value: String(tid) },
        { name: "R0", value: loadedValue, highlight: true },
      ],
      memoryAccess: {
        address: `0x${(takesPathA ? addrA : addrB).toString(16)}`,
        data: takesPathA ? `A[${tid}] = ${valA}` : `B[${tid}] = ${valB}`,
        l1Status: "miss",
        l2Status: "hit",
        direction: "read",
      },
      dataFlowHighlight: ["vram", "l2", "l1", "register"],
    },
    {
      id: 3,
      label: takesPathA ? "MUL: A[tid] * 2.0f" : "ADD: B[tid] + 1.0f",
      description: takesPathA
        ? `Path A · R0 × 2.0 → R2: ${valA} × 2.0 = ${resultA}. ${maskNote}`
        : `Path B · R0 + 1.0 → R2: ${valB} + 1.0 = ${resultB}. ${maskNote}`,
      kernelLine: pathLine,
      operation: takesPathA ? "MUL" : "ADD",
      registers: [
        { name: "tid", value: String(tid) },
        { name: "R0", value: loadedValue },
        { name: "R2 (result)", value: result, highlight: true },
      ],
      aluOperation: takesPathA
        ? { op: "MUL", src1: `R0 (${valA})`, src2: "2.0", dst: "R2", result: resultA }
        : { op: "ADD", src1: `R0 (${valB})`, src2: "1.0", dst: "R2", result: resultB },
      dataFlowHighlight: ["register", "alu"],
    },
    {
      id: 4,
      label: `STORE C[${tid}]`,
      description: `${takesPathA ? "Path A" : "Path B"} · Write R2 → C[${tid}] in VRAM. ${maskNote}`,
      kernelLine: pathLine,
      operation: "STORE",
      registers: [
        { name: "tid", value: String(tid) },
        { name: "R0", value: loadedValue },
        { name: "R2 (result)", value: result },
      ],
      memoryAccess: {
        address: `0x${addrC.toString(16)}`,
        data: `C[${tid}] = ${result}`,
        l1Status: "hit",
        l2Status: "none",
        direction: "write",
      },
      dataFlowHighlight: ["register", "l1", "l2", "vram"],
    },
    {
      id: 5,
      label: "RECONVERGENCE + __syncthreads()",
      description: `Both paths reconverge at the branch join. Active mask restored to FULL (lanes 0-31). Lane ${tid} waits at __syncthreads().`,
      kernelLine: 13,
      operation: "SYNC",
      registers: [
        { name: "tid", value: String(tid) },
        { name: "R2 (result)", value: result },
        { name: "activeMask", value: "0xFFFFFFFF", highlight: true },
      ],
      dataFlowHighlight: ["register"],
    },
  ];
}

// --- Kernel source lines (same as KernelCodePanel) ---

const KERNEL_LINES = [
  "// Vector Addition Kernel - GPU Execution",
  "// Grid: 1 block × 32 threads",
  "",
  "__global__ void vectorAdd(float* A, float* B, float* C) {",
  "    // Calculate global thread index",
  "    int i = blockIdx.x * blockDim.x + threadIdx.x;",
  "",
  "    // Load operands from global memory",
  "    float a = A[i];  // → LOAD: triggers L1/L2/VRAM access",
  "    float b = B[i];  // → LOAD: memory coalescing check",
  "",
  "    // Compute result",
  "    C[i] = a + b;    // → ADD + STORE: write back to global",
  "}",
];

// --- Divergent kernel source lines (indices referenced by ThreadStage.kernelLine) ---

const DIVERGENT_KERNEL_LINES = [
  "// Divergent Kernel — Warp Divergence Demo",
  "// One warp: 32 threads, lanes 0-31",
  "",
  "__global__ void divergentKernel(float* A, float* B, float* C) {",
  "    int tid = threadIdx.x;",
  "    if (tid < 16) {",
  "        // Path A: TRUE lanes (0-15)",
  "        C[tid] = A[tid] * 2.0f;",
  "    } else {",
  "        // Path B: FALSE lanes (16-31)",
  "        C[tid] = B[tid] + 1.0f;",
  "    }",
  "    // Reconvergence point — all 32 lanes active",
  "    __syncthreads();",
  "}",
];

// --- Color constants ---

const COLORS = {
  background: "#1e293b",
  panelBg: "#334155",
  border: "#475569",
  textPrimary: "#f1f5f9",
  textSecondary: "#94a3b8",
  textMuted: "#64748b",
  hit: "#4ade80",
  miss: "#f87171",
  pending: "#fbbf24",
  dataFlow: "#22d3ee",
  accent: "#60a5fa",
  accentPurple: "#a78bfa",
  accentGreen: "#4ade80",
  accentCyan: "#22d3ee",
  accentAmber: "#fbbf24",
  componentFill: "#334155",
  componentStroke: "#475569",
  activeBorder: "#22d3ee",
} as const;

// --- Props ---

interface ThreadDetailModalProps {
  threadId: number; // 0-31 within warp
  warpId: number;
  blockId: number;
  smId: number;
  isOpen: boolean;
  onClose: () => void;
  /** Optional override for the active kernel id. Falls back to the store value. */
  kernelId?: string;
}

// --- Helper sub-components for expanded detail overlay ---

function DetailRow({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <div className="flex justify-between gap-3">
      <span className="text-[#64748b]">{label}</span>
      <span className={color ? "" : "text-[#f1f5f9]"} style={color ? { color } : undefined}>
        {value}
      </span>
    </div>
  );
}

/** Maps an ALU opcode to the infix symbol shown between its two sources. */
function getOperatorSymbol(op: string): string {
  switch (op) {
    case "ADD":
      return "+";
    case "MUL":
      return "×";
    case "SETP.LT":
      return "<";
    default:
      return op;
  }
}

function getPositionForComponent(component: string): string {
  switch (component) {
    case "register":
      return "top-[5%]";
    case "alu":
      return "top-[22%]";
    case "l1":
      return "top-[40%]";
    case "l2":
      return "top-[58%]";
    case "vram":
      return "top-[72%]";
    default:
      return "top-[40%]";
  }
}

function getComponentTitle(component: string): string {
  switch (component) {
    case "register":
      return "Register File";
    case "alu":
      return "Arithmetic Logic Unit";
    case "l1":
      return "L1 Cache";
    case "l2":
      return "L2 Cache";
    case "vram":
      return "Video RAM (Global Memory)";
    default:
      return component;
  }
}

function renderComponentDetails(component: string, stage: ThreadStage): React.ReactNode {
  switch (component) {
    case "register":
      return (
        <div className="flex flex-col gap-1 font-mono text-[10px]">
          {stage.registers.map((reg, idx) => (
            <div key={reg.name} className="flex justify-between">
              <span className={reg.highlight ? "text-[#4ade80]" : "text-[#94a3b8]"}>
                R{idx}
              </span>
              <span className="text-[#f1f5f9]">{reg.value}</span>
              <span className="text-[#64748b]">{reg.name}</span>
            </div>
          ))}
          {Array.from({ length: Math.max(0, 4 - stage.registers.length) }, (_, i) => (
            <div key={`empty-${i}`} className="flex justify-between">
              <span className="text-[#64748b]">R{stage.registers.length + i}</span>
              <span className="text-[#475569]">0.0</span>
              <span className="text-[#475569]">unused</span>
            </div>
          ))}
          <div className="mt-2 pt-1 border-t border-[#334155] text-[#64748b]">
            Active: {stage.registers.length} / 16 registers
          </div>
        </div>
      );
    case "alu":
      return (
        <div className="flex flex-col gap-1 font-mono text-[10px]">
          {stage.aluOperation ? (
            <>
              <DetailRow label="Operation" value={stage.aluOperation.op} color="#a78bfa" />
              <DetailRow label="Source 1" value={stage.aluOperation.src1} />
              <DetailRow label="Source 2" value={stage.aluOperation.src2} />
              <DetailRow label="Dest" value={stage.aluOperation.dst} />
              <DetailRow label="Result" value={stage.aluOperation.result} color="#4ade80" />
              <div className="mt-2 pt-1 border-t border-[#334155] text-[#64748b]">
                Latency: 1 cycle &bull; Pipeline: FP32
              </div>
            </>
          ) : (
            <span className="text-[#64748b] italic">ALU idle this stage</span>
          )}
        </div>
      );
    case "l1":
      return (
        <div className="flex flex-col gap-1 font-mono text-[10px]">
          {stage.memoryAccess && stage.memoryAccess.l1Status !== "none" ? (
            <>
              <DetailRow label="Address" value={stage.memoryAccess.address} />
              <DetailRow label="Direction" value={stage.memoryAccess.direction.toUpperCase()} />
              <DetailRow
                label="Status"
                value={`${stage.memoryAccess.l1Status.toUpperCase()} ${stage.memoryAccess.l1Status === "hit" ? "✓" : "✗"}`}
                color={stage.memoryAccess.l1Status === "hit" ? "#4ade80" : "#f87171"}
              />
              <DetailRow label="Line Size" value="128 bytes" />
              <div className="mt-2 pt-1 border-t border-[#334155] text-[#64748b]">
                {stage.memoryAccess.l1Status === "miss" ? "→ Forward to L2" : "→ Serve to Register"}
              </div>
            </>
          ) : (
            <span className="text-[#64748b] italic">No L1 access this stage</span>
          )}
        </div>
      );
    case "l2":
      return (
        <div className="flex flex-col gap-1 font-mono text-[10px]">
          {stage.memoryAccess && stage.memoryAccess.l2Status !== "none" ? (
            <>
              <DetailRow label="Address" value={stage.memoryAccess.address} />
              <DetailRow
                label="Status"
                value={`${stage.memoryAccess.l2Status.toUpperCase()} ${stage.memoryAccess.l2Status === "hit" ? "✓" : "✗"}`}
                color={stage.memoryAccess.l2Status === "hit" ? "#4ade80" : "#f87171"}
              />
              <DetailRow label="Action" value={stage.memoryAccess.l2Status === "hit" ? "Serve to L1" : "Forward to VRAM"} />
              <DetailRow label="Latency" value={stage.memoryAccess.l2Status === "hit" ? "10 cycles" : "100+ cycles"} />
              <div className="mt-2 pt-1 border-t border-[#334155] text-[#64748b]">
                Size: 6 MB Unified
              </div>
            </>
          ) : (
            <span className="text-[#64748b] italic">No L2 access this stage</span>
          )}
        </div>
      );
    case "vram":
      return (
        <div className="flex flex-col gap-1 font-mono text-[10px]">
          {stage.memoryAccess ? (
            <>
              <DetailRow label="Data" value={stage.memoryAccess.data} />
              <DetailRow label="Address" value={stage.memoryAccess.address} />
              <DetailRow label="Direction" value={stage.memoryAccess.direction.toUpperCase()} />
              <div className="mt-2 pt-1 border-t border-[#334155] text-[#64748b]">
                Bandwidth: 640 GB/s
              </div>
              <div className="text-[#64748b]">Latency: 100+ cycles</div>
            </>
          ) : (
            <span className="text-[#64748b] italic">No VRAM access this stage</span>
          )}
        </div>
      );
    default:
      return null;
  }
}

// --- Expanded detail overlay ---

interface ExpandedComponentDetailProps {
  component: string;
  stage: ThreadStage;
  onMouseEnter: () => void;
  onMouseLeave: () => void;
}

function ExpandedComponentDetail({ component, stage, onMouseEnter, onMouseLeave }: ExpandedComponentDetailProps) {
  const positionClass = getPositionForComponent(component);

  return (
    <div
      className={`absolute ${positionClass} left-[55%] w-[200px] z-20 rounded-lg border border-[#475569] bg-[#0f172a] p-3 shadow-xl shadow-black/50 transition-opacity duration-150 ease-out opacity-100`}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
    >
      <h4 className="text-xs font-bold text-[#f1f5f9] uppercase tracking-wider mb-2 border-b border-[#334155] pb-1">
        {getComponentTitle(component)}
      </h4>
      {renderComponentDetails(component, stage)}
    </div>
  );
}

// --- SVG Data Flow Visualization ---

function DataFlowVisualization({
  stage,
}: {
  stage: ThreadStage;
}) {
  const [hoveredComponent, setHoveredComponent] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });
  const vizContainerRef = useRef<HTMLDivElement>(null);
  const zoomRef = useRef(zoom);
  useEffect(() => { zoomRef.current = zoom; }, [zoom]);

  // Refs for panning
  const isPanningRef = useRef(false);
  const panStartRef = useRef({ x: 0, y: 0 });

  // Wheel-to-zoom on the SVG container
  useEffect(() => {
    const container = vizContainerRef.current;
    if (!container) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const factor = e.deltaY > 0 ? 1 / 1.1 : 1.1;
      const newZoom = Math.max(0.5, Math.min(3, zoomRef.current * factor));
      setZoom(newZoom);
    };

    container.addEventListener("wheel", handleWheel, { passive: false });
    return () => container.removeEventListener("wheel", handleWheel);
  }, []);

  const handleZoomIn = useCallback(() => {
    setZoom(prev => Math.min(prev * 1.3, 3));
  }, []);

  const handleZoomOut = useCallback(() => {
    setZoom(prev => Math.max(prev / 1.3, 0.5));
  }, []);

  const handleResetZoom = useCallback(() => {
    setZoom(1);
    setPanOffset({ x: 0, y: 0 });
  }, []);

  // Pan handler — document-level listeners to avoid stale closures and stuck states
  const handleMouseDown = useCallback((e: React.MouseEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    isPanningRef.current = true;
    panStartRef.current = { x: e.clientX, y: e.clientY };

    // Capture the SVG bounding rect at drag start
    const svgRect = e.currentTarget.getBoundingClientRect();

    document.body.style.cursor = "grabbing";
    document.body.style.userSelect = "none";

    const handleDocMouseMove = (moveEvent: MouseEvent) => {
      if (!isPanningRef.current) return;

      const currentVbWidth = 500 / zoomRef.current;
      const currentVbHeight = 500 / zoomRef.current;
      const dx = ((moveEvent.clientX - panStartRef.current.x) / svgRect.width) * currentVbWidth;
      const dy = ((moveEvent.clientY - panStartRef.current.y) / svgRect.height) * currentVbHeight;

      setPanOffset(prev => ({
        x: prev.x - dx,
        y: prev.y - dy,
      }));
      panStartRef.current = { x: moveEvent.clientX, y: moveEvent.clientY };
    };

    const handleDocMouseUp = () => {
      isPanningRef.current = false;
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      document.removeEventListener("mousemove", handleDocMouseMove);
      document.removeEventListener("mouseup", handleDocMouseUp);
    };

    document.addEventListener("mousemove", handleDocMouseMove);
    document.addEventListener("mouseup", handleDocMouseUp);
  }, []);

  // Compute dynamic viewBox based on zoom
  const baseWidth = 500;
  const baseHeight = 500;
  const vbWidth = baseWidth / zoom;
  const vbHeight = baseHeight / zoom;
  const vbX = (baseWidth - vbWidth) / 2 + panOffset.x;
  const vbY = (baseHeight - vbHeight) / 2 + panOffset.y;

  const highlight = stage.dataFlowHighlight;
  const isHighlighted = (component: string) =>
    highlight.includes(component as "vram" | "l2" | "l1" | "register" | "alu");

  // Layout positions (vertically stacked)
  const boxWidth = 180;
  const boxHeight = 60;
  const centerX = 250;
  const startY = 20;
  const gap = 20;

  const registerY = startY;
  const aluY = registerY + boxHeight + gap;
  const l1Y = aluY + boxHeight + gap;
  const l2Y = l1Y + boxHeight + gap;
  const vramY = l2Y + boxHeight + gap;

  function getStatusColor(status: "hit" | "miss" | "pending" | "none"): string {
    switch (status) {
      case "hit":
        return COLORS.hit;
      case "miss":
        return COLORS.miss;
      case "pending":
        return COLORS.pending;
      case "none":
        return COLORS.textMuted;
    }
  }

  function getStatusSymbol(status: "hit" | "miss" | "pending" | "none"): string {
    switch (status) {
      case "hit":
        return "✓";
      case "miss":
        return "✗";
      case "pending":
        return "…";
      case "none":
        return "—";
    }
  }

  return (
    <div ref={vizContainerRef} className="relative w-full h-full overflow-hidden" style={{ touchAction: "none", overscrollBehavior: "contain" }}>
      <svg viewBox={`${vbX} ${vbY} ${vbWidth} ${vbHeight}`} className="w-full h-full cursor-grab" onMouseDown={handleMouseDown} aria-label="Thread execution data flow visualization">
        <defs>
          <marker
            id="flowArrow"
            markerWidth="8"
            markerHeight="6"
            refX="8"
            refY="3"
            orient="auto"
          >
            <polygon points="0 0, 8 3, 0 6" fill={COLORS.dataFlow} />
          </marker>
        </defs>

        {/* Register File Box */}
        <rect
          x={centerX - boxWidth / 2}
          y={registerY}
          width={boxWidth}
          height={boxHeight}
          rx={6}
          fill={isHighlighted("register") ? `${COLORS.activeBorder}15` : COLORS.componentFill}
          stroke={isHighlighted("register") ? COLORS.activeBorder : COLORS.componentStroke}
          strokeWidth={isHighlighted("register") ? 2 : 1}
        />
        <text x={centerX} y={registerY + 14} textAnchor="middle" fill={COLORS.textPrimary} fontSize={10} fontWeight={600}>
          REGISTER FILE
        </text>
        {/* Register values */}
        {stage.registers.map((reg, idx) => (
          <text
            key={reg.name}
            x={centerX - boxWidth / 2 + 10}
            y={registerY + 28 + idx * 11}
            fill={reg.highlight ? COLORS.accentGreen : COLORS.textSecondary}
            fontSize={8}
            fontFamily="monospace"
          >
            {reg.name} = {reg.value}
          </text>
        ))}

        {/* Invisible hover target for Register File */}
        <rect
          x={centerX - boxWidth / 2}
          y={registerY}
          width={boxWidth}
          height={boxHeight}
          fill="transparent"
          className="cursor-pointer"
          onMouseEnter={() => setHoveredComponent("register")}
          onMouseLeave={() => setHoveredComponent(null)}
        />

        {/* Arrow: Register → ALU */}
        {isHighlighted("alu") && (
          <line
            x1={centerX}
            y1={registerY + boxHeight}
            x2={centerX}
            y2={aluY}
            stroke={COLORS.dataFlow}
            strokeWidth={1.5}
            strokeDasharray="4 2"
            markerEnd="url(#flowArrow)"
          >
            <animate attributeName="stroke-dashoffset" from="0" to="-12" dur="0.8s" repeatCount="indefinite" />
          </line>
        )}

        {/* ALU Box */}
        <rect
          x={centerX - boxWidth / 2}
          y={aluY}
          width={boxWidth}
          height={boxHeight}
          rx={6}
          fill={isHighlighted("alu") ? `${COLORS.accentPurple}15` : COLORS.componentFill}
          stroke={isHighlighted("alu") ? COLORS.accentPurple : COLORS.componentStroke}
          strokeWidth={isHighlighted("alu") ? 2 : 1}
        />
        <text x={centerX} y={aluY + 14} textAnchor="middle" fill={COLORS.textPrimary} fontSize={10} fontWeight={600}>
          ALU
        </text>
        {stage.aluOperation ? (
          <>
            <text x={centerX} y={aluY + 30} textAnchor="middle" fill={COLORS.accentPurple} fontSize={9} fontFamily="monospace">
              {stage.aluOperation.op}: {stage.aluOperation.src1} {getOperatorSymbol(stage.aluOperation.op)} {stage.aluOperation.src2}
            </text>
            <text x={centerX} y={aluY + 44} textAnchor="middle" fill={COLORS.accentGreen} fontSize={9} fontFamily="monospace">
              → {stage.aluOperation.dst} = {stage.aluOperation.result}
            </text>
          </>
        ) : (
          <text x={centerX} y={aluY + 35} textAnchor="middle" fill={COLORS.textMuted} fontSize={9} fontStyle="italic">
            {stage.operation === "LOAD" || stage.operation === "STORE" ? "bypassed" : "idle"}
          </text>
        )}

        {/* Invisible hover target for ALU */}
        <rect
          x={centerX - boxWidth / 2}
          y={aluY}
          width={boxWidth}
          height={boxHeight}
          fill="transparent"
          className="cursor-pointer"
          onMouseEnter={() => setHoveredComponent("alu")}
          onMouseLeave={() => setHoveredComponent(null)}
        />

        {/* Arrow: ALU → L1 */}
        {isHighlighted("l1") && (
          <line
            x1={centerX}
            y1={aluY + boxHeight}
            x2={centerX}
            y2={l1Y}
            stroke={COLORS.dataFlow}
            strokeWidth={1.5}
            strokeDasharray="4 2"
            markerEnd="url(#flowArrow)"
          >
            <animate attributeName="stroke-dashoffset" from="0" to="-12" dur="0.8s" repeatCount="indefinite" />
          </line>
        )}

        {/* L1 Cache Box */}
        <rect
          x={centerX - boxWidth / 2}
          y={l1Y}
          width={boxWidth}
          height={boxHeight}
          rx={6}
          fill={isHighlighted("l1") ? `${COLORS.accent}15` : COLORS.componentFill}
          stroke={isHighlighted("l1") ? COLORS.accent : COLORS.componentStroke}
          strokeWidth={isHighlighted("l1") ? 2 : 1}
        />
        <text x={centerX} y={l1Y + 14} textAnchor="middle" fill={COLORS.textPrimary} fontSize={10} fontWeight={600}>
          L1 CACHE
        </text>
        {stage.memoryAccess && stage.memoryAccess.l1Status !== "none" ? (
          <>
            <text x={centerX - boxWidth / 2 + 10} y={l1Y + 30} fill={COLORS.textSecondary} fontSize={8} fontFamily="monospace">
              Address: {stage.memoryAccess.address}
            </text>
            <text x={centerX - boxWidth / 2 + 10} y={l1Y + 44} fill={getStatusColor(stage.memoryAccess.l1Status)} fontSize={9} fontWeight={500}>
              Status: {stage.memoryAccess.l1Status.toUpperCase()} {getStatusSymbol(stage.memoryAccess.l1Status)}
            </text>
          </>
        ) : (
          <text x={centerX} y={l1Y + 35} textAnchor="middle" fill={COLORS.textMuted} fontSize={9} fontStyle="italic">
            no access
          </text>
        )}

        {/* Invisible hover target for L1 Cache */}
        <rect
          x={centerX - boxWidth / 2}
          y={l1Y}
          width={boxWidth}
          height={boxHeight}
          fill="transparent"
          className="cursor-pointer"
          onMouseEnter={() => setHoveredComponent("l1")}
          onMouseLeave={() => setHoveredComponent(null)}
        />

        {/* Arrow: L1 → L2 */}
        {isHighlighted("l2") && (
          <line
            x1={centerX}
            y1={l1Y + boxHeight}
            x2={centerX}
            y2={l2Y}
            stroke={COLORS.dataFlow}
            strokeWidth={1.5}
            strokeDasharray="4 2"
            markerEnd="url(#flowArrow)"
          >
            <animate attributeName="stroke-dashoffset" from="0" to="-12" dur="0.8s" repeatCount="indefinite" />
          </line>
        )}

        {/* L2 Cache Box */}
        <rect
          x={centerX - boxWidth / 2}
          y={l2Y}
          width={boxWidth}
          height={boxHeight}
          rx={6}
          fill={isHighlighted("l2") ? `${COLORS.accentPurple}15` : COLORS.componentFill}
          stroke={isHighlighted("l2") ? COLORS.accentPurple : COLORS.componentStroke}
          strokeWidth={isHighlighted("l2") ? 2 : 1}
        />
        <text x={centerX} y={l2Y + 14} textAnchor="middle" fill={COLORS.textPrimary} fontSize={10} fontWeight={600}>
          L2 CACHE
        </text>
        {stage.memoryAccess && stage.memoryAccess.l2Status !== "none" ? (
          <>
            <text x={centerX - boxWidth / 2 + 10} y={l2Y + 30} fill={COLORS.textSecondary} fontSize={8} fontFamily="monospace">
              Address: {stage.memoryAccess.address}
            </text>
            <text x={centerX - boxWidth / 2 + 10} y={l2Y + 44} fill={getStatusColor(stage.memoryAccess.l2Status)} fontSize={9} fontWeight={500}>
              Status: {stage.memoryAccess.l2Status.toUpperCase()} {getStatusSymbol(stage.memoryAccess.l2Status)}
            </text>
          </>
        ) : (
          <text x={centerX} y={l2Y + 35} textAnchor="middle" fill={COLORS.textMuted} fontSize={9} fontStyle="italic">
            no access
          </text>
        )}

        {/* Invisible hover target for L2 Cache */}
        <rect
          x={centerX - boxWidth / 2}
          y={l2Y}
          width={boxWidth}
          height={boxHeight}
          fill="transparent"
          className="cursor-pointer"
          onMouseEnter={() => setHoveredComponent("l2")}
          onMouseLeave={() => setHoveredComponent(null)}
        />

        {/* Arrow: L2 → VRAM */}
        {isHighlighted("vram") && (
          <line
            x1={centerX}
            y1={l2Y + boxHeight}
            x2={centerX}
            y2={vramY}
            stroke={COLORS.dataFlow}
            strokeWidth={1.5}
            strokeDasharray="4 2"
            markerEnd="url(#flowArrow)"
          >
            <animate attributeName="stroke-dashoffset" from="0" to="-12" dur="0.8s" repeatCount="indefinite" />
          </line>
        )}

        {/* VRAM Box */}
        <rect
          x={centerX - boxWidth / 2}
          y={vramY}
          width={boxWidth}
          height={boxHeight + 10}
          rx={6}
          fill={isHighlighted("vram") ? `${COLORS.accentAmber}15` : COLORS.componentFill}
          stroke={isHighlighted("vram") ? COLORS.accentAmber : COLORS.componentStroke}
          strokeWidth={isHighlighted("vram") ? 2 : 1}
        />
        <text x={centerX} y={vramY + 14} textAnchor="middle" fill={COLORS.textPrimary} fontSize={10} fontWeight={600}>
          VRAM
        </text>
        {stage.memoryAccess ? (
          <text x={centerX - boxWidth / 2 + 10} y={vramY + 32} fill={COLORS.textSecondary} fontSize={8} fontFamily="monospace">
            {stage.memoryAccess.data} @ {stage.memoryAccess.address}
          </text>
        ) : (
          <text x={centerX} y={vramY + 35} textAnchor="middle" fill={COLORS.textMuted} fontSize={9} fontStyle="italic">
            no access
          </text>
        )}

        {/* Invisible hover target for VRAM */}
        <rect
          x={centerX - boxWidth / 2}
          y={vramY}
          width={boxWidth}
          height={boxHeight + 10}
          fill="transparent"
          className="cursor-pointer"
          onMouseEnter={() => setHoveredComponent("vram")}
          onMouseLeave={() => setHoveredComponent(null)}
        />

        {/* Data flow summary */}
        <text x={centerX} y={490} textAnchor="middle" fill={COLORS.dataFlow} fontSize={9} fontWeight={500}>
          Data Flow: {highlight.map((h) => h.toUpperCase()).join(" → ")}
        </text>
      </svg>

      {/* Zoom controls for simulation visualization */}
      <div className="absolute bottom-2 left-2 flex items-center gap-1">
        <button
          type="button"
          onClick={handleZoomIn}
          className="flex h-6 w-6 items-center justify-center rounded bg-[#0f172a] border border-[#475569] text-[#f1f5f9] text-xs font-bold hover:bg-[#334155] transition-colors"
          title="Zoom in"
          aria-label="Zoom in visualization"
        >
          +
        </button>
        <button
          type="button"
          onClick={handleZoomOut}
          className="flex h-6 w-6 items-center justify-center rounded bg-[#0f172a] border border-[#475569] text-[#f1f5f9] text-xs font-bold hover:bg-[#334155] transition-colors"
          title="Zoom out"
          aria-label="Zoom out visualization"
        >
          −
        </button>
        {(zoom !== 1 || panOffset.x !== 0 || panOffset.y !== 0) && (
          <button
            type="button"
            onClick={handleResetZoom}
            className="rounded bg-[#0f172a] border border-[#475569] px-2 py-0.5 font-mono text-[9px] text-[#94a3b8] hover:bg-[#334155] hover:text-[#f1f5f9] transition-colors"
            title="Reset zoom"
            aria-label="Reset zoom"
          >
            {Math.round(zoom * 100)}% ⟲
          </button>
        )}
      </div>

      {/* Expanded detail overlay */}
      {hoveredComponent && (
        <ExpandedComponentDetail
          component={hoveredComponent}
          stage={stage}
          onMouseEnter={() => setHoveredComponent(hoveredComponent)}
          onMouseLeave={() => setHoveredComponent(null)}
        />
      )}
    </div>
  );
}

// --- Kernel Code Viewer (simplified from KernelCodePanel) ---

function KernelCodeViewer({ activeLine, lines }: { activeLine: number; lines: string[] }) {
  return (
    <div className="overflow-y-auto h-full font-mono text-[12px] leading-6">
      {(lines ?? []).map((line, idx) => {
        const isActive = activeLine === idx;
        return (
          <div
            key={idx}
            className={`flex items-center px-2 ${
              isActive
                ? "bg-[#4ade80]/10 border-l-2 border-l-[#4ade80]"
                : "border-l-2 border-l-transparent"
            }`}
          >
            <span className="w-6 shrink-0 text-right pr-2 text-[#64748b] select-none text-[10px]">
              {idx + 1}
            </span>
            <span className="w-4 shrink-0 text-[#4ade80]">
              {isActive ? "→" : ""}
            </span>
            <span className="whitespace-pre text-[#f1f5f9]">{line}</span>
          </div>
        );
      })}
    </div>
  );
}

// --- Main Modal Component ---

export function ThreadDetailModal({
  threadId,
  warpId,
  blockId,
  smId,
  isOpen,
  onClose,
  kernelId: kernelIdProp,
}: ThreadDetailModalProps) {
  const [currentStage, setCurrentStage] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [aiCollapsed, setAiCollapsed] = useState(true);

  const storeKernelId = useAppStore((s) => s.config?.kernel?.id) ?? "vector-addition";
  const kernelId = kernelIdProp ?? storeKernelId;
  const isDivergent = kernelId === "divergent-kernel";

  const stages = isDivergent
    ? generateDivergentThreadStages(threadId)
    : generateVectorAddStages(threadId);
  const totalStages = stages.length;
  // Clamp defensively: the stage count differs per kernel
  const stage = stages[Math.min(currentStage, totalStages - 1)];
  const kernelLines = isDivergent ? DIVERGENT_KERNEL_LINES : KERNEL_LINES;

  // Path taken through the divergent branch (undefined for other kernels)
  const pathBadge = isDivergent
    ? threadId < 16
      ? { text: "PATH A · TRUE · lanes 0-15", color: "#4ade80" }
      : { text: "PATH B · FALSE · lanes 16-31", color: "#fbbf24" }
    : null;

  // Reset playback position when the kernel or the inspected lane changes
  useEffect(() => {
    setCurrentStage(0);
    setIsPlaying(false);
  }, [kernelId, threadId]);

  // Auto-play logic
  useEffect(() => {
    if (!isPlaying) return;
    if (currentStage >= totalStages - 1) {
      setIsPlaying(false);
      return;
    }

    const timer = setTimeout(() => {
      setCurrentStage((prev) => Math.min(prev + 1, totalStages - 1));
    }, 1500);

    return () => clearTimeout(timer);
  }, [isPlaying, currentStage, totalStages]);

  // Keyboard handler
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      // Don't intercept keyboard shortcuts when user is typing in an input
      const tag = (e.target as HTMLElement)?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea") return;

      switch (e.key) {
        case "Escape":
          onClose();
          break;
        case "ArrowLeft":
          setCurrentStage((prev) => Math.max(prev - 1, 0));
          break;
        case "ArrowRight":
          setCurrentStage((prev) => Math.min(prev + 1, totalStages - 1));
          break;
        case " ":
          e.preventDefault();
          setIsPlaying((prev) => !prev);
          break;
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose, totalStages]);

  const handleStepBack = useCallback(() => {
    setCurrentStage((prev) => Math.max(prev - 1, 0));
  }, []);

  const handleStepForward = useCallback(() => {
    setCurrentStage((prev) => Math.min(prev + 1, totalStages - 1));
  }, [totalStages]);

  const handlePlayPause = useCallback(() => {
    setIsPlaying((prev) => !prev);
  }, []);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center"
      role="dialog"
      aria-modal="true"
      aria-label={`Thread ${threadId} execution detail`}
    >
      {/* Overlay backdrop */}
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Modal panel */}
      <div className="relative z-10 w-full max-w-5xl mx-4 rounded-lg border border-[#475569] bg-[#1e293b] shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#475569] px-5 py-3">
          <div className="flex items-center gap-2 min-w-0">
            <h2 className="text-sm font-semibold text-[#f1f5f9]">
              Thread {threadId}{" "}
              <span className="text-[#94a3b8] font-normal">
                (Lane {threadId}, Warp {warpId}, Block {blockId}, SM {smId})
              </span>
            </h2>
            {pathBadge && (
              <span
                className="shrink-0 rounded border px-2 py-0.5 font-mono text-[10px]"
                style={{
                  color: pathBadge.color,
                  borderColor: pathBadge.color,
                  backgroundColor: `${pathBadge.color}15`,
                }}
              >
                {pathBadge.text}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded px-2 py-1 text-[#94a3b8] hover:text-[#f1f5f9] hover:bg-[#334155] transition-colors text-sm"
            aria-label="Close thread detail modal"
          >
            ✕ Close
          </button>
        </div>

        {/* Body: three columns */}
        <div className="flex flex-1 overflow-hidden min-h-0">
          {/* Left column: Data flow visualization */}
          <div className={`${aiCollapsed ? "w-[60%]" : "w-[50%]"} border-r border-[#475569] p-4 overflow-y-auto transition-all duration-200`}>
            <h3 className="text-xs font-semibold text-[#94a3b8] uppercase tracking-wider mb-2">
              Thread Execution Visualization
            </h3>
            <div className="h-[420px]">
              <DataFlowVisualization stage={stage} />
            </div>
          </div>

          {/* Middle column: Kernel source */}
          <div className={`${aiCollapsed ? "flex-1" : "w-[25%]"} border-r border-[#475569] p-4 flex flex-col transition-all duration-200`}>
            <h3 className="text-xs font-semibold text-[#94a3b8] uppercase tracking-wider mb-2">
              Kernel Source
            </h3>
            <div className="flex-1 overflow-y-auto rounded border border-[#475569] bg-[#0f172a]">
              <KernelCodeViewer activeLine={stage?.kernelLine ?? 0} lines={kernelLines} />
            </div>
          </div>

          {/* Right column: AI Assistant (collapsible) */}
          <div className={`${aiCollapsed ? "w-[32px]" : "w-[25%]"} border-l border-[#475569] flex flex-col transition-all duration-200`}>
            {aiCollapsed ? (
              <div className="flex flex-col items-center py-3 gap-3">
                <button
                  type="button"
                  onClick={() => setAiCollapsed(false)}
                  className="flex flex-col items-center gap-1.5 rounded-md border border-[#60a5fa]/30 bg-[#60a5fa]/10 px-1.5 py-2.5 text-[#60a5fa] hover:bg-[#60a5fa]/20 hover:border-[#60a5fa]/50 transition-all group"
                  title="Expand AI Explain panel"
                  aria-label="Expand AI Explain panel"
                >
                  <span className="text-sm group-hover:scale-110 transition-transform">✨</span>
                  <span className="font-mono text-[7px] font-semibold uppercase tracking-wider [writing-mode:vertical-lr] rotate-180">
                    AI Explain
                  </span>
                  <span className="text-[10px] opacity-60 group-hover:opacity-100 transition-opacity">◀</span>
                </button>
              </div>
            ) : (
              <div className="p-4 flex flex-col flex-1 overflow-hidden">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-xs font-semibold text-[#94a3b8] uppercase tracking-wider">
                    AI Explain
                  </h3>
                  <button
                    type="button"
                    onClick={() => setAiCollapsed(true)}
                    className="text-[#64748b] hover:text-[#f1f5f9] transition-colors text-[11px]"
                    title="Collapse AI panel"
                    aria-label="Collapse AI panel"
                  >
                    ▶
                  </button>
                </div>
                <div className="flex-1 overflow-hidden">
                  <ThreadDetailAI
                    stageDescription={stage.description}
                    stageLabel={stage.label}
                    operation={stage.operation}
                    threadId={threadId}
                    warpId={warpId}
                    smId={smId}
                    kernelSource={isDivergent ? DIVERGENT_KERNEL_LINES.join("\n") : KERNEL_LINES.join("\n")}
                    kernelLine={stage.kernelLine}
                    registers={stage.registers}
                    memoryAccess={stage.memoryAccess}
                    aluOperation={stage.aluOperation}
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer: playback controls */}
        <div className="flex items-center gap-3 border-t border-[#475569] px-5 py-3">
          {/* Controls */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleStepBack}
              disabled={currentStage === 0}
              className="rounded px-2 py-1 text-sm bg-[#334155] border border-[#475569] text-[#f1f5f9] hover:bg-[#475569] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              aria-label="Step backward"
            >
              ◀◀
            </button>
            <button
              type="button"
              onClick={handlePlayPause}
              className="rounded px-3 py-1 text-sm bg-[#334155] border border-[#475569] text-[#f1f5f9] hover:bg-[#475569] transition-colors"
              aria-label={isPlaying ? "Pause" : "Play"}
            >
              {isPlaying ? "⏸" : "▶"}
            </button>
            <button
              type="button"
              onClick={handleStepForward}
              disabled={currentStage === totalStages - 1}
              className="rounded px-2 py-1 text-sm bg-[#334155] border border-[#475569] text-[#f1f5f9] hover:bg-[#475569] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              aria-label="Step forward"
            >
              ▶▶
            </button>
          </div>

          {/* Stage indicator */}
          <span className="text-xs text-[#94a3b8] font-mono">
            Step {currentStage + 1}/{totalStages}
          </span>

          {/* Separator */}
          <span className="text-[#475569]">│</span>

          {/* Stage description */}
          <span className="text-xs text-[#f1f5f9] truncate flex-1">
            {stage?.description ?? ""}
          </span>
        </div>
      </div>
    </div>
  );
}
