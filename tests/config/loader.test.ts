/**
 * Tests for configuration loading and validation
 */

import { describe, it, expect } from "vitest";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { dirname } from "node:path";

import {
  loadConfig,
  validateConfig,
  validateConfigFile,
  ConfigError,
} from "../../src/config/index.js";
import { DEFAULT_LOOP_CONFIG } from "../../src/config/defaults.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const fixturesDir = join(__dirname, "..", "fixtures");

describe("loadConfig", () => {
  it("should load a valid YAML config file", async () => {
    const configPath = join(fixturesDir, "valid-config.yaml");
    const config = await loadConfig(configPath);

    expect(config.version).toBe("1.0");
    expect(config.settings.model).toBe("gpt-4.1");
    expect(config.tasks).toHaveLength(2);
    expect(config.tasks[0]?.id).toBe("hello-world");
  });

  it("should load a valid JSON config file", async () => {
    const configPath = join(fixturesDir, "valid-config.json");
    const config = await loadConfig(configPath);

    expect(config.version).toBe("1.0");
    expect(config.tasks).toHaveLength(1);
    expect(config.tasks[0]?.id).toBe("json-task");
  });

  it("should apply default settings", async () => {
    const configPath = join(fixturesDir, "minimal-config.yaml");
    const config = await loadConfig(configPath);

    // Check that defaults are applied
    expect(config.settings.streaming).toBe(true);
    expect(config.settings.autoCommit).toBe(false);
    expect(config.settings.permissionProfile).toBe("safe");
    expect(config.settings.loopDefaults).toEqual(DEFAULT_LOOP_CONFIG);
  });

  it("should throw ConfigError for missing file", async () => {
    const configPath = join(fixturesDir, "nonexistent.yaml");

    await expect(loadConfig(configPath)).rejects.toThrow(ConfigError);
    await expect(loadConfig(configPath)).rejects.toThrow("not found");
  });

  it("should throw ConfigError for invalid config", async () => {
    const configPath = join(fixturesDir, "invalid-config.yaml");

    await expect(loadConfig(configPath)).rejects.toThrow(ConfigError);
    await expect(loadConfig(configPath)).rejects.toThrow("Invalid configuration");
  });
});

describe("validateConfig", () => {
  it("should validate a correct config object", () => {
    const result = validateConfig({
      version: "1.0",
      settings: { model: "gpt-4.1" },
      tasks: [
        {
          id: "test",
          name: "Test Task",
          prompt: "Do something",
          acceptance: {},
        },
      ],
    });

    expect(result.valid).toBe(true);
    expect(result.config).toBeDefined();
    expect(result.errors).toBeUndefined();
  });

  it("should reject config with missing version", () => {
    const result = validateConfig({
      settings: {},
      tasks: [],
    });

    expect(result.valid).toBe(false);
    expect(result.errors).toBeDefined();
    expect(result.errors?.some((e) => e.includes("version"))).toBe(true);
  });

  it("should reject config with wrong version", () => {
    const result = validateConfig({
      version: "2.0",
      settings: {},
      tasks: [{ id: "test", name: "Test", prompt: "test", acceptance: {} }],
    });

    expect(result.valid).toBe(false);
    expect(result.errors).toBeDefined();
  });

  it("should reject config with empty tasks array", () => {
    const result = validateConfig({
      version: "1.0",
      settings: {},
      tasks: [],
    });

    expect(result.valid).toBe(false);
    expect(result.errors).toBeDefined();
  });

  it("should reject task with missing required fields", () => {
    const result = validateConfig({
      version: "1.0",
      settings: {},
      tasks: [
        {
          id: "test",
          // missing name, prompt, acceptance
        },
      ],
    });

    expect(result.valid).toBe(false);
    expect(result.errors).toBeDefined();
  });

  it("should validate task with prompt file reference", () => {
    const result = validateConfig({
      version: "1.0",
      settings: {},
      tasks: [
        {
          id: "test",
          name: "Test",
          prompt: { file: "prompts/test.md" },
          acceptance: {},
        },
      ],
    });

    expect(result.valid).toBe(true);
  });

  it("should validate task with all acceptance criteria types", () => {
    const result = validateConfig({
      version: "1.0",
      settings: {},
      tasks: [
        {
          id: "test",
          name: "Test",
          prompt: "Test prompt",
          acceptance: {
            expectedPatterns: ["pattern1", "pattern2"],
            forbiddenPatterns: ["bad-pattern"],
            commands: [
              { command: "pnpm test", expectedExitCode: 0, weight: 2 },
            ],
            criteriaFile: "criteria/test.md",
          },
        },
      ],
    });

    expect(result.valid).toBe(true);
  });

  it("should validate loop config overrides", () => {
    const result = validateConfig({
      version: "1.0",
      settings: {
        loopDefaults: {
          maxIterations: 10,
          acceptanceThreshold: 95,
        },
      },
      tasks: [
        {
          id: "test",
          name: "Test",
          prompt: "Test",
          acceptance: {},
          loop: {
            maxIterations: 3,
          },
        },
      ],
    });

    expect(result.valid).toBe(true);
    expect(result.config?.settings.loopDefaults?.maxIterations).toBe(10);
    expect(result.config?.tasks[0]?.loop?.maxIterations).toBe(3);
  });
});

describe("validateConfigFile", () => {
  it("should validate an existing valid config file", async () => {
    const configPath = join(fixturesDir, "valid-config.yaml");
    const result = await validateConfigFile(configPath);

    expect(result.valid).toBe(true);
    expect(result.config).toBeDefined();
  });

  it("should return errors for invalid config file", async () => {
    const configPath = join(fixturesDir, "invalid-config.yaml");
    const result = await validateConfigFile(configPath);

    expect(result.valid).toBe(false);
    expect(result.errors).toBeDefined();
  });

  it("should return error for missing file", async () => {
    const configPath = join(fixturesDir, "nonexistent.yaml");
    const result = await validateConfigFile(configPath);

    expect(result.valid).toBe(false);
    expect(result.errors).toBeDefined();
    expect(result.errors?.some((e) => e.includes("not found"))).toBe(true);
  });
});
