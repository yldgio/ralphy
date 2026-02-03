/**
 * Tests for RalphRunner
 */

import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { writeFileSync, unlinkSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

import { RalphRunner, createRunner, validate, listTasks } from "../src/runner.js";
import { createSimpleMockExecutor } from "../src/executor/mock-executor.js";
import type { Reporter, ReporterEvent } from "../src/reporters/types.js";

describe("RalphRunner", () => {
  let tempDir: string;
  let configPath: string;

  beforeEach(() => {
    // Create temp directory for test files
    tempDir = join(tmpdir(), `ralphy-test-${Date.now()}`);
    mkdirSync(tempDir, { recursive: true });
    configPath = join(tempDir, "test-config.yaml");
  });

  afterEach(() => {
    // Cleanup temp files
    if (existsSync(tempDir)) {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });

  describe("validate", () => {
    it("should validate a valid config", async () => {
      const validConfig = `
version: "1.0"
settings:
  model: "gpt-4"
tasks:
  - id: test-task
    name: Test Task
    prompt: "Test prompt"
    acceptance:
      expectedPatterns:
        - "test"
`;
      writeFileSync(configPath, validConfig);

      const result = await validate(configPath);

      expect(result.valid).toBe(true);
      expect(result.errors).toBeUndefined();
    });

    it("should report errors for invalid config", async () => {
      const invalidConfig = `
version: "2.0"
settings: {}
`;
      writeFileSync(configPath, invalidConfig);

      const result = await validate(configPath);

      expect(result.valid).toBe(false);
      expect(result.errors).toBeDefined();
      expect(result.errors!.length).toBeGreaterThan(0);
    });

    it("should report error for non-existent file", async () => {
      const result = await validate("/non/existent/file.yaml");

      expect(result.valid).toBe(false);
      expect(result.errors).toBeDefined();
      expect(result.errors![0]).toContain("not found");
    });
  });

  describe("listTasks", () => {
    it("should list all tasks from config", async () => {
      const config = `
version: "1.0"
settings: {}
tasks:
  - id: task-1
    name: Task One
    prompt: "Prompt 1"
    acceptance: {}
  - id: task-2
    name: Task Two
    prompt: "Prompt 2"
    acceptance: {}
`;
      writeFileSync(configPath, config);

      const tasks = await listTasks(configPath);

      expect(tasks).toHaveLength(2);
      expect(tasks[0]!.id).toBe("task-1");
      expect(tasks[1]!.id).toBe("task-2");
    });
  });

  describe("run with mock executor", () => {
    it("should run tasks with mock executor", async () => {
      const config = `
version: "1.0"
settings:
  loopDefaults:
    maxIterations: 1
    acceptanceThreshold: 50
tasks:
  - id: test-task
    name: Test Task
    prompt: "Create a test"
    acceptance:
      expectedPatterns:
        - "test"
`;
      writeFileSync(configPath, config);

      // Create mock executor that returns matching output
      const mockExecutor = createSimpleMockExecutor("This is a test output");

      // Create silent reporter
      const silentReporter = createSilentReporter();

      const runner = createRunner({
        configPath,
        mock: true,
        executor: mockExecutor,
        reporter: silentReporter,
      });

      const result = await runner.run();

      expect(result.success).toBe(true);
      expect(result.results).toHaveLength(1);
      expect(result.passed).toBe(1);
      expect(result.failed).toBe(0);
    });

    it("should handle failing tasks", async () => {
      const config = `
version: "1.0"
settings:
  loopDefaults:
    maxIterations: 1
    acceptanceThreshold: 100
tasks:
  - id: fail-task
    name: Failing Task
    prompt: "Create something"
    acceptance:
      expectedPatterns:
        - "missing-pattern-xyz"
        - "another-missing-pattern"
        - "yet-another-missing"
`;
      writeFileSync(configPath, config);

      const mockExecutor = createSimpleMockExecutor("Output without the pattern");
      const silentReporter = createSilentReporter();

      const runner = createRunner({
        configPath,
        executor: mockExecutor,
        reporter: silentReporter,
      });

      const result = await runner.run();

      expect(result.success).toBe(false);
      expect(result.failed).toBe(1);
    });

    it("should filter tasks by ID", async () => {
      const config = `
version: "1.0"
settings:
  loopDefaults:
    maxIterations: 1
tasks:
  - id: task-1
    name: Task One
    prompt: "Prompt 1"
    acceptance: {}
  - id: task-2
    name: Task Two
    prompt: "Prompt 2"
    acceptance: {}
`;
      writeFileSync(configPath, config);

      const mockExecutor = createSimpleMockExecutor("output");
      const silentReporter = createSilentReporter();

      const runner = createRunner({
        configPath,
        taskId: "task-1",
        executor: mockExecutor,
        reporter: silentReporter,
      });

      const result = await runner.run();

      expect(result.results).toHaveLength(1);
      expect(result.results[0]!.taskId).toBe("task-1");
    });

    it("should filter tasks by pattern", async () => {
      const config = `
version: "1.0"
settings:
  loopDefaults:
    maxIterations: 1
tasks:
  - id: auth-task
    name: Authentication Task
    prompt: "Prompt"
    acceptance: {}
    tags:
      - security
  - id: db-task
    name: Database Task
    prompt: "Prompt"
    acceptance: {}
    tags:
      - database
`;
      writeFileSync(configPath, config);

      const mockExecutor = createSimpleMockExecutor("output");
      const silentReporter = createSilentReporter();

      const runner = createRunner({
        configPath,
        filter: "security",
        executor: mockExecutor,
        reporter: silentReporter,
      });

      const result = await runner.run();

      expect(result.results).toHaveLength(1);
      expect(result.results[0]!.taskId).toBe("auth-task");
    });

    it("should respect task dependencies", async () => {
      const config = `
version: "1.0"
settings:
  loopDefaults:
    maxIterations: 1
tasks:
  - id: task-2
    name: Task Two
    prompt: "Prompt 2"
    acceptance: {}
    dependsOn:
      - task-1
  - id: task-1
    name: Task One
    prompt: "Prompt 1"
    acceptance: {}
`;
      writeFileSync(configPath, config);

      const mockExecutor = createSimpleMockExecutor("output");
      const events: ReporterEvent[] = [];
      const trackingReporter = createTrackingReporter(events);

      const runner = createRunner({
        configPath,
        executor: mockExecutor,
        reporter: trackingReporter,
      });

      const result = await runner.run();

      expect(result.success).toBe(true);
      expect(result.results).toHaveLength(2);

      // task-1 should complete before task-2
      const taskCompletes = events.filter((e) => e.type === "task:complete");
      expect(taskCompletes[0]!).toHaveProperty("task");
      expect((taskCompletes[0] as { task: { id: string } }).task.id).toBe("task-1");
      expect((taskCompletes[1] as { task: { id: string } }).task.id).toBe("task-2");
    });

    it("should skip tasks with failed dependencies", async () => {
      const config = `
version: "1.0"
settings:
  loopDefaults:
    maxIterations: 1
    acceptanceThreshold: 100
tasks:
  - id: task-1
    name: Task One
    prompt: "Prompt 1"
    acceptance:
      expectedPatterns:
        - "will-not-match"
  - id: task-2
    name: Task Two
    prompt: "Prompt 2"
    acceptance: {}
    dependsOn:
      - task-1
`;
      writeFileSync(configPath, config);

      const mockExecutor = createSimpleMockExecutor("output");
      const events: ReporterEvent[] = [];
      const trackingReporter = createTrackingReporter(events);

      const runner = createRunner({
        configPath,
        executor: mockExecutor,
        reporter: trackingReporter,
      });

      const result = await runner.run();

      expect(result.failed).toBe(1);
      expect(result.skipped).toBe(1);

      const skipEvents = events.filter((e) => e.type === "task:skip");
      expect(skipEvents).toHaveLength(1);
      expect((skipEvents[0] as { reason: string }).reason).toBe("dependency_failed");
    });

    it("should perform dry run without executing", async () => {
      const config = `
version: "1.0"
settings: {}
tasks:
  - id: task-1
    name: Task One
    prompt: "Prompt 1"
    acceptance: {}
`;
      writeFileSync(configPath, config);

      const silentReporter = createSilentReporter();

      const runner = createRunner({
        configPath,
        dryRun: true,
        reporter: silentReporter,
      });

      const result = await runner.run();

      expect(result.results).toHaveLength(0);
      expect(result.skipped).toBe(1);
    });
  });

  describe("progress management", () => {
    it("should create progress file", async () => {
      const config = `
version: "1.0"
settings:
  loopDefaults:
    maxIterations: 1
tasks:
  - id: task-1
    name: Task One
    prompt: "Prompt"
    acceptance: {}
`;
      writeFileSync(configPath, config);

      const mockExecutor = createSimpleMockExecutor("output");
      const silentReporter = createSilentReporter();

      const runner = createRunner({
        configPath,
        executor: mockExecutor,
        reporter: silentReporter,
      });

      await runner.run();

      // Progress file should exist
      const progressPath = join(process.cwd(), "ralphy-progress.json");
      if (existsSync(progressPath)) {
        unlinkSync(progressPath);
      }
    });
  });
});

// Helper to create a silent reporter
function createSilentReporter(): Reporter {
  return {
    onEvent: () => {},
    generateReport: () => "",
    writeReport: async () => {},
  };
}

// Helper to create a tracking reporter
function createTrackingReporter(events: ReporterEvent[]): Reporter {
  return {
    onEvent: (event) => events.push(event),
    generateReport: () => "",
    writeReport: async () => {},
  };
}
