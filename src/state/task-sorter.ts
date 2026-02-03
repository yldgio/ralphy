/**
 * Task Sorter - Dependency Resolution
 *
 * Sorts tasks in execution order based on dependencies using topological sort.
 * Ensures dependent tasks run after their dependencies.
 */

import type { TaskDefinition } from "../types/task.js";

/** Error for circular dependencies */
export class CircularDependencyError extends Error {
  constructor(
    public readonly cycle: string[],
    message?: string
  ) {
    super(message ?? `Circular dependency detected: ${cycle.join(" -> ")}`);
    this.name = "CircularDependencyError";
  }
}

/** Error for missing dependencies */
export class MissingDependencyError extends Error {
  constructor(
    public readonly taskId: string,
    public readonly missingDependency: string,
    message?: string
  ) {
    super(
      message ??
        `Task "${taskId}" depends on "${missingDependency}" which does not exist`
    );
    this.name = "MissingDependencyError";
  }
}

/** Result from sorting tasks */
export interface TaskSortResult {
  /** Tasks sorted in execution order */
  sortedTasks: TaskDefinition[];

  /** Dependency levels (tasks in same level can run in parallel) */
  levels: TaskDefinition[][];

  /** Map of task ID to its level (0-indexed) */
  taskLevels: Map<string, number>;
}

/**
 * Build a dependency graph from tasks
 *
 * @param tasks - Array of task definitions
 * @returns Map of task ID to its dependencies
 */
export function buildDependencyGraph(
  tasks: TaskDefinition[]
): Map<string, string[]> {
  const graph = new Map<string, string[]>();

  for (const task of tasks) {
    graph.set(task.id, task.dependsOn ?? []);
  }

  return graph;
}

/**
 * Detect circular dependencies in the task graph
 *
 * Uses DFS with coloring (white/gray/black) to detect back edges.
 *
 * @param tasks - Array of task definitions
 * @returns Array of task IDs forming the cycle, or empty if no cycle
 */
export function detectCircularDependencies(tasks: TaskDefinition[]): string[] {
  const graph = buildDependencyGraph(tasks);
  const taskIds = new Set(tasks.map((t) => t.id));

  // Node colors: white = unvisited, gray = in progress, black = done
  const colors = new Map<string, "white" | "gray" | "black">();
  const parent = new Map<string, string | null>();

  // Initialize all nodes as white
  for (const taskId of taskIds) {
    colors.set(taskId, "white");
    parent.set(taskId, null);
  }

  // DFS from each unvisited node
  for (const taskId of taskIds) {
    if (colors.get(taskId) === "white") {
      const cycle = dfsVisit(taskId, graph, colors, parent, taskIds);
      if (cycle.length > 0) {
        return cycle;
      }
    }
  }

  return [];
}

/**
 * DFS visit helper for cycle detection
 */
function dfsVisit(
  nodeId: string,
  graph: Map<string, string[]>,
  colors: Map<string, "white" | "gray" | "black">,
  parent: Map<string, string | null>,
  validIds: Set<string>
): string[] {
  colors.set(nodeId, "gray");

  const dependencies = graph.get(nodeId) ?? [];
  for (const depId of dependencies) {
    // Skip dependencies that don't exist (will be caught by validation)
    if (!validIds.has(depId)) continue;

    const depColor = colors.get(depId);

    if (depColor === "gray") {
      // Found a back edge - reconstruct cycle
      const cycle: string[] = [depId, nodeId];
      let current = parent.get(nodeId);
      while (current && current !== depId) {
        cycle.push(current);
        current = parent.get(current);
      }
      cycle.push(depId);
      return cycle.reverse();
    }

    if (depColor === "white") {
      parent.set(depId, nodeId);
      const cycle = dfsVisit(depId, graph, colors, parent, validIds);
      if (cycle.length > 0) {
        return cycle;
      }
    }
  }

  colors.set(nodeId, "black");
  return [];
}

/**
 * Validate task dependencies
 *
 * Checks that all dependencies exist and there are no circular dependencies.
 *
 * @param tasks - Array of task definitions
 * @throws CircularDependencyError if circular dependency detected
 * @throws MissingDependencyError if dependency doesn't exist
 */
export function validateDependencies(tasks: TaskDefinition[]): void {
  const taskIds = new Set(tasks.map((t) => t.id));

  // Check for missing dependencies
  for (const task of tasks) {
    for (const depId of task.dependsOn ?? []) {
      if (!taskIds.has(depId)) {
        throw new MissingDependencyError(task.id, depId);
      }
    }
  }

  // Check for circular dependencies
  const cycle = detectCircularDependencies(tasks);
  if (cycle.length > 0) {
    throw new CircularDependencyError(cycle);
  }
}

/**
 * Sort tasks by dependency order using Kahn's algorithm (topological sort)
 *
 * Tasks are sorted so that dependencies come before dependents.
 * Within each level, tasks are sorted by priority (higher first).
 *
 * @param tasks - Array of task definitions
 * @returns Sorted task result with levels
 * @throws CircularDependencyError if circular dependency detected
 * @throws MissingDependencyError if dependency doesn't exist
 */
export function sortTasks(tasks: TaskDefinition[]): TaskSortResult {
  // Validate first
  validateDependencies(tasks);

  const taskMap = new Map(tasks.map((t) => [t.id, t]));

  // Calculate in-degree (number of dependencies) for each task
  const inDegree = new Map<string, number>();
  for (const task of tasks) {
    inDegree.set(task.id, (task.dependsOn ?? []).length);
  }

  // Build reverse graph (dependents of each task)
  const reverseDeps = new Map<string, string[]>();
  for (const task of tasks) {
    reverseDeps.set(task.id, []);
  }
  for (const task of tasks) {
    for (const depId of task.dependsOn ?? []) {
      const deps = reverseDeps.get(depId);
      if (deps) {
        deps.push(task.id);
      }
    }
  }

  // Kahn's algorithm with levels
  const levels: TaskDefinition[][] = [];
  const taskLevels = new Map<string, number>();
  const sortedTasks: TaskDefinition[] = [];

  // Start with tasks that have no dependencies
  let currentLevel: string[] = [];
  for (const [taskId, degree] of inDegree) {
    if (degree === 0) {
      currentLevel.push(taskId);
    }
  }

  let levelIndex = 0;
  while (currentLevel.length > 0) {
    // Get tasks for this level and sort by priority
    const levelTasks = currentLevel
      .map((id) => taskMap.get(id)!)
      .sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0));

    levels.push(levelTasks);

    // Record level for each task
    for (const task of levelTasks) {
      taskLevels.set(task.id, levelIndex);
      sortedTasks.push(task);
    }

    // Find next level - tasks whose dependencies are now satisfied
    const nextLevel: string[] = [];
    for (const taskId of currentLevel) {
      const dependents = reverseDeps.get(taskId) ?? [];
      for (const depId of dependents) {
        const newDegree = (inDegree.get(depId) ?? 1) - 1;
        inDegree.set(depId, newDegree);
        if (newDegree === 0) {
          nextLevel.push(depId);
        }
      }
    }

    currentLevel = nextLevel;
    levelIndex++;
  }

  return {
    sortedTasks,
    levels,
    taskLevels,
  };
}

/**
 * Get tasks that can run in parallel at a given level
 *
 * @param tasks - Array of task definitions
 * @param level - Level index (0-indexed)
 * @returns Tasks at that level, or empty array if level doesn't exist
 */
export function getTasksAtLevel(
  tasks: TaskDefinition[],
  level: number
): TaskDefinition[] {
  const result = sortTasks(tasks);
  return result.levels[level] ?? [];
}

/**
 * Get the dependency depth of a task
 *
 * Depth 0 = no dependencies, depth N = depends on tasks at depth N-1.
 *
 * @param tasks - Array of task definitions
 * @param taskId - Task ID to check
 * @returns Dependency depth, or -1 if task not found
 */
export function getTaskDepth(tasks: TaskDefinition[], taskId: string): number {
  const result = sortTasks(tasks);
  return result.taskLevels.get(taskId) ?? -1;
}

/**
 * Check if a task is ready to run (all dependencies completed)
 *
 * @param task - Task to check
 * @param completedTaskIds - Set of completed task IDs
 * @returns true if all dependencies are completed
 */
export function isTaskReady(
  task: TaskDefinition,
  completedTaskIds: Set<string>
): boolean {
  const deps = task.dependsOn ?? [];
  return deps.every((depId) => completedTaskIds.has(depId));
}

/**
 * Get tasks that are ready to run
 *
 * @param tasks - All tasks
 * @param completedTaskIds - Set of completed task IDs
 * @returns Tasks that can run now (sorted by priority)
 */
export function getReadyTasks(
  tasks: TaskDefinition[],
  completedTaskIds: Set<string>
): TaskDefinition[] {
  return tasks
    .filter((task) => !completedTaskIds.has(task.id))
    .filter((task) => isTaskReady(task, completedTaskIds))
    .sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0));
}
