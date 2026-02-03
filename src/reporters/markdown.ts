/**
 * Markdown Reporter - Generate Markdown reports
 *
 * Creates structured Markdown reports for task execution results.
 */

import { writeFile } from "node:fs/promises";
import type { TaskResult, Finding } from "../types/result.js";
import type { Reporter, ReporterEvent, ReporterOptions } from "./types.js";
import { calculateRunSummary, formatDuration } from "./types.js";

/**
 * Markdown Reporter
 *
 * Generates Markdown-formatted reports for documentation and sharing.
 */
export class MarkdownReporter implements Reporter {
  private readonly options: ReporterOptions;

  constructor(options: ReporterOptions = {}) {
    this.options = options;
  }

  /**
   * Handle events - Markdown reporter doesn't output during execution
   */
  onEvent(_event: ReporterEvent): void {
    // Markdown reporter only generates final report
  }

  /**
   * Generate a Markdown report
   */
  generateReport(results: TaskResult[]): string {
    const summary = calculateRunSummary(results);
    const lines: string[] = [];
    const timestamp = new Date().toISOString();

    // Header
    lines.push("# Ralphy Run Report");
    lines.push("");
    lines.push(`> Generated: ${timestamp}`);
    lines.push("");

    // Summary section
    lines.push("## Summary");
    lines.push("");
    lines.push("| Metric | Value |");
    lines.push("|--------|-------|");
    lines.push(`| Total Tasks | ${summary.total} |`);
    lines.push(`| Passed | ${summary.passed} |`);
    lines.push(`| Failed | ${summary.failed} |`);
    lines.push(`| Average Score | ${summary.averageScore.toFixed(1)}/100 |`);
    lines.push(`| Total Iterations | ${summary.totalIterations} |`);
    lines.push(`| Duration | ${formatDuration(summary.totalDuration)} |`);
    lines.push("");

    // Pass/Fail status
    if (summary.failed === 0) {
      lines.push("✅ **All tasks passed!**");
    } else {
      lines.push(`❌ **${summary.failed} task(s) failed**`);
    }
    lines.push("");

    // Task Results table
    lines.push("## Task Results");
    lines.push("");
    lines.push("| Status | Task | Score | Iterations | Stop Reason | Duration |");
    lines.push("|--------|------|-------|------------|-------------|----------|");

    for (const result of results) {
      const status = result.passed ? "✅" : "❌";
      const name = escapeMarkdown(result.taskName);
      const score = `${result.finalScore}/100`;
      const iterations = result.iterations.length.toString();
      const stopReason = formatStopReason(result.stopReason);
      const duration = formatDuration(result.totalDurationMs);

      lines.push(
        `| ${status} | ${name} | ${score} | ${iterations} | ${stopReason} | ${duration} |`
      );
    }
    lines.push("");

    // Detailed results for failed tasks
    const failedResults = results.filter((r) => !r.passed);
    if (failedResults.length > 0) {
      lines.push("## Failed Task Details");
      lines.push("");

      for (const result of failedResults) {
        lines.push(`### ${escapeMarkdown(result.taskName)}`);
        lines.push("");
        lines.push(`- **Task ID:** \`${result.taskId}\``);
        lines.push(`- **Final Score:** ${result.finalScore}/100`);
        lines.push(`- **Stop Reason:** ${formatStopReason(result.stopReason)}`);
        lines.push(`- **Iterations:** ${result.iterations.length}`);
        lines.push("");

        // Last iteration findings
        const lastIteration = result.iterations[result.iterations.length - 1];
        if (lastIteration && lastIteration.findings.length > 0) {
          lines.push("#### Findings");
          lines.push("");

          const errors = lastIteration.findings.filter(
            (f) => f.severity === "error"
          );
          const warnings = lastIteration.findings.filter(
            (f) => f.severity === "warning"
          );

          if (errors.length > 0) {
            lines.push("**Errors:**");
            for (const finding of errors) {
              lines.push(`- ${formatFindingMarkdown(finding)}`);
            }
            lines.push("");
          }

          if (warnings.length > 0) {
            lines.push("**Warnings:**");
            for (const warning of warnings) {
              lines.push(`- ${formatFindingMarkdown(warning)}`);
            }
            lines.push("");
          }
        }
      }
    }

    // Detailed results for all tasks (verbose mode)
    if (this.options.verbose) {
      lines.push("## All Task Details");
      lines.push("");

      for (const result of results) {
        lines.push(`### ${escapeMarkdown(result.taskName)}`);
        lines.push("");
        lines.push(`- **Task ID:** \`${result.taskId}\``);
        lines.push(`- **Status:** ${result.passed ? "Passed" : "Failed"}`);
        lines.push(`- **Final Score:** ${result.finalScore}/100`);
        lines.push(`- **Best Score:** ${Math.max(...result.iterations.map((i) => i.score))}/100`);
        lines.push(`- **Best Iteration:** ${result.bestIteration}`);
        lines.push(`- **Improvement:** ${result.improvement > 0 ? "+" : ""}${result.improvement} points`);
        lines.push(`- **Stop Reason:** ${formatStopReason(result.stopReason)}`);
        lines.push("");

        // Iteration history
        lines.push("#### Iteration History");
        lines.push("");
        lines.push("| Iteration | Score | Duration | Findings |");
        lines.push("|-----------|-------|----------|----------|");

        for (const iter of result.iterations) {
          const errors = iter.findings.filter((f) => f.severity === "error").length;
          const warnings = iter.findings.filter((f) => f.severity === "warning").length;
          const findingsText = `${errors} errors, ${warnings} warnings`;

          lines.push(
            `| ${iter.iteration} | ${iter.score}/100 | ${formatDuration(iter.durationMs)} | ${findingsText} |`
          );
        }
        lines.push("");
      }
    }

    // Footer
    lines.push("---");
    lines.push("");
    lines.push("*Report generated by [Ralphy](https://github.com/anthropics/ralphy)*");
    lines.push("");

    return lines.join("\n");
  }

  /**
   * Write the report to file or stdout
   */
  async writeReport(results: TaskResult[], outputPath?: string): Promise<void> {
    const report = this.generateReport(results);

    if (outputPath) {
      await writeFile(outputPath, report, "utf-8");
    } else {
      // Write to stdout if no path provided
      process.stdout.write(report);
    }
  }
}

/**
 * Escape special Markdown characters
 */
function escapeMarkdown(text: string): string {
  return text.replace(/([\\`*_{}[\]()#+\-.!|])/g, "\\$1");
}

/**
 * Format a stop reason for display
 */
function formatStopReason(reason: string): string {
  const reasonMap: Record<string, string> = {
    quality_threshold_met: "Threshold Met",
    perfect_score: "Perfect Score",
    max_iterations_reached: "Max Iterations",
    no_improvement: "No Improvement",
    score_regression: "Score Regression",
  };
  return reasonMap[reason] ?? reason;
}

/**
 * Format a finding for Markdown
 */
function formatFindingMarkdown(finding: Finding): string {
  let text = `**[${finding.rule}]** ${escapeMarkdown(finding.message)}`;
  if (finding.suggestion) {
    text += ` → ${escapeMarkdown(finding.suggestion)}`;
  }
  return text;
}

/**
 * Create a Markdown reporter
 */
export function createMarkdownReporter(
  options?: ReporterOptions
): MarkdownReporter {
  return new MarkdownReporter(options);
}
