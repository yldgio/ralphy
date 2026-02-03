/**
 * Loop Module
 *
 * Core Ralph Loop implementation with stop conditions and feedback generation.
 *
 * @example
 * ```typescript
 * import { runRalphLoop, RalphLoop, createRalphLoop } from './loop';
 *
 * // Run a single task
 * const result = await runRalphLoop(task, executor, options);
 *
 * // Or use the class-based API
 * const loop = createRalphLoop(executor, options);
 * const results = await loop.runAll(tasks);
 * ```
 */

// Stop conditions
export {
  checkPerfectScore,
  checkQualityThreshold,
  checkMaxIterations,
  checkNoImprovement,
  checkScoreRegression,
  evaluateStopConditions,
  isSuccessfulStop,
  getStopReasonDescription,
  type StopConditionResult,
  type StopConditionContext,
} from "./stop-conditions.js";

// Feedback builder
export {
  buildFeedbackFromEvaluation,
  buildFeedbackFromFindings,
  estimateFindingImpact,
  sortFindingsByImpact,
  getPrioritizedSuggestions,
  type FeedbackOptions,
} from "./feedback-builder.js";

// Ralph Loop
export {
  runRalphLoop,
  RalphLoop,
  createRalphLoop,
  type LoopEventType,
  type LoopEvent,
  type LoopEventHandler,
  type RalphLoopOptions,
} from "./ralph-loop.js";
