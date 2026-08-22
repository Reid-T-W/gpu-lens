/**
 * Context extractor for the AI assistant.
 * Pulls relevant state from the Zustand store and formats it
 * for the AI prompt without duplicating or inventing data.
 */

import { useAppStore } from "@/store";

export interface AIAppState {
  simulationStatus: string;
  currentCycle: number;
  totalEvents: number;
  kernelName: string;
  gridSize: number;
  blockSize: number;
  architectureName: string;
  smCount: number;
  currentEventType: string | null;
  currentEventComponent: string | null;
  recentEvents: string[];
}

export interface AISelectedArea {
  type: string;
  id: string;
  details: Record<string, unknown>;
}

/**
 * Extract the current application state for AI context.
 * Reads directly from the Zustand store.
 */
export function extractAppState(): AIAppState {
  const state = useAppStore.getState();
  const config = state.config;
  const eventLog = state.eventLog;
  const currentIndex = state.currentIndex;
  const currentEvent = eventLog?.events?.[currentIndex] ?? null;

  // Get last 5 events for context
  const recentEvents: string[] = [];
  if (eventLog) {
    const start = Math.max(0, currentIndex - 4);
    for (let i = start; i <= currentIndex; i++) {
      const ev = eventLog.events[i];
      if (ev) {
        recentEvents.push(`[cycle ${ev.cycle}] ${ev.type} @ ${ev.componentId}`);
      }
    }
  }

  return {
    simulationStatus: state.simulationStatus,
    currentCycle: currentEvent?.cycle ?? 0,
    totalEvents: state.totalEvents,
    kernelName: config?.kernel.name ?? "unknown",
    gridSize: config?.launchParams.gridSize ?? 0,
    blockSize: config?.launchParams.blockSize ?? 0,
    architectureName: config?.architectureProfile.name ?? "unknown",
    smCount: config?.architectureProfile.smCount ?? 0,
    currentEventType: currentEvent?.type ?? null,
    currentEventComponent: currentEvent?.componentId ?? null,
    recentEvents,
  };
}

/**
 * Extract the selected area context for AI.
 * Uses the selectedEntityId from the UI slice + current event details.
 */
export function extractSelectedArea(): AISelectedArea | null {
  const state = useAppStore.getState();
  const selectedEntityId = state.selectedEntityId;
  const eventLog = state.eventLog;
  const currentIndex = state.currentIndex;
  const currentEvent = eventLog?.events?.[currentIndex] ?? null;

  // If nothing is selected, use the current event's component
  const entityId = selectedEntityId ?? currentEvent?.componentId ?? null;
  if (!entityId) return null;

  // Determine the type from the entity ID pattern
  let type = "unknown";
  if (entityId.includes("warp")) type = "warp";
  else if (entityId.includes("block")) type = "block";
  else if (entityId.includes("sm")) type = "sm";
  else if (entityId.includes("l1")) type = "l1_cache";
  else if (entityId.includes("l2")) type = "l2_cache";
  else if (entityId.includes("vram")) type = "vram";
  else if (entityId.includes("thread")) type = "thread";

  // Build details from the current event
  const details: Record<string, unknown> = {
    entityId,
  };

  if (currentEvent) {
    details.currentEventType = currentEvent.type;
    details.currentEventCycle = currentEvent.cycle;
    details.eventDetails = currentEvent.details;
  }

  // Add architecture info for SM-related selections
  const config = state.config;
  if (config && (type === "sm" || type === "warp" || type === "block")) {
    details.maxThreadsPerBlock = config.architectureProfile.maxThreadsPerBlock;
    details.sharedMemorySize = config.architectureProfile.sharedMemorySize;
    details.registerFileSize = config.architectureProfile.registerFileSize;
    details.l1CacheSize = config.architectureProfile.l1CacheSize;
  }

  return { type, id: entityId, details };
}
