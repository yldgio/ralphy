/**
 * Tests for reporter types and utilities
 */

import { describe, it, expect } from "vitest";
import {
  calculateRunSummary,
  formatDuration,
  formatFinding,
} from "../../src/reporters/types.js";
import type { TaskResult, Finding } from "../../src/types/result.js";

describe("calculateRunSummary", () => {
  it("should calculate summary for empty results", () => {
    const summary = calculateRunSummary([]);

    expect(summary.total).toBe(0);
    expect(summary.passed).toBe(0);
    expect(summary.failed).toBe(0);
    expect(summary.totalIterations).toBe(0);
    expect(summary.averageScore).toBe(0);
    expect(summary.totalDuration).toBe(0);
  });

  it("should calculate summary for single passed task", () => {
    const results: TaskResult[] = [
      {
        taskId: "task-1",
        taskName: "Task 1",
        passed: true,
        finalScore: 90,
        iterations: [
          {
            iteration: 1,
            score: 90,
            findings: [],
            generatedOutput: "output",
            feedback: "",
            durationMs: 1000,
          },
        ],
        improvement: 0,
        converged: true,
        bestIteration: 1,
        stopReason: "quality_threshold_met",
        totalDurationMs: 1000,
      },
    ];

    const summary = calculateRunSummary(results);

    expect(summary.total).toBe(1);
    expect(summary.passed).toBe(1);
    expect(summary.failed).toBe(0);
    expect(summary.totalIterations).toBe(1);
    expect(summary.averageScore).toBe(90);
    expect(summary.totalDuration).toBe(1000);
  });

  it("should calculate summary for mixed results", () => {
    const results: TaskResult[] = [
      {
        taskId: "task-1",
        taskName: "Task 1",
        passed: true,
        finalScore: 85,
        iterations: [
          { iteration: 1, score: 70, findings: [], generatedOutput: "", feedback: "", durationMs: 500 },
          { iteration: 2, score: 85, findings: [], generatedOutput: "", feedback: "", durationMs: 500 },
        ],
        improvement: 15,
        converged: true,
        bestIteration: 2,
        stopReason: "quality_threshold_met",
        totalDurationMs: 1000,
      },
      {
        taskId: "task-2",
        taskName: "Task 2",
        passed: false,
        finalScore: 60,
        iterations: [
          { iteration: 1, score: 60, findings: [], generatedOutput: "", feedback: "", durationMs: 800 },
        ],
        improvement: 0,
        converged: false,
        bestIteration: 1,
        stopReason: "max_iterations_reached",
        totalDurationMs: 800,
      },
    ];

    const summary = calculateRunSummary(results);

    expect(summary.total).toBe(2);
    expect(summary.passed).toBe(1);
    expect(summary.failed).toBe(1);
    expect(summary.totalIterations).toBe(3);
    expect(summary.averageScore).toBeCloseTo(72.5, 1);
    expect(summary.totalDuration).toBe(1800);
  });
});

describe("formatDuration", () => {
  it("should format milliseconds", () => {
    expect(formatDuration(500)).toBe("500ms");
  });

  it("should format seconds", () => {
    expect(formatDuration(1500)).toBe("1.5s");
    expect(formatDuration(59999)).toBe("60.0s");
  });

  it("should format minutes and seconds", () => {
    expect(formatDuration(60000)).toBe("1m 0s");
    expect(formatDuration(90000)).toBe("1m 30s");
    expect(formatDuration(125000)).toBe("2m 5s");
  });

  it("should handle edge cases", () => {
    expect(formatDuration(0)).toBe("0ms");
    expect(formatDuration(999)).toBe("999ms");
    expect(formatDuration(1000)).toBe("1.0s");
  });
});

describe("formatFinding", () => {
  it("should format error finding", () => {
    const finding: Finding = {
      severity: "error",
      source: "pattern",
      rule: "expected-pattern",
      message: "Pattern not found",
    };

    expect(formatFinding(finding)).toBe("[ERROR] Pattern not found");
  });

  it("should format warning finding", () => {
    const finding: Finding = {
      severity: "warning",
      source: "command",
      rule: "pnpm test",
      message: "Some tests failed",
    };

    expect(formatFinding(finding)).toBe("[WARN] Some tests failed");
  });

  it("should format info finding", () => {
    const finding: Finding = {
      severity: "info",
      source: "criteria-file",
      rule: "correct-pattern",
      message: "Good pattern detected",
    };

    expect(formatFinding(finding)).toBe("[INFO] Good pattern detected");
  });

  it("should include suggestion when present", () => {
    const finding: Finding = {
      severity: "error",
      source: "pattern",
      rule: "expected-pattern",
      message: "Pattern not found",
      suggestion: "Add the missing pattern",
    };

    expect(formatFinding(finding)).toBe(
      "[ERROR] Pattern not found -> Add the missing pattern"
    );
  });
});
