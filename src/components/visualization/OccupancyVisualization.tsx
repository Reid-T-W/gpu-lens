import type { OccupancyResult } from "@/lib/analyzers/occupancy-calculator";

export interface OccupancyVisualizationProps {
  result: OccupancyResult;
}

/**
 * Returns a fill color based on occupancy percentage:
 * - Green (> 75%): good occupancy
 * - Amber (25%-75%): mediocre occupancy
 * - Red (< 25%): poor occupancy
 */
function getOccupancyColor(occupancy: number): string {
  if (occupancy > 0.75) return "#22c55e"; // green
  if (occupancy >= 0.25) return "#f59e0b"; // amber
  return "#ef4444"; // red
}

/**
 * OccupancyVisualization renders an SVG-based occupancy meter showing:
 * - A horizontal bar representing achieved occupancy (0-100%)
 * - Active warps vs maximum warps count
 * - Resource breakdown showing warp limits by registers, shared memory, block size
 * - Limiting factor identification with highlight
 * - Error display when zero occupancy occurs
 */
export function OccupancyVisualization({ result }: OccupancyVisualizationProps) {
  const {
    achievedOccupancy,
    activeWarps,
    maxWarps,
    limitingFactor,
    warpLimitByRegisters,
    warpLimitBySharedMemory,
    warpLimitByBlockSize,
    error,
  } = result;

  const percentage = Math.round(achievedOccupancy * 100);
  const barColor = getOccupancyColor(achievedOccupancy);

  // Bar dimensions
  const barX = 40;
  const barY = 40;
  const barWidth = 420;
  const barHeight = 30;
  const fillWidth = barWidth * achievedOccupancy;

  // Resource breakdown Y positions
  const breakdownStartY = 150;
  const rowHeight = 35;

  return (
    <svg
      width={500}
      height={320}
      role="img"
      aria-label="Occupancy visualization"
    >
      {/* Occupancy percentage label */}
      <text
        x={250}
        y={25}
        textAnchor="middle"
        fontSize={16}
        fontWeight="bold"
        fill="#1f2937"
        data-testid="occupancy-percentage"
      >
        Occupancy: {percentage}%
      </text>

      {/* Occupancy bar background */}
      <rect
        x={barX}
        y={barY}
        width={barWidth}
        height={barHeight}
        fill="#e5e7eb"
        rx={4}
        ry={4}
      />

      {/* Occupancy bar fill */}
      <rect
        x={barX}
        y={barY}
        width={fillWidth}
        height={barHeight}
        fill={barColor}
        rx={4}
        ry={4}
        data-testid="occupancy-bar"
        data-color={barColor}
      />

      {/* Warp counts */}
      <text
        x={250}
        y={100}
        textAnchor="middle"
        fontSize={14}
        fill="#374151"
        data-testid="warp-counts"
      >
        Active Warps: {activeWarps} / Max Warps: {maxWarps}
      </text>

      {/* Resource breakdown heading */}
      <text
        x={250}
        y={135}
        textAnchor="middle"
        fontSize={13}
        fontWeight="bold"
        fill="#6b7280"
      >
        Resource Limits
      </text>

      {/* Registers row */}
      <rect
        x={barX}
        y={breakdownStartY}
        width={barWidth}
        height={rowHeight - 5}
        fill={limitingFactor === "registers" ? "#fef3c7" : "transparent"}
        rx={3}
        ry={3}
        data-testid="limit-registers"
        data-limiting={limitingFactor === "registers" ? "true" : undefined}
      />
      <text
        x={barX + 10}
        y={breakdownStartY + 20}
        fontSize={13}
        fill={limitingFactor === "registers" ? "#92400e" : "#374151"}
      >
        Registers: {warpLimitByRegisters} warps
      </text>

      {/* Shared Memory row */}
      <rect
        x={barX}
        y={breakdownStartY + rowHeight}
        width={barWidth}
        height={rowHeight - 5}
        fill={limitingFactor === "shared_memory" ? "#fef3c7" : "transparent"}
        rx={3}
        ry={3}
        data-testid="limit-shared-memory"
        data-limiting={limitingFactor === "shared_memory" ? "true" : undefined}
      />
      <text
        x={barX + 10}
        y={breakdownStartY + rowHeight + 20}
        fontSize={13}
        fill={limitingFactor === "shared_memory" ? "#92400e" : "#374151"}
      >
        Shared Memory: {warpLimitBySharedMemory} warps
      </text>

      {/* Block Size row */}
      <rect
        x={barX}
        y={breakdownStartY + rowHeight * 2}
        width={barWidth}
        height={rowHeight - 5}
        fill={limitingFactor === "block_size" ? "#fef3c7" : "transparent"}
        rx={3}
        ry={3}
        data-testid="limit-block-size"
        data-limiting={limitingFactor === "block_size" ? "true" : undefined}
      />
      <text
        x={barX + 10}
        y={breakdownStartY + rowHeight * 2 + 20}
        fontSize={13}
        fill={limitingFactor === "block_size" ? "#92400e" : "#374151"}
      >
        Block Size: {warpLimitByBlockSize} warps
      </text>

      {/* Limiting factor label */}
      <text
        x={250}
        y={breakdownStartY + rowHeight * 3 + 15}
        textAnchor="middle"
        fontSize={14}
        fontWeight="bold"
        fill="#dc2626"
        data-testid="limiting-factor"
      >
        Limiting Factor: {limitingFactor}
      </text>

      {/* Error display */}
      {error && (
        <text
          x={250}
          y={breakdownStartY + rowHeight * 3 + 45}
          textAnchor="middle"
          fontSize={12}
          fill="#dc2626"
          data-testid="occupancy-error"
        >
          {error}
        </text>
      )}
    </svg>
  );
}
