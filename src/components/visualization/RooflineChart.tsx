"use client";

import { useState, useCallback, useMemo } from "react";
import type { ArchitectureProfile } from "@/lib/sim/types";
import { computeRooflinePoint } from "@/lib/analyzers/roofline-calculator";

// --- Props ---

export interface RooflineChartProps {
  profile: ArchitectureProfile;
}

// --- Constants ---

const SVG_WIDTH = 600;
const SVG_HEIGHT = 420;
const MARGIN = { top: 40, right: 40, bottom: 70, left: 70 };
const CHART_WIDTH = SVG_WIDTH - MARGIN.left - MARGIN.right;
const CHART_HEIGHT = SVG_HEIGHT - MARGIN.top - MARGIN.bottom;

// Log-log axis ranges
const X_MIN = 0.1; // FLOPS/byte
const X_MAX = 1000; // FLOPS/byte
const Y_MIN_FACTOR = 0.1; // fraction of peak to set minimum Y

// --- Helpers ---

function logScale(value: number, min: number, max: number, rangeSize: number): number {
  const logMin = Math.log10(min);
  const logMax = Math.log10(max);
  const logVal = Math.log10(Math.max(value, min));
  return ((logVal - logMin) / (logMax - logMin)) * rangeSize;
}

function generateLogTicks(min: number, max: number): number[] {
  const ticks: number[] = [];
  const startExp = Math.floor(Math.log10(min));
  const endExp = Math.ceil(Math.log10(max));
  for (let exp = startExp; exp <= endExp; exp++) {
    const val = Math.pow(10, exp);
    if (val >= min && val <= max) {
      ticks.push(val);
    }
  }
  return ticks;
}

function formatAxisValue(value: number): string {
  if (value >= 1000) return `${(value / 1000).toFixed(0)}K`;
  if (value >= 1) return value.toFixed(0);
  return value.toFixed(1);
}

// --- Validation ---

function validateProfile(profile: ArchitectureProfile): string | null {
  if (
    profile.peakFlops == null ||
    typeof profile.peakFlops !== "number" ||
    profile.peakFlops <= 0 ||
    !isFinite(profile.peakFlops)
  ) {
    return "Architecture profile is missing a valid 'peakFlops' field. Cannot render roofline chart.";
  }
  if (
    profile.memoryBandwidth == null ||
    typeof profile.memoryBandwidth !== "number" ||
    profile.memoryBandwidth <= 0 ||
    !isFinite(profile.memoryBandwidth)
  ) {
    return "Architecture profile is missing a valid 'memoryBandwidth' field. Cannot render roofline chart.";
  }
  return null;
}

// --- Component ---

/**
 * RooflineChart renders an SVG-based log-log roofline chart that plots:
 * - Achievable performance (GFLOPS) vs Arithmetic Intensity (FLOPS/byte)
 * - Memory bandwidth slope line and compute ceiling
 * - Ridge point (where bandwidth slope meets compute ceiling)
 * - Distinct fill patterns for compute-bound and memory-bound regions
 * - Interactive kernel position via arithmetic intensity slider
 * - Classification label ("Compute-bound" / "Memory-bound")
 *
 * Validates: Requirements 23.1, 23.2, 23.3, 23.5
 */
export function RooflineChart({ profile }: RooflineChartProps) {
  const [arithmeticIntensity, setArithmeticIntensity] = useState(1);

  // Validate profile
  const validationError = useMemo(() => validateProfile(profile), [profile]);

  // Compute derived values
  const chartData = useMemo(() => {
    if (validationError) return null;

    const peakCompute = profile.peakFlops * 1000; // TFLOPS -> GFLOPS
    const peakBandwidth = profile.memoryBandwidth; // GB/s
    const ridgePoint = peakCompute / peakBandwidth; // FLOPS/byte

    const yMin = peakCompute * Y_MIN_FACTOR;
    const yMax = peakCompute * 2; // Give headroom above peak

    return { peakCompute, peakBandwidth, ridgePoint, yMin, yMax };
  }, [profile, validationError]);

  // Compute kernel position
  const kernelPoint = useMemo(() => {
    if (!chartData) return null;
    return computeRooflinePoint(profile, arithmeticIntensity);
  }, [profile, arithmeticIntensity, chartData]);

  // Handle slider change - optimized for <100ms response
  const handleSliderChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    // Slider uses log scale: value 0-1 maps to X_MIN-X_MAX
    const logValue = parseFloat(e.target.value);
    const intensity = Math.pow(10, logValue);
    setArithmeticIntensity(intensity);
  }, []);

  // --- Error State ---
  if (validationError) {
    return (
      <div
        className="flex flex-col items-center justify-center p-6 border border-red-300 rounded-lg bg-red-50"
        role="alert"
        aria-live="polite"
        data-testid="roofline-error"
      >
        <svg width={24} height={24} viewBox="0 0 24 24" fill="none" stroke="#dc2626" strokeWidth={2}>
          <circle cx={12} cy={12} r={10} />
          <line x1={12} y1={8} x2={12} y2={12} />
          <line x1={12} y1={16} x2={12.01} y2={16} />
        </svg>
        <p className="mt-2 text-sm text-red-700 text-center" data-testid="roofline-error-message">
          {validationError}
        </p>
      </div>
    );
  }

  if (!chartData || !kernelPoint) return null;

  const { peakCompute, peakBandwidth, ridgePoint, yMin, yMax } = chartData;

  // Coordinate transforms
  const toX = (intensity: number) => logScale(intensity, X_MIN, X_MAX, CHART_WIDTH);
  const toY = (perf: number) => CHART_HEIGHT - logScale(perf, yMin, yMax, CHART_HEIGHT);

  // X-axis ticks
  const xTicks = generateLogTicks(X_MIN, X_MAX);
  // Y-axis ticks
  const yTicks = generateLogTicks(yMin, yMax);

  // Ridge point coordinates
  const ridgeX = toX(ridgePoint);
  const ridgeY = toY(peakCompute);

  // Build roofline path segments
  // Memory bandwidth slope: from (X_MIN, X_MIN * bandwidth) to ridge point
  const slopeStartPerf = Math.max(X_MIN * peakBandwidth, yMin);
  const slopeStartX = toX(X_MIN);
  const slopeStartY = toY(slopeStartPerf);

  // Compute ceiling: from ridge point to (X_MAX, peakCompute)
  const ceilingEndX = toX(X_MAX);
  const ceilingEndY = toY(peakCompute);

  // Kernel position
  const kernelX = toX(kernelPoint.arithmeticIntensity);
  const kernelY = toY(kernelPoint.achievedPerformance);

  // Slider log value (for log-scale slider)
  const sliderLogValue = Math.log10(arithmeticIntensity);

  // Build memory-bound fill polygon (below bandwidth slope, left of ridge)
  const memBoundPath = `
    M ${slopeStartX} ${CHART_HEIGHT}
    L ${slopeStartX} ${slopeStartY}
    L ${ridgeX} ${ridgeY}
    L ${ridgeX} ${CHART_HEIGHT}
    Z
  `;

  // Build compute-bound fill polygon (below compute ceiling, right of ridge)
  const compBoundPath = `
    M ${ridgeX} ${CHART_HEIGHT}
    L ${ridgeX} ${ceilingEndY}
    L ${ceilingEndX} ${ceilingEndY}
    L ${ceilingEndX} ${CHART_HEIGHT}
    Z
  `;

  return (
    <div className="flex flex-col items-center gap-4" data-testid="roofline-chart">
      {/* SVG Chart */}
      <svg
        width={SVG_WIDTH}
        height={SVG_HEIGHT}
        role="img"
        aria-label={`Roofline chart for ${profile.name}. Ridge point at ${ridgePoint.toFixed(1)} FLOPS/byte. Kernel is ${kernelPoint.classification}.`}
      >
        {/* Pattern definitions for distinct fill patterns */}
        <defs>
          <pattern id="memory-bound-pattern" patternUnits="userSpaceOnUse" width={8} height={8}>
            <rect width={8} height={8} fill="#dbeafe" />
            <line x1={0} y1={8} x2={8} y2={0} stroke="#93c5fd" strokeWidth={1} />
          </pattern>
          <pattern id="compute-bound-pattern" patternUnits="userSpaceOnUse" width={8} height={8}>
            <rect width={8} height={8} fill="#fef3c7" />
            <circle cx={4} cy={4} r={1.5} fill="#fbbf24" />
          </pattern>
        </defs>

        <g transform={`translate(${MARGIN.left}, ${MARGIN.top})`}>
          {/* Memory-bound region fill */}
          <path
            d={memBoundPath}
            fill="url(#memory-bound-pattern)"
            opacity={0.6}
            data-testid="memory-bound-region"
          />

          {/* Compute-bound region fill */}
          <path
            d={compBoundPath}
            fill="url(#compute-bound-pattern)"
            opacity={0.6}
            data-testid="compute-bound-region"
          />

          {/* Grid lines */}
          {xTicks.map((tick) => (
            <line
              key={`xgrid-${tick}`}
              x1={toX(tick)}
              y1={0}
              x2={toX(tick)}
              y2={CHART_HEIGHT}
              stroke="#e5e7eb"
              strokeDasharray="2,2"
            />
          ))}
          {yTicks.map((tick) => (
            <line
              key={`ygrid-${tick}`}
              x1={0}
              y1={toY(tick)}
              x2={CHART_WIDTH}
              y2={toY(tick)}
              stroke="#e5e7eb"
              strokeDasharray="2,2"
            />
          ))}

          {/* Bandwidth slope line (memory-bound) */}
          <line
            x1={slopeStartX}
            y1={slopeStartY}
            x2={ridgeX}
            y2={ridgeY}
            stroke="#2563eb"
            strokeWidth={2.5}
            strokeLinecap="round"
            data-testid="bandwidth-slope"
          />

          {/* Compute ceiling line */}
          <line
            x1={ridgeX}
            y1={ceilingEndY}
            x2={ceilingEndX}
            y2={ceilingEndY}
            stroke="#dc2626"
            strokeWidth={2.5}
            strokeLinecap="round"
            data-testid="compute-ceiling"
          />

          {/* Ridge point marker */}
          <circle
            cx={ridgeX}
            cy={ridgeY}
            r={6}
            fill="#7c3aed"
            stroke="#fff"
            strokeWidth={2}
            data-testid="ridge-point"
          />
          <text
            x={ridgeX}
            y={ridgeY - 12}
            textAnchor="middle"
            fontSize={11}
            fontWeight="bold"
            fill="#7c3aed"
            data-testid="ridge-point-label"
          >
            Ridge ({ridgePoint.toFixed(1)} FLOPS/B)
          </text>

          {/* Kernel position dot */}
          <circle
            cx={kernelX}
            cy={kernelY}
            r={7}
            fill={kernelPoint.classification === "compute-bound" ? "#dc2626" : "#2563eb"}
            stroke="#fff"
            strokeWidth={2}
            data-testid="kernel-position"
          />
          <text
            x={kernelX}
            y={kernelY + 20}
            textAnchor="middle"
            fontSize={10}
            fill="#374151"
          >
            {kernelPoint.achievedPerformance.toFixed(1)} GFLOPS
          </text>

          {/* X-axis */}
          <line x1={0} y1={CHART_HEIGHT} x2={CHART_WIDTH} y2={CHART_HEIGHT} stroke="#374151" strokeWidth={1} />
          {xTicks.map((tick) => (
            <g key={`xtick-${tick}`}>
              <line x1={toX(tick)} y1={CHART_HEIGHT} x2={toX(tick)} y2={CHART_HEIGHT + 5} stroke="#374151" />
              <text x={toX(tick)} y={CHART_HEIGHT + 18} textAnchor="middle" fontSize={10} fill="#6b7280">
                {formatAxisValue(tick)}
              </text>
            </g>
          ))}
          <text
            x={CHART_WIDTH / 2}
            y={CHART_HEIGHT + 40}
            textAnchor="middle"
            fontSize={12}
            fill="#374151"
          >
            Arithmetic Intensity (FLOPS/byte)
          </text>

          {/* Y-axis */}
          <line x1={0} y1={0} x2={0} y2={CHART_HEIGHT} stroke="#374151" strokeWidth={1} />
          {yTicks.map((tick) => (
            <g key={`ytick-${tick}`}>
              <line x1={-5} y1={toY(tick)} x2={0} y2={toY(tick)} stroke="#374151" />
              <text x={-10} y={toY(tick) + 4} textAnchor="end" fontSize={10} fill="#6b7280">
                {formatAxisValue(tick)}
              </text>
            </g>
          ))}
          <text
            x={-CHART_HEIGHT / 2}
            y={-50}
            textAnchor="middle"
            fontSize={12}
            fill="#374151"
            transform="rotate(-90)"
          >
            Achievable Performance (GFLOPS)
          </text>

          {/* Legend */}
          <g transform={`translate(${CHART_WIDTH - 160}, 10)`}>
            <rect x={0} y={0} width={12} height={12} fill="url(#memory-bound-pattern)" stroke="#93c5fd" />
            <text x={16} y={10} fontSize={10} fill="#374151">Memory-bound</text>
            <rect x={0} y={18} width={12} height={12} fill="url(#compute-bound-pattern)" stroke="#fbbf24" />
            <text x={16} y={28} fontSize={10} fill="#374151">Compute-bound</text>
            <line x1={0} y1={42} x2={12} y2={42} stroke="#2563eb" strokeWidth={2.5} />
            <text x={16} y={46} fontSize={10} fill="#374151">Bandwidth ({peakBandwidth} GB/s)</text>
            <line x1={0} y1={58} x2={12} y2={58} stroke="#dc2626" strokeWidth={2.5} />
            <text x={16} y={62} fontSize={10} fill="#374151">Peak Compute ({peakCompute} GFLOPS)</text>
          </g>
        </g>
      </svg>

      {/* Classification Label */}
      <div
        className={`px-4 py-2 rounded-full text-sm font-semibold ${
          kernelPoint.classification === "compute-bound"
            ? "bg-red-100 text-red-800 border border-red-300"
            : "bg-blue-100 text-blue-800 border border-blue-300"
        }`}
        data-testid="classification-label"
        aria-live="polite"
      >
        {kernelPoint.classification === "compute-bound" ? "Compute-bound" : "Memory-bound"}
      </div>

      {/* Arithmetic Intensity Slider */}
      <div className="flex flex-col items-center gap-2 w-full max-w-md">
        <label htmlFor="intensity-slider" className="text-sm text-gray-700 font-medium">
          Arithmetic Intensity: {arithmeticIntensity.toFixed(2)} FLOPS/byte
        </label>
        <input
          id="intensity-slider"
          type="range"
          min={Math.log10(X_MIN)}
          max={Math.log10(X_MAX)}
          step={0.01}
          value={sliderLogValue}
          onChange={handleSliderChange}
          className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer"
          aria-label="Arithmetic intensity slider"
          aria-valuemin={X_MIN}
          aria-valuemax={X_MAX}
          aria-valuenow={arithmeticIntensity}
          data-testid="intensity-slider"
        />
        <div className="flex justify-between w-full text-xs text-gray-500">
          <span>0.1</span>
          <span>1</span>
          <span>10</span>
          <span>100</span>
          <span>1000</span>
        </div>
      </div>
    </div>
  );
}
