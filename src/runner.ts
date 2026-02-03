/**
 * Ralph Runner - Main Orchestrator
 *
 * Coordinates the full task execution flow:
 * 1. Load configuration
 * 2. Sort tasks by dependencies
 * 3. Resume from progress (if applicable)
 * 4. Execute tasks through Ralph Loop
 * 5. Report results
 * 6. Auto-commit (if enabled)
 */

import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";

import type { RalphConfig } from "./types/config.js";
import type { TaskDefinition } from "./types/task.js";
import type { TaskResult } from "./types/result.js";
import type { Executor, ExecutorOptions } from "./executor/types.js";
import type { Reporter, ReporterEvent } from "./reporters/types.js";

import { loadConfig, validateConfigFile } from "./config/loader.js";
import { sortTasks, isTaskReady } from "./state/task-sorter.js";
import {
  ProgressManager,
  createProgressManager,
} from "./state/progress-manager.js";
import { runRalphLoop, type RalphLoopOptions } from "./loop/ralph-loop.js";
import { createCopilotExecutor } from "./executor/copilot-executor.js";
import { createMockExecutor } from "./executor/mock-executor.js";
import { createConsoleReporter } from "./reporters/console.js";
import { createGitUtil, type GitUtil } from "./utils/git.js";

/** Options for running Ralphy */
export interface RunOptions {
  /** Path to config file */
  configPath: string;

  /** Resume from previous run */
  resume?: boolean;

  /** Force fresh start (ignore existing progress) */
  force?: boolean;

  /** Dry run - show plan without executing */
  dryRun?: boolean;

  /** Use mock executor (for testing) */
  mock?: boolean;

  /** Verbose output */
  verbose?: boolean;

  /** Run specific task by ID */
  taskId?: string;

  /** Filter tasks by name/tag pattern */
  filter?: string;

  /** Override max iterations */
  maxIterations?: number;

  /** Override acceptance threshold */
  threshold?: number;

  /** Disable auto-commit */
  noCommit?: boolean;

  /** Custom reporter */
  reporter?: Reporter;

  /** Custom executor */
  executor?: Executor;
}

/** Result from a Ralphy run */
export interface RunResult {
  /** Whether the run completed successfully */
  success: boolean;

  /** All task results */
  results: TaskResult[];

  /** Number of passed tasks */
  passed: number;

  /** Number of failed tasks */
  failed: number;

  /** Number of skipped tasks */
  skipped: number;

  /** Total duration in milliseconds */
  totalDuration: number;

  /** Error if run failed */
  error?: Error;
}

/**
 * Ralph Runner
 *
 * Main orchestrator for task execution.
 */
export class RalphRunner {
  private config: RalphConfig | null = null;
  private configPath: string = "";
  private executor: Executor | null = null;
  private reporter: Reporter;
  private progressManager: ProgressManager | null = null;
  private git: GitUtil | null = null;
  private options: RunOptions;

  constructor(options: RunOptions) {
    this.options = options;
    this.reporter = options.reporter ?? createConsoleReporter({
      verbose: options.verbose,
    });
  }

  /**
   * Run tasks from configuration
   */
  async run(): Promise<RunResult> {
    const startTime = Date.now();
    const results: TaskResult[] = [];
    let skippedCount = 0;

    try {
      // Load and validate configuration
      await this.loadConfiguration();

      if (!this.config) {
        throw new Error("Configuration not loaded");
      }

      // Get tasks to run
      let tasks = this.getTasksToRun();

      if (tasks.length === 0) {
        this.emitEvent({
          type: "run:complete",
          timestamp: new Date(),
          results: [],
          totalDuration: Date.now() - startTime,
          passed: 0,
          failed: 0,
        });

        return {
          success: true,
          results: [],
          passed: 0,
          failed: 0,
          skipped: 0,
          totalDuration: Date.now() - startTime,
        };
      }

      // Sort tasks by dependencies
      const { sortedTasks } = sortTasks(tasks);
      tasks = sortedTasks;

      // Setup progress manager
      await this.setupProgress();

      // Setup executor
      await this.setupExecutor();

      // Setup git (if auto-commit enabled)
      if (this.config.settings.autoCommit && !this.options.noCommit) {
        this.git = createGitUtil({
          cwd: this.config.settings.workDir ?? dirname(this.configPath),
        });
      }

      // Emit run start event
      this.emitEvent({
        type: "run:start",
        timestamp: new Date(),
        config: this.config,
        taskCount: tasks.length,
        resuming: this.options.resume ?? false,
      });

      // Dry run - just show the plan
      if (this.options.dryRun) {
        return this.dryRun(tasks, startTime);
      }

      // Execute tasks
      const completedTaskIds = new Set<string>();
      const failedTaskIds = new Set<string>();

      // Load completed/failed from progress
      if (this.progressManager) {
        for (const id of this.progressManager.getCompletedTaskIds()) {
          completedTaskIds.add(id);
        }
        for (const id of this.progressManager.getFailedTaskIds()) {
          failedTaskIds.add(id);
        }
      }

      for (let i = 0; i < tasks.length; i++) {
        const task = tasks[i]!;

        // Skip already completed tasks (when resuming)
        if (completedTaskIds.has(task.id)) {
          this.emitEvent({
            type: "task:skip",
            timestamp: new Date(),
            task,
            reason: "already_completed",
            taskIndex: i,
            totalTasks: tasks.length,
          });
          skippedCount++;
          continue;
        }

        // Check if dependencies are satisfied
        const depsFailed = (task.dependsOn ?? []).some((depId) =>
          failedTaskIds.has(depId)
        );
        if (depsFailed) {
          this.emitEvent({
            type: "task:skip",
            timestamp: new Date(),
            task,
            reason: "dependency_failed",
            taskIndex: i,
            totalTasks: tasks.length,
          });
          skippedCount++;
          failedTaskIds.add(task.id);
          continue;
        }

        // Check if task is ready (all deps completed)
        if (!isTaskReady(task, completedTaskIds)) {
          // This shouldn't happen with proper topological sort, but handle it
          this.emitEvent({
            type: "task:skip",
            timestamp: new Date(),
            task,
            reason: "dependency_failed",
            taskIndex: i,
            totalTasks: tasks.length,
          });
          skippedCount++;
          continue;
        }

        // Emit task start
        this.emitEvent({
          type: "task:start",
          timestamp: new Date(),
          task,
          taskIndex: i,
          totalTasks: tasks.length,
        });

        // Execute the task
        const result = await this.executeTask(task);
        results.push(result);

        // Record result in progress
        if (this.progressManager) {
          this.progressManager.recordTaskComplete(result);
        }

        // Track completion status
        if (result.passed) {
          completedTaskIds.add(task.id);
        } else {
          failedTaskIds.add(task.id);
        }

        // Emit task complete
        this.emitEvent({
          type: "task:complete",
          timestamp: new Date(),
          task,
          result,
          taskIndex: i,
          totalTasks: tasks.length,
        });

        // Auto-commit if enabled
        if (this.git && this.config.settings.autoCommit && !this.options.noCommit) {
          await this.git.commitTask(task.id, task.name, result.passed);
        }
      }

      // Calculate summary
      const passed = results.filter((r) => r.passed).length;
      const failed = results.filter((r) => !r.passed).length;
      const totalDuration = Date.now() - startTime;

      // Emit run complete
      this.emitEvent({
        type: "run:complete",
        timestamp: new Date(),
        results,
        totalDuration,
        passed,
        failed,
      });

      return {
        success: failed === 0,
        results,
        passed,
        failed,
        skipped: skippedCount,
        totalDuration,
      };
    } catch (error) {
      const err = error instanceof Error ? error : new Error(String(error));

      this.emitEvent({
        type: "error",
        timestamp: new Date(),
        error: err,
        context: "run",
      });

      return {
        success: false,
        results,
        passed: results.filter((r) => r.passed).length,
        failed: results.filter((r) => !r.passed).length,
        skipped: skippedCount,
        totalDuration: Date.now() - startTime,
        error: err,
      };
    } finally {
      // Cleanup executor
      if (this.executor) {
        await this.executor.dispose();
      }
    }
  }

  /**
   * Validate configuration without running
   */
  async validate(): Promise<{ valid: boolean; errors?: string[] }> {
    this.emitEvent({
      type: "validation:start",
      timestamp: new Date(),
      configPath: this.options.configPath,
    });

    const result = await validateConfigFile(this.options.configPath);

    this.emitEvent({
      type: "validation:complete",
      timestamp: new Date(),
      configPath: this.options.configPath,
      valid: result.valid,
      errors: result.errors,
    });

    return result;
  }

  /**
   * List tasks from configuration
   */
  async listTasks(): Promise<TaskDefinition[]> {
    await this.loadConfiguration();
    return this.config?.tasks ?? [];
  }

  // Private methods

  private async loadConfiguration(): Promise<void> {
    this.configPath = resolve(this.options.configPath);
    this.config = await loadConfig(this.configPath);
  }

  private getTasksToRun(): TaskDefinition[] {
    if (!this.config) return [];

    let tasks = [...this.config.tasks];

    // Filter by specific task ID
    if (this.options.taskId) {
      tasks = tasks.filter((t) => t.id === this.options.taskId);
    }

    // Filter by pattern (name or tag)
    if (this.options.filter) {
      const pattern = this.options.filter.toLowerCase();
      tasks = tasks.filter((t) => {
        const nameMatch = t.name.toLowerCase().includes(pattern);
        const tagMatch = t.tags?.some((tag) =>
          tag.toLowerCase().includes(pattern)
        );
        return nameMatch || tagMatch;
      });
    }

    return tasks;
  }

  private async setupProgress(): Promise<void> {
    if (!this.config) return;

    const configContent = await readFile(this.configPath, "utf-8");

    this.progressManager = createProgressManager({
      configPath: this.configPath,
      configContent,
    });

    if (this.options.force) {
      // Force fresh start
      this.progressManager.clear();
      this.progressManager.initialize();
    } else if (this.options.resume) {
      // Try to resume
      const loaded = this.progressManager.load();
      if (!loaded) {
        // No progress to resume, start fresh
        this.progressManager.initialize();
      }
    } else {
      // Default: start fresh
      this.progressManager.clear();
      this.progressManager.initialize();
    }
  }

  private async setupExecutor(): Promise<void> {
    if (this.options.executor) {
      this.executor = this.options.executor;
      return;
    }

    if (this.options.mock) {
      this.executor = await createMockExecutor();
      return;
    }

    // Create real Copilot executor
    const executorOptions: ExecutorOptions = {
      settings: this.config?.settings,
      debug: this.options.verbose,
    };

    this.executor = await createCopilotExecutor(executorOptions);
  }

  private async executeTask(task: TaskDefinition): Promise<TaskResult> {
    if (!this.executor || !this.config) {
      throw new Error("Executor or config not initialized");
    }

    const loopOptions: RalphLoopOptions = {
      loopConfig: {
        ...this.config.settings.loopDefaults,
        ...(this.options.maxIterations
          ? { maxIterations: this.options.maxIterations }
          : {}),
        ...(this.options.threshold
          ? { acceptanceThreshold: this.options.threshold }
          : {}),
      },
      basePath: dirname(this.configPath),
      onEvent: (event) => {
        // Convert loop events to reporter events
        if (event.type === "iteration:start") {
          this.emitEvent({
            type: "iteration:start",
            timestamp: new Date(),
            taskId: event.taskId,
            iteration: event.iteration ?? 1,
            maxIterations:
              this.config?.settings.loopDefaults?.maxIterations ?? 5,
          });
        } else if (event.type === "iteration:complete") {
          this.emitEvent({
            type: "iteration:complete",
            timestamp: new Date(),
            taskId: event.taskId,
            iteration: event.iteration ?? 1,
            maxIterations:
              this.config?.settings.loopDefaults?.maxIterations ?? 5,
            result: {
              iteration: event.iteration ?? 1,
              score: event.score ?? 0,
              findings: [],
              generatedOutput: "",
              feedback: "",
              durationMs: 0,
            },
          });
        }
      },
      executionContext: {
        workDir: this.config.settings.workDir,
        model: this.config.settings.model,
        streaming: this.config.settings.streaming,
        permissionProfile: this.config.settings.permissionProfile,
        allowTools: this.config.settings.allowTools,
        denyTools: this.config.settings.denyTools,
      },
    };

    return runRalphLoop(task, this.executor, loopOptions);
  }

  private dryRun(tasks: TaskDefinition[], startTime: number): RunResult {
    console.log("\n📋 DRY RUN - Execution Plan:\n");

    for (let i = 0; i < tasks.length; i++) {
      const task = tasks[i]!;
      const deps = task.dependsOn?.length
        ? ` (depends on: ${task.dependsOn.join(", ")})`
        : "";
      console.log(`  ${i + 1}. ${task.name} [${task.id}]${deps}`);
    }

    console.log(`\nTotal tasks: ${tasks.length}`);
    console.log("No tasks were executed (dry run mode)\n");

    return {
      success: true,
      results: [],
      passed: 0,
      failed: 0,
      skipped: tasks.length,
      totalDuration: Date.now() - startTime,
    };
  }

  private emitEvent(event: ReporterEvent): void {
    this.reporter.onEvent(event);
  }
}

/**
 * Create a Ralph runner
 */
export function createRunner(options: RunOptions): RalphRunner {
  return new RalphRunner(options);
}

/**
 * Run tasks from a config file
 */
export async function run(options: RunOptions): Promise<RunResult> {
  const runner = createRunner(options);
  return runner.run();
}

/**
 * Validate a config file
 */
export async function validate(
  configPath: string
): Promise<{ valid: boolean; errors?: string[] }> {
  const runner = createRunner({ configPath });
  return runner.validate();
}

/**
 * List tasks from a config file
 */
export async function listTasks(configPath: string): Promise<TaskDefinition[]> {
  const runner = createRunner({ configPath });
  return runner.listTasks();
}
