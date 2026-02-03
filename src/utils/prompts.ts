/**
 * Prompt building utilities for Ralphy
 *
 * Handles loading prompts from files, resolving template variables,
 * and building complete prompts with context and feedback.
 */

import { readFile } from "node:fs/promises";
import path from "node:path";
import type { TaskDefinition, PromptFile } from "../types/task.js";
import type { Finding } from "../types/result.js";

/**
 * Error thrown when prompt loading or building fails
 */
export class PromptError extends Error {
  constructor(
    message: string,
    public readonly cause?: string
  ) {
    super(message);
    this.name = "PromptError";
  }
}

/**
 * Check if a prompt is a file reference
 */
export function isPromptFile(prompt: string | PromptFile): prompt is PromptFile {
  return typeof prompt === "object" && "file" in prompt;
}

/**
 * Load prompt content from a file
 *
 * @param promptFile - The prompt file reference
 * @param basePath - Base path for resolving relative paths
 * @returns The prompt file contents
 */
export async function loadPromptFile(
  promptFile: PromptFile,
  basePath: string = process.cwd()
): Promise<string> {
  const filePath = path.isAbsolute(promptFile.file)
    ? promptFile.file
    : path.resolve(basePath, promptFile.file);

  try {
    return await readFile(filePath, "utf-8");
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    throw new PromptError(`Failed to load prompt file: ${filePath}`, message);
  }
}

/**
 * Resolve a task's prompt to a string
 *
 * @param task - The task definition
 * @param basePath - Base path for resolving file references
 * @returns The resolved prompt string
 */
export async function resolvePrompt(
  task: TaskDefinition,
  basePath: string = process.cwd()
): Promise<string> {
  if (isPromptFile(task.prompt)) {
    return loadPromptFile(task.prompt, basePath);
  }
  return task.prompt;
}

/**
 * Load skill files and combine their contents
 *
 * @param skills - Array of skill file paths
 * @param basePath - Base path for resolving relative paths
 * @returns Combined skill content
 */
export async function loadSkills(
  skills: string[],
  basePath: string = process.cwd()
): Promise<string> {
  if (skills.length === 0) {
    return "";
  }

  const skillContents: string[] = [];

  for (const skill of skills) {
    const filePath = path.isAbsolute(skill)
      ? skill
      : path.resolve(basePath, skill);

    try {
      const content = await readFile(filePath, "utf-8");
      skillContents.push(`# Skill: ${path.basename(skill)}\n\n${content}`);
    } catch (err) {
      // Skills are optional - log warning but continue
      console.warn(`Warning: Could not load skill file: ${skill}`);
    }
  }

  return skillContents.join("\n\n---\n\n");
}

/** Options for building a complete prompt */
export interface BuildPromptOptions {
  /** Base path for resolving file references */
  basePath?: string;

  /** Additional context to prepend */
  additionalContext?: string;

  /** Feedback from previous iteration */
  feedback?: string;

  /** Current iteration number */
  iteration?: number;

  /** Previous score (for feedback context) */
  previousScore?: number;
}

/**
 * Build a complete prompt from a task definition
 *
 * This combines:
 * 1. Skills content (if any)
 * 2. Additional context (if any)
 * 3. The main prompt
 * 4. Feedback from previous iteration (if any)
 *
 * @param task - The task definition
 * @param options - Build options
 * @returns The complete prompt string
 */
export async function buildPrompt(
  task: TaskDefinition,
  options: BuildPromptOptions = {}
): Promise<string> {
  const { basePath = process.cwd() } = options;
  const parts: string[] = [];

  // 1. Load and add skills
  if (task.skills && task.skills.length > 0) {
    const skillsContent = await loadSkills(task.skills, basePath);
    if (skillsContent) {
      parts.push(skillsContent);
    }
  }

  // 2. Add additional context
  if (options.additionalContext) {
    parts.push(options.additionalContext);
  }

  // 3. Add main prompt
  const mainPrompt = await resolvePrompt(task, basePath);
  parts.push(mainPrompt);

  // 4. Add feedback from previous iteration
  if (options.feedback) {
    parts.push(options.feedback);
  }

  return parts.join("\n\n---\n\n");
}

/**
 * Build feedback content from evaluation findings
 *
 * This creates a structured feedback section that can be appended
 * to prompts for retry iterations.
 *
 * @param findings - Array of findings from evaluation
 * @param score - The score achieved
 * @param targetScore - The target score to achieve
 * @returns Formatted feedback string
 */
export function buildFeedback(
  findings: Finding[],
  score: number,
  targetScore: number
): string {
  const lines: string[] = [
    "## Feedback from Previous Attempt",
    "",
    `Your previous attempt scored **${score}/100**. Target score is **${targetScore}**.`,
    "",
    "Please address the following issues:",
    "",
  ];

  // Group findings by severity
  const errors = findings.filter((f) => f.severity === "error");
  const warnings = findings.filter((f) => f.severity === "warning");
  const infos = findings.filter((f) => f.severity === "info");

  // Add errors (must fix)
  if (errors.length > 0) {
    lines.push("### ERRORS (Must Fix)");
    lines.push("");
    for (const finding of errors) {
      lines.push(`- **[${finding.rule}]** ${finding.message}`);
      if (finding.suggestion) {
        lines.push(`  - SUGGESTION: ${finding.suggestion}`);
      }
      if (finding.codeSnippet) {
        lines.push(`  - CODE: \`${finding.codeSnippet}\``);
      }
    }
    lines.push("");
  }

  // Add warnings (should fix)
  if (warnings.length > 0) {
    lines.push("### WARNINGS (Should Fix)");
    lines.push("");
    for (const finding of warnings) {
      lines.push(`- **[${finding.rule}]** ${finding.message}`);
      if (finding.suggestion) {
        lines.push(`  - SUGGESTION: ${finding.suggestion}`);
      }
    }
    lines.push("");
  }

  // Add info (optional)
  if (infos.length > 0) {
    lines.push("### INFO");
    lines.push("");
    for (const finding of infos) {
      lines.push(`- **[${finding.rule}]** ${finding.message}`);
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
 * Template variable replacement in prompts
 *
 * Supports variables like {{variable}} or ${variable}
 *
 * @param template - The prompt template
 * @param variables - Object with variable values
 * @returns The processed prompt
 */
export function replaceVariables(
  template: string,
  variables: Record<string, string>
): string {
  let result = template;

  for (const [key, value] of Object.entries(variables)) {
    // Replace {{key}} syntax
    result = result.replace(new RegExp(`\\{\\{\\s*${key}\\s*\\}\\}`, "g"), value);
    // Replace ${key} syntax
    result = result.replace(new RegExp(`\\$\\{\\s*${key}\\s*\\}`, "g"), value);
  }

  return result;
}

/**
 * Extract required variables from a prompt template
 *
 * @param template - The prompt template
 * @returns Array of variable names found
 */
export function extractVariables(template: string): string[] {
  const variables = new Set<string>();

  // Match {{variable}} syntax
  const mustacheMatches = template.matchAll(/\{\{\s*(\w+)\s*\}\}/g);
  for (const match of mustacheMatches) {
    if (match[1]) {
      variables.add(match[1]);
    }
  }

  // Match ${variable} syntax
  const dollarMatches = template.matchAll(/\$\{\s*(\w+)\s*\}/g);
  for (const match of dollarMatches) {
    if (match[1]) {
      variables.add(match[1]);
    }
  }

  return Array.from(variables);
}
