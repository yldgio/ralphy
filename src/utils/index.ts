/**
 * Utility module exports
 */

// Prompt utilities
export {
  PromptError,
  isPromptFile,
  loadPromptFile,
  resolvePrompt,
  loadSkills,
  buildPrompt,
  buildFeedback,
  replaceVariables,
  extractVariables,
} from "./prompts.js";

export type { BuildPromptOptions } from "./prompts.js";

// Git utilities
export {
  GitUtil,
  createGitUtil,
  canAutoCommit,
} from "./git.js";

export type {
  GitOptions,
  GitResult,
  GitStatusSummary,
} from "./git.js";
