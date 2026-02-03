/**
 * Pattern matching for expected and forbidden patterns
 */

import type { Finding } from "../types/result.js";

/** Result from pattern matching */
export interface PatternMatchResult {
  /** Patterns from expectedPatterns that were found */
  matchedExpected: string[];

  /** Patterns from expectedPatterns that were NOT found */
  missingExpected: string[];

  /** Patterns from forbiddenPatterns that were found (bad) */
  matchedForbidden: string[];

  /** All findings from pattern matching */
  findings: Finding[];
}

/** Options for pattern matching */
export interface PatternMatchOptions {
  /** Enable case-insensitive matching */
  caseInsensitive?: boolean;

  /** Enable multiline mode */
  multiline?: boolean;
}

const DEFAULT_OPTIONS: PatternMatchOptions = {
  caseInsensitive: false,
  multiline: true,
};

/**
 * Creates a RegExp from a pattern string with proper error handling
 */
function createRegExp(pattern: string, options: PatternMatchOptions): RegExp {
  const flags = [
    options.multiline ? "m" : "",
    options.caseInsensitive ? "i" : "",
  ].join("");

  try {
    return new RegExp(pattern, flags);
  } catch (error) {
    throw new PatternError(
      `Invalid regex pattern: "${pattern}"`,
      pattern,
      error instanceof Error ? error.message : String(error)
    );
  }
}

/**
 * Error thrown when a pattern is invalid
 */
export class PatternError extends Error {
  constructor(
    message: string,
    public readonly pattern: string,
    public readonly cause?: string
  ) {
    super(message);
    this.name = "PatternError";
  }
}

/**
 * Matches content against expected and forbidden patterns
 */
export function matchPatterns(
  content: string,
  expectedPatterns: string[] = [],
  forbiddenPatterns: string[] = [],
  options: PatternMatchOptions = {}
): PatternMatchResult {
  const opts = { ...DEFAULT_OPTIONS, ...options };

  const matchedExpected: string[] = [];
  const missingExpected: string[] = [];
  const matchedForbidden: string[] = [];
  const findings: Finding[] = [];

  // Check expected patterns (must be present)
  for (const pattern of expectedPatterns) {
    const regex = createRegExp(pattern, opts);

    if (regex.test(content)) {
      matchedExpected.push(pattern);
    } else {
      missingExpected.push(pattern);
      findings.push({
        severity: "error",
        source: "pattern",
        rule: "expected-pattern",
        message: `Expected pattern not found: "${pattern}"`,
        suggestion: `Add code that matches the pattern: ${pattern}`,
      });
    }
  }

  // Check forbidden patterns (must NOT be present)
  for (const pattern of forbiddenPatterns) {
    const regex = createRegExp(pattern, opts);
    const match = regex.exec(content);

    if (match) {
      matchedForbidden.push(pattern);

      // Extract a snippet around the match
      const snippet = extractSnippet(content, match.index, match[0].length);

      findings.push({
        severity: "error",
        source: "pattern",
        rule: "forbidden-pattern",
        message: `Forbidden pattern found: "${pattern}"`,
        suggestion: `Remove or refactor the code matching: ${pattern}`,
        codeSnippet: snippet,
      });
    }
  }

  return {
    matchedExpected,
    missingExpected,
    matchedForbidden,
    findings,
  };
}

/**
 * Extract a code snippet around a match position
 */
function extractSnippet(
  content: string,
  matchIndex: number,
  _matchLength: number,
  contextLines: number = 2
): string {
  const lines = content.split("\n");

  // Find the line containing the match
  let charCount = 0;
  let matchLineIndex = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line === undefined) continue;
    const lineLength = line.length + 1; // +1 for newline
    if (charCount + lineLength > matchIndex) {
      matchLineIndex = i;
      break;
    }
    charCount += lineLength;
  }

  // Extract context lines
  const startLine = Math.max(0, matchLineIndex - contextLines);
  const endLine = Math.min(lines.length - 1, matchLineIndex + contextLines);

  const snippetLines: string[] = [];
  for (let i = startLine; i <= endLine; i++) {
    const prefix = i === matchLineIndex ? "> " : "  ";
    const lineContent = lines[i] ?? "";
    snippetLines.push(`${prefix}${i + 1} | ${lineContent}`);
  }

  return snippetLines.join("\n");
}

/**
 * Validates that all patterns are valid regex
 */
export function validatePatterns(patterns: string[]): void {
  for (const pattern of patterns) {
    try {
      new RegExp(pattern);
    } catch (error) {
      throw new PatternError(
        `Invalid regex pattern: "${pattern}"`,
        pattern,
        error instanceof Error ? error.message : String(error)
      );
    }
  }
}

/**
 * Check if a single pattern matches content
 */
export function patternMatches(
  content: string,
  pattern: string,
  options: PatternMatchOptions = {}
): boolean {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  const regex = createRegExp(pattern, opts);
  return regex.test(content);
}
