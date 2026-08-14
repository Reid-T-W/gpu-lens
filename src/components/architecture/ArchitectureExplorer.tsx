/**
 * ArchitectureExplorer Component
 * Provides a selection UI for pre-loaded GPU architecture profiles.
 * On selection, constrains simulation parameters to match architecture limits
 * and displays constraint violation messages for exceeded limits.
 *
 * Requirements: 13.2, 13.5
 * - 13.2: Constrain simulation parameters on profile selection; reject exceeding params
 * - 13.5: At least 3 pre-loaded Architecture_Profiles available for selection
 */

"use client";

import { useState, useMemo, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { ARCHITECTURE_PROFILES } from "@/lib/sim/profiles";
import type { ArchitectureProfile, LaunchParams } from "@/lib/sim/types";

// --- Constraint Violation ---

export interface ConstraintViolation {
  /** The name of the violated field (e.g., "blockSize") */
  field: string;
  /** Human-readable description of the violation */
  message: string;
  /** The current parameter value that exceeded the limit */
  currentValue: number;
  /** The architecture limit that was exceeded */
  limit: number;
}

// --- Constraint Checking ---

/**
 * Checks whether the given launch parameters exceed the selected architecture profile's limits.
 * Returns an array of constraint violations. Empty array means no violations.
 */
export function checkConstraintViolations(
  params: LaunchParams,
  profile: ArchitectureProfile
): ConstraintViolation[] {
  const violations: ConstraintViolation[] = [];

  if (params.blockSize > profile.maxThreadsPerBlock) {
    violations.push({
      field: "blockSize",
      message: `Block size (${params.blockSize}) exceeds the maximum threads per block (${profile.maxThreadsPerBlock}) for ${profile.name}.`,
      currentValue: params.blockSize,
      limit: profile.maxThreadsPerBlock,
    });
  }

  // Grid size validation: total threads must not exceed reasonable limits
  // based on SM count (this is a soft educational constraint)
  const totalThreads = params.gridSize * params.blockSize;
  const maxReasonableThreads = profile.smCount * profile.maxThreadsPerBlock * 32;
  if (totalThreads > maxReasonableThreads) {
    violations.push({
      field: "gridSize",
      message: `Total threads (${totalThreads}) exceeds the architecture's reasonable capacity (${maxReasonableThreads} threads across ${profile.smCount} SMs) for ${profile.name}.`,
      currentValue: params.gridSize,
      limit: Math.floor(maxReasonableThreads / params.blockSize),
    });
  }

  return violations;
}

/**
 * Constrains launch parameters to fit within an architecture profile's limits.
 * Returns new params clamped to the profile's max values.
 */
export function constrainParamsToProfile(
  params: LaunchParams,
  profile: ArchitectureProfile
): LaunchParams {
  let blockSize = params.blockSize;

  // Clamp blockSize to maxThreadsPerBlock (and ensure it remains a multiple of 32)
  if (blockSize > profile.maxThreadsPerBlock) {
    blockSize = Math.floor(profile.maxThreadsPerBlock / 32) * 32;
    // Ensure at least 32
    blockSize = Math.max(blockSize, 32);
  }

  return {
    gridSize: params.gridSize,
    blockSize,
  };
}

// --- Profile Card ---

interface ProfileCardProps {
  readonly profile: ArchitectureProfile;
  readonly isSelected: boolean;
  readonly onSelect: (profile: ArchitectureProfile) => void;
}

function ProfileCard({ profile, isSelected, onSelect }: ProfileCardProps) {
  const handleClick = useCallback(() => {
    onSelect(profile);
  }, [profile, onSelect]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        onSelect(profile);
      }
    },
    [profile, onSelect]
  );

  return (
    <div
      role="radio"
      aria-checked={isSelected}
      tabIndex={0}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      className={`cursor-pointer rounded-lg border p-4 transition-all ${
        isSelected
          ? "border-primary bg-primary/5 ring-2 ring-primary/30"
          : "border-border bg-background hover:border-primary/50 hover:bg-muted/50"
      }`}
      data-testid={`profile-card-${profile.id}`}
    >
      {/* Profile Name & Compute Capability */}
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-foreground">{profile.name}</h3>
        <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
          CC {profile.computeCapability}
        </span>
      </div>

      {/* Key Specs Grid */}
      <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
        <SpecItem label="SMs" value={String(profile.smCount)} />
        <SpecItem label="Max Threads/Block" value={String(profile.maxThreadsPerBlock)} />
        <SpecItem label="Shared Mem" value={`${profile.sharedMemorySize} KB`} />
        <SpecItem label="Register File" value={`${profile.registerFileSize} KB`} />
        <SpecItem label="L1 Cache" value={`${profile.l1CacheSize} KB`} />
        <SpecItem label="L2 Cache" value={`${profile.l2CacheSize} KB`} />
        <SpecItem label="Bandwidth" value={`${profile.memoryBandwidth} GB/s`} />
        <SpecItem label="Peak FLOPS" value={`${profile.peakFlops} TFLOPS`} />
      </div>

      {/* Tags */}
      <div className="mt-3 flex flex-wrap gap-1">
        {Object.entries(profile.tags).map(([key, tagType]) => (
          <span
            key={key}
            className={`rounded-full px-1.5 py-0.5 text-[10px] font-medium ${
              tagType === "universal"
                ? "bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300"
                : "bg-purple-100 text-purple-700 dark:bg-purple-900 dark:text-purple-300"
            }`}
          >
            {key}
          </span>
        ))}
      </div>
    </div>
  );
}

// --- Spec Item ---

interface SpecItemProps {
  readonly label: string;
  readonly value: string;
}

function SpecItem({ label, value }: SpecItemProps) {
  return (
    <div className="flex justify-between">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium tabular-nums text-foreground">{value}</span>
    </div>
  );
}

// --- Violation Alert ---

interface ViolationAlertProps {
  readonly violations: ConstraintViolation[];
}

function ViolationAlert({ violations }: ViolationAlertProps) {
  if (violations.length === 0) return null;

  return (
    <div
      className="rounded-md border border-destructive/50 bg-destructive/10 p-3"
      role="alert"
      aria-live="assertive"
      data-testid="constraint-violations"
    >
      <p className="text-sm font-semibold text-destructive">
        Constraint Violation{violations.length > 1 ? "s" : ""}
      </p>
      <ul className="mt-1.5 list-inside list-disc space-y-1">
        {violations.map((violation) => (
          <li
            key={violation.field}
            className="text-xs text-destructive"
            data-testid={`violation-${violation.field}`}
          >
            {violation.message}
          </li>
        ))}
      </ul>
    </div>
  );
}

// --- Main Component Props ---

export interface ArchitectureExplorerProps {
  /** Current launch parameters to validate against the selected profile */
  readonly currentParams?: LaunchParams;
  /** Callback when a profile is selected */
  readonly onProfileSelect?: (profile: ArchitectureProfile) => void;
  /** Callback when parameters are constrained to match the selected profile */
  readonly onParamsConstrained?: (params: LaunchParams) => void;
}

// --- Main Component ---

/**
 * ArchitectureExplorer: Lists pre-loaded architecture profiles for selection.
 * On selection, constrains simulation parameters and reports violations.
 *
 * Requirements:
 * - 13.2: Constrain simulation parameters to match architecture limits
 * - 13.5: At least 3 pre-loaded profiles available for selection
 */
export function ArchitectureExplorer({
  currentParams,
  onProfileSelect,
  onParamsConstrained,
}: ArchitectureExplorerProps) {
  const [selectedProfileId, setSelectedProfileId] = useState<string | null>(null);

  const selectedProfile = useMemo(
    () => ARCHITECTURE_PROFILES.find((p) => p.id === selectedProfileId) ?? null,
    [selectedProfileId]
  );

  // Compute constraint violations for current params against selected profile
  const violations = useMemo(() => {
    if (!selectedProfile || !currentParams) return [];
    return checkConstraintViolations(currentParams, selectedProfile);
  }, [selectedProfile, currentParams]);

  // Handle profile selection
  const handleProfileSelect = useCallback(
    (profile: ArchitectureProfile) => {
      setSelectedProfileId(profile.id);

      // Notify parent of the selection
      onProfileSelect?.(profile);

      // Constrain parameters to the selected profile's limits
      if (currentParams) {
        const constrained = constrainParamsToProfile(currentParams, profile);

        // Only call onParamsConstrained if values actually changed
        if (
          constrained.blockSize !== currentParams.blockSize ||
          constrained.gridSize !== currentParams.gridSize
        ) {
          onParamsConstrained?.(constrained);
        }
      }
    },
    [currentParams, onProfileSelect, onParamsConstrained]
  );

  return (
    <div className="flex flex-col gap-4 p-4" data-testid="architecture-explorer">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold text-foreground">
          Architecture Explorer
        </h2>
        {selectedProfile && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => setSelectedProfileId(null)}
            aria-label="Clear selection"
          >
            Clear
          </Button>
        )}
      </div>

      {/* Description */}
      <p className="text-xs text-muted-foreground">
        Select a GPU architecture profile to constrain simulation parameters to
        its hardware limits.
      </p>

      {/* Constraint Violations */}
      {violations.length > 0 && <ViolationAlert violations={violations} />}

      {/* Profile List */}
      <div
        className="flex flex-col gap-3"
        role="radiogroup"
        aria-label="Architecture profiles"
        data-testid="profile-list"
      >
        {ARCHITECTURE_PROFILES.map((profile) => (
          <ProfileCard
            key={profile.id}
            profile={profile}
            isSelected={selectedProfileId === profile.id}
            onSelect={handleProfileSelect}
          />
        ))}
      </div>

      {/* Selected Profile Summary */}
      {selectedProfile && (
        <div
          className="rounded-md bg-muted/50 p-3"
          data-testid="selected-profile-summary"
        >
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Active Profile
          </p>
          <p className="mt-1 text-sm font-semibold text-foreground">
            {selectedProfile.name}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Max {selectedProfile.maxThreadsPerBlock} threads/block &middot;{" "}
            {selectedProfile.sharedMemorySize} KB shared memory &middot;{" "}
            {selectedProfile.smCount} SMs
          </p>
        </div>
      )}
    </div>
  );
}
