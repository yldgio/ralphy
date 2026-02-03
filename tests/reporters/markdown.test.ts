/**
 * Tests for Markdown Reporter
 */

import { describe, it, expect } from "vitest";
import { MarkdownReporter, createMarkdownReporter } from "../../src/reporters/markdown.js";
import type { TaskResult } from "../../src/types/result.js";

describe("MarkdownReporter", () => {
  describe("generateReport", () => {
    it("should generate report header", () => {
      const reporter = createMarkdownReporter();
      const report = reporter.generateReport([]);

      expect(report).toContain("# Ralphy Run Report");
      expect(report).toContain("> Generated:");
    });

    it("should generate summary table", () => {
      const reporter = createMarkdownReporter();
      const results: TaskResult[] = [
        createMockResult("task-1", true, 90),
        createMockResult("task-2", false, 65),
      ];

      const report = reporter.generateReport(results);

      expect(report).toContain("## Summary");
      expect(report).toContain("| Metric | Value |");
      expect(report).toContain("| Total Tasks | 2 |");
      expect(report).toContain("| Passed | 1 |");
      expect(report).toContain("| Failed | 1 |");
    });

    it("should show success message when all pass", () => {
      const reporter = createMarkdownReporter();
      const results: TaskResult[] = [
        createMockResult("task-1", true, 90),
        createMockResult("task-2", true, 85),
      ];

      const report = reporter.generateReport(results);

      expect(report).toContain("✅ **All tasks passed!**");
    });

    it("should show failure message when some fail", () => {
      const reporter = createMarkdownReporter();
      const results: TaskResult[] = [
        createMockResult("task-1", true, 90),
        createMockResult("task-2", false, 60),
      ];

      const report = reporter.generateReport(results);

      expect(report).toContain("❌ **1 task(s) failed**");
    });

    it("should generate task results table", () => {
      const reporter = createMarkdownReporter();
      const results: TaskResult[] = [
        createMockResult("task-1", true, 90),
      ];

      const report = reporter.generateReport(results);

      expect(report).toContain("## Task Results");
      expect(report).toContain("| Status | Task | Score | Iterations | Stop Reason | Duration |");
      expect(report).toContain("| ✅ |");
      expect(report).toContain("| 90/100 |");
    });

    it("should show failed task details", () => {
      const reporter = createMarkdownReporter();
      const results: TaskResult[] = [
        createMockResult("task-1", false, 60),
      ];

      const report = reporter.generateReport(results);

      expect(report).toContain("## Failed Task Details");
      expect(report).toContain("### Task 1");
      expect(report).toContain("**Task ID:** `task-1`");
      expect(report).toContain("**Final Score:** 60/100");
    });

    it("should show findings for failed tasks", () => {
      const reporter = createMarkdownReporter();
      const result: TaskResult = {
        taskId: "task-1",
        taskName: "Task 1",
        passed: false,
        finalScore: 60,
        iterations: [
          {
            iteration: 1,
            score: 60,
            findings: [
              {
                severity: "error",
                source: "pattern",
                rule: "expected-pattern",
                message: "Pattern not found",
                suggestion: "Add the missing pattern",
              },
              {
                severity: "warning",
                source: "command",
                rule: "pnpm test",
                message: "Tests failed",
              },
            ],
            generatedOutput: "",
            feedback: "",
            durationMs: 1000,
          },
        ],
        improvement: 0,
        converged: false,
        bestIteration: 1,
        stopReason: "max_iterations_reached",
        totalDurationMs: 1000,
      };

      const report = reporter.generateReport([result]);

      expect(report).toContain("#### Findings");
      expect(report).toContain("**Errors:**");
      expect(report).toContain("Pattern not found");
      expect(report).toContain("**Warnings:**");
      expect(report).toContain("Tests failed");
    });

    it("should include verbose details when enabled", () => {
      const reporter = createMarkdownReporter({ verbose: true });
      const results: TaskResult[] = [
        createMockResult("task-1", true, 90),
      ];

      const report = reporter.generateReport(results);

      expect(report).toContain("## All Task Details");
      expect(report).toContain("#### Iteration History");
    });

    it("should format stop reasons", () => {
      const reporter = createMarkdownReporter();
      const result = createMockResult("task-1", true, 100);
      result.stopReason = "perfect_score";

      const report = reporter.generateReport([result]);

      expect(report).toContain("Perfect Score");
    });

    it("should include footer", () => {
      const reporter = createMarkdownReporter();
      const report = reporter.generateReport([]);

      expect(report).toContain("*Report generated by");
      expect(report).toContain("Ralphy");
    });
  });

  describe("onEvent", () => {
    it("should not output anything during events", () => {
      const reporter = createMarkdownReporter();
      const consoleSpy = vi.spyOn(console, "log");

      reporter.onEvent({
        type: "run:start",
        timestamp: new Date(),
        config: { version: "1.0", settings: {}, tasks: [] },
        taskCount: 1,
        resuming: false,
      });

      expect(consoleSpy).not.toHaveBeenCalled();
      consoleSpy.mockRestore();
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

// Import vi for spy
import { vi } from "vitest";
