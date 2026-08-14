"use client";

import { cn } from "@/lib/utils";
import type { ArchitectureProfile } from "@/lib/sim/types";

/**
 * Mapping from ArchitectureProfile numeric/string field keys to human-readable labels and units.
 */
interface FieldDescriptor {
  key: keyof ArchitectureProfile;
  label: string;
  unit?: string;
  /** Tag key to look up in profile.tags. If not present, defaults to "universal". */
  tagKey: string;
}

const COMPARISON_FIELDS: FieldDescriptor[] = [
  { key: "smCount", label: "SM Count", unit: "", tagKey: "warpScheduling" },
  { key: "warpSize", label: "Warp Size", unit: "threads", tagKey: "warpScheduling" },
  { key: "maxThreadsPerBlock", label: "Max Threads/Block", unit: "", tagKey: "warpScheduling" },
  { key: "registerFileSize", label: "Register File Size", unit: "KB", tagKey: "registerFile" },
  { key: "sharedMemorySize", label: "Shared Memory Size", unit: "KB", tagKey: "sharedMemory" },
  { key: "l1CacheSize", label: "L1 Cache Size", unit: "KB", tagKey: "l1Cache" },
  { key: "l2CacheSize", label: "L2 Cache Size", unit: "KB", tagKey: "l2Cache" },
  { key: "memoryBandwidth", label: "Memory Bandwidth", unit: "GB/s", tagKey: "memoryCoalescing" },
  { key: "computeCapability", label: "Compute Capability", unit: "", tagKey: "warpScheduling" },
  { key: "peakFlops", label: "Peak FLOPS", unit: "TFLOPS", tagKey: "warpScheduling" },
];

interface ArchitectureComparisonProps {
  /** The first architecture profile to compare (left column). */
  profileA: ArchitectureProfile;
  /** The second architecture profile to compare (right column). */
  profileB: ArchitectureProfile;
  /** Optional additional CSS class name. */
  className?: string;
}

/**
 * Resolves the tag type for a given field on a profile.
 * Looks up the tagKey in the profile's tags record.
 * If no matching tag key is found, defaults to "universal".
 */
function getFieldTag(
  profile: ArchitectureProfile,
  tagKey: string
): "universal" | "vendor-specific" {
  return profile.tags[tagKey] ?? "universal";
}

/**
 * Formats a field value for display.
 */
function formatValue(value: string | number, unit?: string): string {
  if (typeof value === "number") {
    // Format large numbers with commas
    const formatted = value.toLocaleString("en-US", {
      maximumFractionDigits: 2,
    });
    return unit ? `${formatted} ${unit}` : formatted;
  }
  return unit ? `${value} ${unit}` : String(value);
}

/**
 * Determines if two values are numerically different.
 */
function valuesAreDifferent(
  a: string | number,
  b: string | number
): boolean {
  if (typeof a === "number" && typeof b === "number") {
    return a !== b;
  }
  return String(a) !== String(b);
}

/**
 * Tag badge component showing "Universal" or "Vendor-specific" classification.
 */
function TagBadge({ tag }: Readonly<{ tag: "universal" | "vendor-specific" }>) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md px-1.5 py-0.5 text-xs font-medium",
        tag === "universal"
          ? "bg-sky-100 text-sky-800 dark:bg-sky-900/30 dark:text-sky-300"
          : "bg-violet-100 text-violet-800 dark:bg-violet-900/30 dark:text-violet-300"
      )}
    >
      {tag === "universal" ? "Universal" : "Vendor-specific"}
    </span>
  );
}

/**
 * ArchitectureComparison displays two GPU architecture profiles side by side
 * in a row-aligned format. Numerical differences are highlighted with a distinct
 * color, and each field shows a "Universal" or "Vendor-specific" tag.
 *
 * Validates: Requirements 13.3, 13.4
 */
export function ArchitectureComparison({
  profileA,
  profileB,
  className,
}: Readonly<ArchitectureComparisonProps>) {
  return (
    <div
      className={cn("w-full overflow-x-auto rounded-lg border border-border", className)}
      role="table"
      aria-label={`Architecture comparison between ${profileA.name} and ${profileB.name}`}
    >
      {/* Header row */}
      <div
        className="grid grid-cols-[1fr_1fr_1fr] gap-0 border-b border-border bg-muted/50"
        role="row"
      >
        <div
          className="px-4 py-3 text-sm font-semibold text-muted-foreground"
          role="columnheader"
        >
          Field
        </div>
        <div
          className="px-4 py-3 text-sm font-semibold text-foreground text-center border-l border-border"
          role="columnheader"
        >
          {profileA.name}
        </div>
        <div
          className="px-4 py-3 text-sm font-semibold text-foreground text-center border-l border-border"
          role="columnheader"
        >
          {profileB.name}
        </div>
      </div>

      {/* Data rows */}
      {COMPARISON_FIELDS.map((field) => {
        const valueA = profileA[field.key];
        const valueB = profileB[field.key];
        const isDifferent = valuesAreDifferent(
          valueA as string | number,
          valueB as string | number
        );
        const tagA = getFieldTag(profileA, field.tagKey);
        const tagB = getFieldTag(profileB, field.tagKey);

        return (
          <div
            key={field.key}
            className="grid grid-cols-[1fr_1fr_1fr] gap-0 border-b border-border last:border-b-0"
            role="row"
          >
            {/* Field name */}
            <div
              className="flex items-center gap-2 px-4 py-3 text-sm text-muted-foreground"
              role="rowheader"
            >
              <span className="font-medium">{field.label}</span>
            </div>

            {/* Profile A value */}
            <div
              className={cn(
                "flex flex-col items-center justify-center gap-1 px-4 py-3 text-sm border-l border-border",
                isDifferent
                  ? "bg-amber-50 text-amber-900 dark:bg-amber-900/20 dark:text-amber-200"
                  : "text-foreground"
              )}
              role="cell"
            >
              <span className="font-mono font-medium">
                {formatValue(valueA as string | number, field.unit)}
              </span>
              <TagBadge tag={tagA} />
            </div>

            {/* Profile B value */}
            <div
              className={cn(
                "flex flex-col items-center justify-center gap-1 px-4 py-3 text-sm border-l border-border",
                isDifferent
                  ? "bg-amber-50 text-amber-900 dark:bg-amber-900/20 dark:text-amber-200"
                  : "text-foreground"
              )}
              role="cell"
            >
              <span className="font-mono font-medium">
                {formatValue(valueB as string | number, field.unit)}
              </span>
              <TagBadge tag={tagB} />
            </div>
          </div>
        );
      })}
    </div>
  );
}
