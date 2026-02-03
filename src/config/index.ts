/**
 * Configuration Module
 *
 * Handles loading, parsing, and validation of Ralphy configuration files.
 * Supports both YAML and JSON formats with Zod schema validation.
 *
 * @packageDocumentation
 * @module config
 *
 * @example
 * ```typescript
 * import { loadConfig, validateConfigFile } from 'ralphy/config';
 *
 * // Load and validate a config file
 * const config = await loadConfig('tasks.yaml');
 *
 * // Just validate without loading
 * const result = await validateConfigFile('tasks.yaml');
 * if (!result.valid) {
 *   console.error(result.errors);
 * }
 * ```
 */

export { loadConfig, validateConfig, validateConfigFile, ConfigError } from "./loader.js";
export type { ConfigValidationResult } from "./loader.js";

export {
  RalphConfigSchema,
  GlobalSettingsSchema,
  LoopConfigSchema,
  TaskDefinitionSchema,
  AcceptanceCriteriaSchema,
  ValidationCommandSchema,
} from "./schema.js";

export {
  DEFAULT_LOOP_CONFIG,
  DEFAULT_SETTINGS,
  mergeLoopConfig,
  mergeSettings,
} from "./defaults.js";
