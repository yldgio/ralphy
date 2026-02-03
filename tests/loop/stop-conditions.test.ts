/**
 * Tests for stop-conditions.ts
 */

import { describe, it, expect } from "vitest";
import {
  checkPerfectScore,
  checkQualityThreshold,
  checkMaxIterations,
  checkNoImprovement,
  checkScoreRegression,
  evaluateStopConditions,
  isSuccessfulStop,
  getStopReasonDescription,
  type StopConditionContext,
} from "../../src/loop/stop-conditions.js";
import type { LoopConfig } from "../../src/types/config.js";

// Default loop config for tests
const defaultConfig: LoopConfig = {
  maxIterations: 5,
  acceptanceThreshold: 80,
  improvementThreshold: 5,
  earlyStopOnPerfect: true,
  includeFeedback: true,
};

describe("stop-conditions", () => {
  describe("checkPerfectScore", () => {
    it("should stop when score is 100 and earlyStopOnPerfect is true", () => {
      const result = checkPerfectScore(100, true);
      expect(result.shouldStop).toBe(true);
      expect(result.reason).toBe("perfect_score");
    });

    it("should not stop when score is 100 but earlyStopOnPerfect is false", () => {
      const result = checkPerfectScore(100, false);
      expect(result.shouldStop).toBe(false);
      expect(result.reason).toBeUndefined();
    });

    it("should not stop when score is less than 100", () => {
      const result = checkPerfectScore(99, true);
      expect(result.shouldStop).toBe(false);
    });

    it("should not stop when score is 0", () => {
      const result = checkPerfectScore(0, true);
      expect(result.shouldStop).toBe(false);
    });
  });

  describe("checkQualityThreshold", () => {
    it("should stop when score meets threshold exactly", () => {
      const result = checkQualityThreshold(80, 80);
      expect(result.shouldStop).toBe(true);
      expect(result.reason).toBe("quality_threshold_met");
    });

    it("should stop when score exceeds threshold", () => {
      const result = checkQualityThreshold(95, 80);
      expect(result.shouldStop).toBe(true);
      expect(result.reason).toBe("quality_threshold_met");
    });

    it("should not stop when score is below threshold", () => {
      const result = checkQualityThreshold(79, 80);
      expect(result.shouldStop).toBe(false);
    });

    it("should include score and threshold in message", () => {
      const result = checkQualityThreshold(75, 80);
      expect(result.message).toContain("75");
      expect(result.message).toContain("80");
    });
  });

  describe("checkMaxIterations", () => {
    it("should stop when at max iterations", () => {
      const result = checkMaxIterations(5, 5);
      expect(result.shouldStop).toBe(true);
      expect(result.reason).toBe("max_iterations_reached");
    });

    it("should stop when past max iterations", () => {
      const result = checkMaxIterations(6, 5);
      expect(result.shouldStop).toBe(true);
      expect(result.reason).toBe("max_iterations_reached");
    });

    it("should not stop when below max iterations", () => {
      const result = checkMaxIterations(3, 5);
      expect(result.shouldStop).toBe(false);
    });

    it("should not stop on first iteration", () => {
      const result = checkMaxIterations(1, 5);
      expect(result.shouldStop).toBe(false);
    });
  });

  describe("checkNoImprovement", () => {
    it("should not check on first iteration", () => {
      const result = checkNoImprovement(50, undefined, 5);
      expect(result.shouldStop).toBe(false);
      expect(result.message).toContain("First iteration");
    });

    it("should stop when improvement is below threshold", () => {
      const result = checkNoImprovement(52, 50, 5);
      expect(result.shouldStop).toBe(true);
      expect(result.reason).toBe("no_improvement");
    });

    it("should stop when score is unchanged", () => {
      const result = checkNoImprovement(50, 50, 5);
      expect(result.shouldStop).toBe(true);
      expect(result.reason).toBe("no_improvement");
    });

    it("should not stop when improvement meets threshold", () => {
      const result = checkNoImprovement(55, 50, 5);
      expect(result.shouldStop).toBe(false);
    });

    it("should not stop when improvement exceeds threshold", () => {
      const result = checkNoImprovement(60, 50, 5);
      expect(result.shouldStop).toBe(false);
    });

    it("should not trigger on regression (handled by checkScoreRegression)", () => {
      const result = checkNoImprovement(40, 50, 5);
      expect(result.shouldStop).toBe(false);
    });
  });

  describe("checkScoreRegression", () => {
    it("should not check on first iteration", () => {
      const result = checkScoreRegression(50, undefined);
      expect(result.shouldStop).toBe(false);
      expect(result.message).toContain("First iteration");
    });

    it("should stop when score decreased", () => {
      const result = checkScoreRegression(40, 50);
      expect(result.shouldStop).toBe(true);
      expect(result.reason).toBe("score_regression");
    });

    it("should not stop when score improved", () => {
      const result = checkScoreRegression(60, 50);
      expect(result.shouldStop).toBe(false);
    });

    it("should not stop when score is unchanged", () => {
      const result = checkScoreRegression(50, 50);
      expect(result.shouldStop).toBe(false);
    });

    it("should include both scores in message", () => {
      const result = checkScoreRegression(40, 50);
      expect(result.message).toContain("40");
      expect(result.message).toContain("50");
    });
  });

  describe("evaluateStopConditions", () => {
    function createContext(
      overrides: Partial<StopConditionContext> = {}
    ): StopConditionContext {
      return {
        iteration: 1,
        currentScore: 50,
        previousScore: undefined,
        bestScore: 50,
        config: defaultConfig,
        ...overrides,
      };
    }

    it("should prioritize perfect score", () => {
      const context = createContext({ currentScore: 100 });
      const result = evaluateStopConditions(context);
      expect(result.shouldStop).toBe(true);
      expect(result.reason).toBe("perfect_score");
    });

    it("should check quality threshold after perfect score", () => {
      const context = createContext({ currentScore: 85 });
      const result = evaluateStopConditions(context);
      expect(result.shouldStop).toBe(true);
      expect(result.reason).toBe("quality_threshold_met");
    });

    it("should check max iterations", () => {
      const context = createContext({
        iteration: 5,
        currentScore: 50,
        previousScore: 45,
      });
      const result = evaluateStopConditions(context);
      expect(result.shouldStop).toBe(true);
      expect(result.reason).toBe("max_iterations_reached");
    });

    it("should check regression", () => {
      const context = createContext({
        iteration: 2,
        currentScore: 40,
        previousScore: 50,
      });
      const result = evaluateStopConditions(context);
      expect(result.shouldStop).toBe(true);
      expect(result.reason).toBe("score_regression");
    });

    it("should check no improvement", () => {
      const context = createContext({
        iteration: 2,
        currentScore: 52,
        previousScore: 50,
      });
      const result = evaluateStopConditions(context);
      expect(result.shouldStop).toBe(true);
      expect(result.reason).toBe("no_improvement");
    });

    it("should continue when no stop conditions met", () => {
      const context = createContext({
        iteration: 2,
        currentScore: 60,
        previousScore: 50,
      });
      const result = evaluateStopConditions(context);
      expect(result.shouldStop).toBe(false);
      expect(result.reason).toBeUndefined();
    });

    it("should continue on first iteration with low score", () => {
      const context = createContext({
        iteration: 1,
        currentScore: 30,
      });
      const result = evaluateStopConditions(context);
      expect(result.shouldStop).toBe(false);
    });
  });

  describe("isSuccessfulStop", () => {
    it("should return true for quality_threshold_met", () => {
      expect(isSuccessfulStop("quality_threshold_met")).toBe(true);
    });

    it("should return true for perfect_score", () => {
      expect(isSuccessfulStop("perfect_score")).toBe(true);
    });

    it("should return false for max_iterations_reached", () => {
      expect(isSuccessfulStop("max_iterations_reached")).toBe(false);
    });

    it("should return false for no_improvement", () => {
      expect(isSuccessfulStop("no_improvement")).toBe(false);
    });

    it("should return false for score_regression", () => {
      expect(isSuccessfulStop("score_regression")).toBe(false);
    });
  });

  describe("getStopReasonDescription", () => {
    it("should describe quality_threshold_met", () => {
      const desc = getStopReasonDescription("quality_threshold_met");
      expect(desc.toLowerCase()).toContain("threshold");
    });

    it("should describe perfect_score", () => {
      const desc = getStopReasonDescription("perfect_score");
      expect(desc.toLowerCase()).toContain("perfect");
    });

    it("should describe max_iterations_reached", () => {
      const desc = getStopReasonDescription("max_iterations_reached");
      expect(desc.toLowerCase()).toContain("iteration");
    });

    it("should describe no_improvement", () => {
      const desc = getStopReasonDescription("no_improvement");
      expect(desc.toLowerCase()).toContain("improvement");
    });

    it("should describe score_regression", () => {
      const desc = getStopReasonDescription("score_regression");
      expect(desc.toLowerCase()).toContain("decrease");
    });
  });
});
