/**
 * Default configuration values for Ralphy
 */

import type { LoopConfig, GlobalSettings } from "../types/index.js";

/** Default loop configuration */
export const DEFAULT_LOOP_CONFIG: LoopConfig = {
  maxIterations: 5,
  acceptanceThreshold: 80,
  improvementThreshold: 5,
  earlyStopOnPerfect: true,
  includeFeedback: true,
};

/** Default global settings */
export const DEFAULT_SETTINGS: GlobalSettings = {
  model: "gpt-4.1",
  workDir: ".",
  streaming: true,
  autoCommit: false,
  permissionProfile: "safe",
  loopDefaults: DEFAULT_LOOP_CONFIG,
};

/**
 * Merge loop config with defaults
 */
export function mergeLoopConfig(
  partial?: Partial<LoopConfig>
): LoopConfig {
  return {
    ...DEFAULT_LOOP_CONFIG,
    ...partial,
  };
}

/**
 * Merge global settings with defaults
 */
export function mergeSettings(
  partial?: Partial<GlobalSettings>
): GlobalSettings {
  return {
    ...DEFAULT_SETTINGS,
    ...partial,
    loopDefaults: mergeLoopConfig(partial?.loopDefaults),
  };
}
