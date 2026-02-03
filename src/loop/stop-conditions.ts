/**
 * Stop condition logic for the Ralph Loop
 *
 * Determines when to stop iterating based on scores and configuration.
 */

import type { StopReason } from "../types/result.js";
import type { LoopConfig } from "../types/config.js";

/** Result of checking stop conditions */
export interface StopConditionResult {
  /** Whether to stop the loop */
  shouldStop: boolean;

  /** Reason for stopping (if shouldStop is true) */
  reason?: StopReason;

  /** Human-readable message explaining the decision */
  message: string;
}

/** Context for evaluating stop conditions */
export interface StopConditionContext {
  /** Current iteration number (1-indexed) */
  iteration: number;

  /** Score from current iteration */
  currentScore: number;

  /** Score from previous iteration (undefined for first iteration) */
  previousScore?: number;

  /** Best score achieved so far */
  bestScore: number;

  /** Loop configuration */
  config: LoopConfig;
}

/**
 * Check if the perfect score condition is met
 */
export function checkPerfectScore(
  score: number,
  earlyStopOnPerfect: boolean
): StopConditionResult {
  if (earlyStopOnPerfect && score === 100) {
    return {
      shouldStop: true,
      reason: "perfect_score",
      message: "Perfect score of 100 achieved",
    };
  }
  return {
    shouldStop: false,
    message: `Score ${score} is not perfect (100)`,
  };
}

/**
 * Check if the quality threshold is met
 */
export function checkQualityThreshold(
  score: number,
  threshold: number
): StopConditionResult {
  if (score >= threshold) {
    return {
      shouldStop: true,
      reason: "quality_threshold_met",
      message: `Score ${score} meets threshold ${threshold}`,
    };
  }
  return {
    shouldStop: false,
    message: `Score ${score} below threshold ${threshold}`,
  };
}

/**
 * Check if max iterations reached
 */
export function checkMaxIterations(
  iteration: number,
  maxIterations: number
): StopConditionResult {
  if (iteration >= maxIterations) {
    return {
      shouldStop: true,
      reason: "max_iterations_reached",
      message: `Reached max iterations (${maxIterations})`,
    };
  }
  return {
    shouldStop: false,
    message: `Iteration ${iteration}/${maxIterations}`,
  };
}

/**
 * Check if there's no improvement between iterations
 */
export function checkNoImprovement(
  currentScore: number,
  previousScore: number | undefined,
  improvementThreshold: number
): StopConditionResult {
  // Can't check improvement on first iteration
  if (previousScore === undefined) {
    return {
      shouldStop: false,
      message: "First iteration, no improvement check",
    };
  }

  const improvement = currentScore - previousScore;

  if (improvement < improvementThreshold && improvement >= 0) {
    return {
      shouldStop: true,
      reason: "no_improvement",
      message: `Improvement ${improvement} below threshold ${improvementThreshold}`,
    };
  }

  return {
    shouldStop: false,
    message: `Improvement ${improvement} meets threshold ${improvementThreshold}`,
  };
}

/**
 * Check if score regressed from previous iteration
 */
export function checkScoreRegression(
  currentScore: number,
  previousScore: number | undefined
): StopConditionResult {
  // Can't check regression on first iteration
  if (previousScore === undefined) {
    return {
      shouldStop: false,
      message: "First iteration, no regression check",
    };
  }

  if (currentScore < previousScore) {
    return {
      shouldStop: true,
      reason: "score_regression",
      message: `Score regressed from ${previousScore} to ${currentScore}`,
    };
  }

  return {
    shouldStop: false,
    message: `Score ${currentScore} did not regress from ${previousScore}`,
  };
}

/**
 * Evaluate all stop conditions and return the result
 *
 * Checks conditions in order of priority:
 * 1. Perfect score (immediate stop)
 * 2. Quality threshold met (success)
 * 3. Max iterations reached (failure)
 * 4. Score regression (failure)
 * 5. No improvement (failure)
 *
 * @param context - The stop condition context
 * @returns The stop condition result
 */
export function evaluateStopConditions(
  context: StopConditionContext
): StopConditionResult {
  const { iteration, currentScore, previousScore, config } = context;

  // 1. Check for perfect score
  const perfectCheck = checkPerfectScore(
    currentScore,
    config.earlyStopOnPerfect
  );
  if (perfectCheck.shouldStop) {
    return perfectCheck;
  }

  // 2. Check if quality threshold is met
  const thresholdCheck = checkQualityThreshold(
    currentScore,
    config.acceptanceThreshold
  );
  if (thresholdCheck.shouldStop) {
    return thresholdCheck;
  }

  // 3. Check max iterations (this would stop AFTER the check, not before)
  const maxIterCheck = checkMaxIterations(iteration, config.maxIterations);
  if (maxIterCheck.shouldStop) {
    return maxIterCheck;
  }

  // 4. Check for score regression
  const regressionCheck = checkScoreRegression(currentScore, previousScore);
  if (regressionCheck.shouldStop) {
    return regressionCheck;
  }

  // 5. Check for no improvement
  const improvementCheck = checkNoImprovement(
    currentScore,
    previousScore,
    config.improvementThreshold
  );
  if (improvementCheck.shouldStop) {
    return improvementCheck;
  }

  // Continue iterating
  return {
    shouldStop: false,
    message: `Continuing: score ${currentScore}, iteration ${iteration}/${config.maxIterations}`,
  };
}

/**
 * Determine if a stop reason indicates success
 */
export function isSuccessfulStop(reason: StopReason): boolean {
  return reason === "quality_threshold_met" || reason === "perfect_score";
}

/**
 * Get a human-readable description for a stop reason
 */
export function getStopReasonDescription(reason: StopReason): string {
  switch (reason) {
    case "quality_threshold_met":
      return "Quality threshold was met";
    case "perfect_score":
      return "Perfect score achieved";
    case "max_iterations_reached":
      return "Maximum iterations reached";
    case "no_improvement":
      return "No significant improvement between iterations";
    case "score_regression":
      return "Score decreased from previous iteration";
    default:
      return "Unknown stop reason";
  }
}
