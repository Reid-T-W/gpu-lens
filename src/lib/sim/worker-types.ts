/**
 * Shared type definitions for the Simulation Web Worker.
 * Imported by both the worker (sim-worker.ts) and the main thread (worker-manager.ts).
 */

import type { SimConfig } from "./types";
import type { SimEvent, EventLog } from "./events";

// --- Payload Types ---

export interface SimReadyPayload {
  totalEvents: number;
}

export interface SimError {
  message: string;
  code: "VALIDATION_ERROR" | "SIMULATION_ERROR" | "TIMEOUT" | "UNKNOWN";
  details?: string;
}

export interface Bottleneck {
  id: string;
  severity: number;
  issueDescription: string;
  affectedComponents: string[];
  quantifiedImpact: string;
  suggestedOptimization: string;
  relatedEvents: number[];
}

// --- Worker Messages (Main Thread → Worker) ---

export type SimWorkerMessageType =
  | "INIT_SIMULATION"
  | "RUN_SIMULATION"
  | "STEP_TO"
  | "ANALYZE_PERFORMANCE";

export interface InitSimulationMessage {
  type: "INIT_SIMULATION";
  payload: SimConfig;
}

export interface RunSimulationMessage {
  type: "RUN_SIMULATION";
  payload?: undefined;
}

export interface StepToMessage {
  type: "STEP_TO";
  payload: number; // target cycle
}

export interface AnalyzePerformanceMessage {
  type: "ANALYZE_PERFORMANCE";
  payload: EventLog;
}

export type SimWorkerMessage =
  | InitSimulationMessage
  | RunSimulationMessage
  | StepToMessage
  | AnalyzePerformanceMessage;

// --- Worker Responses (Worker → Main Thread) ---

export type SimWorkerResponseType =
  | "SIMULATION_READY"
  | "EVENT_BATCH"
  | "SIMULATION_COMPLETE"
  | "ANALYSIS_RESULT"
  | "ERROR";

export interface SimulationReadyResponse {
  type: "SIMULATION_READY";
  payload: SimReadyPayload;
}

export interface EventBatchResponse {
  type: "EVENT_BATCH";
  payload: SimEvent[];
}

export interface SimulationCompleteResponse {
  type: "SIMULATION_COMPLETE";
  payload: EventLog;
}

export interface AnalysisResultResponse {
  type: "ANALYSIS_RESULT";
  payload: Bottleneck[];
}

export interface ErrorResponse {
  type: "ERROR";
  payload: SimError;
}

export type SimWorkerResponse =
  | SimulationReadyResponse
  | EventBatchResponse
  | SimulationCompleteResponse
  | AnalysisResultResponse
  | ErrorResponse;
