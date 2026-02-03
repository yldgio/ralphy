/**
 * Tests for task-sorter.ts
 */

import { describe, it, expect } from "vitest";
import {
  buildDependencyGraph,
  detectCircularDependencies,
  validateDependencies,
  sortTasks,
  getTasksAtLevel,
  getTaskDepth,
  isTaskReady,
  getReadyTasks,
  CircularDependencyError,
  MissingDependencyError,
} from "../../src/state/task-sorter.js";
import type { TaskDefinition } from "../../src/types/task.js";

// Helper to create minimal task definitions
function createTask(
  id: string,
  dependsOn: string[] = [],
  priority = 0
): TaskDefinition {
  return {
    id,
    name: `Task ${id}`,
    prompt: `Prompt for ${id}`,
    acceptance: {},
    dependsOn,
    priority,
  };
}

describe("task-sorter", () => {
  describe("buildDependencyGraph", () => {
    it("should build graph from tasks with dependencies", () => {
      const tasks = [
        createTask("a", ["b", "c"]),
        createTask("b", ["c"]),
        createTask("c"),
      ];

      const graph = buildDependencyGraph(tasks);

      expect(graph.get("a")).toEqual(["b", "c"]);
      expect(graph.get("b")).toEqual(["c"]);
      expect(graph.get("c")).toEqual([]);
    });

    it("should handle tasks with no dependencies", () => {
      const tasks = [
        createTask("a"),
        createTask("b"),
      ];

      const graph = buildDependencyGraph(tasks);

      expect(graph.get("a")).toEqual([]);
      expect(graph.get("b")).toEqual([]);
    });

    it("should handle empty task list", () => {
      const graph = buildDependencyGraph([]);
      expect(graph.size).toBe(0);
    });
  });

  describe("detectCircularDependencies", () => {
    it("should return empty array for acyclic graph", () => {
      const tasks = [
        createTask("a", ["b"]),
        createTask("b", ["c"]),
        createTask("c"),
      ];

      const cycle = detectCircularDependencies(tasks);
      expect(cycle).toEqual([]);
    });

    it("should detect simple cycle", () => {
      const tasks = [
        createTask("a", ["b"]),
        createTask("b", ["a"]), // Cycle: a -> b -> a
      ];

      const cycle = detectCircularDependencies(tasks);
      expect(cycle.length).toBeGreaterThan(0);
      expect(cycle).toContain("a");
      expect(cycle).toContain("b");
    });

    it("should detect longer cycle", () => {
      const tasks = [
        createTask("a", ["b"]),
        createTask("b", ["c"]),
        createTask("c", ["a"]), // Cycle: a -> b -> c -> a
      ];

      const cycle = detectCircularDependencies(tasks);
      expect(cycle.length).toBeGreaterThan(0);
    });

    it("should detect self-referencing cycle", () => {
      const tasks = [
        createTask("a", ["a"]), // Self-reference
      ];

      const cycle = detectCircularDependencies(tasks);
      expect(cycle).toContain("a");
    });

    it("should handle independent tasks", () => {
      const tasks = [
        createTask("a"),
        createTask("b"),
        createTask("c"),
      ];

      const cycle = detectCircularDependencies(tasks);
      expect(cycle).toEqual([]);
    });
  });

  describe("validateDependencies", () => {
    it("should not throw for valid dependencies", () => {
      const tasks = [
        createTask("a", ["b"]),
        createTask("b", ["c"]),
        createTask("c"),
      ];

      expect(() => validateDependencies(tasks)).not.toThrow();
    });

    it("should throw MissingDependencyError for missing dependency", () => {
      const tasks = [
        createTask("a", ["missing"]),
      ];

      expect(() => validateDependencies(tasks)).toThrow(MissingDependencyError);
    });

    it("should include task and dependency in MissingDependencyError", () => {
      const tasks = [
        createTask("a", ["missing"]),
      ];

      try {
        validateDependencies(tasks);
        expect.fail("Should have thrown");
      } catch (e) {
        const error = e as MissingDependencyError;
        expect(error.taskId).toBe("a");
        expect(error.missingDependency).toBe("missing");
      }
    });

    it("should throw CircularDependencyError for circular dependencies", () => {
      const tasks = [
        createTask("a", ["b"]),
        createTask("b", ["a"]),
      ];

      expect(() => validateDependencies(tasks)).toThrow(CircularDependencyError);
    });

    it("should include cycle in CircularDependencyError", () => {
      const tasks = [
        createTask("a", ["b"]),
        createTask("b", ["a"]),
      ];

      try {
        validateDependencies(tasks);
        expect.fail("Should have thrown");
      } catch (e) {
        const error = e as CircularDependencyError;
        expect(error.cycle.length).toBeGreaterThan(0);
      }
    });
  });

  describe("sortTasks", () => {
    it("should sort independent tasks", () => {
      const tasks = [
        createTask("a"),
        createTask("b"),
        createTask("c"),
      ];

      const result = sortTasks(tasks);

      expect(result.sortedTasks.length).toBe(3);
      expect(result.levels.length).toBe(1);
      expect(result.levels[0]!.length).toBe(3);
    });

    it("should sort linear dependencies", () => {
      const tasks = [
        createTask("a", ["b"]),
        createTask("b", ["c"]),
        createTask("c"),
      ];

      const result = sortTasks(tasks);

      // c should come before b, b before a
      const order = result.sortedTasks.map((t) => t.id);
      expect(order.indexOf("c")).toBeLessThan(order.indexOf("b"));
      expect(order.indexOf("b")).toBeLessThan(order.indexOf("a"));
    });

    it("should calculate correct levels", () => {
      const tasks = [
        createTask("a", ["b", "c"]),
        createTask("b", ["c"]),
        createTask("c"),
      ];

      const result = sortTasks(tasks);

      expect(result.levels.length).toBe(3);
      expect(result.levels[0]!.map((t) => t.id)).toContain("c");
      expect(result.levels[1]!.map((t) => t.id)).toContain("b");
      expect(result.levels[2]!.map((t) => t.id)).toContain("a");
    });

    it("should sort by priority within levels", () => {
      const tasks = [
        createTask("a", [], 1),
        createTask("b", [], 3), // Highest priority
        createTask("c", [], 2),
      ];

      const result = sortTasks(tasks);

      const levelOrder = result.levels[0]!.map((t) => t.id);
      expect(levelOrder[0]).toBe("b"); // Priority 3
      expect(levelOrder[1]).toBe("c"); // Priority 2
      expect(levelOrder[2]).toBe("a"); // Priority 1
    });

    it("should record task levels in map", () => {
      const tasks = [
        createTask("a", ["b"]),
        createTask("b"),
      ];

      const result = sortTasks(tasks);

      expect(result.taskLevels.get("b")).toBe(0);
      expect(result.taskLevels.get("a")).toBe(1);
    });

    it("should throw for circular dependencies", () => {
      const tasks = [
        createTask("a", ["b"]),
        createTask("b", ["a"]),
      ];

      expect(() => sortTasks(tasks)).toThrow(CircularDependencyError);
    });

    it("should throw for missing dependencies", () => {
      const tasks = [
        createTask("a", ["missing"]),
      ];

      expect(() => sortTasks(tasks)).toThrow(MissingDependencyError);
    });
  });

  describe("getTasksAtLevel", () => {
    it("should return tasks at specified level", () => {
      const tasks = [
        createTask("a", ["b"]),
        createTask("b"),
        createTask("c"), // Also level 0 (no deps)
      ];

      const level0 = getTasksAtLevel(tasks, 0);
      const level1 = getTasksAtLevel(tasks, 1);

      expect(level0.map((t) => t.id).sort()).toEqual(["b", "c"]);
      expect(level1.map((t) => t.id)).toEqual(["a"]);
    });

    it("should return empty array for non-existent level", () => {
      const tasks = [createTask("a")];
      const level = getTasksAtLevel(tasks, 5);

      expect(level).toEqual([]);
    });
  });

  describe("getTaskDepth", () => {
    it("should return depth for task", () => {
      const tasks = [
        createTask("a", ["b"]),
        createTask("b", ["c"]),
        createTask("c"),
      ];

      expect(getTaskDepth(tasks, "c")).toBe(0);
      expect(getTaskDepth(tasks, "b")).toBe(1);
      expect(getTaskDepth(tasks, "a")).toBe(2);
    });

    it("should return -1 for unknown task", () => {
      const tasks = [createTask("a")];
      expect(getTaskDepth(tasks, "unknown")).toBe(-1);
    });
  });

  describe("isTaskReady", () => {
    it("should return true for task with no dependencies", () => {
      const task = createTask("a");
      expect(isTaskReady(task, new Set())).toBe(true);
    });

    it("should return true when all dependencies completed", () => {
      const task = createTask("a", ["b", "c"]);
      expect(isTaskReady(task, new Set(["b", "c"]))).toBe(true);
    });

    it("should return false when some dependencies not completed", () => {
      const task = createTask("a", ["b", "c"]);
      expect(isTaskReady(task, new Set(["b"]))).toBe(false);
    });

    it("should return false when no dependencies completed", () => {
      const task = createTask("a", ["b", "c"]);
      expect(isTaskReady(task, new Set())).toBe(false);
    });
  });

  describe("getReadyTasks", () => {
    it("should return tasks with no dependencies", () => {
      const tasks = [
        createTask("a", ["b"]),
        createTask("b"),
        createTask("c"),
      ];

      const ready = getReadyTasks(tasks, new Set());

      expect(ready.map((t) => t.id).sort()).toEqual(["b", "c"]);
    });

    it("should return tasks whose dependencies are complete", () => {
      const tasks = [
        createTask("a", ["b"]),
        createTask("b", ["c"]),
        createTask("c"),
      ];

      const ready = getReadyTasks(tasks, new Set(["c"]));

      expect(ready.map((t) => t.id)).toEqual(["b"]);
    });

    it("should exclude already completed tasks", () => {
      const tasks = [
        createTask("a"),
        createTask("b"),
      ];

      const ready = getReadyTasks(tasks, new Set(["a"]));

      expect(ready.map((t) => t.id)).toEqual(["b"]);
    });

    it("should sort by priority (higher first)", () => {
      const tasks = [
        createTask("a", [], 1),
        createTask("b", [], 3),
        createTask("c", [], 2),
      ];

      const ready = getReadyTasks(tasks, new Set());

      expect(ready.map((t) => t.id)).toEqual(["b", "c", "a"]);
    });

    it("should return empty array when no tasks ready", () => {
      const tasks = [
        createTask("a", ["b"]),
      ];

      const ready = getReadyTasks(tasks, new Set());

      expect(ready).toEqual([]);
    });
  });
});
