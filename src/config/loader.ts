/**
 * Configuration loader for Ralphy
 * Loads and validates YAML/JSON configuration files
 */

import { readFile } from "node:fs/promises";
import { extname } from "node:path";
import yaml from "js-yaml";
import { ZodError } from "zod";

import type { RalphConfig } from "../types/index.js";
import { RalphConfigSchema } from "./schema.js";
import { mergeSettings } from "./defaults.js";

/** Error thrown when configuration loading fails */
export class ConfigError extends Error {
  constructor(
    message: string,
    public readonly cause?: unknown
  ) {
    super(message);
    this.name = "ConfigError";
  }
}

/** Result of config validation */
export interface ConfigValidationResult {
  valid: boolean;
  config?: RalphConfig;
  errors?: string[];
}

/**
 * Load configuration from a file path
 * Supports YAML (.yaml, .yml) and JSON (.json) formats
 */
export async function loadConfig(filePath: string): Promise<RalphConfig> {
  const content = await readConfigFile(filePath);
  const parsed = parseConfigContent(content, filePath);
  const validated = validateConfig(parsed);

  if (!validated.valid || !validated.config) {
    throw new ConfigError(
      `Invalid configuration: ${validated.errors?.join(", ")}`
    );
  }

  return applyDefaults(validated.config);
}

/**
 * Read config file content
 */
async function readConfigFile(filePath: string): Promise<string> {
  try {
    return await readFile(filePath, "utf-8");
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") {
      throw new ConfigError(`Configuration file not found: ${filePath}`);
    }
    throw new ConfigError(`Failed to read configuration file: ${filePath}`, error);
  }
}

/**
 * Parse config content based on file extension
 */
function parseConfigContent(content: string, filePath: string): unknown {
  const ext = extname(filePath).toLowerCase();

  try {
    if (ext === ".json") {
      return JSON.parse(content);
    }
    // Default to YAML for .yaml, .yml, or any other extension
    return yaml.load(content);
  } catch (error) {
    throw new ConfigError(
      `Failed to parse configuration file: ${filePath}`,
      error
    );
  }
}

/**
 * Validate parsed configuration against schema
 */
export function validateConfig(data: unknown): ConfigValidationResult {
  try {
    const config = RalphConfigSchema.parse(data);
    return {
      valid: true,
      config: config as RalphConfig,
    };
  } catch (error) {
    if (error instanceof ZodError) {
      const errors = error.errors.map((e) => {
        const path = e.path.join(".");
        return `${path}: ${e.message}`;
      });
      return { valid: false, errors };
    }
    return {
      valid: false,
      errors: [error instanceof Error ? error.message : "Unknown validation error"],
    };
  }
}

/**
 * Apply default values to configuration
 */
function applyDefaults(config: RalphConfig): RalphConfig {
  return {
    ...config,
    settings: mergeSettings(config.settings),
  };
}

/**
 * Validate a configuration file without loading it fully
 * Useful for the `ralphy validate` command
 */
export async function validateConfigFile(
  filePath: string
): Promise<ConfigValidationResult> {
  try {
    const content = await readConfigFile(filePath);
    const parsed = parseConfigContent(content, filePath);
    return validateConfig(parsed);
  } catch (error) {
    if (error instanceof ConfigError) {
      return { valid: false, errors: [error.message] };
    }
    return {
      valid: false,
      errors: [error instanceof Error ? error.message : "Unknown error"],
    };
  }
}
