/**
 * Zod validation schemas for Ralphy configuration
 */

import { z } from "zod";

/** Permission profile schema */
export const PermissionProfileSchema = z.enum(["locked", "safe", "dev"]);

/** Loop configuration schema */
export const LoopConfigSchema = z.object({
  maxIterations: z.number().int().min(1).max(100).default(5),
  acceptanceThreshold: z.number().min(0).max(100).default(80),
  improvementThreshold: z.number().min(0).max(100).default(5),
  earlyStopOnPerfect: z.boolean().default(true),
  includeFeedback: z.boolean().default(true),
});

/** Global settings schema */
export const GlobalSettingsSchema = z.object({
  model: z.string().optional(),
  workDir: z.string().optional(),
  loopDefaults: LoopConfigSchema.partial().optional(),
  streaming: z.boolean().optional(),
  autoCommit: z.boolean().optional(),
  permissionProfile: PermissionProfileSchema.optional(),
  allowTools: z.array(z.string()).optional(),
  denyTools: z.array(z.string()).optional(),
});

/** Prompt file reference schema */
export const PromptFileSchema = z.object({
  file: z.string(),
});

/** Prompt schema (string or file reference) */
export const PromptSchema = z.union([z.string(), PromptFileSchema]);

/** Validation command schema */
export const ValidationCommandSchema = z.object({
  command: z.string(),
  expectedExitCode: z.number().int().optional(),
  outputPatterns: z.array(z.string()).optional(),
  weight: z.number().optional(),
});

/** Acceptance criteria schema */
export const AcceptanceCriteriaSchema = z.object({
  expectedPatterns: z.array(z.string()).optional(),
  forbiddenPatterns: z.array(z.string()).optional(),
  commands: z.array(ValidationCommandSchema).optional(),
  criteriaFile: z.string().optional(),
  customEvaluator: z.string().optional(),
});

/** Task status schema */
export const TaskStatusSchema = z.enum([
  "pending",
  "in_progress",
  "completed",
  "failed",
  "skipped",
]);

/** Task definition schema */
export const TaskDefinitionSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string().optional(),
  priority: z.number().optional(),
  prompt: PromptSchema,
  skills: z.array(z.string()).optional(),
  acceptance: AcceptanceCriteriaSchema,
  loop: LoopConfigSchema.partial().optional(),
  tags: z.array(z.string()).optional(),
  dependsOn: z.array(z.string()).optional(),
  status: TaskStatusSchema.optional(),
});

/** Root configuration schema */
export const RalphConfigSchema = z.object({
  version: z.literal("1.0"),
  settings: GlobalSettingsSchema,
  tasks: z.array(TaskDefinitionSchema).min(1),
});

/** Inferred types from schemas */
export type RalphConfigInput = z.input<typeof RalphConfigSchema>;
export type RalphConfigOutput = z.output<typeof RalphConfigSchema>;
