/**
 * Evaluator Module
 *
 * Evaluates task output against acceptance criteria to produce a score.
 * Supports pattern matching, command execution, and criteria file parsing.
 *
 * @packageDocumentation
 * @module evaluator
 *
 * @example
 * ```typescript
 * import { Evaluator, evaluate } from 'ralphy/evaluator';
 *
 * // Quick evaluation
 * const result = await evaluate(output, acceptanceCriteria);
 * console.log(`Score: ${result.score}/100`);
 *
 * // Full evaluator with options
 * const evaluator = new Evaluator({ workDir: './project' });
 * const result = await evaluator.evaluate(output, criteria);
 * ```
 */

// Main evaluator
export { Evaluator, evaluate } from "./evaluator.js";
export type { EvaluatorOptions, ScoringWeights } from "./evaluator.js";

// Pattern matching
export {
  matchPatterns,
  patternMatches,
  validatePatterns,
  PatternError,
} from "./pattern-matcher.js";
export type {
  PatternMatchResult,
  PatternMatchOptions,
} from "./pattern-matcher.js";

// Command runner
export {
  runCommand,
  runValidationCommand,
  runValidationCommands,
  calculateCommandScore,
} from "./command-runner.js";
export type { CommandRunnerOptions } from "./command-runner.js";

// Criteria loader
export {
  loadCriteriaFile,
  parseCriteriaContent,
  evaluateCriteria,
} from "./criteria-loader.js";
export type {
  Criterion,
  CriteriaLoadResult,
  CriteriaEvalResult,
} from "./criteria-loader.js";
