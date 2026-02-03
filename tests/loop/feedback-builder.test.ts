/**
 * Tests for feedback-builder.ts
 */

import { describe, it, expect } from "vitest";
import {
  buildFeedbackFromEvaluation,
  buildFeedbackFromFindings,
  estimateFindingImpact,
  sortFindingsByImpact,
  getPrioritizedSuggestions,
  type FeedbackOptions,
} from "../../src/loop/feedback-builder.js";
import type {
  EvaluationResult,
  Finding,
  CommandResult,
} from "../../src/types/result.js";

// Helper to create findings
function createFinding(
  severity: "error" | "warning" | "info",
  message: string,
  overrides: Partial<Finding> = {}
): Finding {
  return {
    severity,
    source: "pattern",
    rule: `test-rule-${severity}`,
    message,
    ...overrides,
  };
}

// Helper to create command result
function createCommandResult(
  command: string,
  passed: boolean,
  overrides: Partial<CommandResult> = {}
): CommandResult {
  return {
    command,
    passed,
    exitCode: passed ? 0 : 1,
    stdout: "",
    stderr: passed ? "" : "Error output",
    duration: 100,
    ...overrides,
  };
}

// Helper to create evaluation result
function createEvaluationResult(
  overrides: Partial<EvaluationResult> = {}
): EvaluationResult {
  return {
    score: 50,
    passed: false,
    findings: [],
    matchedCorrect: [],
    matchedIncorrect: [],
    commandResults: [],
    ...overrides,
  };
}

// Default feedback options
const defaultOptions: FeedbackOptions = {
  score: 50,
  targetScore: 80,
  iteration: 1,
  maxIterations: 5,
  includeCommandOutput: true,
  includeCodeSnippets: true,
};

describe("feedback-builder", () => {
  describe("buildFeedbackFromEvaluation", () => {
    it("should include header with iteration info", () => {
      const evaluation = createEvaluationResult();
      const feedback = buildFeedbackFromEvaluation(evaluation, defaultOptions);

      expect(feedback).toContain("Feedback from Previous Attempt");
      expect(feedback).toContain("iteration 1/5");
      expect(feedback).toContain("50/100");
    });

    it("should show points needed to pass", () => {
      const evaluation = createEvaluationResult();
      const feedback = buildFeedbackFromEvaluation(evaluation, {
        ...defaultOptions,
        score: 60,
        targetScore: 80,
      });

      expect(feedback).toContain("20 more points");
    });

    it("should group errors under ERRORS section", () => {
      const evaluation = createEvaluationResult({
        findings: [
          createFinding("error", "Critical error 1"),
          createFinding("error", "Critical error 2"),
        ],
      });
      const feedback = buildFeedbackFromEvaluation(evaluation, defaultOptions);

      expect(feedback).toContain("ERRORS (Must Fix)");
      expect(feedback).toContain("Critical error 1");
      expect(feedback).toContain("Critical error 2");
    });

    it("should group warnings under WARNINGS section", () => {
      const evaluation = createEvaluationResult({
        findings: [
          createFinding("warning", "Warning 1"),
          createFinding("warning", "Warning 2"),
        ],
      });
      const feedback = buildFeedbackFromEvaluation(evaluation, defaultOptions);

      expect(feedback).toContain("WARNINGS (Should Fix)");
      expect(feedback).toContain("Warning 1");
      expect(feedback).toContain("Warning 2");
    });

    it("should group info under INFO section", () => {
      const evaluation = createEvaluationResult({
        findings: [createFinding("info", "Info message")],
      });
      const feedback = buildFeedbackFromEvaluation(evaluation, defaultOptions);

      expect(feedback).toContain("INFO");
      expect(feedback).toContain("Info message");
    });

    it("should include suggestions when present", () => {
      const evaluation = createEvaluationResult({
        findings: [
          createFinding("error", "Missing function", {
            suggestion: "Add the required function",
          }),
        ],
      });
      const feedback = buildFeedbackFromEvaluation(evaluation, defaultOptions);

      expect(feedback).toContain("SUGGESTION: Add the required function");
    });

    it("should include code snippets when enabled", () => {
      const evaluation = createEvaluationResult({
        findings: [
          createFinding("error", "Bad code", {
            codeSnippet: "const x = undefined;",
          }),
        ],
      });
      const feedback = buildFeedbackFromEvaluation(evaluation, {
        ...defaultOptions,
        includeCodeSnippets: true,
      });

      expect(feedback).toContain("CODE:");
      expect(feedback).toContain("const x = undefined");
    });

    it("should truncate long code snippets", () => {
      const longSnippet = "a".repeat(200);
      const evaluation = createEvaluationResult({
        findings: [
          createFinding("error", "Long code", {
            codeSnippet: longSnippet,
          }),
        ],
      });
      const feedback = buildFeedbackFromEvaluation(evaluation, defaultOptions);

      expect(feedback).toContain("...");
      expect(feedback.length).toBeLessThan(longSnippet.length + 500);
    });

    it("should list incorrect patterns found", () => {
      const evaluation = createEvaluationResult({
        matchedIncorrect: ["console.log", "debugger"],
      });
      const feedback = buildFeedbackFromEvaluation(evaluation, defaultOptions);

      expect(feedback).toContain("INCORRECT PATTERNS DETECTED");
      expect(feedback).toContain("console.log");
      expect(feedback).toContain("debugger");
    });

    it("should list failed commands", () => {
      const evaluation = createEvaluationResult({
        commandResults: [
          createCommandResult("npm test", false, { stderr: "Test failed" }),
        ],
      });
      const feedback = buildFeedbackFromEvaluation(evaluation, defaultOptions);

      expect(feedback).toContain("FAILED COMMANDS");
      expect(feedback).toContain("npm test");
    });

    it("should include command output when enabled", () => {
      const evaluation = createEvaluationResult({
        commandResults: [
          createCommandResult("npm test", false, {
            stderr: "Error: assertion failed",
          }),
        ],
      });
      const feedback = buildFeedbackFromEvaluation(evaluation, {
        ...defaultOptions,
        includeCommandOutput: true,
      });

      expect(feedback).toContain("assertion failed");
    });

    it("should show what is working", () => {
      const evaluation = createEvaluationResult({
        matchedCorrect: ["export function", "async/await"],
      });
      const feedback = buildFeedbackFromEvaluation(evaluation, defaultOptions);

      expect(feedback).toContain("WHAT'S WORKING");
      expect(feedback).toContain("2 expected pattern(s)");
    });

    it("should include closing instructions", () => {
      const evaluation = createEvaluationResult();
      const feedback = buildFeedbackFromEvaluation(evaluation, defaultOptions);

      expect(feedback).toContain("improved code");
      expect(feedback).toContain("ERRORS first");
    });
  });

  describe("buildFeedbackFromFindings", () => {
    it("should build feedback from findings only", () => {
      const findings = [
        createFinding("error", "Error 1"),
        createFinding("warning", "Warning 1"),
      ];
      const feedback = buildFeedbackFromFindings(findings, 50, 80);

      expect(feedback).toContain("50/100");
      expect(feedback).toContain("80");
      expect(feedback).toContain("Error 1");
      expect(feedback).toContain("Warning 1");
    });

    it("should work with empty findings", () => {
      const feedback = buildFeedbackFromFindings([], 50, 80);

      expect(feedback).toContain("Feedback");
      expect(feedback).not.toContain("ERRORS");
      expect(feedback).not.toContain("WARNINGS");
    });
  });

  describe("estimateFindingImpact", () => {
    it("should return 20 for errors", () => {
      const finding = createFinding("error", "Error");
      expect(estimateFindingImpact(finding)).toBe(20);
    });

    it("should return 5 for warnings", () => {
      const finding = createFinding("warning", "Warning");
      expect(estimateFindingImpact(finding)).toBe(5);
    });

    it("should return 0 for info", () => {
      const finding = createFinding("info", "Info");
      expect(estimateFindingImpact(finding)).toBe(0);
    });
  });

  describe("sortFindingsByImpact", () => {
    it("should sort errors first, then warnings, then info", () => {
      const findings = [
        createFinding("info", "Info"),
        createFinding("error", "Error"),
        createFinding("warning", "Warning"),
      ];
      const sorted = sortFindingsByImpact(findings);

      expect(sorted[0]!.severity).toBe("error");
      expect(sorted[1]!.severity).toBe("warning");
      expect(sorted[2]!.severity).toBe("info");
    });

    it("should not mutate original array", () => {
      const findings = [
        createFinding("info", "Info"),
        createFinding("error", "Error"),
      ];
      const original = [...findings];
      sortFindingsByImpact(findings);

      expect(findings[0]!.severity).toBe(original[0]!.severity);
      expect(findings[1]!.severity).toBe(original[1]!.severity);
    });

    it("should handle empty array", () => {
      const sorted = sortFindingsByImpact([]);
      expect(sorted).toEqual([]);
    });
  });

  describe("getPrioritizedSuggestions", () => {
    it("should extract suggestions from findings", () => {
      const evaluation = createEvaluationResult({
        findings: [
          createFinding("error", "Error 1", { suggestion: "Fix error 1" }),
          createFinding("warning", "Warning 1", { suggestion: "Fix warning 1" }),
        ],
      });
      const suggestions = getPrioritizedSuggestions(evaluation);

      expect(suggestions).toContain("Fix error 1");
      expect(suggestions).toContain("Fix warning 1");
    });

    it("should prioritize errors over warnings", () => {
      const evaluation = createEvaluationResult({
        findings: [
          createFinding("warning", "Warning", { suggestion: "Fix warning" }),
          createFinding("error", "Error", { suggestion: "Fix error" }),
        ],
      });
      const suggestions = getPrioritizedSuggestions(evaluation);

      expect(suggestions[0]).toBe("Fix error");
      expect(suggestions[1]).toBe("Fix warning");
    });

    it("should limit number of suggestions", () => {
      const evaluation = createEvaluationResult({
        findings: Array.from({ length: 10 }, (_, i) =>
          createFinding("error", `Error ${i}`, { suggestion: `Fix ${i}` })
        ),
      });
      const suggestions = getPrioritizedSuggestions(evaluation, 3);

      expect(suggestions.length).toBe(3);
    });

    it("should generate suggestions from messages when no suggestion provided", () => {
      const evaluation = createEvaluationResult({
        findings: [createFinding("error", "Missing return statement")],
      });
      const suggestions = getPrioritizedSuggestions(evaluation);

      expect(suggestions[0]).toContain("Missing return statement");
    });

    it("should include failed command suggestions", () => {
      const evaluation = createEvaluationResult({
        findings: [],
        commandResults: [createCommandResult("npm test", false)],
      });
      const suggestions = getPrioritizedSuggestions(evaluation);

      expect(suggestions.some((s) => s.includes("npm test"))).toBe(true);
    });
  });
});
