/**
 * Executor types and interfaces for Ralphy
 *
 * Defines the contract for executing tasks via different backends
 * (Copilot SDK, mock, etc.)
 */

import type { TaskDefinition } from "../types/task.js";
import type { PermissionProfile, GlobalSettings } from "../types/config.js";

/** Context provided to the executor for a task execution */
export interface ExecutionContext {
  /** Working directory for the execution */
  workDir?: string;

  /** Model to use for this execution */
  model?: string;

  /** Enable streaming output */
  streaming?: boolean;

  /** Permission profile for tool access control */
  permissionProfile?: PermissionProfile;

  /** Custom tools to allow */
  allowTools?: string[];

  /** Tools to deny */
  denyTools?: string[];

  /** Additional context to prepend to the prompt (e.g., skills content) */
  additionalContext?: string;

  /** Feedback from previous iteration to include */
  feedback?: string;

  /** Current iteration number (for logging) */
  iteration?: number;
}

/** Result from executing a task */
export interface ExecutionResult {
  /** The generated output from the execution */
  output: string;

  /** Whether the execution completed successfully */
  success: boolean;

  /** Duration of the execution in milliseconds */
  duration: number;

  /** Session ID for potential resume (Copilot-specific) */
  sessionId?: string;

  /** Error message if execution failed */
  error?: string;

  /** Raw events from the session (for debugging) */
  events?: ExecutorEvent[];
}

/** Events emitted during execution (for streaming/logging) */
export interface ExecutorEvent {
  /** Event type */
  type:
    | "start"
    | "chunk"
    | "tool_call"
    | "tool_result"
    | "complete"
    | "error"
    | "idle";

  /** Event timestamp */
  timestamp: number;

  /** Event data (varies by type) */
  data?: unknown;
}

/** Handler for execution events (streaming) */
export type ExecutorEventHandler = (event: ExecutorEvent) => void;

/** Options for creating an executor */
export interface ExecutorOptions {
  /** Global settings from config */
  settings?: GlobalSettings;

  /** Event handler for streaming updates */
  onEvent?: ExecutorEventHandler;

  /** Timeout for execution in milliseconds (default: 300000 = 5 minutes) */
  timeout?: number;

  /** Enable debug logging */
  debug?: boolean;
}

/**
 * Executor interface - abstracts task execution
 *
 * Implementations:
 * - CopilotExecutor: Uses GitHub Copilot SDK
 * - MockExecutor: Returns predefined responses for testing
 */
export interface Executor {
  /**
   * Execute a task and return the result
   *
   * @param task - The task definition to execute
   * @param context - Additional execution context
   * @returns Promise resolving to the execution result
   */
  execute(task: TaskDefinition, context?: ExecutionContext): Promise<ExecutionResult>;

  /**
   * Clean up resources (sessions, connections, etc.)
   *
   * @returns Promise that resolves when cleanup is complete
   */
  dispose(): Promise<void>;

  /**
   * Check if the executor is ready to execute tasks
   *
   * @returns true if ready, false otherwise
   */
  isReady(): boolean;
}

/**
 * Factory function type for creating executors
 */
export type ExecutorFactory = (options?: ExecutorOptions) => Promise<Executor>;
