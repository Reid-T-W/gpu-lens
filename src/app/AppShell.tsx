"use client";

/**
 * AppShell — Top-level client component that composes the full GPU Explorer UI.
 *
 * Wraps all components in the LiveRegionProvider for accessibility,
 * and renders the WorkspaceLayout with all four panels populated.
 *
 * Central panel provides tab navigation between:
 * - Simulation (default): GPUComponentRenderer + SemanticZoomController + experiment selector grid.
 *   When an experiment is selected, the full visual experiment component is rendered:
 *   MemoryCoalescingExperiment, WarpDivergenceExperiment, BankConflictsExperiment,
 *   OccupancyExperiment, or ArithmeticIntensityExperiment.
 * - Architecture: ArchitectureExplorer + ArchitectureComparison
 * - Roofline: RooflineChart with architecture selector
 * - Learn: LearningPathView (20-lesson curriculum)
 *
 * Inspector panel includes a mode toggle:
 * - Normal (default)
 * - "What Happened?" (Event Explanation Mode)
 * - "Why Slow?" (Performance Investigation Mode)
 */

import { useState, useCallback } from "react";
import { LiveRegionProvider, SimulationStatusAnnouncer } from "@/components/accessibility";
import { WorkspaceLayout } from "@/components/workspace/WorkspaceLayout";
import { ExplorerPanel } from "@/components/workspace/ExplorerPanel";
import { InspectorPanel } from "@/components/workspace/InspectorPanel";
import { TimelinePanel } from "@/components/playback/TimelinePanel";
import { PlaybackControls } from "@/components/playback/PlaybackControls";
import { GPUComponentRenderer } from "@/components/visualization/GPUComponentRenderer";
import { SemanticZoomController } from "@/components/visualization/SemanticZoomController";
import { MemoryCoalescingExperiment } from "@/components/experiments/MemoryCoalescingExperiment";
import { WarpDivergenceExperiment } from "@/components/experiments/WarpDivergenceExperiment";
import { BankConflictsExperiment } from "@/components/experiments/BankConflictsExperiment";
import { OccupancyExperiment } from "@/components/experiments/OccupancyExperiment";
import { ArithmeticIntensityExperiment } from "@/components/experiments/ArithmeticIntensityExperiment";
import { ArchitectureExplorer } from "@/components/architecture/ArchitectureExplorer";
import { ArchitectureComparison } from "@/components/architecture/ArchitectureComparison";
import { LearningPathView } from "@/components/learning/LearningPathView";
import { RooflineChart } from "@/components/visualization/RooflineChart";
import { EventExplanationMode } from "@/components/modes/EventExplanationMode";
import { PerformanceInvestigationMode } from "@/components/modes/PerformanceInvestigationMode";
import { ARCHITECTURE_PROFILES } from "@/lib/sim/profiles";
import { useAppStore } from "@/store";
import type { ArchitectureProfile } from "@/lib/sim/types";

// --- Types ---

type CentralTab = "simulation" | "architecture" | "roofline" | "learn";

// --- Tab definitions ---

const CENTRAL_TABS: { id: CentralTab; label: string }[] = [
  { id: "simulation", label: "Simulation" },
  { id: "architecture", label: "Architecture" },
  { id: "roofline", label: "Roofline" },
  { id: "learn", label: "Learn" },
];

// --- Central Tab Content Components ---

// --- Experiment definitions for the selector ---

type ExperimentId = "memory-coalescing" | "warp-divergence" | "bank-conflicts" | "occupancy" | "arithmetic-intensity";

const EXPERIMENTS: { id: ExperimentId; label: string; description: string }[] = [
  { id: "memory-coalescing", label: "Memory Coalescing", description: "Thread access patterns & memory transactions" },
  { id: "warp-divergence", label: "Warp Divergence", description: "Branch divergence & thread masking" },
  { id: "bank-conflicts", label: "Bank Conflicts", description: "Shared memory bank access patterns" },
  { id: "occupancy", label: "Occupancy", description: "Resource usage & parallelism limits" },
  { id: "arithmetic-intensity", label: "Arithmetic Intensity", description: "Compute vs memory bound analysis" },
];

/** Simulation tab: GPU renderer + zoom (default) OR full experiment component when selected */
function SimulationTabContent() {
  const [selectedExperiment, setSelectedExperiment] = useState<ExperimentId | null>(null);

  const handleSelectExperiment = useCallback((id: ExperimentId) => {
    setSelectedExperiment(id);
  }, []);

  const handleBackToVisualization = useCallback(() => {
    setSelectedExperiment(null);
  }, []);

  // Render the selected experiment's full visual component
  if (selectedExperiment) {
    return (
      <div className="flex h-full flex-col">
        <div className="flex flex-shrink-0 items-center gap-3 border-b border-zinc-200 px-4 py-2 dark:border-zinc-800">
          <button
            type="button"
            onClick={handleBackToVisualization}
            className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label="Back to GPU visualization"
          >
            <span aria-hidden="true">&larr;</span> Back to Visualization
          </button>
          <span className="text-sm font-medium text-foreground">
            {EXPERIMENTS.find((e) => e.id === selectedExperiment)?.label}
          </span>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto p-4">
          {selectedExperiment === "memory-coalescing" && <MemoryCoalescingExperiment />}
          {selectedExperiment === "warp-divergence" && <WarpDivergenceExperiment />}
          {selectedExperiment === "bank-conflicts" && <BankConflictsExperiment />}
          {selectedExperiment === "occupancy" && <OccupancyExperiment />}
          {selectedExperiment === "arithmetic-intensity" && <ArithmeticIntensityExperiment />}
        </div>
      </div>
    );
  }

  // Default: GPU visualization + experiment selector grid
  return (
    <div className="h-full overflow-y-auto">
      <div className="flex flex-col gap-4 p-4">
        <SemanticZoomController />
        <div className="w-full aspect-[4/3] min-h-[350px] max-h-[500px] rounded-lg border border-zinc-200 bg-white dark:border-zinc-700 dark:bg-zinc-900">
          <GPUComponentRenderer />
        </div>
        <div className="border-t border-zinc-200 pt-4 dark:border-zinc-800">
          <h3 className="mb-3 text-sm font-semibold text-foreground">Experiments</h3>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
            {EXPERIMENTS.map((experiment) => (
              <button
                key={experiment.id}
                type="button"
                onClick={() => handleSelectExperiment(experiment.id)}
                className="rounded-lg border border-zinc-200 bg-background p-3 text-left transition-colors hover:border-primary hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:border-zinc-700"
              >
                <span className="block text-sm font-medium text-foreground">
                  {experiment.label}
                </span>
                <span className="mt-1 block text-xs text-muted-foreground">
                  {experiment.description}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/** Architecture tab: Explorer + side-by-side comparison */
function ArchitectureTabContent() {
  const [selectedProfiles, setSelectedProfiles] = useState<ArchitectureProfile[]>([]);

  const handleProfileSelect = useCallback((profile: ArchitectureProfile) => {
    setSelectedProfiles((prev) => {
      // If already selected, deselect it
      if (prev.some((p) => p.id === profile.id)) {
        return prev.filter((p) => p.id !== profile.id);
      }
      // Keep at most 2 profiles selected for comparison
      if (prev.length >= 2) {
        return [prev[1], profile];
      }
      return [...prev, profile];
    });
  }, []);

  return (
    <div className="flex h-full flex-col gap-4 overflow-y-auto p-4">
      <ArchitectureExplorer onProfileSelect={handleProfileSelect} />
      {selectedProfiles.length === 2 && (
        <div className="mt-4">
          <h3 className="mb-3 text-sm font-semibold text-foreground">
            Architecture Comparison
          </h3>
          <ArchitectureComparison
            profileA={selectedProfiles[0]}
            profileB={selectedProfiles[1]}
          />
        </div>
      )}
      {selectedProfiles.length === 1 && (
        <p className="text-sm text-muted-foreground italic">
          Select a second architecture profile to see a side-by-side comparison.
        </p>
      )}
    </div>
  );
}

/** Roofline tab: RooflineChart with architecture profile selector */
function RooflineTabContent() {
  const [selectedProfileId, setSelectedProfileId] = useState<string>(
    ARCHITECTURE_PROFILES[0]?.id ?? ""
  );

  const selectedProfile = ARCHITECTURE_PROFILES.find((p) => p.id === selectedProfileId);

  const handleProfileChange = useCallback(
    (e: React.ChangeEvent<HTMLSelectElement>) => {
      setSelectedProfileId(e.target.value);
    },
    []
  );

  if (!selectedProfile) {
    return (
      <div className="flex h-full items-center justify-center p-4">
        <p className="text-sm text-muted-foreground">No architecture profiles available.</p>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col gap-4 overflow-y-auto p-4">
      <div className="flex items-center gap-3">
        <label
          htmlFor="roofline-profile-select"
          className="text-sm font-medium text-foreground"
        >
          Architecture Profile:
        </label>
        <select
          id="roofline-profile-select"
          value={selectedProfileId}
          onChange={handleProfileChange}
          className="rounded-md border border-zinc-300 bg-background px-3 py-1.5 text-sm text-foreground dark:border-zinc-700"
        >
          {ARCHITECTURE_PROFILES.map((profile) => (
            <option key={profile.id} value={profile.id}>
              {profile.name}
            </option>
          ))}
        </select>
      </div>
      <RooflineChart profile={selectedProfile} />
    </div>
  );
}

/** Learn tab: Full learning path curriculum */
function LearnTabContent() {
  return <LearningPathView />;
}

/**
 * Central content area with horizontal tab navigation.
 */
function CentralContent() {
  const [activeTab, setActiveTab] = useState<CentralTab>("simulation");

  return (
    <div className="flex h-full flex-col">
      {/* Tab Bar */}
      <nav
        className="flex flex-shrink-0 border-b border-zinc-200 dark:border-zinc-800"
        role="tablist"
        aria-label="Central panel navigation"
      >
        {CENTRAL_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            aria-controls={`tabpanel-${tab.id}`}
            id={`tab-${tab.id}`}
            onClick={() => setActiveTab(tab.id)}
            className={`px-4 py-2.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 ${
              activeTab === tab.id
                ? "border-b-2 border-primary text-primary"
                : "text-muted-foreground hover:text-foreground hover:bg-muted/50"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      {/* Tab Panel */}
      <div
        className="flex-1 min-h-0 overflow-hidden"
        role="tabpanel"
        id={`tabpanel-${activeTab}`}
        aria-labelledby={`tab-${activeTab}`}
      >
        {activeTab === "simulation" && <SimulationTabContent />}
        {activeTab === "architecture" && <ArchitectureTabContent />}
        {activeTab === "roofline" && <RooflineTabContent />}
        {activeTab === "learn" && <LearnTabContent />}
      </div>
    </div>
  );
}

// --- Mode definitions for Inspector panel ---

type InspectorMode = "normal" | "event-explanation" | "performance-investigation";

const INSPECTOR_MODES: { id: InspectorMode; label: string }[] = [
  { id: "normal", label: "Normal" },
  { id: "event-explanation", label: "What Happened?" },
  { id: "performance-investigation", label: "Why Slow?" },
];

/**
 * Inspector content with mode toggle toolbar.
 * Shows InspectorPanel in normal mode, or overlays EventExplanation/PerformanceInvestigation modes.
 */
function InspectorContent() {
  const activeMode = useAppStore((s) => s.activeMode);
  const setMode = useAppStore((s) => s.setMode);

  const handleModeChange = useCallback(
    (mode: InspectorMode) => {
      // Map to AppMode type ('simulation' maps to 'normal' in our UI)
      if (mode === "normal") {
        setMode("simulation");
      } else {
        setMode(mode);
      }
    },
    [setMode]
  );

  // Map store activeMode to our local InspectorMode
  const currentMode: InspectorMode =
    activeMode === "simulation" ? "normal" : activeMode;

  return (
    <div className="flex h-full flex-col">
      {/* Mode Toggle Bar */}
      <div
        className="flex flex-shrink-0 gap-1 border-b border-zinc-200 p-2 dark:border-zinc-800"
        role="toolbar"
        aria-label="Inspector mode selector"
      >
        {INSPECTOR_MODES.map((mode) => (
          <button
            key={mode.id}
            type="button"
            onClick={() => handleModeChange(mode.id)}
            aria-pressed={currentMode === mode.id}
            className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
              currentMode === mode.id
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-muted hover:text-foreground"
            }`}
          >
            {mode.label}
          </button>
        ))}
      </div>

      {/* Mode Content */}
      <div className="flex-1 min-h-0 overflow-hidden">
        {currentMode === "normal" && <InspectorPanel />}
        {currentMode === "event-explanation" && <EventExplanationMode />}
        {currentMode === "performance-investigation" && <PerformanceInvestigationMode />}
      </div>
    </div>
  );
}

/**
 * Timeline area combining the event timeline and playback controls.
 */
function TimelineContent() {
  return (
    <div className="flex h-full flex-col gap-2">
      <PlaybackControls />
      <div className="flex-1 min-h-0 overflow-hidden">
        <TimelinePanel />
      </div>
    </div>
  );
}

export function AppShell() {
  return (
    <LiveRegionProvider>
      <WorkspaceLayout
        explorerContent={<ExplorerPanel />}
        centralContent={<CentralContent />}
        inspectorContent={<InspectorContent />}
        timelineContent={<TimelineContent />}
      />
      <SimulationStatusAnnouncer />
    </LiveRegionProvider>
  );
}
