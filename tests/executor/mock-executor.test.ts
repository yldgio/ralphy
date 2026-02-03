/**
 * Tests for MockExecutor
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  MockExecutor,
  createMockExecutor,
  createSimpleMockExecutor,
} from "../../src/executor/mock-executor.js";
import type { TaskDefinition } from "../../src/types/task.js";
import type { ExecutorEvent } from "../../src/executor/types.js";

// Helper to create a minimal task definition
function createTask(
  id: string,
  prompt: string,
  overrides: Partial<TaskDefinition> = {}
): TaskDefinition {
  return {
    id,
    name: `Task ${id}`,
    prompt,
    acceptance: {},
    ...overrides,
  };
}

describe("MockExecutor", () => {
  describe("basic execution", () => {
    it("should return default response when no patterns match", async () => {
      const executor = new MockExecutor({
        defaultResponse: "Default output",
      });

      const task = createTask("test-1", "Some prompt");
      const result = await executor.execute(task);

      expect(result.success).toBe(true);
      expect(result.output).toBe("Default output");
      expect(result.sessionId).toBe("mock-session-1");
    });

    it("should increment execution count", async () => {
      const executor = new MockExecutor();

      expect(executor.getExecutionCount()).toBe(0);

      await executor.execute(createTask("test-1", "prompt 1"));
      expect(executor.getExecutionCount()).toBe(1);

      await executor.execute(createTask("test-2", "prompt 2"));
      expect(executor.getExecutionCount()).toBe(2);
    });

    it("should track execution history", async () => {
      const executor = new MockExecutor();

      const task1 = createTask("test-1", "prompt 1");
      const task2 = createTask("test-2", "prompt 2");

      await executor.execute(task1, { model: "gpt-4" });
      await executor.execute(task2, { streaming: true });

      const history = executor.getExecutionHistory();
      expect(history).toHaveLength(2);
      expect(history[0].task.id).toBe("test-1");
      expect(history[0].context?.model).toBe("gpt-4");
      expect(history[1].task.id).toBe("test-2");
    });

    it("should return last execution", async () => {
      const executor = new MockExecutor();

      await executor.execute(createTask("test-1", "prompt 1"));
      await executor.execute(createTask("test-2", "prompt 2"));

      const last = executor.getLastExecution();
      expect(last?.task.id).toBe("test-2");
    });

    it("should reset tracking", async () => {
      const executor = new MockExecutor();

      await executor.execute(createTask("test-1", "prompt 1"));
      executor.reset();

      expect(executor.getExecutionCount()).toBe(0);
      expect(executor.getExecutionHistory()).toHaveLength(0);
    });
  });

  describe("pattern matching", () => {
    it("should match by task ID", async () => {
      const executor = new MockExecutor({
        responses: [
          { taskId: "special-task", output: "Special output" },
        ],
        defaultResponse: "Default",
      });

      const specialTask = createTask("special-task", "any prompt");
      const regularTask = createTask("regular-task", "any prompt");

      const result1 = await executor.execute(specialTask);
      const result2 = await executor.execute(regularTask);

      expect(result1.output).toBe("Special output");
      expect(result2.output).toBe("Default");
    });

    it("should match by string pattern", async () => {
      const executor = new MockExecutor({
        responses: [
          { pattern: "create.*component", output: "Component created" },
        ],
        defaultResponse: "Default",
      });

      const matchingTask = createTask("task-1", "create a React component");
      const nonMatchingTask = createTask("task-2", "delete the file");

      const result1 = await executor.execute(matchingTask);
      const result2 = await executor.execute(nonMatchingTask);

      expect(result1.output).toBe("Component created");
      expect(result2.output).toBe("Default");
    });

    it("should match by regex pattern", async () => {
      const executor = new MockExecutor({
        responses: [
          { pattern: /implement\s+\w+\s+function/i, output: "Function implemented" },
        ],
        defaultResponse: "Default",
      });

      const matchingTask = createTask("task-1", "Implement myHelper function");
      const nonMatchingTask = createTask("task-2", "implement the class");

      const result1 = await executor.execute(matchingTask);
      const result2 = await executor.execute(nonMatchingTask);

      expect(result1.output).toBe("Function implemented");
      expect(result2.output).toBe("Default");
    });

    it("should prioritize task ID over pattern", async () => {
      const executor = new MockExecutor({
        responses: [
          { taskId: "special-task", output: "By ID" },
          { pattern: "special", output: "By pattern" },
        ],
      });

      const task = createTask("special-task", "special prompt");
      const result = await executor.execute(task);

      expect(result.output).toBe("By ID");
    });
  });

  describe("response configuration", () => {
    it("should handle failure responses", async () => {
      const executor = new MockExecutor({
        responses: [
          { taskId: "fail-task", output: "", success: false, error: "Test error" },
        ],
      });

      const task = createTask("fail-task", "will fail");
      const result = await executor.execute(task);

      expect(result.success).toBe(false);
      expect(result.error).toBe("Test error");
    });

    it("should use configured duration", async () => {
      const executor = new MockExecutor({
        responses: [
          { taskId: "slow-task", output: "Done", duration: 50 },
        ],
        delay: 5,
      });

      const fastTask = createTask("fast-task", "prompt");
      const slowTask = createTask("slow-task", "prompt");

      const startFast = Date.now();
      await executor.execute(fastTask);
      const fastDuration = Date.now() - startFast;

      const startSlow = Date.now();
      await executor.execute(slowTask);
      const slowDuration = Date.now() - startSlow;

      expect(fastDuration).toBeLessThan(30);
      expect(slowDuration).toBeGreaterThanOrEqual(40);
    });

    it("should default success to true when not specified", async () => {
      const executor = new MockExecutor({
        defaultSuccess: true,
      });

      const result = await executor.execute(createTask("test", "prompt"));
      expect(result.success).toBe(true);
    });
  });

  describe("dynamic response management", () => {
    it("should allow adding responses dynamically", async () => {
      const executor = new MockExecutor();

      executor.addResponse({ taskId: "dynamic-task", output: "Dynamic" });

      const result = await executor.execute(createTask("dynamic-task", "prompt"));
      expect(result.output).toBe("Dynamic");
    });

    it("should allow clearing responses", async () => {
      const executor = new MockExecutor({
        responses: [
          { taskId: "task-1", output: "Response 1" },
        ],
        defaultResponse: "Default",
      });

      executor.clearResponses();

      const result = await executor.execute(createTask("task-1", "prompt"));
      expect(result.output).toBe("Default");
    });
  });

  describe("events", () => {
    it("should emit events during execution", async () => {
      const events: ExecutorEvent[] = [];
      const executor = new MockExecutor({
        onEvent: (event) => events.push(event),
      });

      await executor.execute(createTask("test", "prompt"));

      expect(events).toHaveLength(3);
      expect(events[0].type).toBe("start");
      expect(events[1].type).toBe("complete");
      expect(events[2].type).toBe("idle");
    });

    it("should emit error event on failure", async () => {
      const events: ExecutorEvent[] = [];
      const executor = new MockExecutor({
        defaultSuccess: false,
        defaultResponse: "",
        onEvent: (event) => events.push(event),
      });

      await executor.execute(createTask("test", "prompt"));

      expect(events[1].type).toBe("error");
    });

    it("should capture events in result", async () => {
      const executor = new MockExecutor();
      const result = await executor.execute(createTask("test", "prompt"));

      expect(result.events).toBeDefined();
      expect(result.events!.length).toBeGreaterThan(0);
      expect(result.events![0].type).toBe("start");
    });
  });

  describe("callbacks", () => {
    it("should call onExecute callback", async () => {
      const onExecute = vi.fn();
      const executor = new MockExecutor({ onExecute });

      const task = createTask("test", "prompt");
      const context = { model: "gpt-4" };

      await executor.execute(task, context);

      expect(onExecute).toHaveBeenCalledWith(task, context);
    });
  });

  describe("disposal", () => {
    it("should report ready state correctly", () => {
      const executor = new MockExecutor();

      expect(executor.isReady()).toBe(true);
    });

    it("should handle disposal", async () => {
      const executor = new MockExecutor();

      await executor.dispose();

      expect(executor.isReady()).toBe(false);
    });

    it("should return error after disposal", async () => {
      const executor = new MockExecutor();
      await executor.dispose();

      const result = await executor.execute(createTask("test", "prompt"));

      expect(result.success).toBe(false);
      expect(result.error).toContain("disposed");
    });
  });

  describe("prompt file handling", () => {
    it("should handle prompt file references in pattern matching", async () => {
      const executor = new MockExecutor({
        responses: [
          { pattern: "\\[FILE:", output: "File prompt matched" },
        ],
        defaultResponse: "Default",
      });

      const task = createTask("test", { file: "prompts/test.md" } as any);
      const result = await executor.execute(task);

      expect(result.output).toBe("File prompt matched");
    });
  });
});

describe("createMockExecutor", () => {
  it("should create a mock executor", async () => {
    const executor = await createMockExecutor();
    expect(executor).toBeInstanceOf(MockExecutor);
    expect(executor.isReady()).toBe(true);
  });

  it("should accept options", async () => {
    const executor = await createMockExecutor({
      defaultResponse: "Custom default",
    });

    const result = await executor.execute(createTask("test", "prompt"));
    expect(result.output).toBe("Custom default");
  });
});

describe("createSimpleMockExecutor", () => {
  it("should create a mock with simple response", () => {
    const executor = createSimpleMockExecutor("Simple response");

    expect(executor).toBeInstanceOf(MockExecutor);
  });

  it("should return the configured response", async () => {
    const executor = createSimpleMockExecutor("Test output");
    const result = await executor.execute(createTask("test", "prompt"));

    expect(result.output).toBe("Test output");
    expect(result.success).toBe(true);
  });

  it("should support failure configuration", async () => {
    const executor = createSimpleMockExecutor("Error output", false);
    const result = await executor.execute(createTask("test", "prompt"));

    expect(result.success).toBe(false);
  });
});
