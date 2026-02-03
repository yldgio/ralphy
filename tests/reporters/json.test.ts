/**
 * Tests for JSON Reporter
 */

import { describe, it, expect } from "vitest";
import { JsonReporter, createJsonReporter } from "../../src/reporters/json.js";
import type { TaskResult } from "../../src/types/result.js";
import type { TaskSkipEvent } from "../../src/reporters/types.js";

describe("JsonReporter", () => {
  describe("generateReport", () => {
    it("should generate valid JSON", () => {
      const reporter = createJsonReporter();
      const results: TaskResult[] = [
        createMockResult("task-1", true, 90),
      ];

      const report = reporter.generateReport(results);

      // Should be valid JSON
      expect(() => JSON.parse(report)).not.toThrow();
    });

    it("should include meta information", () => {
      const reporter = createJsonReporter();
      const report = JSON.parse(reporter.generateReport([]));

      expect(report.meta).toBeDefined();
      expect(report.meta.generatedAt).toBeDefined();
      expect(report.meta.version).toBe("0.1.0");
    });

    it("should include summary statistics", () => {
      const reporter = createJsonReporter();
      const results: TaskResult[] = [
        createMockResult("task-1", true, 90),
        createMockResult("task-2", false, 60),
      ];

      const report = JSON.parse(reporter.generateReport(results));

      expect(report.summary.total).toBe(2);
      expect(report.summary.passed).toBe(1);
      expect(report.summary.failed).toBe(1);
      expect(report.summary.totalIterations).toBe(2);
      expect(report.summary.averageScore).toBeCloseTo(75, 0);
    });

    it("should include full results", () => {
      const reporter = createJsonReporter();
      const results: TaskResult[] = [
        createMockResult("task-1", true, 90),
      ];

      const report = JSON.parse(reporter.generateReport(results));

      expect(report.results).toHaveLength(1);
      expect(report.results[0].taskId).toBe("task-1");
      expect(report.results[0].passed).toBe(true);
      expect(report.results[0].finalScore).toBe(90);
    });

    it("should track skipped tasks from events", () => {
      const reporter = createJsonReporter();

      // Emit skip events
      const skipEvent: TaskSkipEvent = {
        type: "task:skip",
        timestamp: new Date(),
        task: { id: "task-1", name: "Skipped", prompt: "", acceptance: {} },
        reason: "already_completed",
        taskIndex: 0,
        totalTasks: 2,
      };
      reporter.onEvent(skipEvent);
      reporter.onEvent(skipEvent);

      const report = JSON.parse(reporter.generateReport([]));

      expect(report.summary.skipped).toBe(2);
    });
  });

  describe("buildReport", () => {
    it("should return object instead of string", () => {
      const reporter = createJsonReporter();
      const results: TaskResult[] = [
        createMockResult("task-1", true, 90),
      ];

      const report = reporter.buildReport(results);

      expect(typeof report).toBe("object");
      expect(report.meta).toBeDefined();
      expect(report.summary).toBeDefined();
      expect(report.results).toBeDefined();
    });
  });
});

// Helper to create mock results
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
        findings: [],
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
