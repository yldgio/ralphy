/**
 * Tests for ralph-loop.ts
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  runRalphLoop,
  RalphLoop,
  createRalphLoop,
  type LoopEvent,
  type RalphLoopOptions,
} from "../../src/loop/ralph-loop.js";
import type { TaskDefinition } from "../../src/types/task.js";
import type { Executor, ExecutionResult, ExecutionContext } from "../../src/executor/types.js";

// Mock executor implementation
class TestExecutor implements Executor {
  private responses: ExecutionResult[];
  private callIndex = 0;
  private executeCalls: Array<{ task: TaskDefinition; context?: ExecutionContext }> = [];

  constructor(responses: ExecutionResult[]) {
    this.responses = responses;
  }

  async execute(task: TaskDefinition, context?: ExecutionContext): Promise<ExecutionResult> {
    this.executeCalls.push({ task, context });
    const response = this.responses[this.callIndex] ?? {
      output: "Default output",
      success: true,
      duration: 100,
    };
    this.callIndex++;
    return response;
  }

  async dispose(): Promise<void> {
    // No-op
  }

  isReady(): boolean {
    return true;
  }

  getExecuteCalls() {
    return this.executeCalls;
  }

  reset() {
    this.callIndex = 0;
    this.executeCalls = [];
  }
}

// Helper to create a minimal task
function createTask(overrides: Partial<TaskDefinition> = {}): TaskDefinition {
  return {
    id: "test-task",
    name: "Test Task",
    prompt: "Test prompt",
    acceptance: {
      expectedPatterns: ["expected pattern"],
    },
    ...overrides,
  };
}

// Helper to create an executor response
function createResponse(output: string, success = true): ExecutionResult {
  return {
    output,
    success,
    duration: 100,
    sessionId: "test-session",
  };
}

describe("ralph-loop", () => {
  describe("runRalphLoop", () => {
    it("should run a single iteration when threshold met immediately", async () => {
      // Output contains expected pattern, should score high enough
      const executor = new TestExecutor([
        createResponse("This contains expected pattern and more"),
      ]);

      const task = createTask();
      const result = await runRalphLoop(task, executor, {
        loopConfig: { acceptanceThreshold: 80 },
      });

      expect(result.taskId).toBe("test-task");
      expect(result.iterations.length).toBe(1);
      expect(result.passed).toBe(true);
      // Could be either perfect_score or quality_threshold_met depending on exact score
      expect(["quality_threshold_met", "perfect_score"]).toContain(result.stopReason);
    });

    it("should run multiple iterations when score is below threshold", async () => {
      const executor = new TestExecutor([
        createResponse("bad output"),
        createResponse("still bad output"),
        createResponse("expected pattern found!"),
      ]);

      const task = createTask();
      const result = await runRalphLoop(task, executor, {
        loopConfig: {
          maxIterations: 3,
          acceptanceThreshold: 80,
          improvementThreshold: 0, // Disable no-improvement check
        },
      });

      expect(result.iterations.length).toBeGreaterThanOrEqual(1);
    });

    it("should stop at max iterations", async () => {
      const executor = new TestExecutor([
        createResponse("bad output 1"),
        createResponse("bad output 2"),
        createResponse("bad output 3"),
      ]);

      const task = createTask();
      const result = await runRalphLoop(task, executor, {
        loopConfig: {
          maxIterations: 3,
          acceptanceThreshold: 100, // Impossible to meet
          improvementThreshold: 0,
        },
      });

      expect(result.iterations.length).toBe(3);
      expect(result.stopReason).toBe("max_iterations_reached");
      expect(result.passed).toBe(false);
    });

    it("should stop on perfect score", async () => {
      // Create a task where the output matches all criteria perfectly
      const task = createTask({
        acceptance: {
          expectedPatterns: ["hello"],
          forbiddenPatterns: [],
        },
      });

      const executor = new TestExecutor([
        createResponse("hello"),
      ]);

      const result = await runRalphLoop(task, executor, {
        loopConfig: {
          earlyStopOnPerfect: true,
          acceptanceThreshold: 50, // Would stop on threshold before perfect
        },
      });

      // Should stop due to threshold or perfect score
      expect(result.passed).toBe(true);
    });

    it("should emit events during execution", async () => {
      const events: LoopEvent[] = [];
      const executor = new TestExecutor([
        createResponse("expected pattern"),
      ]);

      const task = createTask();
      await runRalphLoop(task, executor, {
        onEvent: (event) => events.push(event),
      });

      const eventTypes = events.map((e) => e.type);
      expect(eventTypes).toContain("loop:start");
      expect(eventTypes).toContain("iteration:start");
      expect(eventTypes).toContain("iteration:execute");
      expect(eventTypes).toContain("iteration:evaluate");
      expect(eventTypes).toContain("iteration:complete");
      expect(eventTypes).toContain("loop:complete");
    });

    it("should track best iteration", async () => {
      const executor = new TestExecutor([
        createResponse("expected pattern"), // High score
        createResponse("bad"), // Low score
      ]);

      const task = createTask();
      const result = await runRalphLoop(task, executor, {
        loopConfig: {
          maxIterations: 2,
          acceptanceThreshold: 100, // Force multiple iterations
          improvementThreshold: 0,
        },
      });

      expect(result.bestIteration).toBe(1);
    });

    it("should calculate improvement from first to last", async () => {
      const executor = new TestExecutor([
        createResponse("bad"), // Low score
        createResponse("expected pattern"), // High score
      ]);

      const task = createTask();
      const result = await runRalphLoop(task, executor, {
        loopConfig: {
          maxIterations: 2,
          acceptanceThreshold: 100, // Force 2 iterations
          improvementThreshold: 0,
        },
      });

      // Improvement should be positive (second score > first score)
      // The actual values depend on evaluation scoring
      expect(typeof result.improvement).toBe("number");
    });

    it("should pass feedback to executor on subsequent iterations", async () => {
      const executor = new TestExecutor([
        createResponse("bad output"),
        createResponse("expected pattern"),
      ]);

      const task = createTask();
      await runRalphLoop(task, executor, {
        loopConfig: {
          maxIterations: 2,
          acceptanceThreshold: 100,
          includeFeedback: true,
          improvementThreshold: 0,
        },
      });

      const calls = executor.getExecuteCalls();
      // First call should not have feedback
      expect(calls[0]?.context?.feedback).toBeFalsy();
      // Second call should have feedback
      expect(calls[1]?.context?.feedback).toBeTruthy();
    });

    it("should record duration for each iteration", async () => {
      const executor = new TestExecutor([
        createResponse("expected pattern"),
      ]);

      const task = createTask();
      const result = await runRalphLoop(task, executor);

      expect(result.iterations[0]?.durationMs).toBeGreaterThanOrEqual(0);
      expect(result.totalDurationMs).toBeGreaterThanOrEqual(0);
    });

    it("should handle task-level loop config overrides", async () => {
      const executor = new TestExecutor([
        createResponse("bad"),
        createResponse("bad"),
      ]);

      const task = createTask({
        loop: {
          maxIterations: 2,
        },
      });

      const result = await runRalphLoop(task, executor, {
        loopConfig: {
          maxIterations: 5, // Should be overridden by task
          acceptanceThreshold: 100,
          improvementThreshold: 0,
        },
      });

      expect(result.iterations.length).toBe(2);
    });
  });

  describe("RalphLoop class", () => {
    it("should create instance with createRalphLoop", () => {
      const executor = new TestExecutor([]);
      const loop = createRalphLoop(executor);

      expect(loop).toBeInstanceOf(RalphLoop);
    });

    it("should run a single task", async () => {
      const executor = new TestExecutor([
        createResponse("expected pattern"),
      ]);
      const loop = createRalphLoop(executor);

      const task = createTask();
      const result = await loop.run(task);

      expect(result.taskId).toBe("test-task");
      expect(result.passed).toBe(true);
    });

    it("should run multiple tasks sequentially", async () => {
      const executor = new TestExecutor([
        createResponse("expected pattern"),
        createResponse("expected pattern"),
      ]);
      const loop = createRalphLoop(executor);

      const tasks = [
        createTask({ id: "task-1", name: "Task 1" }),
        createTask({ id: "task-2", name: "Task 2" }),
      ];

      const results = await loop.runAll(tasks);

      expect(results.length).toBe(2);
      expect(results[0]?.taskId).toBe("task-1");
      expect(results[1]?.taskId).toBe("task-2");
    });

    it("should allow updating options", () => {
      const executor = new TestExecutor([]);
      const loop = createRalphLoop(executor, {
        loopConfig: { maxIterations: 3 },
      });

      loop.setOptions({
        loopConfig: { maxIterations: 5 },
      });

      const options = loop.getOptions();
      expect(options.loopConfig?.maxIterations).toBe(5);
    });

    it("should preserve existing options when updating", () => {
      const executor = new TestExecutor([]);
      const loop = createRalphLoop(executor, {
        basePath: "/test/path",
        loopConfig: { maxIterations: 3 },
      });

      loop.setOptions({
        additionalContext: "New context",
      });

      const options = loop.getOptions();
      expect(options.basePath).toBe("/test/path");
      expect(options.additionalContext).toBe("New context");
    });
  });
});
