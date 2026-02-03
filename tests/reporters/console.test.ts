/**
 * Tests for Console Reporter
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { Writable } from "node:stream";
import { ConsoleReporter, createConsoleReporter } from "../../src/reporters/console.js";
import type { TaskResult } from "../../src/types/result.js";
import type {
  RunStartEvent,
  RunCompleteEvent,
  TaskStartEvent,
  TaskCompleteEvent,
  TaskSkipEvent,
  ErrorEvent,
} from "../../src/reporters/types.js";

// Mock writable stream to capture output
class MockStream extends Writable {
  output: string[] = [];

  _write(
    chunk: Buffer | string,
    _encoding: string,
    callback: (error?: Error | null) => void
  ): void {
    this.output.push(chunk.toString());
    callback();
  }

  getOutput(): string {
    return this.output.join("");
  }

  clear(): void {
    this.output = [];
  }
}

describe("ConsoleReporter", () => {
  let mockStream: MockStream;
  let reporter: ConsoleReporter;

  beforeEach(() => {
    mockStream = new MockStream();
    reporter = createConsoleReporter({
      stream: mockStream,
      color: false, // Disable colors for testing
    });
  });

  describe("onEvent", () => {
    it("should handle run:start event", () => {
      const event: RunStartEvent = {
        type: "run:start",
        timestamp: new Date(),
        config: {
          version: "1.0",
          settings: {},
          tasks: [],
        },
        taskCount: 3,
        resuming: false,
      };

      reporter.onEvent(event);

      const output = mockStream.getOutput();
      expect(output).toContain("Starting Ralphy Run");
      expect(output).toContain("3 tasks");
    });

    it("should indicate resuming when applicable", () => {
      const event: RunStartEvent = {
        type: "run:start",
        timestamp: new Date(),
        config: {
          version: "1.0",
          settings: {},
          tasks: [],
        },
        taskCount: 2,
        resuming: true,
      };

      reporter.onEvent(event);

      const output = mockStream.getOutput();
      expect(output).toContain("Resuming");
    });

    it("should handle run:complete event with all passed", () => {
      const results: TaskResult[] = [
        createMockResult("task-1", true, 90),
        createMockResult("task-2", true, 85),
      ];

      const event: RunCompleteEvent = {
        type: "run:complete",
        timestamp: new Date(),
        results,
        totalDuration: 5000,
        passed: 2,
        failed: 0,
      };

      reporter.onEvent(event);

      const output = mockStream.getOutput();
      expect(output).toContain("Run Complete");
      expect(output).toContain("2 passed");
      expect(output).toContain("All tasks passed");
    });

    it("should handle run:complete event with failures", () => {
      const results: TaskResult[] = [
        createMockResult("task-1", true, 90),
        createMockResult("task-2", false, 60),
      ];

      const event: RunCompleteEvent = {
        type: "run:complete",
        timestamp: new Date(),
        results,
        totalDuration: 5000,
        passed: 1,
        failed: 1,
      };

      reporter.onEvent(event);

      const output = mockStream.getOutput();
      expect(output).toContain("1 failed");
      expect(output).toContain("task(s) failed");
    });

    it("should handle task:start event", () => {
      const event: TaskStartEvent = {
        type: "task:start",
        timestamp: new Date(),
        task: {
          id: "task-1",
          name: "Test Task",
          prompt: "test prompt",
          acceptance: {},
        },
        taskIndex: 0,
        totalTasks: 3,
      };

      reporter.onEvent(event);

      const output = mockStream.getOutput();
      expect(output).toContain("[1/3]");
      expect(output).toContain("Test Task");
      expect(output).toContain("starting");
    });

    it("should handle task:complete event for passed task", () => {
      const event: TaskCompleteEvent = {
        type: "task:complete",
        timestamp: new Date(),
        task: {
          id: "task-1",
          name: "Test Task",
          prompt: "test prompt",
          acceptance: {},
        },
        result: createMockResult("task-1", true, 92),
        taskIndex: 1,
        totalTasks: 3,
      };

      reporter.onEvent(event);

      const output = mockStream.getOutput();
      expect(output).toContain("[2/3]");
      expect(output).toContain("Test Task");
      expect(output).toContain("92/100");
    });

    it("should handle task:complete event for failed task", () => {
      const event: TaskCompleteEvent = {
        type: "task:complete",
        timestamp: new Date(),
        task: {
          id: "task-1",
          name: "Test Task",
          prompt: "test prompt",
          acceptance: {},
        },
        result: createMockResult("task-1", false, 55),
        taskIndex: 0,
        totalTasks: 2,
      };

      reporter.onEvent(event);

      const output = mockStream.getOutput();
      expect(output).toContain("55/100");
    });

    it("should handle task:skip event", () => {
      const event: TaskSkipEvent = {
        type: "task:skip",
        timestamp: new Date(),
        task: {
          id: "task-1",
          name: "Skipped Task",
          prompt: "test prompt",
          acceptance: {},
        },
        reason: "already_completed",
        taskIndex: 0,
        totalTasks: 2,
      };

      reporter.onEvent(event);

      const output = mockStream.getOutput();
      expect(output).toContain("Skipped Task");
      expect(output).toContain("already completed");
    });

    it("should handle error event", () => {
      const event: ErrorEvent = {
        type: "error",
        timestamp: new Date(),
        error: new Error("Something went wrong"),
        context: "task execution",
      };

      reporter.onEvent(event);

      const output = mockStream.getOutput();
      expect(output).toContain("ERROR");
      expect(output).toContain("Something went wrong");
    });
  });

  describe("generateReport", () => {
    it("should generate text report", () => {
      const results: TaskResult[] = [
        createMockResult("task-1", true, 90),
        createMockResult("task-2", false, 65),
      ];

      const report = reporter.generateReport(results);

      expect(report).toContain("RALPH LOOP RUN SUMMARY");
      expect(report).toContain("TASK RESULTS");
      expect(report).toContain("Task 1");
      expect(report).toContain("Task 2");
    });
  });
});

// Helper function to create mock task results
function createMockResult(
  taskId: string,
  passed: boolean,
  score: number
): TaskResult {
  return {
    taskId,
    taskName: `Task ${taskId.split("-")[1]}`,
    passed,
    finalScore: score,
    iterations: [
      {
        iteration: 1,
        score,
        findings: passed
          ? []
          : [
              {
                severity: "error",
                source: "pattern",
                rule: "test-rule",
                message: "Test error",
              },
            ],
        generatedOutput: "test output",
        feedback: "",
        durationMs: 1000,
      },
    ],
    improvement: 0,
    converged: passed,
    bestIteration: 1,
    stopReason: passed ? "quality_threshold_met" : "max_iterations_reached",
    totalDurationMs: 1000,
  };
}
