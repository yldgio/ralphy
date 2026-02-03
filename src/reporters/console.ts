/**
 * Console Reporter - CLI output with chalk
 *
 * Provides colored, formatted output for terminal display.
 */

import { writeFile } from "node:fs/promises";
import chalk from "chalk";
import type { TaskResult } from "../types/result.js";
import type {
  Reporter,
  ReporterEvent,
  ReporterOptions,
  RunSummary,
} from "./types.js";
import { calculateRunSummary, formatDuration, formatFinding } from "./types.js";

/** Default options for console reporter */
const DEFAULT_OPTIONS: Required<ReporterOptions> = {
  verbose: false,
  color: true,
  stream: process.stdout,
};

/**
 * Console Reporter
 *
 * Outputs colored, formatted progress and results to the terminal.
 */
export class ConsoleReporter implements Reporter {
  private readonly options: Required<ReporterOptions>;
  private skippedCount = 0;

  constructor(options: ReporterOptions = {}) {
    this.options = { ...DEFAULT_OPTIONS, ...options };

    // Disable chalk if color is disabled
    if (!this.options.color) {
      chalk.level = 0;
    }
  }

  /**
   * Handle events from the runner
   */
  onEvent(event: ReporterEvent): void {
    switch (event.type) {
      case "run:start":
        this.onRunStart(event);
        break;
      case "run:complete":
        this.onRunComplete(event);
        break;
      case "task:start":
        this.onTaskStart(event);
        break;
      case "task:complete":
        this.onTaskComplete(event);
        break;
      case "task:skip":
        this.onTaskSkip(event);
        break;
      case "iteration:start":
        this.onIterationStart(event);
        break;
      case "iteration:complete":
        this.onIterationComplete(event);
        break;
      case "validation:start":
        this.onValidationStart(event);
        break;
      case "validation:complete":
        this.onValidationComplete(event);
        break;
      case "error":
        this.onError(event);
        break;
    }
  }

  /**
   * Generate a text summary report
   */
  generateReport(results: TaskResult[]): string {
    const summary = calculateRunSummary(results);
    const lines: string[] = [];

    lines.push("");
    lines.push("═".repeat(60));
    lines.push("  RALPH LOOP RUN SUMMARY");
    lines.push("═".repeat(60));
    lines.push("");

    // Overall stats
    lines.push(this.formatSummaryStats(summary));
    lines.push("");

    // Individual task results
    lines.push("─".repeat(60));
    lines.push("  TASK RESULTS");
    lines.push("─".repeat(60));

    for (const result of results) {
      lines.push(this.formatTaskResult(result));
    }

    lines.push("");
    lines.push("═".repeat(60));

    return lines.join("\n");
  }

  /**
   * Write the final report to file or stdout
   */
  async writeReport(results: TaskResult[], outputPath?: string): Promise<void> {
    const report = this.generateReport(results);

    if (outputPath) {
      await writeFile(outputPath, report, "utf-8");
      this.writeLine(chalk.gray(`Report written to ${outputPath}`));
    } else {
      this.writeLine(report);
    }
  }

  // Event handlers

  private onRunStart(event: Extract<ReporterEvent, { type: "run:start" }>): void {
    this.writeLine("");
    this.writeLine(chalk.bold.cyan("🚀 Starting Ralphy Run"));
    this.writeLine(chalk.gray("─".repeat(40)));

    const taskText = event.taskCount === 1 ? "task" : "tasks";
    this.writeLine(`   ${chalk.white("Tasks:")} ${event.taskCount} ${taskText}`);

    if (event.resuming) {
      this.writeLine(`   ${chalk.yellow("⟳ Resuming from previous run")}`);
    }

    this.writeLine("");
  }

  private onRunComplete(event: Extract<ReporterEvent, { type: "run:complete" }>): void {
    const summary = calculateRunSummary(event.results);
    summary.skipped = this.skippedCount;

    this.writeLine("");
    this.writeLine(chalk.bold.cyan("📊 Run Complete"));
    this.writeLine(chalk.gray("─".repeat(40)));
    this.writeLine(this.formatSummaryStats(summary));
    this.writeLine(`   ${chalk.gray("Duration:")} ${formatDuration(event.totalDuration)}`);
    this.writeLine("");

    if (summary.failed === 0) {
      this.writeLine(chalk.bold.green("✅ All tasks passed!"));
    } else {
      this.writeLine(
        chalk.bold.red(`❌ ${summary.failed} task(s) failed`)
      );
    }

    this.writeLine("");
  }

  private onTaskStart(event: Extract<ReporterEvent, { type: "task:start" }>): void {
    const progress = `[${event.taskIndex + 1}/${event.totalTasks}]`;
    this.writeLine(
      `${chalk.blue(progress)} ${chalk.bold(event.task.name)} ${chalk.gray("starting...")}`
    );
  }

  private onTaskComplete(event: Extract<ReporterEvent, { type: "task:complete" }>): void {
    const { result } = event;
    const progress = `[${event.taskIndex + 1}/${event.totalTasks}]`;

    const statusIcon = result.passed
      ? chalk.green("✓")
      : chalk.red("✗");

    const scoreColor = result.finalScore >= 80
      ? chalk.green
      : result.finalScore >= 60
        ? chalk.yellow
        : chalk.red;

    const iterInfo = `${result.iterations.length} iter`;
    const scoreInfo = scoreColor(`${result.finalScore}/100`);
    const duration = chalk.gray(formatDuration(result.totalDurationMs));

    this.writeLine(
      `${chalk.blue(progress)} ${statusIcon} ${chalk.bold(event.task.name)} ` +
      `${scoreInfo} (${iterInfo}) ${duration}`
    );

    if (this.options.verbose && !result.passed) {
      // Show findings for failed tasks in verbose mode
      const lastIteration = result.iterations[result.iterations.length - 1];
      if (lastIteration) {
        const errors = lastIteration.findings.filter((f) => f.severity === "error");
        for (const finding of errors.slice(0, 3)) {
          this.writeLine(chalk.red(`      ${formatFinding(finding)}`));
        }
        if (errors.length > 3) {
          this.writeLine(chalk.gray(`      ... and ${errors.length - 3} more errors`));
        }
      }
    }
  }

  private onTaskSkip(event: Extract<ReporterEvent, { type: "task:skip" }>): void {
    this.skippedCount++;
    const progress = `[${event.taskIndex + 1}/${event.totalTasks}]`;

    const reasonText =
      event.reason === "already_completed"
        ? "already completed"
        : event.reason === "dependency_failed"
          ? "dependency failed"
          : "filtered out";

    this.writeLine(
      `${chalk.blue(progress)} ${chalk.yellow("⊘")} ${chalk.gray(event.task.name)} ` +
      chalk.gray(`(${reasonText})`)
    );
  }

  private onIterationStart(event: Extract<ReporterEvent, { type: "iteration:start" }>): void {
    if (this.options.verbose) {
      this.writeLine(
        chalk.gray(`      Iteration ${event.iteration}/${event.maxIterations}...`)
      );
    }
  }

  private onIterationComplete(event: Extract<ReporterEvent, { type: "iteration:complete" }>): void {
    if (this.options.verbose) {
      const { result } = event;
      const scoreColor =
        result.score >= 80
          ? chalk.green
          : result.score >= 60
            ? chalk.yellow
            : chalk.red;

      this.writeLine(
        chalk.gray(`      Iteration ${event.iteration}: `) +
        scoreColor(`${result.score}/100`) +
        chalk.gray(` (${formatDuration(result.durationMs)})`)
      );
    }
  }

  private onValidationStart(event: Extract<ReporterEvent, { type: "validation:start" }>): void {
    this.writeLine(chalk.cyan(`Validating ${event.configPath}...`));
  }

  private onValidationComplete(event: Extract<ReporterEvent, { type: "validation:complete" }>): void {
    if (event.valid) {
      this.writeLine(chalk.green(`✓ ${event.configPath} is valid`));
    } else {
      this.writeLine(chalk.red(`✗ ${event.configPath} is invalid`));
      if (event.errors) {
        for (const error of event.errors) {
          this.writeLine(chalk.red(`  - ${error}`));
        }
      }
    }
  }

  private onError(event: Extract<ReporterEvent, { type: "error" }>): void {
    this.writeLine("");
    this.writeLine(chalk.red.bold("ERROR: ") + chalk.red(event.error.message));
    if (event.context) {
      this.writeLine(chalk.gray(`Context: ${event.context}`));
    }
    if (this.options.verbose && event.error.stack) {
      this.writeLine(chalk.gray(event.error.stack));
    }
  }

  // Helpers

  private formatSummaryStats(summary: RunSummary): string {
    const lines: string[] = [];

    const passedText = chalk.green(`${summary.passed} passed`);
    const failedText = summary.failed > 0
      ? chalk.red(`${summary.failed} failed`)
      : chalk.gray("0 failed");
    const skippedText = summary.skipped > 0
      ? chalk.yellow(`${summary.skipped} skipped`)
      : null;

    let statsLine = `   ${passedText}, ${failedText}`;
    if (skippedText) {
      statsLine += `, ${skippedText}`;
    }
    statsLine += chalk.gray(` of ${summary.total} tasks`);
    lines.push(statsLine);

    lines.push(
      `   ${chalk.gray("Avg Score:")} ${summary.averageScore.toFixed(1)}/100`
    );
    lines.push(
      `   ${chalk.gray("Iterations:")} ${summary.totalIterations} total`
    );

    return lines.join("\n");
  }

  private formatTaskResult(result: TaskResult): string {
    const icon = result.passed ? chalk.green("✓") : chalk.red("✗");
    const scoreColor =
      result.finalScore >= 80
        ? chalk.green
        : result.finalScore >= 60
          ? chalk.yellow
          : chalk.red;

    return (
      `  ${icon} ${result.taskName.padEnd(30)} ` +
      scoreColor(`${result.finalScore.toString().padStart(3)}/100`) +
      chalk.gray(` (${result.iterations.length} iter, ${result.stopReason})`)
    );
  }

  private writeLine(text: string): void {
    this.options.stream.write(text + "\n");
  }
}

/**
 * Create a console reporter
 */
export function createConsoleReporter(options?: ReporterOptions): ConsoleReporter {
  return new ConsoleReporter(options);
}
