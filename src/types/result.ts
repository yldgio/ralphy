/**
 * Result types for Ralphy evaluation and execution
 */

/** Why the Ralph Loop stopped */
export type StopReason =
  | "quality_threshold_met" // Score >= acceptanceThreshold
  | "perfect_score" // Score = 100
  | "max_iterations_reached" // Hit maxIterations limit
  | "no_improvement" // Improvement < improvementThreshold
  | "score_regression"; // Score decreased from previous

/** Severity level for findings */
export type FindingSeverity = "error" | "warning" | "info";

/** Source of a finding */
export type FindingSource = "pattern" | "command" | "criteria-file";

/** A finding from evaluation */
export interface Finding {
  /** Severity level */
  severity: FindingSeverity;

  /** Source of finding */
  source: FindingSource;

  /** Rule identifier */
  rule: string;

  /** Human-readable message */
  message: string;

  /** Suggestion for fixing */
  suggestion?: string;

  /** Relevant code snippet */
  codeSnippet?: string;
}

/** Result from a command execution */
export interface CommandResult {
  /** Command that was run */
  command: string;

  /** Exit code returned */
  exitCode: number;

  /** Standard output */
  stdout: string;

  /** Standard error */
  stderr: string;

  /** Whether command passed */
  passed: boolean;

  /** Duration in milliseconds */
  duration: number;
}

/** Result from evaluation */
export interface EvaluationResult {
  /** Score from 0-100 */
  score: number;

  /** Whether all error-severity findings are resolved */
  passed: boolean;

  /** All findings from evaluation */
  findings: Finding[];

  /** Patterns that matched correctly */
  matchedCorrect: string[];

  /** Patterns that matched incorrectly (anti-patterns found) */
  matchedIncorrect: string[];

  /** Results from command executions */
  commandResults: CommandResult[];
}

/** Result from a single iteration of the Ralph Loop */
export interface IterationResult {
  /** Iteration number (1-indexed) */
  iteration: number;

  /** Score from evaluation (0-100) */
  score: number;

  /** Findings from evaluation */
  findings: Finding[];

  /** Generated output from Copilot */
  generatedOutput: string;

  /** Feedback provided for next iteration */
  feedback: string;

  /** Duration of this iteration */
  durationMs: number;
}

/** Final result for a task */
export interface TaskResult {
  /** Task identifier */
  taskId: string;

  /** Task name */
  taskName: string;

  /** Whether task passed acceptance criteria */
  passed: boolean;

  /** Final score achieved */
  finalScore: number;

  /** All iteration results */
  iterations: IterationResult[];

  /** Score improvement from first to last iteration */
  improvement: number;

  /** Whether quality threshold was met */
  converged: boolean;

  /** Which iteration had the best score */
  bestIteration: number;

  /** Why the loop stopped */
  stopReason: StopReason;

  /** Total duration in milliseconds */
  totalDurationMs: number;
}

/** Persisted progress state */
export interface ProgressState {
  /** Path to the config file */
  configPath: string;

  /** Hash of the config for change detection */
  configHash: string;

  /** When the run started */
  startedAt: string;

  /** When last updated */
  updatedAt: string;

  /** IDs of completed tasks */
  completedTasks: string[];

  /** IDs of failed tasks */
  failedTasks: string[];

  /** Results for each task */
  taskResults: Record<string, TaskResultSummary>;
}

/** Summary of task result for persistence */
export interface TaskResultSummary {
  /** Task identifier */
  taskId: string;

  /** Final status */
  status: "completed" | "failed";

  /** Final score achieved */
  score: number;

  /** Number of iterations run */
  iterations: number;

  /** Why the loop stopped */
  stopReason: StopReason;

  /** When the task completed */
  completedAt: string;
}
