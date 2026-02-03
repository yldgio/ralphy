/**
 * End-to-end integration tests for Ralphy
 * Tests the full flow from config loading to result generation
 */

import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { writeFileSync, existsSync, mkdirSync, rmSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

import { createRunner, validate, listTasks } from "../src/runner.js";
import { MockExecutor, createSimpleMockExecutor } from "../src/executor/mock-executor.js";
import { MarkdownReporter } from "../src/reporters/markdown.js";
import { JsonReporter } from "../src/reporters/json.js";
import type { Reporter, ReporterEvent } from "../src/reporters/types.js";
import type { Task } from "../src/types/index.js";

describe("End-to-end Integration", () => {
  let tempDir: string;
  let configPath: string;
  let outputDir: string;

  beforeEach(() => {
    tempDir = join(tmpdir(), `ralphy-e2e-${Date.now()}`);
    outputDir = join(tempDir, "output");
    mkdirSync(tempDir, { recursive: true });
    mkdirSync(outputDir, { recursive: true });
    configPath = join(tempDir, "config.yaml");
  });

  afterEach(() => {
    if (existsSync(tempDir)) {
      rmSync(tempDir, { recursive: true, force: true });
    }
    // Cleanup progress file if created - with force and retry
    const progressPath = join(process.cwd(), "ralphy-progress.json");
    try {
      if (existsSync(progressPath)) {
        rmSync(progressPath, { force: true });
      }
    } catch {
      // Ignore errors - file may be locked or already deleted
    }
  });

  describe("multi-task workflow", () => {
    it("should execute multiple dependent tasks in correct order", async () => {
      const config = `
version: "1.0"

settings:
  workDir: "${outputDir.replace(/\\/g, "/")}"
  loopDefaults:
    maxIterations: 2
    acceptanceThreshold: 70

tasks:
  - id: "setup"
    name: "Project Setup"
    priority: 100
    prompt: "Initialize the project"
    acceptance:
      expectedPatterns:
        - "initialized"

  - id: "add-feature"
    name: "Add Feature"
    priority: 90
    dependsOn:
      - "setup"
    prompt: "Add a new feature"
    acceptance:
      expectedPatterns:
        - "feature"
        - "export"

  - id: "add-tests"
    name: "Add Tests"
    priority: 80
    dependsOn:
      - "add-feature"
    prompt: "Add tests for the feature"
    acceptance:
      expectedPatterns:
        - "test"
        - "expect"
`;
      writeFileSync(configPath, config);

      // Create mock executor with task-specific responses
      const executionOrder: string[] = [];
      const mockExecutor = new MockExecutor({
        responses: [
          { taskId: "setup", output: "Project initialized successfully" },
          { taskId: "add-feature", output: "export function newFeature() { return true; }" },
          { taskId: "add-tests", output: "test('feature works', () => { expect(true).toBe(true); });" },
        ],
        onExecute: (task) => {
          executionOrder.push(task.id);
        },
      });

      const silentReporter = createSilentReporter();

      const runner = createRunner({
        configPath,
        executor: mockExecutor,
        reporter: silentReporter,
      });

      const result = await runner.run();

      // All tasks should pass
      expect(result.success).toBe(true);
      expect(result.passed).toBe(3);
      expect(result.failed).toBe(0);
      expect(result.skipped).toBe(0);

      // Tasks should execute in dependency order
      expect(executionOrder).toEqual(["setup", "add-feature", "add-tests"]);
    });

    it("should skip dependent tasks when parent fails", async () => {
      const config = `
version: "1.0"

settings:
  loopDefaults:
    maxIterations: 1
    acceptanceThreshold: 100

tasks:
  - id: "parent"
    name: "Parent Task"
    prompt: "Do something"
    acceptance:
      expectedPatterns:
        - "impossible-pattern-xyz"

  - id: "child"
    name: "Child Task"
    dependsOn:
      - "parent"
    prompt: "Do something else"
    acceptance:
      expectedPatterns:
        - "output"
`;
      writeFileSync(configPath, config);

      const mockExecutor = createSimpleMockExecutor("some output");

      const events: ReporterEvent[] = [];
      const trackingReporter = createTrackingReporter(events);

      const runner = createRunner({
        configPath,
        executor: mockExecutor,
        reporter: trackingReporter,
      });

      const result = await runner.run();

      expect(result.success).toBe(false);
      expect(result.failed).toBe(1);
      expect(result.skipped).toBe(1);

      // Verify skip event was emitted
      const skipEvents = events.filter((e) => e.type === "task:skip");
      expect(skipEvents).toHaveLength(1);
      expect((skipEvents[0] as { task: Task }).task.id).toBe("child");
    });

    it("should iterate with feedback until threshold is met", async () => {
      const config = `
version: "1.0"

settings:
  loopDefaults:
    maxIterations: 5
    acceptanceThreshold: 80
    includeFeedback: true

tasks:
  - id: "iterative-task"
    name: "Iterative Task"
    prompt: "Create a function"
    acceptance:
      expectedPatterns:
        - "function"
        - "export"
        - "return"
`;
      writeFileSync(configPath, config);

      // Track iteration count through onExecute callback
      let callCount = 0;
      const mockExecutor = new MockExecutor({
        defaultResponse: "export function hello() { return 'hi'; }",
        onExecute: () => {
          callCount++;
        },
      });

      const events: ReporterEvent[] = [];
      const trackingReporter = createTrackingReporter(events);

      const runner = createRunner({
        configPath,
        executor: mockExecutor,
        reporter: trackingReporter,
      });

      const result = await runner.run();

      expect(result.success).toBe(true);
      expect(callCount).toBeGreaterThanOrEqual(1);

      // Verify iteration events
      const iterEvents = events.filter((e) => e.type === "iteration:complete");
      expect(iterEvents.length).toBeGreaterThanOrEqual(1);
    });
  });

  describe("reporters integration", () => {
    it("should generate markdown report", async () => {
      const config = `
version: "1.0"

settings:
  loopDefaults:
    maxIterations: 1
    acceptanceThreshold: 50

tasks:
  - id: "task-1"
    name: "First Task"
    prompt: "Do task 1"
    acceptance:
      expectedPatterns:
        - "done"

  - id: "task-2"
    name: "Second Task"
    prompt: "Do task 2"
    acceptance:
      expectedPatterns:
        - "completed"
`;
      writeFileSync(configPath, config);

      const mockExecutor = new MockExecutor({
        responses: [
          { taskId: "task-1", output: "Task done" },
          { taskId: "task-2", output: "Task completed" },
        ],
      });

      const reporter = new MarkdownReporter();

      const runner = createRunner({
        configPath,
        executor: mockExecutor,
        reporter,
      });

      const result = await runner.run();
      expect(result.success).toBe(true);

      const markdown = reporter.generateReport(result.results);

      // Verify markdown structure
      expect(markdown).toContain("# Ralphy Run Report");
      expect(markdown).toContain("## Summary");
      expect(markdown).toContain("## Task Results");
      expect(markdown).toContain("First Task");
      expect(markdown).toContain("Second Task");
      expect(markdown).toContain("Passed");
    });

    it("should generate JSON report", async () => {
      const config = `
version: "1.0"

settings:
  loopDefaults:
    maxIterations: 1

tasks:
  - id: "json-task"
    name: "JSON Test Task"
    prompt: "Test"
    acceptance:
      expectedPatterns:
        - "output"
`;
      writeFileSync(configPath, config);

      const mockExecutor = createSimpleMockExecutor("test output here");

      const reporter = new JsonReporter();

      const runner = createRunner({
        configPath,
        executor: mockExecutor,
        reporter,
      });

      const result = await runner.run();
      expect(result.success).toBe(true);

      const jsonOutput = reporter.generateReport(result.results);
      const parsed = JSON.parse(jsonOutput);

      expect(parsed).toHaveProperty("meta");
      expect(parsed).toHaveProperty("summary");
      expect(parsed).toHaveProperty("results");
      expect(parsed.summary.passed).toBe(1);
      expect(parsed.results[0].taskId).toBe("json-task");
    });

    it("should write report to file", async () => {
      const config = `
version: "1.0"

settings:
  loopDefaults:
    maxIterations: 1

tasks:
  - id: "file-task"
    name: "File Report Task"
    prompt: "Test"
    acceptance: {}
`;
      writeFileSync(configPath, config);

      const mockExecutor = createSimpleMockExecutor("output");

      const reportPath = join(tempDir, "report.md");
      const reporter = new MarkdownReporter();

      const runner = createRunner({
        configPath,
        executor: mockExecutor,
        reporter,
      });

      const result = await runner.run();
      await reporter.writeReport(result.results, reportPath);

      expect(existsSync(reportPath)).toBe(true);
      const content = readFileSync(reportPath, "utf-8");
      expect(content).toContain("# Ralphy Run Report");
    });
  });

  describe("config validation", () => {
    it("should validate the simple example config", async () => {
      const simpleConfig = readFileSync(
        join(process.cwd(), "examples/tasks/simple.yaml"),
        "utf-8"
      );
      const testConfigPath = join(tempDir, "simple.yaml");
      writeFileSync(testConfigPath, simpleConfig);

      const result = await validate(testConfigPath);

      expect(result.valid).toBe(true);
      expect(result.config).toBeDefined();
      expect(result.config!.tasks).toHaveLength(1);
      expect(result.config!.tasks[0].id).toBe("hello-world");
    });

    it("should validate the full-project example config", async () => {
      const fullConfig = readFileSync(
        join(process.cwd(), "examples/tasks/full-project.yaml"),
        "utf-8"
      );
      const testConfigPath = join(tempDir, "full-project.yaml");
      writeFileSync(testConfigPath, fullConfig);

      const result = await validate(testConfigPath);

      expect(result.valid).toBe(true);
      expect(result.config).toBeDefined();
      expect(result.config!.tasks.length).toBeGreaterThan(1);

      // Verify dependency structure
      const addRoutesTask = result.config!.tasks.find((t) => t.id === "add-routes");
      expect(addRoutesTask?.dependsOn).toContain("add-express");
    });

    it("should list tasks from example config", async () => {
      const fullConfig = readFileSync(
        join(process.cwd(), "examples/tasks/full-project.yaml"),
        "utf-8"
      );
      const testConfigPath = join(tempDir, "full-project.yaml");
      writeFileSync(testConfigPath, fullConfig);

      const tasks = await listTasks(testConfigPath);

      expect(tasks.length).toBeGreaterThan(0);

      const taskIds = tasks.map((t) => t.id);
      expect(taskIds).toContain("init-project");
      expect(taskIds).toContain("add-express");
      expect(taskIds).toContain("add-routes");
    });
  });

  describe("task filtering", () => {
    it("should filter tasks by tag", async () => {
      const config = `
version: "1.0"

settings:
  loopDefaults:
    maxIterations: 1

tasks:
  - id: "api-task"
    name: "API Task"
    prompt: "Create API"
    acceptance: {}
    tags:
      - api
      - backend

  - id: "ui-task"
    name: "UI Task"
    prompt: "Create UI"
    acceptance: {}
    tags:
      - frontend
      - ui

  - id: "test-task"
    name: "Test Task"
    prompt: "Add tests"
    acceptance: {}
    tags:
      - testing
`;
      writeFileSync(configPath, config);

      const mockExecutor = createSimpleMockExecutor("output");

      const silentReporter = createSilentReporter();

      // Filter by 'api' tag
      const runner = createRunner({
        configPath,
        filter: "api",
        executor: mockExecutor,
        reporter: silentReporter,
      });

      const result = await runner.run();

      expect(result.results).toHaveLength(1);
      expect(result.results[0].taskId).toBe("api-task");
    });

    it("should filter tasks by name pattern", async () => {
      const config = `
version: "1.0"

settings:
  loopDefaults:
    maxIterations: 1

tasks:
  - id: "auth-login"
    name: "Authentication Login"
    prompt: "Create login"
    acceptance: {}

  - id: "auth-logout"
    name: "Authentication Logout"
    prompt: "Create logout"
    acceptance: {}

  - id: "user-profile"
    name: "User Profile"
    prompt: "Create profile"
    acceptance: {}
`;
      writeFileSync(configPath, config);

      const mockExecutor = createSimpleMockExecutor("output");

      const silentReporter = createSilentReporter();

      // Filter by 'auth' in name
      const runner = createRunner({
        configPath,
        filter: "auth",
        executor: mockExecutor,
        reporter: silentReporter,
      });

      const result = await runner.run();

      expect(result.results).toHaveLength(2);
      const taskIds = result.results.map((r) => r.taskId);
      expect(taskIds).toContain("auth-login");
      expect(taskIds).toContain("auth-logout");
    });
  });

  describe("error handling", () => {
    it("should handle non-existent config file gracefully", async () => {
      const runner = createRunner({
        configPath: "/non/existent/config.yaml",
        reporter: createSilentReporter(),
      });

      const result = await runner.run();

      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
    });

    it("should handle invalid YAML gracefully", async () => {
      writeFileSync(configPath, "invalid: yaml: content: [broken");

      const runner = createRunner({
        configPath,
        reporter: createSilentReporter(),
      });

      const result = await runner.run();

      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
    });

    it("should detect circular dependencies", async () => {
      const config = `
version: "1.0"

settings:
  loopDefaults:
    maxIterations: 1

tasks:
  - id: "task-a"
    name: "Task A"
    prompt: "A"
    acceptance: {}
    dependsOn:
      - "task-b"

  - id: "task-b"
    name: "Task B"
    prompt: "B"
    acceptance: {}
    dependsOn:
      - "task-a"
`;
      writeFileSync(configPath, config);

      const runner = createRunner({
        configPath,
        reporter: createSilentReporter(),
      });

      const result = await runner.run();

      expect(result.success).toBe(false);
      // Case-insensitive check for "circular"
      expect(result.error?.message.toLowerCase()).toContain("circular");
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
