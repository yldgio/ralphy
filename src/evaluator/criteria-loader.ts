/**
 * Markdown criteria file parser
 *
 * Parses markdown files with ✅ CORRECT and ❌ INCORRECT code blocks
 * to extract patterns for evaluation.
 */

import { readFile } from "node:fs/promises";
import type { Finding } from "../types/result.js";

/** A criterion extracted from markdown */
export interface Criterion {
  /** Unique identifier based on section */
  id: string;

  /** Section title/description */
  title: string;

  /** Whether this is a CORRECT (true) or INCORRECT (false) pattern */
  isCorrect: boolean;

  /** The code block content */
  codeBlock: string;

  /** Language of the code block (if specified) */
  language?: string;
}

/** Result from loading criteria file */
export interface CriteriaLoadResult {
  /** Path to the loaded file */
  filePath: string;

  /** All parsed criteria */
  criteria: Criterion[];

  /** Patterns that represent CORRECT code */
  correctPatterns: string[];

  /** Patterns that represent INCORRECT code */
  incorrectPatterns: string[];
}

/** Result from evaluating criteria against content */
export interface CriteriaEvalResult {
  /** Correct patterns that were matched */
  matchedCorrect: string[];

  /** Correct patterns that were NOT matched */
  missingCorrect: string[];

  /** Incorrect patterns that were found (bad) */
  matchedIncorrect: string[];

  /** Findings from evaluation */
  findings: Finding[];
}

// Regex to match criteria headers
// Matches: "### 1.1 ✅ CORRECT: Description" or "### 2.2 ❌ INCORRECT: Description"
const CRITERIA_HEADER_REGEX = /^#+\s*([\d.]+)?\s*([✅❌])\s*(CORRECT|INCORRECT):\s*(.+)$/i;

/**
 * Load and parse a criteria markdown file
 */
export async function loadCriteriaFile(filePath: string): Promise<CriteriaLoadResult> {
  const content = await readFile(filePath, "utf-8");
  return parseCriteriaContent(content, filePath);
}

/**
 * Parse criteria from markdown content
 */
export function parseCriteriaContent(
  content: string,
  filePath: string = "inline"
): CriteriaLoadResult {
  const criteria: Criterion[] = [];
  const lines = content.split("\n");

  let currentCriterion: Partial<Criterion> | null = null;
  let inCodeBlock = false;
  let codeBlockContent = "";
  let codeBlockLanguage = "";

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line === undefined) continue;

    // Check for code block start/end
    if (line.startsWith("```")) {
      if (!inCodeBlock) {
        // Starting a code block
        inCodeBlock = true;
        codeBlockLanguage = line.slice(3).trim();
        codeBlockContent = "";
      } else {
        // Ending a code block
        inCodeBlock = false;

        // If we have a current criterion, attach this code block
        if (currentCriterion) {
          currentCriterion.codeBlock = codeBlockContent.trim();
          currentCriterion.language = codeBlockLanguage || undefined;

          // Complete the criterion
          criteria.push(currentCriterion as Criterion);
          currentCriterion = null;
        }
      }
      continue;
    }

    // If inside code block, accumulate content
    if (inCodeBlock) {
      codeBlockContent += (codeBlockContent ? "\n" : "") + line;
      continue;
    }

    // Check for criteria header
    const headerMatch = line.match(CRITERIA_HEADER_REGEX);
    if (headerMatch) {
      const [, sectionNum, emoji, type, title] = headerMatch;
      const isCorrect = emoji === "✅" || (type ?? "").toUpperCase() === "CORRECT";

      currentCriterion = {
        id: `${sectionNum ?? String(i + 1)}`,
        title: (title ?? "").trim(),
        isCorrect,
        codeBlock: "",
      };
    }
  }

  // Extract patterns from criteria
  const correctPatterns = criteria
    .filter((c) => c.isCorrect)
    .map((c) => escapeForRegex(c.codeBlock));

  const incorrectPatterns = criteria
    .filter((c) => !c.isCorrect)
    .map((c) => escapeForRegex(c.codeBlock));

  return {
    filePath,
    criteria,
    correctPatterns,
    incorrectPatterns,
  };
}

/**
 * Escape special regex characters but allow some flexibility
 */
function escapeForRegex(text: string): string {
  // Normalize whitespace and escape regex special chars
  return text
    .trim()
    .replace(/[.*+?^${}()|[\]\\]/g, "\\$&") // Escape regex special chars
    .replace(/\s+/g, "\\s+"); // Allow flexible whitespace matching
}

/**
 * Evaluate content against criteria
 */
export function evaluateCriteria(
  content: string,
  criteriaResult: CriteriaLoadResult
): CriteriaEvalResult {
  const matchedCorrect: string[] = [];
  const missingCorrect: string[] = [];
  const matchedIncorrect: string[] = [];
  const findings: Finding[] = [];

  // Check correct patterns (should be present)
  for (const criterion of criteriaResult.criteria.filter((c) => c.isCorrect)) {
    const pattern = escapeForRegex(criterion.codeBlock);

    try {
      const regex = new RegExp(pattern, "m");
      if (regex.test(content)) {
        matchedCorrect.push(criterion.id);
      } else {
        missingCorrect.push(criterion.id);
        findings.push({
          severity: "warning",
          source: "criteria-file",
          rule: `criteria:${criterion.id}`,
          message: `Missing correct pattern: ${criterion.title}`,
          suggestion: `Add code matching: ${criterion.codeBlock.slice(0, 100)}${criterion.codeBlock.length > 100 ? "..." : ""}`,
        });
      }
    } catch {
      // Invalid regex, skip
    }
  }

  // Check incorrect patterns (should NOT be present)
  for (const criterion of criteriaResult.criteria.filter((c) => !c.isCorrect)) {
    const pattern = escapeForRegex(criterion.codeBlock);

    try {
      const regex = new RegExp(pattern, "m");
      if (regex.test(content)) {
        matchedIncorrect.push(criterion.id);
        findings.push({
          severity: "error",
          source: "criteria-file",
          rule: `criteria:${criterion.id}`,
          message: `Found incorrect pattern: ${criterion.title}`,
          suggestion: `Remove or fix: ${criterion.codeBlock.slice(0, 100)}${criterion.codeBlock.length > 100 ? "..." : ""}`,
        });
      }
    } catch {
      // Invalid regex, skip
    }
  }

  return {
    matchedCorrect,
    missingCorrect,
    matchedIncorrect,
    findings,
  };
}
