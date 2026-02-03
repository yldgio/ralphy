/**
 * Reporter types and interfaces for Ralphy
 *
 * Defines the contract for output formatting and reporting.
 */

import type { TaskResult, IterationResult, Finding } from "../types/result.js";
import type { TaskDefinition } from "../types/task.js";
import type { RalphConfig } from "../types/config.js";

/** Event types emitted during task execution */
export type ReporterEventType =
  | "run:start"
  | "run:complete"
  | "task:start"
  | "task:complete"
  | "task:skip"
  | "iteration:start"
  | "iteration:complete"
  | "validation:start"
  | "validation:complete"
  | "error";

/** Base event data */
export interface ReporterEventBase {
  /** Event type */
  type: ReporterEventType;

  /** Timestamp of the event */
  timestamp: Date;
}

/** Run start event */
export interface RunStartEvent extends ReporterEventBase {
  type: "run:start";
  config: RalphConfig;
  taskCount: number;
  resuming: boolean;
}

/** Run complete event */
export interface RunCompleteEvent extends ReporterEventBase {
  type: "run:complete";
  results: TaskResult[];
  totalDuration: number;
  passed: number;
  failed: number;
}

/** Task start event */
export interface TaskStartEvent extends ReporterEventBase {
  type: "task:start";
  task: TaskDefinition;
  taskIndex: number;
  totalTasks: number;
}

/** Task complete event */
export interface TaskCompleteEvent extends ReporterEventBase {
  type: "task:complete";
  task: TaskDefinition;
  result: TaskResult;
  taskIndex: number;
  totalTasks: number;
}

/** Task skip event */
export interface TaskSkipEvent extends ReporterEventBase {
  type: "task:skip";
  task: TaskDefinition;
  reason: "dependency_failed" | "already_completed" | "filtered";
  taskIndex: number;
  totalTasks: number;
}

/** Iteration start event */
export interface IterationStartEvent extends ReporterEventBase {
  type: "iteration:start";
  taskId: string;
  iteration: number;
  maxIterations: number;
}

/** Iteration complete event */
export interface IterationCompleteEvent extends ReporterEventBase {
  type: "iteration:complete";
  taskId: string;
  iteration: number;
  maxIterations: number;
  result: IterationResult;
}

/** Validation start event */
export interface ValidationStartEvent extends ReporterEventBase {
  type: "validation:start";
  configPath: string;
}

/** Validation complete event */
export interface ValidationCompleteEvent extends ReporterEventBase {
  type: "validation:complete";
  configPath: string;
  valid: boolean;
  errors?: string[];
}

/** Error event */
export interface ErrorEvent extends ReporterEventBase {
  type: "error";
  error: Error;
  context?: string;
}

/** Union of all event types */
export type ReporterEvent =
  | RunStartEvent
  | RunCompleteEvent
  | TaskStartEvent
  | TaskCompleteEvent
  | TaskSkipEvent
  | IterationStartEvent
  | IterationCompleteEvent
  | ValidationStartEvent
  | ValidationCompleteEvent
  | ErrorEvent;

/** Options for reporters */
export interface ReporterOptions {
  /** Enable verbose output */
  verbose?: boolean;

  /** Enable color output (default: true) */
  color?: boolean;

  /** Output stream (default: process.stdout) */
  stream?: NodeJS.WritableStream;
}

/**
 * Reporter interface - handles output formatting
 *
 * Implementations:
 * - ConsoleReporter: CLI output with chalk
 * - MarkdownReporter: Markdown report generation
 * - JsonReporter: JSON output
 */
export interface Reporter {
  /**
   * Handle an event from the runner
   *
   * @param event - The event to handle
   */
  onEvent(event: ReporterEvent): void;

  /**
   * Generate a summary report
   *
   * @param results - All task results
   * @returns Report as string
   */
  generateReport(results: TaskResult[]): string;

  /**
   * Write the final report
   *
   * @param results - All task results
   * @param outputPath - Optional file path (if not provided, writes to stream)
   */
  writeReport(results: TaskResult[], outputPath?: string): Promise<void>;
}

/**
 * Factory function type for creating reporters
 */
export type ReporterFactory = (options?: ReporterOptions) => Reporter;

/** Run summary statistics */
export interface RunSummary {
  /** Total tasks */
  total: number;

  /** Passed tasks */
  passed: number;

  /** Failed tasks */
  failed: number;

  /** Skipped tasks */
  skipped: number;

  /** Total iterations across all tasks */
  totalIterations: number;

  /** Average score across all tasks */
  averageScore: number;

  /** Total duration in milliseconds */
  totalDuration: number;
}

/**
 * Calculate run summary from task results
 */
export function calculateRunSummary(results: TaskResult[]): RunSummary {
  const passed = results.filter((r) => r.passed).length;
  const failed = results.filter((r) => !r.passed).length;
  const totalIterations = results.reduce(
    (sum, r) => sum + r.iterations.length,
    0
  );
  const totalDuration = results.reduce((sum, r) => sum + r.totalDurationMs, 0);
  const averageScore =
    results.length > 0
      ? results.reduce((sum, r) => sum + r.finalScore, 0) / results.length
      : 0;

  return {
    total: results.length,
    passed,
    failed,
    skipped: 0, // Tracked separately
    totalIterations,
    averageScore: Math.round(averageScore * 10) / 10,
    totalDuration,
  };
}

/**
 * Format duration in human-readable format
 */
export function formatDuration(ms: number): string {
  if (ms < 1000) {
    return `${ms}ms`;
  }
  if (ms < 60000) {
    return `${(ms / 1000).toFixed(1)}s`;
  }
  const minutes = Math.floor(ms / 60000);
  const seconds = Math.floor((ms % 60000) / 1000);
  return `${minutes}m ${seconds}s`;
}

/**
 * Format a finding for display
 */
export function formatFinding(finding: Finding): string {
  const icon =
    finding.severity === "error"
      ? "ERROR"
      : finding.severity === "warning"
        ? "WARN"
        : "INFO";

  let text = `[${icon}] ${finding.message}`;
  if (finding.suggestion) {
    text += ` -> ${finding.suggestion}`;
  }
  return text;
}
