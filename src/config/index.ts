/**
 * Config module exports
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
