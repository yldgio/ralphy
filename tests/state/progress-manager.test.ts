/**
 * Tests for progress-manager.ts
 */

import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { existsSync, unlinkSync, writeFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import {
  ProgressManager,
  createProgressManager,
  loadOrCreateProgress,
  calculateConfigHash,
  DEFAULT_PROGRESS_FILE,
} from "../../src/state/progress-manager.js";
import type { TaskResult, StopReason } from "../../src/types/result.js";

// Helper to create a TaskResult
function createTaskResult(
  taskId: string,
  passed: boolean,
  score: number,
  stopReason: StopReason = "quality_threshold_met"
): TaskResult {
  return {
    taskId,
    taskName: `Task ${taskId}`,
    passed,
    finalScore: score,
    iterations: [
      {
        iteration: 1,
        score,
        findings: [],
        generatedOutput: "output",
        feedback: "",
        durationMs: 100,
      },
    ],
    improvement: 0,
    converged: passed,
    bestIteration: 1,
    stopReason,
    totalDurationMs: 100,
  };
}

describe("progress-manager", () => {
  let tempProgressFile: string;

  beforeEach(() => {
    // Use a unique temp file for each test
    tempProgressFile = join(tmpdir(), `ralphy-test-${Date.now()}.json`);
  });

  afterEach(() => {
    // Clean up temp file
    if (existsSync(tempProgressFile)) {
      unlinkSync(tempProgressFile);
    }
  });

  describe("calculateConfigHash", () => {
    it("should return consistent hash for same content", () => {
      const content = "test: value\nother: data";
      const hash1 = calculateConfigHash(content);
      const hash2 = calculateConfigHash(content);

      expect(hash1).toBe(hash2);
    });

    it("should return different hash for different content", () => {
      const hash1 = calculateConfigHash("content1");
      const hash2 = calculateConfigHash("content2");

      expect(hash1).not.toBe(hash2);
    });

    it("should return 32-character hex string", () => {
      const hash = calculateConfigHash("test");
      expect(hash).toMatch(/^[a-f0-9]{32}$/);
    });
  });

  describe("ProgressManager constructor", () => {
    it("should create manager with provided options", () => {
      const manager = new ProgressManager({
        progressFile: tempProgressFile,
        configPath: "/path/to/config.yaml",
        configContent: "test content",
      });

      expect(manager).toBeInstanceOf(ProgressManager);
    });

    it("should use default progress file when not specified", () => {
      const manager = new ProgressManager({
        configPath: "/path/to/config.yaml",
      });

      expect(manager).toBeInstanceOf(ProgressManager);
    });
  });

  describe("initialize", () => {
    it("should create new progress state", () => {
      const manager = new ProgressManager({
        progressFile: tempProgressFile,
        configPath: "/path/to/config.yaml",
        configContent: "content",
      });

      const state = manager.initialize();

      expect(state.configPath).toBe("/path/to/config.yaml");
      expect(state.completedTasks).toEqual([]);
      expect(state.failedTasks).toEqual([]);
      expect(state.taskResults).toEqual({});
      expect(state.startedAt).toBeDefined();
      expect(state.updatedAt).toBeDefined();
    });

    it("should save state to file", () => {
      const manager = new ProgressManager({
        progressFile: tempProgressFile,
        configPath: "/path/to/config.yaml",
      });

      manager.initialize();

      expect(existsSync(tempProgressFile)).toBe(true);
    });

    it("should calculate config hash when content provided", () => {
      const manager = new ProgressManager({
        progressFile: tempProgressFile,
        configPath: "/path/to/config.yaml",
        configContent: "test content",
      });

      const state = manager.initialize();

      expect(state.configHash).toBe(calculateConfigHash("test content"));
    });
  });

  describe("load", () => {
    it("should return null when file does not exist", () => {
      const manager = new ProgressManager({
        progressFile: tempProgressFile,
        configPath: "/path/to/config.yaml",
      });

      const state = manager.load();

      expect(state).toBeNull();
    });

    it("should load existing progress file", () => {
      // First create the file
      const manager1 = new ProgressManager({
        progressFile: tempProgressFile,
        configPath: "/path/to/config.yaml",
        configContent: "content",
      });
      manager1.initialize();
      manager1.recordTaskComplete(createTaskResult("task-1", true, 90));

      // Then load with new manager
      const manager2 = new ProgressManager({
        progressFile: tempProgressFile,
        configPath: "/path/to/config.yaml",
        configContent: "content",
      });
      const state = manager2.load();

      expect(state).not.toBeNull();
      expect(state?.completedTasks).toContain("task-1");
    });

    it("should return null when config path differs", () => {
      // Create with one path
      const manager1 = new ProgressManager({
        progressFile: tempProgressFile,
        configPath: "/path/one.yaml",
      });
      manager1.initialize();

      // Try to load with different path
      const manager2 = new ProgressManager({
        progressFile: tempProgressFile,
        configPath: "/path/two.yaml", // Different path
      });
      const state = manager2.load();

      expect(state).toBeNull();
    });

    it("should return null when config hash differs", () => {
      // Create with one content
      const manager1 = new ProgressManager({
        progressFile: tempProgressFile,
        configPath: "/path/to/config.yaml",
        configContent: "original content",
      });
      manager1.initialize();

      // Try to load with different content
      const manager2 = new ProgressManager({
        progressFile: tempProgressFile,
        configPath: "/path/to/config.yaml",
        configContent: "modified content", // Different content
      });
      const state = manager2.load();

      expect(state).toBeNull();
    });

    it("should return null for corrupted file", () => {
      // Write invalid JSON
      writeFileSync(tempProgressFile, "not valid json", "utf-8");

      const manager = new ProgressManager({
        progressFile: tempProgressFile,
        configPath: "/path/to/config.yaml",
      });
      const state = manager.load();

      expect(state).toBeNull();
    });
  });

  describe("recordTaskComplete", () => {
    it("should record completed task", () => {
      const manager = new ProgressManager({
        progressFile: tempProgressFile,
        configPath: "/path/to/config.yaml",
      });
      manager.initialize();

      const result = createTaskResult("task-1", true, 90);
      manager.recordTaskComplete(result);

      expect(manager.isTaskCompleted("task-1")).toBe(true);
      expect(manager.isTaskFailed("task-1")).toBe(false);
    });

    it("should record failed task", () => {
      const manager = new ProgressManager({
        progressFile: tempProgressFile,
        configPath: "/path/to/config.yaml",
      });
      manager.initialize();

      const result = createTaskResult(
        "task-1",
        false,
        50,
        "max_iterations_reached"
      );
      manager.recordTaskComplete(result);

      expect(manager.isTaskCompleted("task-1")).toBe(false);
      expect(manager.isTaskFailed("task-1")).toBe(true);
    });

    it("should save task result summary", () => {
      const manager = new ProgressManager({
        progressFile: tempProgressFile,
        configPath: "/path/to/config.yaml",
      });
      manager.initialize();

      const result = createTaskResult("task-1", true, 95);
      manager.recordTaskComplete(result);

      const summary = manager.getTaskResult("task-1");
      expect(summary).toBeDefined();
      expect(summary?.taskId).toBe("task-1");
      expect(summary?.status).toBe("completed");
      expect(summary?.score).toBe(95);
      expect(summary?.iterations).toBe(1);
    });

    it("should move task from failed to completed on retry success", () => {
      const manager = new ProgressManager({
        progressFile: tempProgressFile,
        configPath: "/path/to/config.yaml",
      });
      manager.initialize();

      // First attempt fails
      manager.recordTaskComplete(
        createTaskResult("task-1", false, 50, "max_iterations_reached")
      );
      expect(manager.isTaskFailed("task-1")).toBe(true);

      // Second attempt succeeds
      manager.recordTaskComplete(createTaskResult("task-1", true, 90));
      expect(manager.isTaskCompleted("task-1")).toBe(true);
      expect(manager.isTaskFailed("task-1")).toBe(false);
    });

    it("should persist to file", () => {
      const manager = new ProgressManager({
        progressFile: tempProgressFile,
        configPath: "/path/to/config.yaml",
      });
      manager.initialize();

      manager.recordTaskComplete(createTaskResult("task-1", true, 90));

      // Read file and verify
      const content = readFileSync(tempProgressFile, "utf-8");
      const saved = JSON.parse(content);
      expect(saved.completedTasks).toContain("task-1");
    });
  });

  describe("getCompletedTaskIds / getFailedTaskIds", () => {
    it("should return sets of task IDs", () => {
      const manager = new ProgressManager({
        progressFile: tempProgressFile,
        configPath: "/path/to/config.yaml",
      });
      manager.initialize();

      manager.recordTaskComplete(createTaskResult("task-1", true, 90));
      manager.recordTaskComplete(createTaskResult("task-2", true, 85));
      manager.recordTaskComplete(
        createTaskResult("task-3", false, 50, "max_iterations_reached")
      );

      const completed = manager.getCompletedTaskIds();
      const failed = manager.getFailedTaskIds();

      expect(completed.has("task-1")).toBe(true);
      expect(completed.has("task-2")).toBe(true);
      expect(completed.has("task-3")).toBe(false);
      expect(failed.has("task-3")).toBe(true);
    });

    it("should return empty sets when no state", () => {
      const manager = new ProgressManager({
        progressFile: tempProgressFile,
        configPath: "/path/to/config.yaml",
      });

      const completed = manager.getCompletedTaskIds();
      const failed = manager.getFailedTaskIds();

      expect(completed.size).toBe(0);
      expect(failed.size).toBe(0);
    });
  });

  describe("clear", () => {
    it("should clear state and delete file", () => {
      const manager = new ProgressManager({
        progressFile: tempProgressFile,
        configPath: "/path/to/config.yaml",
      });
      manager.initialize();
      manager.recordTaskComplete(createTaskResult("task-1", true, 90));

      manager.clear();

      expect(manager.getState()).toBeNull();
      expect(existsSync(tempProgressFile)).toBe(false);
    });
  });

  describe("canResume", () => {
    it("should return true when valid progress exists", () => {
      const manager = new ProgressManager({
        progressFile: tempProgressFile,
        configPath: "/path/to/config.yaml",
        configContent: "content",
      });
      manager.initialize();
      manager.recordTaskComplete(createTaskResult("task-1", true, 90));

      const manager2 = new ProgressManager({
        progressFile: tempProgressFile,
        configPath: "/path/to/config.yaml",
        configContent: "content",
      });

      expect(manager2.canResume()).toBe(true);
    });

    it("should return false when no progress exists", () => {
      const manager = new ProgressManager({
        progressFile: tempProgressFile,
        configPath: "/path/to/config.yaml",
      });

      expect(manager.canResume()).toBe(false);
    });
  });

  describe("getSummary", () => {
    it("should return progress summary", () => {
      const manager = new ProgressManager({
        progressFile: tempProgressFile,
        configPath: "/path/to/config.yaml",
      });
      manager.initialize();

      manager.recordTaskComplete(createTaskResult("task-1", true, 90));
      manager.recordTaskComplete(createTaskResult("task-2", true, 85));
      manager.recordTaskComplete(
        createTaskResult("task-3", false, 50, "max_iterations_reached")
      );

      const summary = manager.getSummary();

      expect(summary.completed).toBe(2);
      expect(summary.failed).toBe(1);
      expect(summary.total).toBe(3);
      expect(summary.hasProgress).toBe(true);
      expect(summary.startedAt).toBeDefined();
      expect(summary.updatedAt).toBeDefined();
    });

    it("should handle empty state", () => {
      const manager = new ProgressManager({
        progressFile: tempProgressFile,
        configPath: "/path/to/config.yaml",
      });

      const summary = manager.getSummary();

      expect(summary.completed).toBe(0);
      expect(summary.failed).toBe(0);
      expect(summary.total).toBe(0);
      expect(summary.hasProgress).toBe(false);
    });
  });

  describe("createProgressManager", () => {
    it("should create ProgressManager instance", () => {
      const manager = createProgressManager({
        progressFile: tempProgressFile,
        configPath: "/path/to/config.yaml",
      });

      expect(manager).toBeInstanceOf(ProgressManager);
    });
  });

  describe("loadOrCreateProgress", () => {
    it("should create new progress when none exists", () => {
      const result = loadOrCreateProgress({
        progressFile: tempProgressFile,
        configPath: "/path/to/config.yaml",
      });

      expect(result.isResume).toBe(false);
      expect(result.state.completedTasks).toEqual([]);
    });

    it("should load existing progress", () => {
      // First create progress
      const manager1 = new ProgressManager({
        progressFile: tempProgressFile,
        configPath: "/path/to/config.yaml",
        configContent: "content",
      });
      manager1.initialize();
      manager1.recordTaskComplete(createTaskResult("task-1", true, 90));

      // Then load
      const result = loadOrCreateProgress({
        progressFile: tempProgressFile,
        configPath: "/path/to/config.yaml",
        configContent: "content",
      });

      expect(result.isResume).toBe(true);
      expect(result.state.completedTasks).toContain("task-1");
    });
  });
});
