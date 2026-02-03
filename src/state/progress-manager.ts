/**
 * Progress Manager - Persistence for Task Execution State
 *
 * Saves and loads progress state to enable resumable task execution.
 * Uses a JSON file to persist state between runs.
 */

import { existsSync, readFileSync, writeFileSync, unlinkSync } from "node:fs";
import { createHash } from "node:crypto";
import type { ProgressState, TaskResult, TaskResultSummary } from "../types/result.js";

/** Default progress file name */
export const DEFAULT_PROGRESS_FILE = "ralphy-progress.json";

/** Options for ProgressManager */
export interface ProgressManagerOptions {
  /** Path to progress file (default: ralphy-progress.json) */
  progressFile?: string;

  /** Path to the config file being executed */
  configPath: string;

  /** Content of the config file (for hash calculation) */
  configContent?: string;
}

/**
 * Progress Manager
 *
 * Handles saving and loading progress state for resumable execution.
 */
export class ProgressManager {
  private readonly progressFile: string;
  private readonly configPath: string;
  private readonly configHash: string;
  private state: ProgressState | null = null;

  constructor(options: ProgressManagerOptions) {
    this.progressFile = options.progressFile ?? DEFAULT_PROGRESS_FILE;
    this.configPath = options.configPath;
    this.configHash = options.configContent
      ? calculateConfigHash(options.configContent)
      : "";
  }

  /**
   * Load progress state from file
   *
   * @returns Loaded progress state, or null if no valid state exists
   */
  load(): ProgressState | null {
    if (!existsSync(this.progressFile)) {
      return null;
    }

    try {
      const content = readFileSync(this.progressFile, "utf-8");
      const state = JSON.parse(content) as ProgressState;

      // Validate that it's for the same config
      if (state.configPath !== this.configPath) {
        return null;
      }

      // If we have a hash, check if config changed
      if (this.configHash && state.configHash !== this.configHash) {
        return null;
      }

      this.state = state;
      return state;
    } catch {
      // Invalid or corrupted file
      return null;
    }
  }

  /**
   * Save current progress state to file
   */
  save(): void {
    if (!this.state) {
      return;
    }

    this.state.updatedAt = new Date().toISOString();

    const content = JSON.stringify(this.state, null, 2);
    writeFileSync(this.progressFile, content, "utf-8");
  }

  /**
   * Initialize a new progress state
   *
   * @returns The new progress state
   */
  initialize(): ProgressState {
    const now = new Date().toISOString();

    this.state = {
      configPath: this.configPath,
      configHash: this.configHash,
      startedAt: now,
      updatedAt: now,
      completedTasks: [],
      failedTasks: [],
      taskResults: {},
    };

    this.save();
    return this.state;
  }

  /**
   * Get current progress state
   *
   * @returns Current state, or null if not initialized
   */
  getState(): ProgressState | null {
    return this.state;
  }

  /**
   * Record a completed task
   *
   * @param result - The task result
   */
  recordTaskComplete(result: TaskResult): void {
    if (!this.state) {
      this.initialize();
    }

    const summary: TaskResultSummary = {
      taskId: result.taskId,
      status: result.passed ? "completed" : "failed",
      score: result.finalScore,
      iterations: result.iterations.length,
      stopReason: result.stopReason,
      completedAt: new Date().toISOString(),
    };

    this.state!.taskResults[result.taskId] = summary;

    if (result.passed) {
      if (!this.state!.completedTasks.includes(result.taskId)) {
        this.state!.completedTasks.push(result.taskId);
      }
      // Remove from failed if it was there before
      this.state!.failedTasks = this.state!.failedTasks.filter(
        (id) => id !== result.taskId
      );
    } else {
      if (!this.state!.failedTasks.includes(result.taskId)) {
        this.state!.failedTasks.push(result.taskId);
      }
      // Remove from completed if it was there before
      this.state!.completedTasks = this.state!.completedTasks.filter(
        (id) => id !== result.taskId
      );
    }

    this.save();
  }

  /**
   * Check if a task is already completed
   *
   * @param taskId - Task ID to check
   * @returns true if task is completed
   */
  isTaskCompleted(taskId: string): boolean {
    return this.state?.completedTasks.includes(taskId) ?? false;
  }

  /**
   * Check if a task has failed
   *
   * @param taskId - Task ID to check
   * @returns true if task has failed
   */
  isTaskFailed(taskId: string): boolean {
    return this.state?.failedTasks.includes(taskId) ?? false;
  }

  /**
   * Get completed task IDs as a Set
   *
   * @returns Set of completed task IDs
   */
  getCompletedTaskIds(): Set<string> {
    return new Set(this.state?.completedTasks ?? []);
  }

  /**
   * Get failed task IDs as a Set
   *
   * @returns Set of failed task IDs
   */
  getFailedTaskIds(): Set<string> {
    return new Set(this.state?.failedTasks ?? []);
  }

  /**
   * Get the result summary for a task
   *
   * @param taskId - Task ID
   * @returns Task result summary, or undefined if not found
   */
  getTaskResult(taskId: string): TaskResultSummary | undefined {
    return this.state?.taskResults[taskId];
  }

  /**
   * Clear all progress and delete the progress file
   */
  clear(): void {
    this.state = null;
    if (existsSync(this.progressFile)) {
      unlinkSync(this.progressFile);
    }
  }

  /**
   * Check if there's existing progress that can be resumed
   *
   * @returns true if valid progress exists
   */
  canResume(): boolean {
    const loaded = this.load();
    return loaded !== null;
  }

  /**
   * Get summary of current progress
   *
   * @returns Progress summary object
   */
  getSummary(): ProgressSummary {
    const completed = this.state?.completedTasks.length ?? 0;
    const failed = this.state?.failedTasks.length ?? 0;
    const total = Object.keys(this.state?.taskResults ?? {}).length;

    return {
      completed,
      failed,
      total,
      hasProgress: total > 0,
      startedAt: this.state?.startedAt,
      updatedAt: this.state?.updatedAt,
    };
  }
}

/** Summary of progress state */
export interface ProgressSummary {
  /** Number of completed tasks */
  completed: number;

  /** Number of failed tasks */
  failed: number;

  /** Total tasks processed */
  total: number;

  /** Whether there's any progress */
  hasProgress: boolean;

  /** When the run started */
  startedAt?: string;

  /** When last updated */
  updatedAt?: string;
}

/**
 * Calculate a hash of config content for change detection
 *
 * @param content - Config file content
 * @returns MD5 hash of the content
 */
export function calculateConfigHash(content: string): string {
  return createHash("md5").update(content).digest("hex");
}

/**
 * Create a ProgressManager instance
 *
 * @param options - Progress manager options
 * @returns ProgressManager instance
 */
export function createProgressManager(
  options: ProgressManagerOptions
): ProgressManager {
  return new ProgressManager(options);
}

/**
 * Load existing progress or create new state
 *
 * @param options - Progress manager options
 * @returns Object with manager and whether we're resuming
 */
export function loadOrCreateProgress(
  options: ProgressManagerOptions
): { manager: ProgressManager; isResume: boolean; state: ProgressState } {
  const manager = createProgressManager(options);
  const existing = manager.load();

  if (existing) {
    return {
      manager,
      isResume: true,
      state: existing,
    };
  }

  return {
    manager,
    isResume: false,
    state: manager.initialize(),
  };
}
