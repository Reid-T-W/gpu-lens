"use client";

import { useAppStore } from "@/store";

/**
 * HardwareSpecs — Key-value display of GPU hardware specifications.
 *
 * Reads from config.architectureProfile to display compute units,
 * memory capacity, cache sizes, and bandwidth.
 */

interface SpecRowProps {
  readonly label: string;
  readonly value: string;
}

function SpecRow({ label, value }: SpecRowProps) {
  return (
    <div className="flex items-center justify-between py-1.5 border-b border-[var(--border-color)]/50 last:border-b-0">
      <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
        {label}
      </span>
      <span className="font-mono text-xs font-bold text-[var(--text-primary)]">
        {value}
      </span>
    </div>
  );
}

export function HardwareSpecs() {
  const config = useAppStore((s) => s.config);

  const profile = config?.architectureProfile;

  // Default specs when no profile loaded
  const specs = profile
    ? [
        { label: "COMPUTE UNITS", value: `${profile.smCount} SMs` },
        { label: "GLOBAL MEM", value: `${(profile.registerFileSize * profile.smCount / 1024).toFixed(0)} GB GDDR6X` },
        { label: "L2 CACHE", value: `${profile.l2CacheSize >= 1024 ? `${(profile.l2CacheSize / 1024).toFixed(0)} MB` : `${profile.l2CacheSize} KB`}` },
        { label: "L1 CACHE", value: `${profile.l1CacheSize} KB / SM` },
        { label: "BANDWIDTH", value: `${profile.memoryBandwidth} GB/s` },
        { label: "PEAK FLOPS", value: `${profile.peakFlops} TFLOPS` },
      ]
    : [
        { label: "COMPUTE UNITS", value: "4 SMs" },
        { label: "GLOBAL MEM", value: "16 GB GDDR6X" },
        { label: "L2 CACHE", value: "6 MB Unified" },
        { label: "L1 CACHE", value: "128 KB / SM" },
        { label: "BANDWIDTH", value: "640 GB/s" },
        { label: "PEAK FLOPS", value: "40 TFLOPS" },
      ];

  return (
    <div className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)] max-h-[200px] overflow-y-auto">
      {/* Header */}
      <div className="border-b border-[var(--border-color)] px-3 py-2">
        <span className="font-mono text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
          Hardware Specs
        </span>
      </div>

      {/* Spec rows */}
      <div className="px-3 py-1">
        {specs.map((spec) => (
          <SpecRow key={spec.label} label={spec.label} value={spec.value} />
        ))}
      </div>
    </div>
  );
}
