/**
 * Ralph Loop Controller
 *
 * Core loop that orchestrates the generate-evaluate-feedback cycle:
 * 1. GENERATE - Execute task via Copilot
 * 2. EVALUATE - Score output against acceptance criteria
 * 3. CHECK    - Stop if threshold met or stop condition triggered
 * 4. FEEDBACK - Build improvement suggestions from findings
 * 5. RETRY    - Re-run with feedback appended to prompt
 * 6. REPEAT   - Until pass or max iterations reached
 */

import type { TaskDefinition } from "../types/task.js";
import type { LoopConfig } from "../types/config.js";
import type {
  TaskResult,
  IterationResult,
  StopReason,
} from "../types/result.js";
import type { Executor, ExecutionContext } from "../executor/types.js";
import { evaluate } from "../evaluator/evaluator.js";
import { mergeLoopConfig } from "../config/defaults.js";
import { buildPrompt } from "../utils/prompts.js";
import {
  evaluateStopConditions,
  isSuccessfulStop,
  type StopConditionContext,
} from "./stop-conditions.js";
import { buildFeedbackFromEvaluation } from "./feedback-builder.js";

/** Events emitted during loop execution */
export type LoopEventType =
  | "loop:start"
  | "iteration:start"
  | "iteration:execute"
  | "iteration:evaluate"
  | "iteration:complete"
  | "loop:complete";

/** Loop event data */
export interface LoopEvent {
  type: LoopEventType;
  taskId: string;
  iteration?: number;
  score?: number;
  stopReason?: StopReason;
  message?: string;
}

/** Handler for loop events */
export type LoopEventHandler = (event: LoopEvent) => void;

/** Options for the Ralph Loop */
export interface RalphLoopOptions {
  /** Loop configuration (merged with defaults) */
  loopConfig?: Partial<LoopConfig>;

  /** Base path for resolving prompt files */
  basePath?: string;

  /** Additional context to prepend to prompts */
  additionalContext?: string;

  /** Event handler for loop progress */
  onEvent?: LoopEventHandler;

  /** Execution context overrides */
  executionContext?: Partial<ExecutionContext>;
}

/**
 * Execute the Ralph Loop for a single task
 *
 * @param task - The task to execute
 * @param executor - The executor to use (Copilot or Mock)
 * @param options - Loop options
 * @returns The task result
 */
export async function runRalphLoop(
  task: TaskDefinition,
  executor: Executor,
  options: RalphLoopOptions = {}
): Promise<TaskResult> {
  const startTime = Date.now();

  // Merge loop config with task overrides and defaults
  const loopConfig = mergeLoopConfig({
    ...options.loopConfig,
    ...task.loop,
  });

  const iterations: IterationResult[] = [];
  let bestScore = 0;
  let bestIteration = 0;
  let previousScore: number | undefined;
  let stopReason: StopReason = "max_iterations_reached";
  let lastOutput = "";
  let lastFeedback = "";

  // Emit loop start event
  emitEvent(options.onEvent, {
    type: "loop:start",
    taskId: task.id,
    message: `Starting Ralph Loop for task "${task.name}" (max ${loopConfig.maxIterations} iterations)`,
  });

  // Main iteration loop
  for (let iteration = 1; iteration <= loopConfig.maxIterations; iteration++) {
    const iterationStartTime = Date.now();

    // Emit iteration start event
    emitEvent(options.onEvent, {
      type: "iteration:start",
      taskId: task.id,
      iteration,
      message: `Starting iteration ${iteration}/${loopConfig.maxIterations}`,
    });

    // Build the full prompt for potential logging/debugging
    // The executor builds its own prompt from the task, but we may want
    // to log or track the complete prompt here in the future
    await buildPrompt(task, {
      basePath: options.basePath,
      additionalContext: options.additionalContext,
      feedback: loopConfig.includeFeedback ? lastFeedback : undefined,
      iteration,
      previousScore,
    });

    // Execute via Copilot/Mock
    emitEvent(options.onEvent, {
      type: "iteration:execute",
      taskId: task.id,
      iteration,
      message: "Executing task...",
    });

    const executionResult = await executor.execute(task, {
      ...options.executionContext,
      feedback: loopConfig.includeFeedback ? lastFeedback : undefined,
      iteration,
    });

    lastOutput = executionResult.output;

    // Evaluate the output
    emitEvent(options.onEvent, {
      type: "iteration:evaluate",
      taskId: task.id,
      iteration,
      message: "Evaluating output...",
    });

    const evaluationResult = await evaluate(lastOutput, task.acceptance, {
      cwd: options.basePath,
    });

    const currentScore = evaluationResult.score;

    // Track best score
    if (currentScore > bestScore) {
      bestScore = currentScore;
      bestIteration = iteration;
    }

    // Build feedback for next iteration
    lastFeedback = buildFeedbackFromEvaluation(evaluationResult, {
      score: currentScore,
      targetScore: loopConfig.acceptanceThreshold,
      iteration,
      maxIterations: loopConfig.maxIterations,
      includeCommandOutput: true,
      includeCodeSnippets: true,
    });

    // Record iteration result
    const iterationResult: IterationResult = {
      iteration,
      score: currentScore,
      findings: evaluationResult.findings,
      generatedOutput: lastOutput,
      feedback: lastFeedback,
      durationMs: Date.now() - iterationStartTime,
    };
    iterations.push(iterationResult);

    // Emit iteration complete event
    emitEvent(options.onEvent, {
      type: "iteration:complete",
      taskId: task.id,
      iteration,
      score: currentScore,
      message: `Iteration ${iteration} complete: score ${currentScore}/100`,
    });

    // Check stop conditions
    const stopContext: StopConditionContext = {
      iteration,
      currentScore,
      previousScore,
      bestScore,
      config: loopConfig,
    };

    const stopResult = evaluateStopConditions(stopContext);

    if (stopResult.shouldStop && stopResult.reason) {
      stopReason = stopResult.reason;
      break;
    }

    // Update previous score for next iteration
    previousScore = currentScore;
  }

  // Calculate final results
  const lastIteration = iterations[iterations.length - 1];
  const firstIteration = iterations[0];
  const finalScore = lastIteration?.score ?? 0;
  const firstScore = firstIteration?.score ?? 0;
  const improvement = finalScore - firstScore;
  const passed = isSuccessfulStop(stopReason);
  const converged = passed;

  // Emit loop complete event
  emitEvent(options.onEvent, {
    type: "loop:complete",
    taskId: task.id,
    score: finalScore,
    stopReason,
    message: `Loop complete: ${passed ? "PASSED" : "FAILED"} with score ${finalScore}/100 (${stopReason})`,
  });

  return {
    taskId: task.id,
    taskName: task.name,
    passed,
    finalScore,
    iterations,
    improvement,
    converged,
    bestIteration,
    stopReason,
    totalDurationMs: Date.now() - startTime,
  };
}

/**
 * Helper to emit events if handler is provided
 */
function emitEvent(
  handler: LoopEventHandler | undefined,
  event: LoopEvent
): void {
  if (handler) {
    handler(event);
  }
}

/**
 * RalphLoop class - stateful wrapper around runRalphLoop
 *
 * Use this when you need to run multiple tasks with shared configuration.
 */
export class RalphLoop {
  private executor: Executor;
  private options: RalphLoopOptions;

  constructor(executor: Executor, options: RalphLoopOptions = {}) {
    this.executor = executor;
    this.options = options;
  }

  /**
   * Run a single task through the loop
   */
  async run(task: TaskDefinition): Promise<TaskResult> {
    return runRalphLoop(task, this.executor, this.options);
  }

  /**
   * Run multiple tasks sequentially
   */
  async runAll(tasks: TaskDefinition[]): Promise<TaskResult[]> {
    const results: TaskResult[] = [];
    for (const task of tasks) {
      const result = await this.run(task);
      results.push(result);
    }
    return results;
  }

  /**
   * Update loop options
   */
  setOptions(options: Partial<RalphLoopOptions>): void {
    this.options = {
      ...this.options,
      ...options,
    };
  }

  /**
   * Get current options
   */
  getOptions(): RalphLoopOptions {
    return { ...this.options };
  }
}

/**
 * Create a Ralph Loop instance
 */
export function createRalphLoop(
  executor: Executor,
  options: RalphLoopOptions = {}
): RalphLoop {
  return new RalphLoop(executor, options);
}
