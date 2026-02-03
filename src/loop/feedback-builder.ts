/**
 * Feedback builder for the Ralph Loop
 *
 * Generates LLM-actionable feedback from evaluation findings
 * to guide improvement in subsequent iterations.
 */

import type { Finding, EvaluationResult, CommandResult } from "../types/result.js";

/** Options for building feedback */
export interface FeedbackOptions {
  /** Current score */
  score: number;

  /** Target score to achieve */
  targetScore: number;

  /** Current iteration number */
  iteration: number;

  /** Maximum iterations allowed */
  maxIterations: number;

  /** Include detailed command output */
  includeCommandOutput?: boolean;

  /** Include code snippets from findings */
  includeCodeSnippets?: boolean;
}

/**
 * Build feedback content from evaluation result
 *
 * Creates a structured feedback section that can be appended
 * to prompts for retry iterations.
 *
 * @param evaluation - The evaluation result
 * @param options - Feedback options
 * @returns Formatted feedback string
 */
export function buildFeedbackFromEvaluation(
  evaluation: EvaluationResult,
  options: FeedbackOptions
): string {
  const lines: string[] = [];

  // Header
  lines.push("## Feedback from Previous Attempt");
  lines.push("");
  lines.push(
    `Your previous attempt (iteration ${options.iteration}/${options.maxIterations}) scored **${options.score}/100**.`
  );
  lines.push(`Target score is **${options.targetScore}**.`);
  lines.push("");

  // Calculate how many points needed
  const pointsNeeded = options.targetScore - options.score;
  if (pointsNeeded > 0) {
    lines.push(`You need **${pointsNeeded} more points** to pass.`);
    lines.push("");
  }

  lines.push("Please address the following issues:");
  lines.push("");

  // Group findings by severity
  const errors = evaluation.findings.filter((f) => f.severity === "error");
  const warnings = evaluation.findings.filter((f) => f.severity === "warning");
  const infos = evaluation.findings.filter((f) => f.severity === "info");

  // Add errors (must fix)
  if (errors.length > 0) {
    lines.push("### ERRORS (Must Fix)");
    lines.push("");
    for (const finding of errors) {
      lines.push(formatFinding(finding, options.includeCodeSnippets));
    }
    lines.push("");
  }

  // Add warnings (should fix)
  if (warnings.length > 0) {
    lines.push("### WARNINGS (Should Fix)");
    lines.push("");
    for (const finding of warnings) {
      lines.push(formatFinding(finding, options.includeCodeSnippets));
    }
    lines.push("");
  }

  // Add info (optional fixes)
  if (infos.length > 0) {
    lines.push("### INFO");
    lines.push("");
    for (const finding of infos) {
      lines.push(formatFinding(finding, false));
    }
    lines.push("");
  }

  // Add incorrect patterns detected
  if (evaluation.matchedIncorrect.length > 0) {
    lines.push("### INCORRECT PATTERNS DETECTED");
    lines.push("");
    for (const pattern of evaluation.matchedIncorrect) {
      lines.push(`- Found forbidden pattern: \`${pattern}\``);
    }
    lines.push("");
  }

  // Add failed command results
  const failedCommands = evaluation.commandResults.filter((r) => !r.passed);
  if (failedCommands.length > 0) {
    lines.push("### FAILED COMMANDS");
    lines.push("");
    for (const cmd of failedCommands) {
      lines.push(formatCommandResult(cmd, options.includeCommandOutput));
    }
    lines.push("");
  }

  // Add summary of what's working
  if (evaluation.matchedCorrect.length > 0) {
    lines.push("### WHAT'S WORKING");
    lines.push("");
    lines.push(
      `${evaluation.matchedCorrect.length} expected pattern(s) were found correctly.`
    );
    lines.push("");
  }

  // Closing instruction
  lines.push("---");
  lines.push("");
  lines.push(
    "Generate improved code that fixes these issues while maintaining the original requirements."
  );
  lines.push(
    "Focus on the ERRORS first as they have the highest impact on your score."
  );

  return lines.join("\n");
}

/**
 * Format a single finding for feedback
 */
function formatFinding(finding: Finding, includeCodeSnippet = true): string {
  const parts: string[] = [];

  // Main finding line
  parts.push(`- **[${finding.rule}]** ${finding.message}`);

  // Add suggestion if present
  if (finding.suggestion) {
    parts.push(`  - SUGGESTION: ${finding.suggestion}`);
  }

  // Add code snippet if present and requested
  if (includeCodeSnippet && finding.codeSnippet) {
    const snippet = finding.codeSnippet.length > 100
      ? finding.codeSnippet.substring(0, 100) + "..."
      : finding.codeSnippet;
    parts.push(`  - CODE: \`${snippet}\``);
  }

  return parts.join("\n");
}

/**
 * Format a command result for feedback
 */
function formatCommandResult(
  result: CommandResult,
  includeOutput = false
): string {
  const parts: string[] = [];

  parts.push(`- **Command:** \`${result.command}\``);
  parts.push(`  - Exit code: ${result.exitCode} (expected: 0)`);

  if (includeOutput) {
    if (result.stderr && result.stderr.trim()) {
      const stderr = result.stderr.length > 200
        ? result.stderr.substring(0, 200) + "..."
        : result.stderr;
      parts.push(`  - Error output: ${stderr}`);
    }
    if (result.stdout && result.stdout.trim()) {
      const stdout = result.stdout.length > 200
        ? result.stdout.substring(0, 200) + "..."
        : result.stdout;
      parts.push(`  - Output: ${stdout}`);
    }
  }

  return parts.join("\n");
}

/**
 * Build simple feedback from findings only
 *
 * Use this when you don't have a full EvaluationResult.
 *
 * @param findings - Array of findings
 * @param score - Current score
 * @param targetScore - Target score
 * @returns Formatted feedback string
 */
export function buildFeedbackFromFindings(
  findings: Finding[],
  score: number,
  targetScore: number
): string {
  const lines: string[] = [];

  lines.push("## Feedback from Previous Attempt");
  lines.push("");
  lines.push(
    `Your previous attempt scored **${score}/100**. Target score is **${targetScore}**.`
  );
  lines.push("");
  lines.push("Please address the following issues:");
  lines.push("");

  // Group findings by severity
  const errors = findings.filter((f) => f.severity === "error");
  const warnings = findings.filter((f) => f.severity === "warning");
  const infos = findings.filter((f) => f.severity === "info");

  if (errors.length > 0) {
    lines.push("### ERRORS (Must Fix)");
    lines.push("");
    for (const finding of errors) {
      lines.push(formatFinding(finding, true));
    }
    lines.push("");
  }

  if (warnings.length > 0) {
    lines.push("### WARNINGS (Should Fix)");
    lines.push("");
    for (const finding of warnings) {
      lines.push(formatFinding(finding, true));
    }
    lines.push("");
  }

  if (infos.length > 0) {
    lines.push("### INFO");
    lines.push("");
    for (const finding of infos) {
      lines.push(formatFinding(finding, false));
    }
    lines.push("");
  }

  lines.push("---");
  lines.push("");
  lines.push(
    "Generate improved code that fixes these issues while maintaining the original requirements."
  );

  return lines.join("\n");
}

/**
 * Estimate impact of findings on score
 *
 * Helps prioritize which findings to address first.
 */
export function estimateFindingImpact(finding: Finding): number {
  switch (finding.severity) {
    case "error":
      return 20; // Error deducts 20 points
    case "warning":
      return 5; // Warning deducts 5 points
    case "info":
      return 0; // Info is informational only
    default:
      return 0;
  }
}

/**
 * Sort findings by impact (highest first)
 */
export function sortFindingsByImpact(findings: Finding[]): Finding[] {
  return [...findings].sort((a, b) => {
    const impactA = estimateFindingImpact(a);
    const impactB = estimateFindingImpact(b);
    return impactB - impactA;
  });
}

/**
 * Get prioritized suggestions for improvement
 */
export function getPrioritizedSuggestions(
  evaluation: EvaluationResult,
  maxSuggestions = 5
): string[] {
  const suggestions: string[] = [];

  // Sort findings by impact
  const sorted = sortFindingsByImpact(evaluation.findings);

  // Extract suggestions from top findings
  for (const finding of sorted) {
    if (suggestions.length >= maxSuggestions) break;

    if (finding.suggestion) {
      suggestions.push(finding.suggestion);
    } else {
      // Generate a suggestion from the message
      suggestions.push(`Fix: ${finding.message}`);
    }
  }

  // Add suggestions from failed commands
  for (const cmd of evaluation.commandResults) {
    if (suggestions.length >= maxSuggestions) break;

    if (!cmd.passed) {
      suggestions.push(`Fix command failure: ${cmd.command}`);
    }
  }

  return suggestions;
}
