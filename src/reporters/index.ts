/**
 * Reporters Module
 *
 * Provides output formatters for displaying run results.
 * Supports console (colored CLI), markdown, and JSON formats.
 *
 * @packageDocumentation
 * @module reporters
 *
 * @example
 * ```typescript
 * import { createReporter, ConsoleReporter, MarkdownReporter } from 'ralphy/reporters';
 *
 * // Create by format
 * const reporter = createReporter('markdown');
 *
 * // Or instantiate directly
 * const consoleReporter = new ConsoleReporter({ verbose: true });
 *
 * // Listen to events
 * reporter.onEvent({ type: 'run:start', ... });
 *
 * // Generate final report
 * const report = reporter.generateReport(results);
 * await reporter.writeReport(results, 'report.md');
 * ```
 */

// Types
export type {
  Reporter,
  ReporterOptions,
  ReporterEvent,
  ReporterEventType,
  ReporterEventBase,
  RunStartEvent,
  RunCompleteEvent,
  TaskStartEvent,
  TaskCompleteEvent,
  TaskSkipEvent,
  IterationStartEvent,
  IterationCompleteEvent,
  ValidationStartEvent,
  ValidationCompleteEvent,
  ErrorEvent,
  ReporterFactory,
  RunSummary,
} from "./types.js";

// Utility functions
export {
  calculateRunSummary,
  formatDuration,
  formatFinding,
} from "./types.js";

// Console reporter
export { ConsoleReporter, createConsoleReporter } from "./console.js";

// Markdown reporter
export { MarkdownReporter, createMarkdownReporter } from "./markdown.js";

// JSON reporter
export { JsonReporter, createJsonReporter, type JsonReport } from "./json.js";

import type { Reporter, ReporterOptions } from "./types.js";
import { ConsoleReporter } from "./console.js";
import { MarkdownReporter } from "./markdown.js";
import { JsonReporter } from "./json.js";

/** Output format options */
export type OutputFormat = "text" | "json" | "markdown";

/**
 * Create a reporter based on format
 */
export function createReporter(
  format: OutputFormat,
  options?: ReporterOptions
): Reporter {
  switch (format) {
    case "json":
      return new JsonReporter(options);
    case "markdown":
      return new MarkdownReporter(options);
    case "text":
    default:
      return new ConsoleReporter(options);
  }
}
