/**
 * Main evaluator orchestrating pattern matching, command execution, and criteria files
 */

import type { AcceptanceCriteria, ValidationCommand } from "../types/task.js";
import type { EvaluationResult, Finding, CommandResult } from "../types/result.js";
import { matchPatterns, PatternMatchResult } from "./pattern-matcher.js";
import {
  runValidationCommands,
  calculateCommandScore,
  CommandRunnerOptions,
} from "./command-runner.js";
import {
  loadCriteriaFile,
  evaluateCriteria,
  type CriteriaEvalResult,
} from "./criteria-loader.js";

/** Options for evaluation */
export interface EvaluatorOptions {
  /** Working directory for commands */
  cwd?: string;

  /** Timeout for commands in milliseconds */
  commandTimeout?: number;

  /** Content to evaluate (if not reading from files) */
  content?: string;

  /** Files to read and evaluate */
  files?: string[];
}

/** Scoring weights configuration */
export interface ScoringWeights {
  /** Weight for command results (0-1, default: 0.3) */
  commands: number;

  /** Weight for pattern results (0-1, default: 0.7) */
  patterns: number;
}

const DEFAULT_SCORING_WEIGHTS: ScoringWeights = {
  commands: 0.3,
  patterns: 0.7,
};

/** Deductions and bonuses for scoring */
const SCORING_CONFIG = {
  /** Deduction per error finding */
  errorDeduction: 20,

  /** Deduction per warning finding */
  warningDeduction: 5,

  /** Deduction per incorrect pattern found */
  incorrectPatternDeduction: 15,

  /** Bonus per correct pattern matched */
  correctPatternBonus: 5,
};

/**
 * Main evaluator class that orchestrates all evaluation strategies
 */
export class Evaluator {
  private options: EvaluatorOptions;
  private scoringWeights: ScoringWeights;

  constructor(
    options: EvaluatorOptions = {},
    scoringWeights: ScoringWeights = DEFAULT_SCORING_WEIGHTS
  ) {
    this.options = options;
    this.scoringWeights = scoringWeights;
  }

  /**
   * Evaluate content against acceptance criteria
   */
  async evaluate(
    content: string,
    criteria: AcceptanceCriteria
  ): Promise<EvaluationResult> {
    const allFindings: Finding[] = [];
    const commandResults: CommandResult[] = [];
    let matchedCorrect: string[] = [];
    let matchedIncorrect: string[] = [];

    // 1. Pattern matching
    const patternResult = this.evaluatePatterns(content, criteria);
    allFindings.push(...patternResult.findings);
    matchedCorrect.push(...patternResult.matchedExpected);
    matchedIncorrect.push(...patternResult.matchedForbidden);

    // 2. Command execution
    if (criteria.commands && criteria.commands.length > 0) {
      const commandRunnerOptions: CommandRunnerOptions = {
        cwd: this.options.cwd,
        timeout: this.options.commandTimeout,
      };

      const cmdResult = await runValidationCommands(
        criteria.commands,
        commandRunnerOptions
      );

      commandResults.push(...cmdResult.results);
      allFindings.push(...cmdResult.findings);
    }

    // 3. Criteria file evaluation
    if (criteria.criteriaFile) {
      const criteriaFileResult = await this.evaluateCriteriaFile(
        content,
        criteria.criteriaFile
      );

      allFindings.push(...criteriaFileResult.findings);
      matchedCorrect.push(
        ...criteriaFileResult.matchedCorrect.map((id) => `criteria:${id}`)
      );
      matchedIncorrect.push(
        ...criteriaFileResult.matchedIncorrect.map((id) => `criteria:${id}`)
      );
    }

    // 4. Calculate score
    const score = this.calculateScore(
      patternResult,
      criteria.commands ?? [],
      commandResults,
      allFindings,
      matchedCorrect.length,
      matchedIncorrect.length
    );

    // 5. Determine if passed (no error-level findings)
    const hasErrors = allFindings.some((f) => f.severity === "error");
    const passed = !hasErrors && score >= 80; // Default threshold, can be overridden

    return {
      score,
      passed,
      findings: allFindings,
      matchedCorrect,
      matchedIncorrect,
      commandResults,
    };
  }

  /**
   * Evaluate patterns from acceptance criteria
   */
  private evaluatePatterns(
    content: string,
    criteria: AcceptanceCriteria
  ): PatternMatchResult {
    return matchPatterns(
      content,
      criteria.expectedPatterns ?? [],
      criteria.forbiddenPatterns ?? []
    );
  }

  /**
   * Load and evaluate criteria file
   */
  private async evaluateCriteriaFile(
    content: string,
    criteriaFilePath: string
  ): Promise<CriteriaEvalResult> {
    const criteriaResult = await loadCriteriaFile(criteriaFilePath);
    return evaluateCriteria(content, criteriaResult);
  }

  /**
   * Calculate the final score
   *
   * Score Calculation:
   * ─────────────────
   * Base Score: 100
   *
   * Deductions:
   *   - Error findings:      -20 each
   *   - Warning findings:    -5 each
   *   - Incorrect patterns:  -15 each
   *
   * Bonuses:
   *   - Correct patterns:    +5 each
   *
   * Command Scoring (30% weight):
   *   - (passed commands / total commands) × 30
   *
   * Final Score = max(0, min(100, calculated))
   */
  private calculateScore(
    _patternResult: PatternMatchResult,
    commands: ValidationCommand[],
    commandResults: CommandResult[],
    findings: Finding[],
    correctPatternsCount: number,
    incorrectPatternsCount: number
  ): number {
    const { commands: cmdWeight, patterns: patternWeight } = this.scoringWeights;

    // Calculate pattern-based score
    let patternScore = 100;

    // Deductions for findings
    for (const finding of findings) {
      if (finding.source === "pattern" || finding.source === "criteria-file") {
        if (finding.severity === "error") {
          patternScore -= SCORING_CONFIG.errorDeduction;
        } else if (finding.severity === "warning") {
          patternScore -= SCORING_CONFIG.warningDeduction;
        }
      }
    }

    // Deduction for incorrect patterns
    patternScore -= incorrectPatternsCount * SCORING_CONFIG.incorrectPatternDeduction;

    // Bonus for correct patterns
    patternScore += correctPatternsCount * SCORING_CONFIG.correctPatternBonus;

    // Calculate command score
    const commandScore = calculateCommandScore(commands, commandResults);

    // Weighted combination
    let finalScore: number;

    if (commands.length === 0) {
      // No commands, use only pattern score
      finalScore = patternScore;
    } else {
      finalScore = patternScore * patternWeight + commandScore * cmdWeight;
    }

    // Clamp to 0-100
    return Math.max(0, Math.min(100, Math.round(finalScore)));
  }
}

/**
 * Convenience function to evaluate content
 */
export async function evaluate(
  content: string,
  criteria: AcceptanceCriteria,
  options: EvaluatorOptions = {}
): Promise<EvaluationResult> {
  const evaluator = new Evaluator(options);
  return evaluator.evaluate(content, criteria);
}
