import { describe, it, expect } from "vitest";
import {
  runCommand,
  runValidationCommand,
  runValidationCommands,
  calculateCommandScore,
} from "../../src/evaluator/command-runner.js";
import type { ValidationCommand } from "../../src/types/task.js";

describe("runCommand", () => {
  it("should execute a simple command and return result", async () => {
    const result = await runCommand("echo hello");

    expect(result.exitCode).toBe(0);
    expect(result.stdout.trim()).toBe("hello");
    expect(result.passed).toBe(true);
    expect(result.duration).toBeGreaterThan(0);
  });

  it("should capture non-zero exit codes", async () => {
    const result = await runCommand("exit 1");

    expect(result.exitCode).toBe(1);
    expect(result.passed).toBe(false);
  });

  it("should capture stderr output", async () => {
    // Cross-platform way to write to stderr
    const result = await runCommand("node -e \"console.error('error message')\"");

    expect(result.stderr).toContain("error message");
  });

  it("should respect working directory option", async () => {
    const result = await runCommand("cd", { cwd: process.cwd() });

    expect(result.exitCode).toBe(0);
  });

  it("should handle command timeout", async () => {
    // Use a more aggressive timeout and simpler command that works cross-platform
    const result = await runCommand("node -e \"setInterval(() => {}, 100)\"", {
      timeout: 200,
    });

    expect(result.passed).toBe(false);
    // On some platforms, stderr may be empty if process was killed
    expect(result.exitCode).not.toBe(0);
  }, 15000);

  it("should handle invalid commands gracefully", async () => {
    const result = await runCommand("nonexistent-command-xyz-123");

    expect(result.passed).toBe(false);
    expect(result.exitCode).not.toBe(0);
  });
});

describe("runValidationCommand", () => {
  it("should pass when exit code matches expected", async () => {
    const command: ValidationCommand = {
      command: "echo test",
      expectedExitCode: 0,
    };

    const result = await runValidationCommand(command);

    expect(result.passed).toBe(true);
  });

  it("should fail when exit code does not match expected", async () => {
    const command: ValidationCommand = {
      command: "exit 1",
      expectedExitCode: 0,
    };

    const result = await runValidationCommand(command);

    expect(result.passed).toBe(false);
  });

  it("should check output patterns when specified", async () => {
    const command: ValidationCommand = {
      command: "echo 'All tests passed'",
      outputPatterns: ["tests passed"],
    };

    const result = await runValidationCommand(command);

    expect(result.passed).toBe(true);
  });

  it("should fail when output patterns do not match", async () => {
    const command: ValidationCommand = {
      command: "echo 'Some tests failed'",
      outputPatterns: ["tests passed"],
    };

    const result = await runValidationCommand(command);

    expect(result.passed).toBe(false);
  });

  it("should handle multiple output patterns", async () => {
    const command: ValidationCommand = {
      command: "echo 'hello world from test'",
      outputPatterns: ["hello", "world", "test"],
    };

    const result = await runValidationCommand(command);

    expect(result.passed).toBe(true);
  });

  it("should fail if any output pattern is missing", async () => {
    const command: ValidationCommand = {
      command: "echo 'hello world'",
      outputPatterns: ["hello", "missing"],
    };

    const result = await runValidationCommand(command);

    expect(result.passed).toBe(false);
  });
});

describe("runValidationCommands", () => {
  it("should run multiple commands and return all results", async () => {
    const commands: ValidationCommand[] = [
      { command: "echo first" },
      { command: "echo second" },
    ];

    const { results, findings } = await runValidationCommands(commands);

    expect(results).toHaveLength(2);
    expect(results[0].stdout).toContain("first");
    expect(results[1].stdout).toContain("second");
    expect(findings).toHaveLength(0);
  });

  it("should create findings for failed commands", async () => {
    const commands: ValidationCommand[] = [
      { command: "echo success" },
      { command: "exit 1" },
    ];

    const { results, findings } = await runValidationCommands(commands);

    expect(results).toHaveLength(2);
    expect(findings).toHaveLength(1);
    expect(findings[0].severity).toBe("error");
    expect(findings[0].source).toBe("command");
  });

  it("should include suggestion in findings", async () => {
    const commands: ValidationCommand[] = [{ command: "exit 42" }];

    const { findings } = await runValidationCommands(commands);

    expect(findings[0].suggestion).toBeDefined();
  });
});

describe("calculateCommandScore", () => {
  it("should return 100 when all commands pass", () => {
    const commands: ValidationCommand[] = [
      { command: "echo 1" },
      { command: "echo 2" },
    ];
    const results = [
      { command: "echo 1", exitCode: 0, stdout: "", stderr: "", passed: true, duration: 100 },
      { command: "echo 2", exitCode: 0, stdout: "", stderr: "", passed: true, duration: 100 },
    ];

    const score = calculateCommandScore(commands, results);

    expect(score).toBe(100);
  });

  it("should return 0 when all commands fail", () => {
    const commands: ValidationCommand[] = [
      { command: "exit 1" },
      { command: "exit 1" },
    ];
    const results = [
      { command: "exit 1", exitCode: 1, stdout: "", stderr: "", passed: false, duration: 100 },
      { command: "exit 1", exitCode: 1, stdout: "", stderr: "", passed: false, duration: 100 },
    ];

    const score = calculateCommandScore(commands, results);

    expect(score).toBe(0);
  });

  it("should return proportional score for mixed results", () => {
    const commands: ValidationCommand[] = [
      { command: "echo 1" },
      { command: "exit 1" },
    ];
    const results = [
      { command: "echo 1", exitCode: 0, stdout: "", stderr: "", passed: true, duration: 100 },
      { command: "exit 1", exitCode: 1, stdout: "", stderr: "", passed: false, duration: 100 },
    ];

    const score = calculateCommandScore(commands, results);

    expect(score).toBe(50);
  });

  it("should respect command weights", () => {
    const commands: ValidationCommand[] = [
      { command: "echo 1", weight: 3 },
      { command: "exit 1", weight: 1 },
    ];
    const results = [
      { command: "echo 1", exitCode: 0, stdout: "", stderr: "", passed: true, duration: 100 },
      { command: "exit 1", exitCode: 1, stdout: "", stderr: "", passed: false, duration: 100 },
    ];

    const score = calculateCommandScore(commands, results);

    // 3/4 = 75%
    expect(score).toBe(75);
  });

  it("should return 100 for empty commands array", () => {
    const score = calculateCommandScore([], []);

    expect(score).toBe(100);
  });
});
