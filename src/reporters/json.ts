/**
 * JSON Reporter - JSON output
 *
 * Outputs task results as structured JSON for programmatic consumption.
 */

import { writeFile } from "node:fs/promises";
import type { TaskResult } from "../types/result.js";
import type { Reporter, ReporterEvent, ReporterOptions } from "./types.js";
import { calculateRunSummary } from "./types.js";

/** JSON report structure */
export interface JsonReport {
  /** Report metadata */
  meta: {
    /** When the report was generated */
    generatedAt: string;
    /** Ralphy version */
    version: string;
  };
  /** Run summary statistics */
  summary: {
    total: number;
    passed: number;
    failed: number;
    skipped: number;
    totalIterations: number;
    averageScore: number;
    totalDurationMs: number;
  };
  /** Individual task results */
  results: TaskResult[];
}

/**
 * JSON Reporter
 *
 * Outputs structured JSON reports.
 */
export class JsonReporter implements Reporter {
  private skippedCount = 0;

  constructor(_options: ReporterOptions = {}) {
    // Options reserved for future use (e.g., pretty printing control)
  }

  /**
   * Handle events - track skipped count for summary
   */
  onEvent(event: ReporterEvent): void {
    if (event.type === "task:skip") {
      this.skippedCount++;
    }
  }

  /**
   * Generate a JSON report string
   */
  generateReport(results: TaskResult[]): string {
    const report = this.buildReport(results);
    return JSON.stringify(report, null, 2);
  }

  /**
   * Build the report object
   */
  buildReport(results: TaskResult[]): JsonReport {
    const summary = calculateRunSummary(results);

    return {
      meta: {
        generatedAt: new Date().toISOString(),
        version: "0.1.0",
      },
      summary: {
        total: summary.total,
        passed: summary.passed,
        failed: summary.failed,
        skipped: this.skippedCount,
        totalIterations: summary.totalIterations,
        averageScore: summary.averageScore,
        totalDurationMs: summary.totalDuration,
      },
      results,
    };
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
      process.stdout.write(report + "\n");
    }
  }
}

/**
 * Create a JSON reporter
 */
export function createJsonReporter(options?: ReporterOptions): JsonReporter {
  return new JsonReporter(options);
}
