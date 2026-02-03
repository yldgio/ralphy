/**
 * Reporters module exports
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
