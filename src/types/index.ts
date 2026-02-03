/**
 * Ralphy Type Definitions
 *
 * This module exports all the TypeScript types used throughout Ralphy.
 *
 * @packageDocumentation
 * @module types
 *
 * @example
 * ```typescript
 * import type { RalphConfig, TaskDefinition, TaskResult } from 'ralphy/types';
 *
 * const config: RalphConfig = {
 *   version: "1.0",
 *   settings: { model: "gpt-4.1" },
 *   tasks: [...]
 * };
 * ```
 */

// Config types
export type {
  RalphConfig,
  GlobalSettings,
  LoopConfig,
  PermissionProfile,
} from "./config.js";

// Task types
export type {
  TaskDefinition,
  TaskStatus,
  AcceptanceCriteria,
  ValidationCommand,
  PromptFile,
} from "./task.js";

// Result types
export type {
  TaskResult,
  IterationResult,
  EvaluationResult,
  Finding,
  FindingSeverity,
  FindingSource,
  CommandResult,
  StopReason,
  ProgressState,
  TaskResultSummary,
} from "./result.js";
