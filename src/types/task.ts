/**
 * Task definition types for Ralphy
 */

import type { LoopConfig } from "./config.js";

/** Reference to a prompt file */
export interface PromptFile {
  file: string;
}

/** Task execution status */
export type TaskStatus =
  | "pending"
  | "in_progress"
  | "completed"
  | "failed"
  | "skipped";

/** Command to run for validation */
export interface ValidationCommand {
  /** Command to run */
  command: string;

  /** Expected exit code (default: 0) */
  expectedExitCode?: number;

  /** Patterns to check in output */
  outputPatterns?: string[];

  /** Weight for scoring (default: 1) */
  weight?: number;
}

/** Acceptance criteria for task evaluation */
export interface AcceptanceCriteria {
  /** Patterns that MUST appear in output/files */
  expectedPatterns?: string[];

  /** Patterns that MUST NOT appear */
  forbiddenPatterns?: string[];

  /** Commands to run for validation */
  commands?: ValidationCommand[];

  /** Path to acceptance criteria markdown file */
  criteriaFile?: string;

  /** Custom evaluator function path */
  customEvaluator?: string;
}

/** Task definition */
export interface TaskDefinition {
  /** Unique task identifier */
  id: string;

  /** Human-readable name */
  name: string;

  /** Task description */
  description?: string;

  /** Priority (higher = more important, default: 0) */
  priority?: number;

  /** The prompt - inline string or path to file */
  prompt: string | PromptFile;

  /** Skills to prepend to context */
  skills?: string[];

  /** Acceptance criteria for evaluation */
  acceptance: AcceptanceCriteria;

  /** Loop config override for this task */
  loop?: Partial<LoopConfig>;

  /** Tags for filtering */
  tags?: string[];

  /** Dependencies (task IDs that must complete first) */
  dependsOn?: string[];

  /** Current task status (runtime) */
  status?: TaskStatus;
}
