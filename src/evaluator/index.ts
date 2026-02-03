/**
 * Evaluator module exports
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
