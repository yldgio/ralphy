/**
 * Configuration types for Ralphy
 */

import type { TaskDefinition } from "./task.js";

/** Permission profiles for tool access control */
export type PermissionProfile = "locked" | "safe" | "dev";

/** Configuration for the Ralph Loop iteration behavior */
export interface LoopConfig {
  /** Maximum iterations per task (default: 5) */
  maxIterations: number;

  /** Score threshold to pass (0-100, default: 80) */
  acceptanceThreshold: number;

  /** Minimum improvement between iterations (default: 5) */
  improvementThreshold: number;

  /** Stop on perfect score (default: true) */
  earlyStopOnPerfect: boolean;

  /** Include feedback in retry prompts (default: true) */
  includeFeedback: boolean;
}

/** Global settings that apply to all tasks */
export interface GlobalSettings {
  /** Model to use (default: "gpt-4.1") */
  model?: string;

  /** Working directory for Copilot */
  workDir?: string;

  /** Default loop configuration */
  loopDefaults?: Partial<LoopConfig>;

  /** Enable streaming output */
  streaming?: boolean;

  /** Auto-commit on task completion */
  autoCommit?: boolean;

  /** Permission profile: "locked" | "safe" | "dev" */
  permissionProfile?: PermissionProfile;

  /** Custom tools to allow */
  allowTools?: string[];

  /** Tools to deny */
  denyTools?: string[];
}

/** Root configuration object */
export interface RalphConfig {
  /** Config file format version */
  version: "1.0";

  /** Global settings */
  settings: GlobalSettings;

  /** Tasks to execute */
  tasks: TaskDefinition[];
}
